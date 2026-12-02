import assert from 'node:assert/strict';
import { test } from 'node:test';
import { axes, boxes, createFraming, envelope, viewProject } from '../camera-director-framing-tune.mjs';

const dt = 1 / 60;
const dot = (v, w) => v.x * w.x + v.y * w.y + v.z * w.z;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function frame(sport, position = {}) {
  const active = Object.freeze({ id: 1, team: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, ...position });
  return Object.freeze({
    sport, attack: 1, possession: 0, dead: false, phase: sport === 'soccer' ? 'playing' : 'live',
    goal: Object.freeze({ x: sport === 'soccer' ? 52.5 : 12.75, y: 0, z: 0 }),
    ball: Object.freeze({ x: 1, y: .45, z: 1, owner: 1, state: 'held', vx: 0, vy: 0, vz: 0 }),
    active, players: Object.freeze([active]),
  });
}

test('box support exactly matches projection of all eight corners', () => {
  const f = frame('soccer');
  for (const aspect of [844 / 390, 390 / 844]) {
    const camera = createFraming({ sport: f.sport, aspect });
    const pose = camera.update(f);
    const a = axes(pose.yaw, pose.elevation), sy = Math.tan(pose.fov * Math.PI / 360), sx = sy * aspect;
    for (const offset of [-20, -3, 0, 3, 20]) {
      const position = { ...pose.position, x: pose.position.x + offset };
      for (const p of boxes(f)) {
        const e = envelope([p], a, sx, sy);
        const b = dot(position, a.back), r = dot(position, a.right), u = dot(position, a.up);
        const inside = b >= e.required && r >= e.left - sx * b && r <= sx * b - e.right &&
          u >= e.bottom - sy * b && u <= sy * b - e.top;
        let cornersInside = true;
        for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
          const corner = viewProject({ x: p.x + x*p.w, y: p.y + y*p.h, z: p.z + z*p.w }, { ...pose, position }, a);
          cornersInside &&= corner.depth > .4 && Math.abs(corner.x) <= 1 && Math.abs(corner.y) <= 1;
        }
        assert.equal(inside, cornersInside);
      }
    }
  }
});

test('control jump is read-only and produces bounded motion without safety override', () => {
  const f = frame('soccer');
  const director = createFraming({ sport: 'soccer' });
  let pose = director.update(f, dt);
  const switched = frame('soccer', { x: 45, id: 2 });
  for (let i = 0; i < 180; i++) {
    const next = director.update(switched, dt);
    assert.ok(distance(pose.position, next.position) <= 55 * dt + 1e-7);
    assert.ok(!next.safetyFit && !next.cut);
    assert.equal(next.fov, pose.fov);
    pose = next;
  }
});

test('the timed wide reserve only arms on miss or possession change', () => {
  const f = frame('hoops');
  const cam = createFraming({ sport: 'hoops' });
  const shot = { ...f, ball: { ...f.ball, owner: null, state: 'shot' } };
  const loose = { ...shot, ball: { ...shot.ball, state: 'loose' } };
  assert.notEqual(cam.update(f, dt).mode, 'transition');
  assert.notEqual(cam.update(shot, dt).mode, 'transition');
  assert.equal(cam.update(loose, dt).mode, 'transition');
  for (let i = 0; i < 60; i++) cam.update(f, dt);
  assert.notEqual(cam.update(f, dt).mode, 'transition');
  assert.equal(cam.update({ ...f, possession: 1 }, dt).mode, 'transition');
  const comparison = createFraming({ sport: 'hoops', strategy: 'tuned-no-hold' });
  comparison.update(shot, dt);
  assert.notEqual(comparison.update(loose, dt).mode, 'transition');
});

test('football keeps the wired movement sign in both halves', () => {
  const f = frame('soccer');
  const cam = createFraming({ sport: 'soccer', aspect: 390 / 844 });
  let pose = cam.update(f, dt);
  assert.ok(axes(pose.yaw, pose.elevation).right.x > .99);
  for (let i = 0; i < 180; i++) {
    const next = cam.update({ ...f, dead: true, phase: 'halftime' }, dt);
    assert.ok(Math.abs(next.yaw - pose.yaw) <= dt * 1.25 + 1e-9);
    pose = next;
  }
  const second = cam.update({ ...f, attack: -1 }, dt);
  assert.ok(axes(second.yaw, second.elevation).right.x < -.99);
});
