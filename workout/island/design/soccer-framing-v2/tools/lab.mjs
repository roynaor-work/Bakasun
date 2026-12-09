import { createSoccer } from '../../../minigames/soccer.mjs?v=island-v2-20261107-42';
import { soccerFrame } from '../../../minigames/camera-director-adapters.mjs?v=island-v2-20261107-42';
import { createFramingPresentation, soccerFramingV2Enabled, playDirection } from '../framing-v2.mjs?v=island-v2-20261107-42';

const search = new URLSearchParams(location.search);
const round = n => Math.round(n * 100) / 100;
const frames = ['opening', 'attack', 'shot', 'goal', 'defense'];

/** In-memory instrumentation used only by capture.py. No part of this module is a product hook. */
export function startLab({ T, canvas, camera, ballRoot, config, scene }) {
  const profile = search.get('labProfile') === 'wide' ? 'wide' : 'near';
  const legacy = search.get('labProfile') === 'previous';
  const presentation = !legacy && soccerFramingV2Enabled() ? createFramingPresentation({
    T, canvas, ballRoot, config, scene, profile, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }) : null;
  const pitch = config.pitch, radius = config.physics.ballRadius;
  const height = config.view.animation.characterHeight;
  const hx = pitch.length / 2, hz = pitch.width / 2;
  const vector = new T.Vector3(), axis = new T.Vector3();
  let previous, fixture, fixtureName, shot;
  const priorReady = legacy ? import('./previous-proposal.mjs').then(({ createSoccerFraming }) => {
    previous = createSoccerFraming({ pitch: { ...pitch, ballRadius: radius } });
  }) : Promise.resolve();
  function model(seed) {
    return createSoccer({ config, seed, stage: 1, league: true, team: config.team, difficulty: 'normal' });
  }

  function stage(name, mirrored = false) {
    if (!frames.includes(name)) throw new RangeError('Unknown soccer fixture');
    const game = model(4242), s = game.getState(), d = mirrored ? -1 : 1;
    const p = s.players[s.controlled], rival = s.players.find(q => q.team === 1 && q.role === 'striker');
    s.attackDir = d;
    if (mirrored) for (const q of s.players) { q.x *= d; q.z *= d; q.fx *= d; q.fz *= d; }
    const end = hx * d;
    const keeper = s.players.find(q => q.team === 1 && q.role === 'keeper');
    const ownKeeper = s.players.find(q => q.team === 0 && q.role === 'keeper');
    function place(q, x, z, face) {
      Object.assign(q, { x: x * d, z: z * d, fx: face * d, fz: 0, vx: 0, vz: 0 });
    }
    function ball(x, y, z, vx, owner, last) {
      Object.assign(s.ball, { x: x * d, y, z: z * d, vx: vx * d, vy: 0, vz: 0, owner,
        lastPlayer: last.id, lastTeam: last.team, grace: .32, flight: null, thrower: null });
    }
    if (name !== 'opening') {
      s.elapsed = 12;
      const base = name === 'attack' ? hx - 18 : hx - 10;
      const support = s.players.filter(q => q.role !== 'keeper' && q !== p && q !== rival);
      support.slice(0, 8).forEach((q, i) => place(q, base - 3 - (i % 3) * 3.3, (i < 4 ? -1 : 1) * (5 + (i % 4) * 3), q.team === 0 ? 1 : -1));
      place(p, base, 3.5, 1);
      place(rival, base + 3.7, -1.4, -1);
      place(keeper, hx - .85, -.7, -1);
      ball(base + .75, radius, 3.5, 1.5, p.id, p);
    }
    if (name === 'shot' || name === 'goal') {
      place(p, hx - 10, 2.8, 1);
      p.kickTime = .17;
      if (name === 'shot') {
        ball(hx - 7.7, .68, 2.05, 21, null, p);
        s.ball.vy = 1.6;
        s.ball.vz = -4.2 * d;
      } else {
        // Feed a ball approaching the line into the real goal/collision logic.
        place(keeper, hx - 2.6, -.95, -1);
        ball(hx - .42, .65, .96, 24, null, p);
        for (let frame = 0; frame < 10 && s.phase !== 'goal'; frame++) game.update(1 / 60, {});
        if (s.phase !== 'goal' || s.score[0] !== 1) throw new Error('Goal fixture failed to cross the real line');
      }
    }
    if (name === 'defense') {
      const front = -hx + 14;
      place(p, front - 3.1, 5.1, 1);
      place(rival, front, 3.6, -1);
      place(ownKeeper, -hx + 1.1, 0, 1);
      ball(front - .65, radius, 3.6, -3.8, rival.id, rival);
      s.mode = 'defense';
    }
    fixture = game.snapshot();
    const events = game.drainEvents();
    fixtureName = name;
    shot = null;
    if (name === 'goal' && fixture.ball.x * d < end * d) throw new Error('Goal position was not beyond the line');
    presentation?.reset();
    previous?.reset?.();
    return { state: fixture, events };
  }

  function apply(s, dt) {
    if (presentation) return presentation.apply(camera, s, dt);
    if (!previous) return null;
    previous.setAspect(camera.aspect);
    const f = soccerFrame(s, { pitch });
    const pose = previous.update({ ...f, restart: s.restart, phaseTime: s.phaseTime,
      possession: s.players[s.ball.owner]?.team ?? s.ball.lastTeam }, dt);
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return pose.target;
  }

  function collect(s, viewport) {
    const { width, height: h, x, y } = viewport;
    const ball = ballRoot.position, target = playDirection(s, pitch);
    const canvasBox = canvas.getBoundingClientRect();
    function panel(px, py, pz) {
      const v = vector.set(px, py, pz).project(camera);
      return { x: x + (v.x + 1) * width / 2, y: y + (1 - v.y) * h / 2, front: Math.abs(v.z) < 1 };
    }
    function within(p, r = 0) {
      return p.front && p.x >= x + r && p.x <= x + width - r && p.y >= y + r && p.y <= y + h - r;
    }
    function person(p) {
      if (!p) return { height: null, visible: false };
      const feet = panel(p.x, 0, p.z), head = panel(p.x, height, p.z);
      return { height: round(Math.hypot(head.x - feet.x, head.y - feet.y)), visible: within(feet) && within(head) };
    }
    const center = panel(ball.x, ball.y, ball.z);
    axis.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(radius * ballRoot.scale.x);
    const a = panel(ball.x + axis.x, ball.y + axis.y, ball.z + axis.z);
    const b = panel(ball.x - axis.x, ball.y - axis.y, ball.z - axis.z);
    const diameter = Math.hypot(a.x - b.x, a.y - b.y);
    const corners = [0, pitch.goalHeight].flatMap(py =>
      [-pitch.goalWidth / 2, pitch.goalWidth / 2].map(pz => panel(target.x, py, pz)));
    let grass = 0;
    for (let i = 0; i < 100; i++) for (let j = 0; j < 64; j++) {
      if (within(panel((i + .5) / 100 * pitch.length - hx, 0, (j + .5) / 64 * pitch.width - hz))) grass++;
    }
    const active = person(s.players[s.controlled]), keeper = person(target.keeper);
    shot = {
      frame: fixtureName, phase: s.phase, team: target.team, attackDir: s.attackDir,
      ballPx: round(diameter), ballVisible: within(center, diameter / 2),
      ballX: round(center.x + canvasBox.left), ballY: round(center.y + canvasBox.top),
      activePx: active.height, activeVisible: active.visible, keeperPx: keeper.height, keeperVisible: keeper.visible,
      goalCorners: corners.filter(p => within(p)).length, goalOpeningPx: round(Math.hypot(corners[0].x - corners[1].x, corners[0].y - corners[1].y)),
      grassPct: round(grass / 64), ballScale: round(ballRoot.scale.x), pitch: [pitch.length, pitch.width],
      viewport: [x, y, width, h], camera: camera.position.toArray().map(round),
    };
  }

  const api = {
    priorReady, stage, apply, get fixture() { return fixture; }, get shot() { return shot; },
    get active() { return Boolean(previous || presentation); },
    draw(s, viewport, options) { presentation?.draw(camera, s, viewport, options); },
    collect, async trace(count = 50) {
      const rows = [];
      for (let index = 0; index < count; index++) {
        const seed = 4242 + 7919 * index, game = model(seed);
        const trace = [];
        for (let step = 0; step < 180; step++) {
          game.update(1 / 60, { moveX: Math.cos(step / 41), moveZ: Math.sin(step / 41),
            kickHeld: step % 60 < 12, passPressed: step % 120 === 40 });
          trace.push([game.snapshot(), game.drainEvents()]);
        }
        const bytes = new TextEncoder().encode(JSON.stringify(trace));
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        rows.push({ seed, sha256: Array.from(digest, n => n.toString(16).padStart(2, '0')).join('') });
      }
      return rows;
    },
    dispose() { presentation?.dispose(); },
  };
  globalThis.__frameLab = api;
  return api;
}
