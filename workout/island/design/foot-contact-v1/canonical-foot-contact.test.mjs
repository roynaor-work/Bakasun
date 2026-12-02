import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Bone, BufferGeometry, Float32BufferAttribute, Group, Quaternion, Skeleton, SkinnedMesh,
  Uint8BufferAttribute, Uint16BufferAttribute, Vector3,
} from '../../vendor/three.module.js';
import {CANON_BONES} from '../../minigames/athletes-core.mjs';
import {createCanonicalFootContact, hoopsLoopClipSpeed} from './canonical-foot-contact.mjs';

const DT = 1 / 60;
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (value, expected, tolerance = 1e-8) => {
  assert.ok(Math.abs(value - expected) <= tolerance, `${value} should be within ${tolerance} of ${expected}`);
};

function createRig(settings = {}) {
  const parent = new Group();
  parent.position.set(-2, 1.7, 4);
  parent.rotation.y = 0.61;
  parent.scale.setScalar(1.24);
  const root = new Group();
  parent.add(root);
  const bones = {};
  for (const joint of CANON_BONES) {
    const bone = new Bone();
    bone.name = joint.name;
    bone.position.fromArray(joint.rest);
    (bones[joint.parent] ?? root).add(bone);
    bones[joint.name] = bone;
  }
  function sampleClip() {
    for (const side of ['Left', 'Right']) {
      bones[`${side}UpLeg`].rotation.set(-0.4, 0, 0);
      bones[`${side}Leg`].rotation.set(0.84, 0, 0);
      bones[`${side}Foot`].rotation.set(0.13, -0.17, 0.08);
    }
  }
  sampleClip();
  const soleOffsets = {left: [0, -0.076, 0.045], right: [0, -0.076, 0.045]};
  return {root, bones, sampleClip, adapter: createCanonicalFootContact(root, {soleOffsets, ...settings})};
}

test('canonical rotations realize solved targets under world yaw and avatar scale', () => {
  const {root, bones, sampleClip, adapter} = createRig({lockFootRotation: false});
  const localTranslations = Object.values(bones).map(bone => bone.position.toArray());
  const groundY = adapter.sample().left.sole[1];
  for (let i = 0; i < 16; i += 1) {
    sampleClip();
    adapter.update({dt: DT, groundY});
  }
  const anchor = adapter.sample().left.sole;

  for (let i = 1; i <= 6; i += 1) {
    sampleClip();
    root.position.set(i * 0.016, 0, i * 0.008);
    const source = adapter.sample().left;
    const ankleWorld = bones.LeftFoot.getWorldQuaternion(new Quaternion());
    const result = adapter.update({dt: DT, groundY}).legs.left;
    const actual = adapter.sample().left;

    assert.equal(result.phase, 'planted');
    near(distance(actual.knee, result.knee), 0);
    near(distance(actual.ankle, result.ankle), 0);
    near(distance(actual.sole, anchor), 0);
    near(actual.upperLength, source.upperLength);
    near(actual.lowerLength, source.lowerLength);
    near(bones.LeftFoot.getWorldQuaternion(new Quaternion()).angleTo(ankleWorld), 0, 1e-6);
  }
  assert.deepEqual(Object.values(bones).map(bone => bone.position.toArray()), localTranslations);
});

test('plant holds the shoe orientation about the calibrated sole and releases it with IK weight', () => {
  const {root, bones, sampleClip, adapter} = createRig();
  const initial = adapter.sample().left.sole;
  const groundY = initial[1];
  const plantedRotation = bones.LeftFoot.getWorldQuaternion(new Quaternion());
  for (let i = 0; i < 16; i++) {
    sampleClip();
    adapter.update({dt: DT, groundY});
  }

  sampleClip();
  bones.LeftFoot.rotateX(0.2);
  const planted = adapter.update({dt: DT, groundY}).legs.left;
  assert.equal(planted.phase, 'planted');
  near(bones.LeftFoot.getWorldQuaternion(new Quaternion()).angleTo(plantedRotation), 0, 1e-6);
  near(distance(adapter.sample().left.sole, initial), 0, 1e-6);

  root.position.y += 0.2;
  const weights = [];
  for (let i = 0; i < 10; i++) {
    sampleClip();
    bones.LeftFoot.rotateX(0.35);
    const authored = bones.LeftFoot.getWorldQuaternion(new Quaternion());
    const released = adapter.update({dt: DT, groundY}).legs.left;
    weights.push(released.weight);
    const expected = authored.slerp(plantedRotation, released.weight);
    near(bones.LeftFoot.getWorldQuaternion(new Quaternion()).angleTo(expected), 0, 1e-6);
    near(distance(adapter.sample().left.sole, released.sole), 0, 1e-6);
  }
  assert.ok(weights.some(weight => weight > 0 && weight < 1));
  assert.ok(weights.every((weight, i) => i === 0 || weight <= weights[i - 1]));
  assert.equal(weights.at(-1), 0);
});

test('the joint motion limit carries a correction toward authored pose across release', () => {
  const maxJointRadiansPerSecond = 1.5;
  const {root, bones, sampleClip, adapter} = createRig({maxJointRadiansPerSecond, releaseTime: 0});
  const groundY = adapter.sample().left.sole[1];
  const chain = [bones.LeftUpLeg, bones.LeftLeg, bones.LeftFoot];
  for (let i = 0; i < 10; i++) {
    sampleClip();
    adapter.update({dt: DT, groundY});
  }

  root.position.x += 0.16;
  let previous = chain.map(bone => bone.quaternion.clone());
  for (let i = 0; i < 3; i++) {
    sampleClip();
    assert.ok(adapter.update({dt: DT, groundY}).legs.left.limited);
    assert.ok(chain.every((bone, index) => bone.quaternion.angleTo(previous[index]) < maxJointRadiansPerSecond * DT + 1e-6));
    previous = chain.map(bone => bone.quaternion.clone());
  }

  root.position.y += 0.2;
  sampleClip();
  const release = adapter.update({dt: DT, groundY}).legs.left;
  assert.equal(release.weight, 0);
  assert.ok(release.limited);
  assert.ok(chain.every((bone, index) => bone.quaternion.angleTo(previous[index]) < maxJointRadiansPerSecond * DT + 1e-6));

  sampleClip();
  const authored = chain.map(bone => bone.quaternion.clone());
  assert.equal(adapter.update({dt: DT, groundY, active: false}).legs.left.limited, false);
  assert.ok(chain.every((bone, index) => bone.quaternion.equals(authored[index])));
});

test('switching a clip reference speed continues from the prior effective speed', () => {
  const {adapter} = createRig();
  const initial = adapter.playbackRate({dt: DT, bodySpeed: 2.4, clipSpeed: 2, previousRate: 1});
  const priorEffectiveSpeed = initial * 2;
  const switched = adapter.playbackRate({dt: DT, bodySpeed: 2.4, clipSpeed: 3, previousRate: 1.4});
  const expected = priorEffectiveSpeed + (2.4 - priorEffectiveSpeed) * (1 - Math.exp(-DT / 0.10));
  near(switched * 3, expected);
  adapter.reset();
  near(adapter.playbackRate({dt: 0, bodySpeed: 2.4, clipSpeed: 3, previousRate: 1.4}), 1.4);
});

test('sole calibration prefers marked underside vertices and follows the skinned ankle', () => {
  const {root, bones} = createRig();
  const leftFoot = bones.LeftFoot;
  const rightFoot = bones.RightFoot;
  const left = root.worldToLocal(leftFoot.getWorldPosition(new Vector3()));
  const right = root.worldToLocal(rightFoot.getWorldPosition(new Vector3()));
  const vertices = [
    left.clone().add(new Vector3(-0.04, -0.073, 0.03)),
    left.clone().add(new Vector3(0.04, -0.069, 0.05)),
    left.clone().add(new Vector3(0, -0.048, 0.06)),
    left.clone().add(new Vector3(0, -0.085, 0.23)),
    right.clone().add(new Vector3(0.01, -0.08, 0.04)),
  ];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices.flatMap(vertex => vertex.toArray()), 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(vertices.flatMap((_, index) => [Number(index === 4), 0, 0, 0]), 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(vertices.flatMap(() => [1, 0, 0, 0]), 4));
  geometry.setAttribute('_region', new Uint8BufferAttribute([5, 5, 5, 4, 4], 1));
  const mesh = new SkinnedMesh(geometry);
  root.add(mesh);
  root.updateWorldMatrix(true, true);
  mesh.bind(new Skeleton([leftFoot, rightFoot]));

  const adapter = createCanonicalFootContact(root);
  const expectedLeft = root.localToWorld(vertices[0].clone().lerp(vertices[1], 0.5));
  const expectedRight = root.localToWorld(vertices[4].clone());
  const atBind = adapter.sample();
  near(distance(atBind.left.sole, expectedLeft.toArray()), 0, 1e-6);
  near(distance(atBind.right.sole, expectedRight.toArray()), 0, 1e-6);

  const leftLocal = leftFoot.worldToLocal(expectedLeft.clone());
  leftFoot.rotateZ(0.3);
  near(distance(adapter.sample().left.sole, leftFoot.localToWorld(leftLocal).toArray()), 0, 1e-6);
});

test('moving loop reference speeds include body scale and action rates are excluded', () => {
  const profileGaits = {
    stand: 'dribble_stand',
    gaits: [{name: 'run', ref: 2.75, rate: 2.5}],
    dribble: [{name: 'dribble_stand', ref: 0}],
  };
  const options = {profileGaits, scale: 1.2, clipData: {refSpeed: 8}};
  assert.equal(hoopsLoopClipSpeed({kind: 'loop', group: 'gait', clip: 'run'}, options), 3);
  assert.equal(hoopsLoopClipSpeed({kind: 'loop', group: 'dribble', clip: 'dribble_stand', dribble: true}, options), null);
  assert.equal(hoopsLoopClipSpeed({kind: 'full', clip: 'jump_shot'}, options), null);
});
