// Runtime copy of design/foot-contact-v1/foot-contact.mjs (Codex, foot contact v1). Only this header differs;
// tests/island-hoops-foot-contact.test.mjs keeps the two in step.
/**
 * World-space foot contact for a Y-up rig. Distances are in meters and dt is in
 * seconds. The caller owns the returned state and supplies a fresh FK pose on
 * every tick. Outputs are target joint positions, independent of the rig API.
 */
export const FOOT_CONTACT_DEFAULTS = Object.freeze({
  enterHeight: 0.05,
  exitHeight: 0.075,
  enterPlanarSpeed: 3.7,
  speedAllowance: 0.35,
  enterVerticalSpeed: 0.9,
  exitRiseSpeed: 0.8,
  releaseLift: 0.035,
  landingTime: 0.016,
  releaseTime: 0.12,
  releaseOffsetSpeed: 2.4,
  maxReachError: 0.04,
  extensionReserve: 0.008,
  maxContactLift: 0.025,
  maxFrameGap: 0.12,
  minPlaybackRate: 0.45,
  maxPlaybackRate: 2.2,
  playbackTimeConstant: 0.10,
});

const EPSILON = 1e-8;
const SIDES = ['left', 'right'];
const add = (a, b) => a.map((value, i) => value + b[i]);
const subtract = (a, b) => a.map((value, i) => value - b[i]);
const scale = (v, n) => v.map(value => value * n);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = v => Math.hypot(...v);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const reject = (v, axis) => subtract(v, scale(axis, dot(v, axis)));
const unit = (v, fallback) => {
  const magnitude = length(v);
  return magnitude > EPSILON ? scale(v, 1 / magnitude) : fallback;
};
const smoothstep = t => t * t * (3 - 2 * t);
const isVector = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

export function createFootContactState() {
  return { playbackRate: 1, legs: {} };
}

/** Use the source knee plane and preserve both segment lengths at any reach. */
export function solveTwoBoneIK({
  hip, knee, ankle, target, upperLength, lowerLength, previousBend,
}) {
  if (![hip, knee, ankle, target].every(isVector)) {
    throw new RangeError('Two-bone IK requires finite joint positions');
  }
  upperLength ??= length(subtract(knee, hip));
  lowerLength ??= length(subtract(ankle, knee));
  if (!(upperLength > EPSILON && lowerLength > EPSILON)
      || !Number.isFinite(upperLength + lowerLength)) {
    throw new RangeError('Two-bone IK requires finite positive segment lengths');
  }

  const sourceAxis = unit(subtract(ankle, hip), [0, -1, 0]);
  const targetDelta = subtract(target, hip);
  const axis = unit(targetDelta, sourceAxis);
  const minReach = Math.max(EPSILON, Math.abs(upperLength - lowerLength));
  const maxReach = upperLength + lowerLength;
  const distance = clamp(length(targetDelta), minReach, maxReach);
  const along = (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance);
  const height = Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2));

  const rawBend = reject(subtract(knee, hip), sourceAxis);
  // Transport the sampled bend through the shortest rotation from source to target.
  // At 180 degrees, projection onto the target plane is already sufficient.
  const cosine = dot(sourceAxis, axis);
  const transported = cosine > -1 + EPSILON
    ? subtract(rawBend, scale(add(sourceAxis, axis), dot(rawBend, axis) / (1 + cosine)))
    : reject(rawBend, axis);
  const fallback = Math.abs(axis[2]) < 0.8 ? [0, 0, 1] : [1, 0, 0];
  const fallbackBend = unit(reject(fallback, axis));
  const prior = isVector(previousBend) ? unit(reject(previousBend, axis), fallbackBend) : fallbackBend;
  const bend = isVector(previousBend) && length(transported) < 0.025 && dot(transported, prior) < 0
    ? prior : unit(transported, prior);

  const solvedAnkle = add(hip, scale(axis, distance));
  return {
    hip: hip.slice(),
    knee: add(add(hip, scale(axis, along)), scale(bend, height)),
    ankle: solvedAnkle,
    bend,
    reachError: length(subtract(target, solvedAnkle)),
  };
}

/** bodySpeed and clipSpeed must describe the same world units per second. */
export function adaptPlaybackRate(previousRate, { bodySpeed, clipSpeed, dt }, options = {}) {
  const {
    minPlaybackRate = FOOT_CONTACT_DEFAULTS.minPlaybackRate,
    maxPlaybackRate = FOOT_CONTACT_DEFAULTS.maxPlaybackRate,
    playbackTimeConstant = FOOT_CONTACT_DEFAULTS.playbackTimeConstant,
  } = options;
  const usable = Number.isFinite(bodySpeed) && bodySpeed >= 0
    && Number.isFinite(clipSpeed) && clipSpeed > EPSILON;
  const target = clamp(usable ? bodySpeed / clipSpeed : 1, minPlaybackRate, maxPlaybackRate);
  const previous = Number.isFinite(previousRate) ? clamp(previousRate, minPlaybackRate, maxPlaybackRate) : 1;
  if (!Number.isFinite(dt) || dt <= 0) return previous;
  const blend = playbackTimeConstant > 0 ? -Math.expm1(-dt / playbackTimeConstant) : 1;
  return previous + (target - previous) * blend;
}

// If the hip has carried past the anchor, a small upward allowance at the
// end of the chain can retain its floor-plane position without straightening it.
function reachableContact(hip, ankle, goal, upper, lower, settings) {
  const fromHip = subtract(goal, hip);
  const radius = Math.max(length(subtract(ankle, hip)), upper + lower - settings.extensionReserve);
  const flatDistance = Math.hypot(fromHip[0], fromHip[2]);
  if (length(fromHip) <= radius || fromHip[1] >= 0) return goal;
  const availableY = Math.sqrt(Math.max(0, radius ** 2 - flatDistance ** 2));
  const lift = Math.min(settings.maxContactLift, Math.max(0, -availableY - fromHip[1]));
  return [goal[0], goal[1] + lift, goal[2]];
}

function sampleLeg(leg, previous, groundY, dt, active, bodySpeed, settings) {
  const { hip, knee, ankle, sole = ankle, upperLength, lowerLength, soleOffsetAtWeight } = leg;
  const soleOffset = subtract(sole, ankle);
  const height = sole[1] - groundY;
  const dx = previous ? sole[0] - previous.sole[0] : 0;
  const dz = previous ? sole[2] - previous.sole[2] : 0;
  const planarSpeed = previous && dt > 0 ? Math.hypot(dx, dz) / dt : Infinity;
  const riseSpeed = previous && dt > 0 ? (height - previous.height) / dt : Infinity;
  const { enterHeight, exitHeight, enterPlanarSpeed, enterVerticalSpeed } = settings;
  let phase = active ? previous?.phase ?? 'swing' : 'swing';
  let anchor = active ? previous?.anchor ?? null : null;
  let landing = 0;
  let elapsedRelease = 0;
  let weight = 0;
  let releasingOffset = null;
  let goal = ankle;
  const upper = upperLength ?? length(subtract(knee, hip));
  const lower = lowerLength ?? length(subtract(ankle, knee));

  if (phase === 'swing' && active && previous && height <= enterHeight
      && planarSpeed <= enterPlanarSpeed + settings.speedAllowance * bodySpeed
      && Math.abs(riseSpeed) <= enterVerticalSpeed) {
    landing = (previous.landing ?? 0) + dt;
    if (landing >= settings.landingTime) {
      phase = 'planted';
      anchor = sole.slice();
    }
  }

  if (phase === 'planted') {
    const plantedOffset = soleOffsetAtWeight?.(1) ?? soleOffset;
    goal = reachableContact(hip, ankle, subtract(anchor, plantedOffset), upper, lower, settings);
    const reach = length(subtract(goal, hip));
    const lifting = sole[1] - anchor[1] >= settings.releaseLift && riseSpeed >= settings.exitRiseSpeed;
    if (height >= exitHeight || lifting || reach > upper + lower + settings.maxReachError) {
      phase = 'release';
      const priorOffset = previous?.correction ?? [0, 0, 0];
      const delta = subtract(subtract(goal, ankle), priorOffset);
      const movement = length(delta);
      const limit = settings.releaseOffsetSpeed * dt;
      releasingOffset = movement > limit
        ? add(priorOffset, scale(delta, limit / movement))
        : add(priorOffset, delta);
    }
    weight = 1;
  }

  if (phase === 'release') {
    releasingOffset ??= previous.releasingOffset;
    elapsedRelease = previous?.phase === 'release' ? previous.elapsedRelease + dt : 0;
    const fraction = settings.releaseTime > 0 ? clamp(elapsedRelease / settings.releaseTime, 0, 1) : 1;
    weight = 1 - smoothstep(fraction);
    goal = add(ankle, scale(releasingOffset, weight));
    if (weight === 0) {
      phase = 'swing';
      anchor = null;
      elapsedRelease = 0;
      releasingOffset = null;
    }
  }

  const correction = subtract(goal, ankle);
  const rawPose = { hip: hip.slice(), knee: knee.slice(), ankle: ankle.slice(), reachError: 0 };
  const solved = length(correction) > EPSILON
    ? solveTwoBoneIK({
      hip, knee, ankle, target: goal, upperLength: upper, lowerLength: lower,
      previousBend: previous?.bend,
    })
    : rawPose;
  const solvedSoleOffset = weight > 0 && soleOffsetAtWeight ? soleOffsetAtWeight(weight) : soleOffset;
  return {
    state: {
      phase, anchor, sole: sole.slice(), height, landing, elapsedRelease, releasingOffset,
      correction: subtract(solved.ankle, ankle),
      bend: solved.bend ?? previous?.bend,
    },
    pose: {
      hip: solved.hip, knee: solved.knee, ankle: solved.ankle,
      sole: add(solved.ankle, solvedSoleOffset), phase, weight, anchor: anchor?.slice() ?? null,
      reachError: solved.reachError,
    },
  };
}

export function stepFootContact(previous, frame, options = {}) {
  const settings = { ...FOOT_CONTACT_DEFAULTS, ...options };
  const { dt, groundY = 0, bodySpeed, clipSpeed, legs, active = true, reset = false } = frame;
  const continuous = Number.isFinite(dt) && dt > 0 && dt <= settings.maxFrameGap && !reset;
  const history = continuous ? previous : createFootContactState();
  const travelSpeed = Number.isFinite(bodySpeed) ? Math.max(0, bodySpeed) : 0;
  const playbackRate = active
    ? adaptPlaybackRate(history.playbackRate, { bodySpeed, clipSpeed, dt: continuous ? dt : 0 }, settings)
    : 1;
  const state = { playbackRate, legs: {} };
  const poses = {};
  for (const side of SIDES) {
    if (!legs[side]) continue;
    const { state: legState, pose } = sampleLeg(
      legs[side], active ? history.legs[side] : undefined, groundY, continuous ? dt : 0, active, travelSpeed, settings,
    );
    if (active) state.legs[side] = legState;
    poses[side] = pose;
  }
  return { state, playbackRate, legs: poses };
}
