/**
 * Presentation-only frame pacing. Units are supplied by the caller; time is seconds.
 * No clocks, DOM, I/O, dependencies, simulation steps or event dispatch live here.
 * Returned values never alias the supplied snapshots. Keep the result out of physics.
 */
const XYZ = Object.freeze(['x', 'y', 'z']);
const LOOK = Object.freeze(['tx', 'ty', 'tz']);

function clone(value, seen = new Map()) {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return seen.get(value);
  const result = Array.isArray(value) ? [] : {};
  seen.set(value, result);
  for (const key of Object.keys(value)) result[key] = clone(value[key], seen);
  return result;
}

function nonnegative(value, label, allowInfinity = false) {
  if ((allowInfinity && value === Infinity) || (Number.isFinite(value) && value >= 0)) return value;
  throw new RangeError(`${label} must be a nonnegative number`);
}

function unitAlpha(alpha) {
  if (!Number.isFinite(alpha)) throw new RangeError('alpha must be finite');
  return Math.max(0, Math.min(1, alpha));
}

/** Exact exponential weight for a target held over dt. tau=0 means immediate. */
export function exponentialWeight(dt, tau = 0.12) {
  nonnegative(dt, 'dt');
  nonnegative(tau, 'tau');
  if (dt === 0) return 0;
  return tau === 0 ? 1 : -Math.expm1(-dt / tau);
}

// Linear-target (first-order hold) contribution. A series avoids cancellation
// in 1-(1-exp(-r))/r when the caller supplies a very small dt/tau.
function rampWeight(dt, tau, weight) {
  if (dt === 0) return 0;
  if (tau === 0) return 1;
  const r = dt / tau;
  return r < 1e-3 ? r * (0.5 + r * (-1 / 6 + r * (1 / 24 + r * (-1 / 120 + r / 720)))) : 1 - weight / r;
}

/** The shortest signed angular arc, in radians. Endpoints retain their exact values. */
export function interpolateAngle(previous, current, alpha) {
  const a = unitAlpha(alpha);
  if (!Number.isFinite(previous) || !Number.isFinite(current)) throw new RangeError('angles must be finite');
  if (a === 0) return previous;
  if (a === 1) return current;
  const delta = Math.atan2(Math.sin(current - previous), Math.cos(current - previous));
  return previous + delta * a;
}

function spatialDistance(previous, current, keys) {
  return Math.hypot(...keys.filter(key => Number.isFinite(previous[key]) && Number.isFinite(current[key])).map(key => current[key] - previous[key]));
}

function interpolateEntity(previous, current, result, alpha, keys, angles, maxDistance) {
  if (!previous || spatialDistance(previous, current, keys) > maxDistance) return;
  for (const key of keys) {
    if (Number.isFinite(previous[key]) && Number.isFinite(current[key])) result[key] = previous[key] + (current[key] - previous[key]) * alpha;
  }
  for (const key of angles) {
    if (Number.isFinite(previous[key]) && Number.isFinite(current[key])) result[key] = interpolateAngle(previous[key], current[key], alpha);
  }
  // Soccer stores facing as a planar unit vector, rather than a scalar yaw.
  if (['fx', 'fz'].every(key => Number.isFinite(previous[key]) && Number.isFinite(current[key])) && Math.hypot(previous.fx, previous.fz) > 1e-12 && Math.hypot(current.fx, current.fz) > 1e-12) {
    if (alpha === 0) { result.fx = previous.fx; result.fz = previous.fz; }
    else if (alpha < 1) {
      const angle = interpolateAngle(Math.atan2(previous.fz, previous.fx), Math.atan2(current.fz, current.fx), alpha);
      result.fx = Math.cos(angle); result.fz = Math.sin(angle);
    }
  }
}

function playersById(players) {
  const byId = new Map();
  for (const player of players || []) {
    if (player.id == null) continue;
    if (byId.has(player.id)) throw new TypeError('player IDs must be unique');
    byId.set(player.id, player);
  }
  return byId;
}

function changedCut(previous, current) {
  return ['phase', 'half', 'quarter', 'attackDir', 'seed'].some(key => previous[key] !== current[key]);
}

/**
 * Blend ONLY render positions and facing between consecutive physics states.
 * alpha=accumulator/fixedStep is clamped to [0,1], never extrapolated.
 * Normal interpolation displays up to one physics tick behind current physics.
 * Scores, clocks, ownership, actions and events remain the current discrete values.
 * New IDs, phase/half/direction changes and explicit cuts snap to current.
 * Callers may set max*Distance in their own world units to reject teleport bridges;
 * Infinity defaults avoid silently changing a game's valid motion envelope.
 */
export function interpolateRenderState(previous, current, alpha, {
  cut = false, positionKeys = XYZ, angleKeys = ['face'],
  maxPlayerDistance = Infinity, maxBallDistance = Infinity,
} = {}) {
  const a = unitAlpha(alpha);
  nonnegative(maxPlayerDistance, 'maxPlayerDistance', true);
  nonnegative(maxBallDistance, 'maxBallDistance', true);
  if (!current || typeof current !== 'object') throw new TypeError('current must be a render snapshot');
  const result = clone(current);
  if (!previous || cut || changedCut(previous, current)) return result;
  const before = playersById(previous.players);
  playersById(current.players); // Reject ambiguous IDs before selecting a predecessor.
  for (let i = 0; i < (current.players?.length || 0); i++) {
    const player = current.players[i];
    if (player.id != null) interpolateEntity(before.get(player.id), player, result.players[i], a, positionKeys, angleKeys, maxPlayerDistance);
  }
  const pb = previous.ball, cb = current.ball;
  // Contact/release changes must not drag a ball between old and new owners.
  if (pb && cb && pb.owner === cb.owner && pb.state === cb.state && pb.shot?.id === cb.shot?.id && pb.flight?.id === cb.flight?.id) {
    interpolateEntity(pb, cb, result.ball, a, positionKeys, [], maxBallDistance);
  }
  return result;
}

/**
 * Bound a group's Euclidean displacement by maxSpeed*dt, preserving target metadata.
 * dt is real elapsed time, including a skipped-frame gap. No invented time or
 * frame-count cap. A cut deliberately bypasses the limit; pass null to reset.
 */
export function limitJump(previous, target, dt, maxSpeed = Infinity, {keys = XYZ, cut = false} = {}) {
  nonnegative(dt, 'dt');
  nonnegative(maxSpeed, 'maxSpeed', true);
  const result = clone(target);
  if (!previous || cut) return result;
  const valid = keys.filter(key => Number.isFinite(previous[key]) && Number.isFinite(target[key]));
  const distance = Math.hypot(...valid.map(key => target[key] - previous[key]));
  const allowance = dt === 0 ? 0 : maxSpeed * dt;
  if (distance > allowance) {
    const ratio = allowance / distance;
    for (const key of valid) result[key] = previous[key] + (target[key] - previous[key]) * ratio;
  }
  return result;
}

/**
 * Time-based camera lag for a flat numeric record. xyz and tx/ty/tz are separate
 * spatial groups; distance, fov and other numeric scalar channels are independent.
 * direction is discrete by default (soccer attack direction). scalarSpeeds can
 * bound zoom/FOV rates in their own units. Defaults impose no arbitrary caps.
 * tau adds camera lag; the caller owns and resets the returned presentation state.
 * Without previousTarget, the target is held at its current value over dt (ZOH).
 * With previousTarget, each numeric target channel moves linearly from its old
 * value to its current value (FOH), and the exponential integral is exact for that
 * ramp. This preserves a constant-velocity ramp across different dt partitions,
 * including skipped callbacks. It cannot reconstruct unobserved curved motion.
 *
 * Optional gapThreshold/gapMotionScale bound only a long-gap update to the
 * distance actually travelled by its target, times gapMotionScale. xyz and look
 * groups receive separate budgets, in world units, alongside maxSpeed*dt.
 * Defaults leave this disabled. No frame count or fabricated elapsed time is
 * used. If the target stood still through a qualifying gap, the camera also
 * holds for that update; subsequent ordinary callbacks may recover its lag.
 * Saturation can add lag and breaks partition invariance. Cuts bypass all caps.
 */
export function smoothCamera(previous, target, dt, {
  tau = 0.12, maxSpeed = Infinity, lookSpeed = maxSpeed,
  scalarSpeeds = {}, discreteKeys = ['direction'], cut = false,
  previousTarget = null, gapThreshold = Infinity, gapMotionScale = 1,
} = {}) {
  const weight = exponentialWeight(dt, tau);
  nonnegative(maxSpeed, 'maxSpeed', true);
  nonnegative(lookSpeed, 'lookSpeed', true);
  nonnegative(gapThreshold, 'gapThreshold', true);
  nonnegative(gapMotionScale, 'gapMotionScale');
  for (const speed of Object.values(scalarSpeeds)) nonnegative(speed, 'scalar speed', true);
  if (!target || typeof target !== 'object') throw new TypeError('target must be a camera record');
  if (!previous || cut || discreteKeys.some(key => previous[key] !== target[key])) return clone(target);
  let result = clone(target);
  const ramp = previousTarget ? rampWeight(dt, tau, weight) : 0;
  for (const [key, value] of Object.entries(target)) {
    if (!discreteKeys.includes(key) && Number.isFinite(value) && Number.isFinite(previous[key])) {
      result[key] = previousTarget && Number.isFinite(previousTarget[key])
        ? previous[key] + (previousTarget[key] - previous[key]) * weight + (value - previousTarget[key]) * ramp
        : previous[key] + (value - previous[key]) * weight;
    }
  }
  result = limitJump(previous, result, dt, maxSpeed);
  result = limitJump(previous, result, dt, lookSpeed, {keys: LOOK});
  for (const [key, speed] of Object.entries(scalarSpeeds)) {
    if (!XYZ.includes(key) && !LOOK.includes(key) && !discreteKeys.includes(key)) result = limitJump(previous, result, dt, speed, {keys: [key]});
  }
  if (previousTarget && dt > gapThreshold) {
    for (const group of [XYZ, LOOK]) {
      const keys = group.filter(key => Number.isFinite(previousTarget[key]) && Number.isFinite(target[key]));
      if (keys.length) {
        const budget = gapMotionScale * spatialDistance(previousTarget, target, keys);
        result = limitJump(previous, result, dt, budget / dt, {keys});
      }
    }
  }
  return result;
}
