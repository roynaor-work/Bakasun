/** Original local replay of the pinned engine's movement branch. SI units.
 * No browser, assets, packages or network. The input skill is the effective
 * speed rating, already multiplied by (0.82 + 0.18 * energy).
 */
export const ENGINE = Object.freeze({
  dt: 1 / 60, speed: 6, sprintFactor: 1.22, dribbleFactor: 0.9,
  accel: 11, decel: 15, userAccel: 1.6, userKick: 1.1,
  userKickBelow: 0.4, userBrake: 1.5, turnRate: 9, userTurn: 18,
  airDrag: 2.5, airControl: 0.55, effectiveSpeed: 0.75,
});
export const STOP_BANDS = Object.freeze([
  {from: 5, Ts: 0.42}, {from: 3.2, Ts: 0.34}, {from: 0, Ts: 0.30},
]);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap = a => ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
export function acceleration({skill = ENGINE.effectiveSpeed, user = true, accelerating = false, decelScale = 1} = {}) {
  return (accelerating ? ENGINE.accel : ENGINE.decel * decelScale) *
    (0.75 + 0.35 * skill) * (user ? ENGINE.userAccel : 1);
}
/** Mutates only vx/vz. It deliberately preserves the engine's pre-kick choice
 * of acceleration and its vector, rather than per-axis, speed limit.
 */
export function stepVelocity(state, want, dt = ENGINE.dt, options = {}) {
  const user = options.user ?? true, skill = options.skill ?? ENGINE.effectiveSpeed;
  const wx = want.vx ?? want.x ?? 0, wz = want.vz ?? want.z ?? 0;
  if (options.airborne) {
    const k = Math.min(1, ENGINE.airDrag * dt);
    state.vx += (wx * ENGINE.airControl - state.vx) * k;
    state.vz += (wz * ENGINE.airControl - state.vz) * k;
    return state;
  }
  let acc = acceleration({skill, user, accelerating: Math.hypot(wx, wz) > Math.hypot(state.vx, state.vz), decelScale: options.decelScale ?? 1});
  if (user) {
    const wl = Math.hypot(wx, wz), sp = Math.hypot(state.vx, state.vz);
    if (wl > 0.3) {
      if (sp < ENGINE.userKickBelow) {
        const k = Math.min(wl, ENGINE.userKick) / wl;
        state.vx = wx * k; state.vz = wz * k;
      } else if (state.vx * wx + state.vz * wz < 0) acc *= ENGINE.userBrake;
    }
  }
  const dx = wx - state.vx, dz = wz - state.vz, distance = Math.hypot(dx, dz), step = acc * dt;
  if (distance <= step) { state.vx = wx; state.vz = wz; }
  else { state.vx += dx / distance * step; state.vz += dz / distance * step; }
  return state;
}
/** kind: stop | defense_stop | slide | start | cut | pivot.
 * direction: initial travel yaw, radians. angle: relative cut/pivot angle,
 * radians. Slide defaults to +X travel with face held at yaw 0.
 * stopTime is an explicit tuning request, never the base game's default.
 * stopMode='v1' reproduces its opt-in entry-speed bands for straight stops.
 */
export function replayCurve({kind = 'stop', entrySpeed = 9, targetSpeed,
  angle = Math.PI / 2, direction = kind === 'slide' || kind === 'defense_stop' ? Math.PI / 2 : 0,
  duration = 1, dt = ENGINE.dt, skill = ENGINE.effectiveSpeed, user = true,
  stopTime = null, stopMode = 'default', decelScale = 1, face = 0, airborne = false,
} = {}) {
  if (dt <= 0 || duration < 0 || entrySpeed < 0) throw Error('Invalid replay parameters');
  const startSpeed = kind === 'start' || kind === 'pivot' ? 0 : entrySpeed;
  const s = {x: 0, z: 0, vx: Math.sin(direction) * startSpeed, vz: Math.cos(direction) * startSpeed, yaw: face};
  const output = [{t: 0, ...s, speed: Math.hypot(s.vx, s.vz)}];
  const nativeA = acceleration({skill, user});
  const tunedScale = stopTime == null ? decelScale : entrySpeed / Math.max(1e-9, stopTime * nativeA);
  const v1Time = (STOP_BANDS.find(b => entrySpeed >= b.from) || STOP_BANDS[2]).Ts;
  const steps = Math.ceil(duration / dt - 1e-10);
  for (let i = 1; i <= steps; i++) {
    const t = i * dt;
    let wx = 0, wz = 0;
    if (kind === 'slide' || kind === 'start') {
      const wanted = targetSpeed ?? entrySpeed;
      wx = Math.sin(direction) * wanted; wz = Math.cos(direction) * wanted;
    } else if (kind === 'cut') {
      const wanted = targetSpeed ?? entrySpeed;
      wx = Math.sin(direction + angle) * wanted; wz = Math.cos(direction + angle) * wanted;
    }
    if (stopMode === 'v1' && kind === 'stop' && entrySpeed >= 2.4 && t < 0.65) {
      const k = Math.max(0, 1 - t / v1Time);
      s.vx = Math.sin(direction) * entrySpeed * k; s.vz = Math.cos(direction) * entrySpeed * k;
    } else stepVelocity(s, {vx: wx, vz: wz}, dt, {skill, user, decelScale: tunedScale, airborne});
    // Engine order: update velocity, integrate position, then update facing.
    s.x += s.vx * dt; s.z += s.vz * dt;
    const speed = Math.hypot(s.vx, s.vz);
    const desiredFace = kind === 'pivot' ? face + angle : kind === 'slide' || kind === 'defense_stop' ? face : speed > 0.6 ? Math.atan2(s.vx, s.vz) : s.yaw;
    const turn = (user ? ENGINE.userTurn : ENGINE.turnRate) * dt;
    s.yaw += clamp(wrap(desiredFace - s.yaw), -turn, turn);
    output.push({t, ...s, speed});
  }
  return output;
}
/** Linear interpolation of the actual piecewise-linear integrated path;
 * repeated calls never regenerate the simulation or change its clock.
 */
export function sampleCurve(curve, t) {
  if (t <= 0) return {...curve[0]};
  const last = curve[curve.length - 1];
  if (t >= last.t) return {...last};
  const dt = curve[1].t - curve[0].t, i = Math.min(curve.length - 2, Math.floor(t / dt));
  const a = curve[i], b = curve[i + 1], u = clamp((t - a.t) / (b.t - a.t), 0, 1), out = {t};
  for (const key of ['x', 'z', 'vx', 'vz', 'speed', 'yaw']) out[key] = a[key] + (b[key] - a[key]) * u;
  return out;
}
