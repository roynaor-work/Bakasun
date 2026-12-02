import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSoccerFraming, soccerPhase } from '../camera-director-soccer-framing-v2.mjs';
import { openSources } from './sources.mjs';

const dt = 1 / 60;
const aspect = 844 / 390;
const pitch = Object.freeze({ length: 105, width: 68 });
const active = Object.freeze({ id: 0, x: 15, z: 10, vx: 4, vz: 1, team: 0 });
const teammate = Object.freeze({ id: 1, x: 37, z: -22, vx: 0, vz: 0, team: 0 });
const ball = Object.freeze({ x: 19, y: .12, z: 12, owner: null, vx: 16, vz: -5, vy: 0 });
const frame = Object.freeze({
  sport: 'soccer', attack: 1, active, players: Object.freeze([active, teammate]), ball,
  phase: 'playing', possession: 0, goal: Object.freeze({ x: 52.5, z: 0 }),
});
const difference = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test('restart sites use both engine phases and keep the controlled player', () => {
  const cameras = [];
  for (const type of ['corner', 'freeKick', 'penalty']) {
    const restartFrame = { ...frame, phase: 'restart', restart: { type, player: teammate.id, team: 0 } };
    assert.equal(soccerPhase(restartFrame), type);
    assert.equal(soccerPhase({ ...restartFrame, phase: 'restartReady' }), type);
    const camera = createSoccerFraming({ aspect, pitch }).update(restartFrame);
    assert.equal(camera.mode, type);
    cameras.push(camera.elevation);
  }
  assert.equal(new Set(cameras).size, 3);
  assert.equal(soccerPhase({ ...frame, phase: 'restart', restart: null }), 'otherRestart');
});

test('camera position, rotation and lens stay bounded over a distant switch and half turn', () => {
  const camera = createSoccerFraming({ aspect, pitch });
  let before = camera.update(frame, dt);
  const reset = { ...frame, phase: 'halftime', phaseTime: 3, active: teammate,
    ball: { ...ball, x: -52, z: -32 }, restart: { type: 'corner' } };
  for (let i = 0; i < 180; i++) {
    const pose = camera.update(reset, dt);
    assert.ok(difference(before.position, pose.position) <= 53 * dt + 1e-9);
    assert.ok(Math.abs(before.yaw - pose.yaw) <= 1.25 * dt + 1e-9);
    assert.ok(Math.abs(before.fov - pose.fov) <= 39 * dt + 1e-9);
    assert.ok(pose.fov >= 40 && pose.fov <= 52);
    assert.equal(pose.cut, false);
    before = pose;
  }
  assert.ok(Math.abs(Math.cos(before.yaw) - 1) < 1e-9);
  const secondHalf = { ...frame, attack: -1, goal: { x: -52.5, z: 0 } };
  assert.equal(camera.update(secondHalf, 0).yaw, before.yaw);
});

test('pause, resize and reset preserve the director API', () => {
  const camera = createSoccerFraming({ aspect, pitch, reducedMotion: true });
  const first = camera.update(frame);
  assert.deepEqual(camera.update({ ...frame, active: teammate }, 0).position, first.position);
  camera.setAspect(390 / 844);
  assert.equal(camera.update(frame).aspect, 390 / 844);
  assert.throws(() => camera.setAspect(0), RangeError);
  assert.throws(() => camera.update(frame, Infinity), RangeError);
  camera.setAspect(aspect);
  camera.reset();
  assert.deepEqual(camera.update(frame), first);
});

test('verified patch selects soccer v2 only with its URL flag and restores exact v1 poses', async () => {
  const c = await openSources(true);
  try {
    assert.equal(c.wire.soccerFramingV2Enabled('?soccerFraming=2'), false);
    assert.equal(c.wire.soccerFramingV2Enabled('?cameraDirector=1&soccerFraming=1'), false);
    assert.equal(c.wire.soccerFramingV2Enabled('?cameraDirector=1&soccerFraming=2'), true);
    const args = { sport: 'soccer', aspect, pitch };
    const before = c.oldWire.createDirectorCamera({ ...args, tune: true });
    const rollback = c.wire.createDirectorCamera({ ...args, tune: true, soccerV2: false });
    const after = c.wire.createDirectorCamera({ ...args, tune: true, soccerV2: true });
    const formerNear = c.oldWire.createDirectorCamera({ ...args, tune: false });
    const currentNear = c.wire.createDirectorCamera({ ...args, tune: false, soccerV2: false });
    const s = { ...frame, attackDir: 1, controlled: 0, ball: { ...ball, lastTeam: 0 } };
    const mock = { position: { set() {} }, lookAt() {}, updateProjectionMatrix() {}, updateMatrixWorld() {} };
    for (let i = 0; i < 40; i++) {
      s.controlled = Number(i >= 20);
      assert.deepEqual(rollback.apply(mock, s, dt), before.apply(mock, s, dt));
      assert.deepEqual(currentNear.apply(mock, s, dt), formerNear.apply(mock, s, dt));
    }
    assert.notDeepEqual(after.apply(mock, s, dt), before.pose);
    assert.equal(after.metrics().fit, 'soccer-v2');
    const defaultPitch = c.wire.createDirectorCamera({ sport: 'soccer', soccerV2: true });
    assert.ok(Number.isFinite(defaultPitch.apply(mock, s, dt).position.y));
  } finally {
    await c.dispose();
  }
});
