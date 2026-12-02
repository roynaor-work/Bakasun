/** Soccer camera only. Simulation inputs are read-only. World units are metres, Y up. */
const radians = Math.PI / 180;
const substep = 1 / 120;
const playerHeight = 2.5;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const mix = (a, b, amount) => a + (b - a) * amount;
const smooth = value => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

const live = { tilt: 23, size: 55, density: 9, ballWeight: .53, goalWeight: 0 };
const setPieces = {
  corner:   { tilt: 21, size: 53, density: 4, ballWeight: .69, goalWeight: .20 },
  freeKick: { tilt: 22, size: 59, density: 4, ballWeight: .61, goalWeight: .19 },
  penalty:  { tilt: 19, size: 66, density: 2, ballWeight: .76, goalWeight: .45 },
};

function basis(yaw, elevation) {
  const x = Math.sin(yaw), z = Math.cos(yaw);
  const sin = Math.sin(elevation), cos = Math.cos(elevation);
  return {
    right: { x: -z, y: 0, z: -x },
    up: { x: -x * sin, y: cos, z: z * sin },
    back: { x: x * cos, y: sin, z: -z * cos },
  };
}

function playerBox(player) {
  return { x: player.x, y: (player.y || 0) + playerHeight / 2, z: player.z, w: .55, h: playerHeight / 2 };
}

function fitBounds(subjects, { right, up, back }, sx, sy) {
  const normals = [
    { x: right.x + sx * back.x, y: right.y + sx * back.y, z: right.z + sx * back.z },
    { x: -right.x + sx * back.x, y: -right.y + sx * back.y, z: -right.z + sx * back.z },
    { x: up.x + sy * back.x, y: up.y + sy * back.y, z: up.z + sy * back.z },
    { x: -up.x + sy * back.x, y: -up.y + sy * back.y, z: -up.z + sy * back.z },
    back,
  ];
  const [left, rightEdge, bottom, top, front] = normals.map(normal => {
    const wide = Math.abs(normal.x) + Math.abs(normal.z), tall = Math.abs(normal.y);
    let limit = -Infinity;
    for (const p of subjects) limit = Math.max(limit, dot(p, normal) + p.w * wide + p.h * tall);
    return limit;
  });
  const required = Math.max((left + rightEdge) / (2 * sx), (bottom + top) / (2 * sy), front + 1);
  return { left, right: rightEdge, bottom, top, required };
}

function forecast(point, velocity, lead, airborne = false) {
  const x = point.x + clamp((velocity.vx || 0) * lead, -10, 10);
  const z = point.z + clamp((velocity.vz || 0) * lead, -10, 10);
  const y = airborne ? Math.max(point.h, point.y + (velocity.vy || 0) * lead - 4.9 * lead ** 2) : point.y;
  return { ...point, x, y, z };
}

function requiredLens(subjects, position, { right, up, back }, aspect) {
  let tan = 0;
  for (const p of subjects) {
    for (const dx of [-p.w, p.w]) for (const dy of [-p.h, p.h]) for (const dz of [-p.w, p.w]) {
      const offset = { x: p.x + dx - position.x, y: p.y + dy - position.y, z: p.z + dz - position.z };
      const depth = -dot(offset, back);
      if (depth <= .45) return 52;
      tan = Math.max(tan, Math.abs(dot(offset, right)) / (depth * aspect), Math.abs(dot(offset, up)) / depth);
    }
  }
  return clamp(2 * Math.atan(tan / .94) / radians, 40, 52);
}

export function soccerPhase(frame) {
  if (frame.phase === 'restart' || frame.phase === 'restartReady') return frame.restart?.type || 'otherRestart';
  return frame.phase;
}

/**
 * Read-only director frame, as returned by soccerFrame. Optional restart and
 * phaseTime are from the render snapshot. Pass a caller-owned pitch in metres.
 * Options under experiments support one-factor comparisons in the offline tool.
 */
export function createSoccerFraming({
  aspect = 844 / 390, reducedMotion = false, pitch = { length: 105, width: 68 },
  experiments: { density = true, low = true, attackBias = true, restarts = true } = {},
} = {}) {
  let yaw, elevation, position, guide, lastPhase, phaseAge, crowd, lens = 40;
  const fov = 40, tan = Math.tan(fov * radians / 2);
  const ballRadius = pitch.ballRadius || .12;
  function setAspect(value) {
    if (!Number.isFinite(value) || value <= 0) throw new RangeError('Expected a positive aspect');
    aspect = value;
  }
  setAspect(aspect);

  function update(frame, dt = 1 / 60) {
    if (!Number.isFinite(dt) || dt < 0 || dt > 1) throw new RangeError('Invalid camera step');
    const phase = soccerPhase(frame), profile = restarts && Object.hasOwn(setPieces, phase) ? setPieces[phase] : live;
    const isSetPiece = profile !== live;
    const staging = frame.phase === 'goal' || frame.phase === 'halftime';
    const direction = frame.phase === 'halftime' ? -frame.attack : frame.attack;
    const wantedYaw = direction > 0 ? Math.PI : 0;
    if (yaw === undefined) yaw = wantedYaw;
    const turn = Math.atan2(Math.sin(wantedYaw - yaw), Math.cos(wantedYaw - yaw));
    yaw += clamp(turn, -1.25 * dt, 1.25 * dt);
    const wantedTilt = (low ? profile.tilt : 29.22) + (aspect < 1 ? 12 : 0);
    elevation = elevation === undefined ? wantedTilt * radians
      : mix(elevation, wantedTilt * radians, 1 - Math.exp(-dt * 4));
    const axes = basis(yaw, elevation);
    const sx = tan * aspect * .81, sy = tan * .78;
    phaseAge = frame.phase === lastPhase ? phaseAge + dt : 0;
    lastPhase = frame.phase;

    const p = frame.active, b = frame.ball;
    const active = playerBox(p);
    const ball = { x: b.x, y: b.y, z: b.z, w: ballRadius, h: ballRadius };
    const inFlight = b.owner == null && (b.y > .45 || (b.vy || 0) > 1);
    const lead = reducedMotion ? .22 : .38;
    const nextActive = forecast(active, p, lead);
    const nextBall = forecast(ball, b, lead, inFlight);
    const subjects = [active, ball, nextActive, nextBall];
    let nearby = 0, nearest = null, nearestDistance = Infinity, directional = null, directionalScore = Infinity;
    const playGap = Math.hypot(p.x - b.x, p.z - b.z);
    for (const player of frame.players) {
      if (player.id === p.id) continue;
      const gap = Math.hypot(player.x - b.x, player.z - b.z);
      nearby += 1 - smooth((gap - 4) / 11);
      if (player.team !== p.team || player.role === 'keeper') continue;
      const dx = player.x - p.x, dz = player.z - p.z, distance = Math.hypot(dx, dz);
      const alignment = playGap && distance ? (dx * (b.x - p.x) + dz * (b.z - p.z)) / (playGap * distance) : 0;
      const score = distance * (1 + (1 - alignment) * 3);
      if (distance > .5 && alignment > .34 && score < directionalScore) {
        directional = player;
        directionalScore = score;
      }
      const projectedGap = Math.min(gap, Math.hypot(player.x - nextBall.x, player.z - nextBall.z));
      if (projectedGap < nearestDistance) {
        nearest = player;
        nearestDistance = projectedGap;
      }
    }
    const anticipated = frame.passTarget ?? frame.switchCandidate;
    const candidate = anticipated != null && frame.players.find(player => player.id === anticipated);
    if (candidate && candidate.id !== p.id) subjects.push(playerBox(candidate));
    if (nearest && b.owner !== p.id) {
      subjects.push(playerBox(nearest));
      if (directional && directional !== nearest) subjects.push(playerBox(directional));
    }
    crowd = crowd === undefined ? nearby : mix(crowd, nearby, 1 - Math.exp(-dt * 5));

    const goalX = frame.goal.x * ((frame.restart?.team ?? frame.possession) === 1 ? -1 : 1);
    const towardGoal = Math.sign(goalX - b.x);
    const room = isSetPiece && phase === 'corner' ? 8 : 18;
    const goalWeight = profile.goalWeight * (1 - smooth((Math.abs(goalX - b.x) - room) / 18));
    if (isSetPiece) {
      // Keep the reception channel, near wall or the goal mouth in the composition.
      if (phase === 'corner') {
        const end = Math.sign(b.x) || Math.sign(goalX);
        const laneX = end * (pitch.length / 2 - (pitch.penaltyDepth ?? 16.5) * .45);
        const laneZ = Math.sign(b.z) * ((pitch.goalAreaWidth ?? 18.32) / 2 - .9);
        subjects.push({ x: laneX, y: 1, z: laneZ, w: 1.5, h: 1 });
      } else {
        const reach = phase === 'freeKick' ? goalWeight : 1;
        subjects.push({ x: mix(b.x, goalX, reach), y: 1, z: mix(b.z, 0, reach), w: phase === 'penalty' ? 3.9 : 1.7, h: 1 });
      }
    }
    if (staging) {
      const remaining = frame.phaseTime ?? ((frame.phase === 'goal' ? 2.2 : 3) - phaseAge);
      const progress = smooth((.90 - remaining) / .70);
      if (progress > 0) subjects.push({ x: b.x * (1 - progress), y: 1, z: b.z * (1 - progress), w: 3, h: 1 });
    }
    const end = Math.sign(b.x), endline = pitch.length / 2;
    const speedToLine = end * (b.vx || 0), travelToLine = endline - Math.abs(b.x);
    if (frame.phase === 'playing' && speedToLine > 3 && travelToLine < speedToLine * .65) {
      const crossingZ = b.z + (b.vz || 0) * Math.max(0, travelToLine) / speedToLine;
      const defence = end === frame.attack ? 1 : 0;
      const likelyCorner = frame.possession === defence;
      const nearPost = (pitch.goalWidth ?? 7.32) / 2;
      const outsideGoal = smooth((Math.abs(crossingZ) - nearPost + .5) / 2);
      const weight = smooth((.65 - travelToLine / speedToLine) / .4) * outsideGoal;
      const placementZ = likelyCorner ? pitch.width / 2 - .55 : (pitch.goalAreaWidth ?? 18.32) / 2 - .9;
      const placementX = endline - (likelyCorner ? .55 : (pitch.goalAreaDepth ?? 5.5) - .45);
      if (weight > 0) subjects.push({
        x: mix(nextBall.x, end * placementX, weight), y: ballRadius,
        z: mix(nextBall.z, (Math.sign(crossingZ) || 1) * placementZ, weight), w: .55, h: ballRadius,
      });
    }

    const densityMix = density ? smooth((crowd - 2) / 6) : 0;
    // 390 is the reference height. The lens scales with the actual viewport.
    const preferred = dot(active, axes.back) + playerHeight * Math.cos(elevation) * 390 /
      (2 * tan * (profile.size - profile.density * densityMix));
    const fit = fitBounds(subjects, axes, sx, sy);
    const depth = Math.max(preferred, fit.required + 3.6);
    const advance = attackBias ? (reducedMotion ? 1.2 : 2.8) * (1 - .8 * smooth(playGap / 20)) : 0;
    const focus = {
      x: mix(mix(nextActive.x, nextBall.x, profile.ballWeight), goalX, goalWeight) + towardGoal * advance,
      y: mix(nextActive.y, nextBall.y, profile.ballWeight),
      z: mix(nextActive.z, nextBall.z, profile.ballWeight) * (1 - goalWeight),
    };
    const r = clamp(dot(focus, axes.right), fit.left - sx * depth, sx * depth - fit.right);
    const u = clamp(dot(focus, axes.up) - .35, fit.bottom - sy * depth, sy * depth - fit.top);
    const world = axis => axes.right[axis] * r + axes.up[axis] * u + axes.back[axis] * depth;
    const desired = { x: world('x'), y: world('y'), z: world('z') };
    if (!position) {
      position = { ...desired };
      guide = { ...desired };
    }
    const parts = Math.max(1, Math.ceil(dt / substep));
    const step = dt / parts, gain = 1 - Math.exp(-step * (reducedMotion ? 14 : 18));
    function follow(from, to) {
      const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z;
      const amount = Math.min(gain, 53 * step / Math.max(.001, Math.hypot(x, y, z)));
      from.x += x * amount;
      from.y += y * amount;
      from.z += z * amount;
    }
    for (let i = 0; i < parts; i++) {
      follow(guide, desired);
      follow(position, guide);
    }
    // Use the lens for a short tracking error, with asymmetric slew limits.
    // A sudden switch can still be off-screen until the camera catches up.
    const wantedLens = requiredLens([active, ball], position, axes, aspect);
    const lensDelta = (wantedLens - lens) * (1 - Math.exp(-(wantedLens > lens ? 17 : 5) * dt));
    lens += clamp(lensDelta, -16 * dt, 39 * dt);
    const distance = Math.max(1, position.y / axes.back.y);
    const target = {
      x: position.x - distance * axes.back.x,
      y: position.y - distance * axes.back.y,
      z: position.z - distance * axes.back.z,
    };
    return { position: { ...position }, target, distance, fov: lens, yaw, elevation, aspect, near: .45, far: 500,
      mode: phase, cut: false, safetyFit: false };
  }

  return {
    update, setAspect,
    reset() { yaw = elevation = position = guide = lastPhase = phaseAge = crowd = undefined; lens = fov; },
  };
}
