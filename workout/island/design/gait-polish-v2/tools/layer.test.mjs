import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createGaitV3, gaitV3Enabled, hoopsGaitV3Frame, soccerGaitV3Frame } from '../gait-v3.mjs';

const T = await import(process.env.GAIT_THREE_FILE
  ? pathToFileURL(process.env.GAIT_THREE_FILE).href : new URL('../../../vendor/three.module.js', import.meta.url));

function setup(sport = 'soccer') {
  const actor = new T.Group();
  const root = new T.Group();
  actor.add(root);
  const bone = (parent, name, x, y, z = 0) => {
    const b = new T.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };
  const hips = bone(root, 'Hips', 0, .9);
  const spine = bone(hips, 'Spine', 0, .2);
  const head = bone(spine, 'Head', 0, .35);
  const feet = [];
  const arms = [];
  for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
    const thigh = bone(hips, side + 'UpLeg', sign * .12, 0);
    const shin = bone(thigh, side + 'Leg', 0, -.41, .045);
    feet.push(bone(shin, side + 'Foot', 0, -.41, -.045));
    const upper = bone(spine, side + 'Arm', sign * .2, .18);
    arms.push(upper);
    bone(upper, side + 'ForeArm', 0, -.24);
  }
  const layer = createGaitV3(T, root, { actor, sport });
  assert.ok(layer);
  return { actor, root, hips, spine, head, feet, arms, layer };
}

const base = { dt: 1 / 60, live: true, grounded: true, motion: 'run' };
const world = bone => bone.getWorldPosition(new T.Vector3());
const pose = root => {
  const result = {};
  root.traverse(bone => {
    if (bone.isBone) result[bone.name] = [...bone.position.toArray(), ...bone.quaternion.toArray()];
  });
  return result;
};

test('both explicit query flags are required', () => {
  for (const search of ['', '?gaitV2=1', '?gaitV3=1', '?gaitV3=0&gaitV2=1', '?gaitV3=true&gaitV2=1']) {
    assert.equal(gaitV3Enabled(search), false);
  }
  assert.equal(gaitV3Enabled('?gaitV3=1&gaitV2=1'), true);
});

test('canonical roles classify movement, ball actions and grounding separately', () => {
  const active = { phase: 'playing', ball: { owner: 2 } };
  const soccerFrame = clip => soccerGaitV3Frame({ id: 2 }, active, { mode: 'run' }, clip, base.dt);
  assert.deepEqual(soccerFrame('dribble_run'), { ...base, motion: 'dribble', action: false, hands: false, floor: 0 });
  assert.equal(soccerFrame('v9_run_brake').motion, 'stop');
  assert.equal(soccerFrame('turn_left').motion, 'turn');
  assert.equal(soccerFrame('v24_chest_control').action, true);
  const shot = hoopsGaitV3Frame({ act: 'shoot', hasBall: true }, { gaitLive: true },
    { kind: 'full', clip: 'jump_shot' }, base.dt, { ownsJump: true });
  assert.equal(shot.action, true);
  assert.equal(shot.grounded, false);
  assert.equal(shot.hands, true);
});

test('restoration prevents feedback and preserves authored transforms at protected contacts', () => {
  const { actor, root, hips, spine, feet, arms, layer } = setup('hoops');
  for (let frame = 0; frame < 20; frame++) {
    layer.restore();
    actor.position.z = frame * .005;
    hips.position.y = .9 + .016 * Math.sin(frame * .6);
    spine.rotation.x = frame * .025;
    const raw = pose(root);
    layer.apply({ ...base, hands: true });
    for (const bone of [hips, spine, ...arms]) assert.deepEqual(pose(root)[bone.name], raw[bone.name]);
    layer.restore();
    assert.deepEqual(pose(root), raw);
  }
  for (const condition of [{ action: true }, { grounded: false }, { live: false }]) {
    feet[0].parent.rotation.x += .24;
    const raw = pose(root);
    const position = actor.position.clone();
    assert.equal(layer.apply({ ...base, ...condition }), false);
    assert.deepEqual(pose(root), raw);
    assert.deepEqual(actor.position, position);
  }
});

test('stance anchors reduce horizontal travel without stretching limbs, and clear on a warp', () => {
  const { actor, root, feet, layer } = setup();
  const foot = feet[0], shin = foot.parent, thigh = shin.parent;
  const lengths = [world(foot).distanceTo(world(shin)), world(shin).distanceTo(world(thigh))];
  const raw = [], corrected = [];
  for (let frame = 0; frame < 32; frame++) {
    layer.restore();
    actor.position.z = frame * .0025;
    raw.push(world(foot).z);
    layer.apply({ ...base, motion: 'idle' });
    corrected.push(world(foot).z);
    assert.ok(Math.abs(world(foot).distanceTo(world(shin)) - lengths[0]) < 1e-9);
    assert.ok(Math.abs(world(shin).distanceTo(world(thigh)) - lengths[1]) < 1e-9);
  }
  assert.ok(Math.abs(corrected[18] - corrected[10]) < .35 * (raw[18] - raw[10]));
  layer.restore();
  actor.position.z += 8;
  const teleported = pose(root);
  layer.apply({ ...base, motion: 'idle' });
  assert.deepEqual(pose(root), teleported);
});

test('upper-body damping reduces the largest angular pose step and reaches the new pose', () => {
  const { arms, layer } = setup();
  const angle = arms[0].quaternion.clone();
  let rawPeak = 0, correctedPeak = 0, prior = 0, priorRaw = 0;
  for (let i = 0; i < 36; i++) {
    layer.restore();
    arms[0].rotation.x = i < 15 ? 0 : .22;
    rawPeak = Math.max(rawPeak, Math.abs(arms[0].rotation.x - priorRaw));
    priorRaw = arms[0].rotation.x;
    layer.apply(base);
    const next = angle.angleTo(arms[0].quaternion);
    correctedPeak = Math.max(correctedPeak, Math.abs(next - prior));
    prior = next;
  }
  assert.ok(correctedPeak < .7 * rawPeak);
  assert.ok(Math.abs(prior - .22) < .001);
});

test('the authored shot stays exact while the first grounded recovery step is damped', () => {
  const { root, arms, layer } = setup('hoops');
  const arm = arms[0];
  arm.rotation.x = .22;
  const contactPose = pose(root);
  assert.equal(layer.apply({ ...base, action: true }), false);
  assert.deepEqual(pose(root), contactPose);

  const angleBefore = arm.quaternion.clone();
  arm.rotation.x = 0;
  const rawAfter = arm.quaternion.clone();
  layer.apply(base);
  assert.ok(arm.quaternion.angleTo(angleBefore) < rawAfter.angleTo(angleBefore) * .60);
  layer.restore();
  assert.deepEqual(arm.quaternion.toArray(), rawAfter.toArray());
});
