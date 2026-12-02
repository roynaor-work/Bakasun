/** Framing candidate for fixture and director-wire evaluation. World units in metres, Y up. One instance per live view. */
const DT = 1 / 120;
const clamp = (x, min, max) => Math.max(min, Math.min(x, max));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const length = (v) => Math.hypot(v.x, v.y, v.z);
const add = (a, b, k = 1) => ({ x: a.x + k * b.x, y: a.y + k * b.y, z: a.z + k * b.z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

export const STRATEGIES = ['follow', 'dynamic', 'attack', 'tuned-no-hold', 'events'];

export function axes(yaw, elevation) {
  const s = Math.sin(elevation), c = Math.cos(elevation), x = Math.sin(yaw), z = Math.cos(yaw);
  return {
    right: { x: -z, y: 0, z: -x },
    up: { x: -x * s, y: c, z: z * s },
    back: { x: x * c, y: s, z: -z * c },
  };
}

function fromAxes(r, u, b, a) {
  return add(add(add({ x: 0, y: 0, z: 0 }, a.right, r), a.up, u), a.back, b);
}

export function viewProject(point, pose, a = axes(pose.yaw, pose.elevation)) {
  const p = add(point, pose.position, -1), depth = -dot(p, a.back);
  const tan = Math.tan(pose.fov * Math.PI / 360);
  return { x: dot(p, a.right) / (depth * tan * pose.aspect), y: dot(p, a.up) / (depth * tan), depth };
}

export const proxyHeight = 2.5;
export const limitsFor = (sport) => sport === 'hoops'
  ? { height: 66, radius: .14, lateral: .55, travel: 28 }
  : { height: 36, radius: .12, lateral: .55, travel: 55 };

export function boxes(frame) {
  const active = frame.active, ball = frame.ball, limit = limitsFor(frame.sport);
  return [
    { x: active.x, y: (active.y || 0) + proxyHeight / 2, z: active.z, w: limit.lateral, h: proxyHeight / 2 },
    { x: ball.x, y: ball.y, z: ball.z, w: limit.radius, h: limit.radius },
  ];
}

/** A constraint for each edge, summed over a box support function. For a given
 * camera depth, the visible region for its pan is a rectangle in camera space. */
export function envelope(subjects, a, sx, sy) {
  let left = -Infinity, right = -Infinity, bottom = -Infinity, top = -Infinity, front = -Infinity;
  const support = (p, axis, slope, sign) => {
    const nx = sign * axis.x + slope * a.back.x;
    const ny = sign * axis.y + slope * a.back.y;
    const nz = sign * axis.z + slope * a.back.z;
    return p.x * nx + p.y * ny + p.z * nz +
      p.w * (Math.abs(nx) + Math.abs(nz)) + p.h * Math.abs(ny);
  };
  for (const p of subjects) {
    left = Math.max(left, support(p, a.right, sx, 1));
    right = Math.max(right, support(p, a.right, sx, -1));
    bottom = Math.max(bottom, support(p, a.up, sy, 1));
    top = Math.max(top, support(p, a.up, sy, -1));
    front = Math.max(front, dot(p, a.back) + p.w * (Math.abs(a.back.x) + Math.abs(a.back.z)) + p.h * Math.abs(a.back.y));
  }
  const required = Math.max((left + right) / (2 * sx), (bottom + top) / (2 * sy), front + .4);
  return { left, right, bottom, top, required };
}

function panIn(fit, d, sx, sy, r, u) {
  return { r: clamp(r, fit.left - sx * d, sx * d - fit.right), u: clamp(u, fit.bottom - sy * d, sy * d - fit.top) };
}

function forecast(frame, football, flight, lead, active, ball) {
  const b = frame.ball, p = frame.active;
  const maxLead = football ? 6.5 : 3.6;
  const leap = (v) => clamp((v || 0) * lead, -maxLead, maxLead);
  const travelX = leap(b.vx), travelZ = leap(b.vz);
  const arc = b.flight;
  const dx = arc ? clamp(Math.abs(arc.x - ball.x), 0, Math.abs(travelX)) * Math.sign(arc.x - ball.x) : travelX;
  const dz = arc ? clamp(Math.abs(arc.z - ball.z), 0, Math.abs(travelZ)) * Math.sign(arc.z - ball.z) : travelZ;
  const sampleY = flight ? Math.max(ball.h, ball.y + clamp((b.vy || 0) * lead - 4.9 * lead * lead, -2.5, 2.5)) : ball.y;
  return [
    { ...active, x: active.x + leap(p.vx), z: active.z + leap(p.vz) },
    { ...ball, x: ball.x + dx, y: sampleY, z: ball.z + dz },
  ];
}

export function createFraming({ sport, aspect = 844 / 390, strategy = 'events', reducedMotion = false } = {}) {
  if (!STRATEGIES.includes(strategy) || !['hoops', 'soccer'].includes(sport)) throw new Error('Invalid camera profile');
  function setAspect(value) {
    if (!Number.isFinite(value) || value <= 0) throw new Error('Invalid camera aspect');
    aspect = value;
  }
  setAspect(aspect);
  const football = sport === 'soccer', config = limitsFor(sport);
  const tuned = strategy === 'events' || strategy === 'tuned-no-hold';
  let state = null, yaw = null, last = null, hold = 0, stopped = 0;
  function update(frame, dt = 1 / 60) {
    if (!Number.isFinite(dt) || dt < 0 || dt > 1) throw new Error('Invalid camera dt');
    const b = frame.ball, p = frame.active, narrow = aspect < 1;
    const switched = last && last.active !== p.id;
    const turnover = last && last.possession != null && frame.possession != null && frame.possession !== last.possession;
    const miss = frame.miss === true || (last?.shot && b.state === 'loose' && !frame.dead);
    hold = Math.max(0, hold - dt);
    if (strategy === 'events' && (turnover || miss)) hold = football ? .85 : .74;
    const flight = Boolean(b.flight) || (football ? b.owner == null && b.y > .7 : b.state === 'shot' || b.state === 'pass');
    // Retain the wire's side convention. Start the side change during halftime.
    const direction = football && tuned && frame.phase === 'halftime' ? -frame.attack : frame.attack;
    const desiredYaw = football && direction > 0 ? Math.PI : 0;
    if (yaw == null) yaw = desiredYaw;
    yaw += clamp(wrap(desiredYaw - yaw), -dt * 1.25, dt * 1.25);
    const elevation = football ? (narrow ? .75 : .51) : (narrow ? .69 : .46);
    const fov = football ? 44 : 43;
    const a = axes(yaw, elevation);
    const tan = Math.tan(fov * Math.PI / 360);
    const sx = tan * aspect * (tuned ? .79 : narrow ? .88 : .91), sy = tan * (tuned ? .78 : .88);
    const [active, ball] = boxes(frame);
    const goalX = football && frame.possession === 1 ? -frame.goal.x : frame.goal.x;
    const range = Math.hypot(b.x - goalX, b.z - frame.goal.z);
    const nearGoal = 1 - smooth((range - (football ? 8 : 2.5)) / (football ? 15 : 5));
    const height = 390 * (narrow ? 844 / 390 : 1);
    const targetPx = config.height * (strategy === 'follow' ? 1.35 : (tuned ? 1.25 : 1.35) + nearGoal * .27);
    const preferred = dot(active, a.back) + proxyHeight * Math.cos(elevation) * height / (2 * tan * targetPx);
    const predicted = forecast(frame, football, flight, reducedMotion ? .22 : tuned ? .42 : .34, active, ball);
    const subjects = strategy === 'follow' ? [active] : [active, ball, ...predicted];
    if (tuned && football && b.owner !== p.id) {
      // The next controlled player is often the teammate closest to a loose
      // ball. Give that area space before the engine commits the handover.
      const preview = predicted[1];
      let nearest = p, nearestDist = Math.hypot(p.x - preview.x, p.z - preview.z);
      for (const mate of frame.players) {
        if (mate.team !== p.team || mate.role === 'keeper') continue;
        const distance = Math.hypot(mate.x - preview.x, mate.z - preview.z);
        if (distance < nearestDist) { nearest = mate; nearestDist = distance; }
      }
      subjects.push({ ...active, x: mix(preview.x, nearest.x, .65), z: mix(preview.z, nearest.z, .65) });
    }
    const restaging = frame.phase === 'goal' || frame.phase === 'halftime';
    stopped = restaging && frame.phase === last?.phase ? stopped + dt : 0;
    if (tuned && football && restaging) {
      // Start preparing for the known kickoff late in the stoppage.
      const remaining = frame.phaseTime ?? ((frame.phase === 'goal' ? 2.2 : 3) - stopped);
      const advance = smooth((.65 - remaining) / .52);
      if (advance > 0) subjects.push({ ...active, x: mix(ball.x, 0, advance), z: mix(ball.z, 0, advance), w: 2.0 });
    }
    const fit = envelope(subjects, a, sx, sy);
    const gap = Math.hypot(p.x - b.x, p.z - b.z);
    const reserve = strategy === 'events' && hold > 0 ? (football ? 4 : 1.8) * smooth(hold / .35) : 0;
    const back = Math.max(preferred + reserve, fit.required + (strategy === 'follow' ? .12 : football ? 2.2 : 1.05));
    const weight = strategy === 'follow' ? 0 : .41;
    const trackingActive = tuned ? predicted[0] : active;
    const trackingBall = tuned ? predicted[1] : ball;
    let r = mix(dot(trackingActive, a.right), dot(trackingBall, a.right), weight);
    let u = mix(dot(trackingActive, a.up), dot(trackingBall, a.up), weight);
    if (strategy === 'attack' || tuned) {
      const attackLead = tuned ? clamp(gap / (football ? 12 : 6), 0, 1) : 0;
      const bias = Math.sign(goalX - b.x) * (football ? 3.5 : 1.55) * (1 - .8 * attackLead);
      r += bias * a.right.x * (reducedMotion ? .45 : 1);
      u += a.up.x * bias;
    }
    if (flight && strategy !== 'follow') u += (football ? .15 : .44);
    const pan = panIn(fit, back, sx, sy, r, u);
    const desired = fromAxes(pan.r, pan.u, back, a);
    if (state === null) state = tuned ? [desired, desired] : [desired, desired, desired];
    const parts = Math.max(1, Math.ceil(dt / DT)), step = dt / parts;
    const rate = reducedMotion ? 10 : tuned ? 19 : 15;
    const gain = 1 - Math.exp(-step * rate);
    for (let i = 0; i < parts; i++) {
      for (let j = 0; j < state.length; j++) {
        const delta = add(j === 0 ? desired : state[j - 1], state[j], -1);
        state[j] = add(state[j], delta, Math.min(gain, config.travel * step / Math.max(length(delta), .001)));
      }
    }
    last = { active: p.id, possession: frame.possession, shot: b.state === 'shot', phase: frame.phase };
    const position = state.at(-1);
    const distance = Math.max(1, position.y / a.back.y);
    return {
      position, target: add(position, a.back, -distance), distance,
      fov, yaw, elevation, aspect, near: .45, far: 500,
      mode: hold > 0 ? 'transition' : strategy !== 'follow' && nearGoal > .5 ? 'finish' : 'live',
      safetyFit: false, cut: false, switched: Boolean(switched), gap,
    };
  }

  return { update, setAspect, reset() { state = last = yaw = null; hold = stopped = 0; } };
}
