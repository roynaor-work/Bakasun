/**
 * World-space foot contact for a Y-up rig. Distances are in meters and dt is in
 * seconds. The caller owns the returned state and supplies a fresh FK pose on
 * every tick. Outputs are target joint positions, independent of the rig API.
 */
export const FOOT_CONTACT_DEFAULTS = Object.freeze({
  enterHeight: 0.05,
  exitHeight: 0.095,
  enterPlanarSpeed: 2.8,
  enterVerticalSpeed: 0.9,
  exitRiseSpeed: 0.8,
  landingTime: 0.016,
  releaseTime: 0.12,
  maxReachError: 0.08,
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
const unit = (v, fallback) => length(v) > EPSILON ? scale(v, 1 / length(v)) : fallback;
const smoothstep = t => t * t * (3 - 2 * t);
const isVector = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

export function createFootContactState() {
  return { playbackRate: 1, legs: {} };
}

/** Use the source knee plane and preserve both segment lengths at any reach. */
export function solveTwoBoneIK({
  hip, knee, ankle, target,
  upperLength = length(subtract(knee, hip)),
  lowerLength = length(subtract(ankle, knee)),
  previousBend,
}) {
  if (!(upperLength > EPSILON && lowerLength > EPSILON)
      || !Number.isFinite(upperLength + lowerLength)
      || ![hip, knee, ankle, target].every(isVector)) {
    throw new RangeError('Two-bone IK requires finite joint positions and positive segment lengths');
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
  const bend = unit(transported, unit(reject(previousBend ?? fallback, axis), unit(reject(fallback, axis))));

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

function sampleLeg(leg, previous, groundY, dt, active, settings) {
  const { hip, knee, ankle, sole = ankle, upperLength, lowerLength } = leg;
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

  if (phase === 'swing' && active && previous && height <= enterHeight
      && planarSpeed <= enterPlanarSpeed && Math.abs(riseSpeed) <= enterVerticalSpeed) {
    landing = (previous.landing ?? 0) + dt;
    if (landing >= settings.landingTime) {
      phase = 'planted';
      anchor = sole.slice();
    }
  }

  if (phase === 'planted') {
    const target = add(ankle, subtract(anchor, sole));
    const reach = length(subtract(target, hip));
    const chainLength = (upperLength ?? length(subtract(knee, hip)))
      + (lowerLength ?? length(subtract(ankle, knee)));
    if (height >= exitHeight || (height > enterHeight && riseSpeed >= settings.exitRiseSpeed)
        || reach > chainLength + settings.maxReachError) {
      phase = 'release';
    }
    weight = 1;
  }

  if (phase === 'release') {
    elapsedRelease = (previous?.elapsedRelease ?? 0) + dt;
    const fraction = settings.releaseTime > 0 ? clamp(elapsedRelease / settings.releaseTime, 0, 1) : 1;
    weight = 1 - smoothstep(fraction);
    if (weight === 0) {
      phase = 'swing';
      anchor = null;
      elapsedRelease = 0;
    }
  }

  const correction = weight > 0 ? scale(subtract(anchor, sole), weight) : [0, 0, 0];
  const rawPose = { hip: hip.slice(), knee: knee.slice(), ankle: ankle.slice(), reachError: 0 };
  const solved = length(correction) > EPSILON
    ? solveTwoBoneIK({
      hip, knee, ankle, target: add(ankle, correction), upperLength, lowerLength,
      previousBend: previous?.bend,
    })
    : rawPose;
  const soleOffset = subtract(sole, ankle);
  return {
    state: {
      phase, anchor, sole: sole.slice(), height, landing, elapsedRelease,
      bend: solved.bend ?? previous?.bend,
    },
    pose: {
      hip: solved.hip, knee: solved.knee, ankle: solved.ankle,
      sole: add(solved.ankle, soleOffset), phase, weight, anchor,
      reachError: solved.reachError,
    },
  };
}

export function stepFootContact(previous, frame, options = {}) {
  const settings = { ...FOOT_CONTACT_DEFAULTS, ...options };
  const { dt, groundY = 0, bodySpeed, clipSpeed, legs, active = true, reset = false } = frame;
  const continuous = Number.isFinite(dt) && dt > 0 && dt <= settings.maxFrameGap && !reset;
  const history = continuous ? previous : createFootContactState();
  const playbackRate = active
    ? adaptPlaybackRate(history.playbackRate, { bodySpeed, clipSpeed, dt: continuous ? dt : 0 }, settings)
    : 1;
  const state = { playbackRate, legs: {} };
  const poses = {};
  for (const side of SIDES) {
    if (!legs[side]) continue;
    const { state: legState, pose } = sampleLeg(
      legs[side], history.legs[side], groundY, continuous ? dt : 0, active, settings,
    );
    state.legs[side] = legState;
    poses[side] = pose;
  }
  return { state, playbackRate, legs: poses };
}
