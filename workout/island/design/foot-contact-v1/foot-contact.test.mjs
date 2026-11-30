import test from 'node:test';
import assert from 'node:assert/strict';
import {jointWorld, qaxis} from '../../minigames/athletes-core.mjs';
import {
  adaptPlaybackRate,
  createFootContactState,
  solveTwoBoneIK,
  stepFootContact,
} from './foot-contact.mjs';

const DT = 1 / 60;
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (value, expected, tolerance = 1e-8) => {
  assert.ok(Math.abs(value - expected) <= tolerance, `${value} should be within ${tolerance} of ${expected}`);
};
const nearPoint = (value, expected, tolerance) => near(distance(value, expected), 0, tolerance);

const hip = [0, 0.85, 0];
const knee = [0, 0.49, 0.16];
const ankle = [0, 0.08, 0];
const sole = [0, 0, 0.03];
const upperLength = distance(hip, knee);
const lowerLength = distance(knee, ankle);

function leg(x = 0, y = 0, lift = 0) {
  return {
    hip: [hip[0] + x, hip[1] + y, hip[2]],
    knee: [knee[0] + x, knee[1] + y + lift / 2, knee[2]],
    ankle: [ankle[0] + x, ankle[1] + y + lift, ankle[2]],
    sole: [sole[0] + x, sole[1] + y + lift, sole[2]],
    upperLength,
    lowerLength,
  };
}

function frame(left = leg(), extra = {}) {
  return {dt: DT, bodySpeed: 1.2, clipSpeed: 1.2, legs: {left}, ...extra};
}

function advance(state, sample, frames = 24) {
  let result;
  for (let i = 0; i < frames; i += 1) {
    result = stepFootContact(state, sample);
    state = result.state;
  }
  return result;
}

function assertBoneLengths(pose, expectedUpper = upperLength, expectedLower = lowerLength) {
  near(distance(pose.hip, pose.knee), expectedUpper);
  near(distance(pose.knee, pose.ankle), expectedLower);
}

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

test('stationary source sole confirms contact and stays fixed as the body moves', () => {
  let result = advance(createFootContactState(), frame());
  assert.equal(result.legs.left.phase, 'planted');
  const anchor = result.legs.left.anchor;
  nearPoint(anchor, sole, 1e-6);

  let previousKnee = result.legs.left.knee;
  for (let i = 1; i <= 10; i += 1) {
    const source = leg(i * 0.02);
    result = stepFootContact(result.state, frame(source));
    const locked = result.legs.left;
    assert.equal(locked.phase, 'planted');
    nearPoint(locked.hip, source.hip);
    nearPoint(locked.anchor, anchor);
    nearPoint(locked.sole, anchor, 1e-6);
    assertBoneLengths(locked);
    assert.ok(distance(locked.knee, previousKnee) < 0.04);
    previousKnee = locked.knee;
  }
});

test('canonical thigh, shin and foot joints accept a world-space correction', () => {
  const rot = {
    LeftUpLeg: qaxis([1, 0, 0], -0.4),
    LeftLeg: qaxis([1, 0, 0], 0.84),
  };
  const ankleHeight = 0.08;
  const hipHeight = ankleHeight - jointWorld({rot}).LeftFoot.p[1];
  const joints = jointWorld({rot, hips: [0, hipHeight, 0]});
  function canonicalLeg(x) {
    const world = name => [joints[name].p[0] + x, joints[name].p[1], joints[name].p[2]];
    const ankle = world('LeftFoot');
    return {
      hip: world('LeftUpLeg'),
      knee: world('LeftLeg'),
      ankle,
      sole: [ankle[0], ankle[1] - ankleHeight, ankle[2] + 0.045],
      upperLength: 0.41,
      lowerLength: 0.37,
    };
  }
  const planted = advance(createFootContactState(), frame(canonicalLeg(0)));
  const moved = stepFootContact(planted.state, frame(canonicalLeg(0.035)));
  nearPoint(moved.legs.left.sole, canonicalLeg(0).sole, 1e-6);
  assertBoneLengths(moved.legs.left, 0.41, 0.37);
});

test('a lifted foot stays free while its partner plants at a nonzero floor height', () => {
  const groundY = 2.5;
  const left = leg(-0.18, groundY, 0.24);
  const right = leg(0.18, groundY);
  const result = advance(createFootContactState(), frame(left, {groundY, legs: {left, right}}));
  assert.equal(result.legs.left.phase, 'swing');
  assert.equal(result.legs.left.weight, 0);
  nearPoint(result.legs.left.sole, left.sole);
  assert.equal(result.legs.right.phase, 'planted');
  nearPoint(result.legs.right.anchor, right.sole, 1e-6);
});

test('a single low sample cannot confirm a plant', () => {
  const approach = advance(createFootContactState(), frame(leg(0, 0, 0.15)), 8);
  const touch = stepFootContact(approach.state, frame(leg(), {dt: 1 / 120}));
  assert.equal(touch.legs.left.phase, 'swing');
  const lift = stepFootContact(touch.state, frame(leg(0, 0, 0.15), {dt: 1 / 120}));
  assert.equal(lift.legs.left.weight, 0);
  const settle = advance(lift.state, frame());
  assert.equal(settle.legs.left.phase, 'planted');
});

test('lifting releases the contact over several frames, then returns to the source sole', () => {
  const planted = advance(createFootContactState(), frame());
  const source = leg(0.11, 0, 0.19);
  let result = stepFootContact(planted.state, frame(source));
  assert.equal(result.legs.left.phase, 'release');
  assert.ok(result.legs.left.weight > 0 && result.legs.left.weight <= planted.legs.left.weight);
  const firstCorrection = distance(result.legs.left.sole, source.sole);
  assert.ok(firstCorrection > 0.01);
  let previousWeight = result.legs.left.weight;
  for (let i = 0; i < 15; i += 1) {
    result = stepFootContact(result.state, frame(source));
    assert.ok(result.legs.left.weight <= previousWeight);
    previousWeight = result.legs.left.weight;
  }
  assert.equal(result.legs.left.phase, 'swing');
  assert.equal(result.legs.left.weight, 0);
  nearPoint(result.legs.left.sole, source.sole);
});

test('release decays the achieved offset while the source foot continues through swing', () => {
  let result = advance(createFootContactState(), frame());
  result = stepFootContact(result.state, frame(leg(0.06)));
  assert.equal(result.legs.left.phase, 'planted');

  let priorError = Infinity;
  for (let i = 0; i < 12; i += 1) {
    const source = leg(0.075 + 0.025 * i, 0.1 + 0.015 * i);
    result = stepFootContact(result.state, frame(source));
    const error = distance(result.legs.left.sole, source.sole);
    assert.ok(error <= priorError + 1e-8);
    priorError = error;
  }
  assert.equal(result.legs.left.phase, 'swing');
  near(priorError, 0);
});

test('reset and action gating discard the previous world-space plant', () => {
  const planted = advance(createFootContactState(), frame());
  const teleported = leg(6);
  for (const control of [{active: false}, {reset: true}]) {
    const result = stepFootContact(planted.state, frame(teleported, control));
    assert.equal(result.legs.left.phase, 'swing');
    assert.equal(result.legs.left.weight, 0);
    nearPoint(result.legs.left.sole, teleported.sole);
  }
  const reenabled = advance(
    stepFootContact(planted.state, frame(teleported, {active: false})).state,
    frame(teleported),
  );
  assert.equal(reenabled.legs.left.phase, 'planted');
  nearPoint(reenabled.legs.left.anchor, teleported.sole, 1e-6);
});

test('a reachable IK target has the requested ankle position and preserves the leg lengths', () => {
  const target = [0.2, 0.15, 0.09];
  const result = solveTwoBoneIK({hip, knee, ankle, target, upperLength, lowerLength});
  nearPoint(result.hip, hip);
  nearPoint(result.ankle, target, 1e-7);
  assert.ok(result.knee[2] > target[2] / 2);
  assertBoneLengths(result);
});

test('IK remains finite and keeps both lengths for extended and folded singular targets', () => {
  const origin = [0, 0, 0];
  const inputs = {hip: origin, knee: [0, -0.3, 0], ankle: [0, -0.8, 0], upperLength: 0.3, lowerLength: 0.5};
  for (const [target, expectedRadius] of [[[0, -9, 0], 0.8], [origin, 0.2]]) {
    const result = solveTwoBoneIK({...inputs, target});
    for (const point of [result.hip, result.knee, result.ankle]) {
      assert.ok(point.every(Number.isFinite));
    }
    near(distance(result.hip, result.ankle), expectedRadius, 1e-6);
    assertBoneLengths(result, 0.3, 0.5);
  }
});

test('IK rejects invalid vectors before attempting to infer segment lengths', () => {
  assert.throws(() => solveTwoBoneIK({hip: null, knee, ankle, target: ankle}), RangeError);
  assert.throws(() => solveTwoBoneIK({hip, knee, ankle, target: [0, NaN, 0]}), RangeError);
});

test('playback moves toward the engine-to-clip speed ratio with bounded extremes', () => {
  let rate = 1;
  for (let i = 0; i < 120; i += 1) {
    const next = adaptPlaybackRate(rate, {bodySpeed: 2.4, clipSpeed: 2, dt: DT});
    assert.ok(next >= rate && next <= 1.2 + 1e-8);
    rate = next;
  }
  near(rate, 1.2, 0.005);
  let fast = rate;
  let stopped = rate;
  for (let i = 0; i < 120; i += 1) {
    fast = adaptPlaybackRate(fast, {bodySpeed: 100, clipSpeed: 1, dt: DT});
    stopped = adaptPlaybackRate(stopped, {bodySpeed: 0, clipSpeed: 1, dt: DT});
  }
  assert.ok(fast > rate && fast < 3);
  assert.ok(stopped >= 0 && stopped < 1);
  near(adaptPlaybackRate(1, {bodySpeed: 4, clipSpeed: 0, dt: DT}), 1);
});

test('a frozen input and previous state can be reused deterministically across actors', () => {
  const planted = advance(createFootContactState(), frame());
  const state = deepFreeze(planted.state);
  const input = deepFreeze(frame(leg(0.08)));
  const originalState = structuredClone(state);
  const originalInput = structuredClone(input);
  const a = stepFootContact(state, input);
  const b = stepFootContact(state, input);
  const other = advance(createFootContactState(), frame(leg(1)));
  assert.deepEqual(a, b);
  assert.deepEqual(state, originalState);
  assert.deepEqual(input, originalInput);
  nearPoint(a.legs.left.anchor, sole, 1e-6);
  nearPoint(other.legs.left.anchor, [1, 0, 0.03], 1e-6);
});

test('editing a returned pose anchor cannot retarget the contact history', () => {
  const planted = advance(createFootContactState(), frame());
  const moved = stepFootContact(planted.state, frame(leg(0.02)));
  moved.legs.left.anchor[0] = 20;
  nearPoint(planted.state.legs.left.anchor, sole, 1e-6);
  nearPoint(moved.state.legs.left.anchor, sole, 1e-6);
  const next = stepFootContact(moved.state, frame(leg(0.04)));
  nearPoint(next.legs.left.sole, sole, 1e-6);
});
