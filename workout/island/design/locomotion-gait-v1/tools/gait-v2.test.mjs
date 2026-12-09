import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as T from '../../../vendor/three.module.js?v=island-v2-20261107-36';
import { createDistanceClock, createGaitLayer, createSoccerGaitClock, gaitEnabled, gaitFoot, hoopsPlanPlayer, stepLength } from './gait-v2.mjs?v=island-v2-20261107-42';
import { instrument, propose, patchedFiles } from './patch.mjs';

test('same travelled distance gives the same phase for both sampling frequencies', () => {
  const run = fps => {
    const clock = createDistanceClock();
    for (let i = 0; i <= fps; i++) clock.update({ x: 3 * i / fps, z: 0, vx: 3, vz: 0 }, 1 / fps, true);
    const phase = clock.phase;
    clock.update({ x: 3, z: 0, vx: 3, vz: 0 }, 1, true);
    clock.update({ x: 30, z: 0, vx: 3, vz: 0 }, 1 / fps, true);
    assert.equal(clock.phase, phase);
    assert.ok(Math.abs(phase - (3 / (2 * stepLength(3))) % 1) < 1e-12);
    return phase;
  };
  assert.ok(Math.abs(run(30) - run(60)) < 1e-12);
});

test('stance and swing meet continuously at toe-off and at landing', () => {
  for (const phase of [.36, 1]) {
    const sample = n => gaitFoot((n + 1) % 1, 1.5, .2);
    const a = sample(phase - 1e-6), b = sample(phase + 1e-6);
    assert.ok(Math.abs(a.along - b.along) < .00001);
    assert.ok(Math.abs(a.lift - b.lift) < .00001);
  }
});

test('the soccer clock advances the authored clip by distance and restores its rate on exit', () => {
  const mixer = new T.AnimationMixer(new T.Object3D());
  const a = mixer.clipAction(new T.AnimationClip('jog', 1, []));
  a.play().setEffectiveTimeScale(1.25);
  a.time = .4;
  const clock = createSoccerGaitClock();
  const update = (x, live) => clock.update({ jog: a }, 'jog', ['jog'], { x, z: 0, vx: 3, vz: 0 }, 1 / 60, live);
  update(0, true);
  assert.ok(Math.abs(a.time - .4) < 1e-12);
  assert.equal(a.getEffectiveTimeScale(), 0);
  clock.restore();
  update(.05, true);
  assert.ok(Math.abs(a.time - (.4 + .05 / (2 * stepLength(3)))) < 1e-12);
  clock.restore();
  update(.1, false);
  assert.equal(a.getEffectiveTimeScale(), 1.25);
});

test('gait is an explicit opt-in and short grounded stuns are presentation-only', () => {
  assert.equal(gaitEnabled(''), false);
  assert.equal(gaitEnabled('?gaitV2=0'), false);
  assert.equal(gaitEnabled('?gaitV2=1'), true);
  const p = { x: 0, y: 0, stumble: true, air: false, act: null };
  assert.equal(hoopsPlanPlayer(p, false), p);
  assert.deepEqual(hoopsPlanPlayer(p, true), { ...p, stumble: false });
  assert.equal(p.stumble, true);
  const airborne = { ...p, air: true };
  assert.equal(hoopsPlanPlayer(airborne, true), airborne);
});

function rig() {
  const root = new T.Group();
  const bone = (parent, name, x, y, z) => {
    const b = new T.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };
  const hips = bone(root, 'Hips', 0, .93, 0);
  bone(hips, 'Head', 0, .66, 0);
  for (const [side, x] of [['Left', -.1], ['Right', .1]]) {
    const upper = bone(hips, side + 'UpLeg', x, 0, 0);
    const lower = bone(upper, side + 'Leg', 0, -.43, 0);
    const foot = bone(lower, side + 'Foot', 0, -.42, 0);
    bone(foot, side + 'Toe', 0, -.045, .16);
  }
  return root;
}

test('rotations preserve both limb lengths and anatomical knee flexion', () => {
  const root = rig(), gait = createGaitLayer(T, root), dt = 1 / 60;
  for (let i = 0; i < 120; i++) {
    const z = i * 7 * dt;
    root.position.z = z;
    assert.equal(gait.apply({ x: 0, z, vx: 0, vz: 7 }, dt, { live: true, locomotion: true }), true);
    for (const leg of gait.probe.sample().legs) {
      for (const key of ['thigh', 'shank', 'foot']) assert.ok(Math.abs(leg[key] - 1) < 1e-8);
      assert.ok(leg.knee >= 5.999 && leg.knee <= 125.001, leg.knee);
    }
  }
});

test('response patch anchors match the pinned product files', async () => {
  for (const name of patchedFiles) {
    const source = await readFile(new URL('../../../minigames/' + name, import.meta.url), 'utf8');
    const patched = propose(name, source);
    assert.notEqual(patched, source);
    assert.ok(instrument(name, patched));
  }
});
