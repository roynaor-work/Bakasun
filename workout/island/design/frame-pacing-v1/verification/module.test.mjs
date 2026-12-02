import test from 'node:test';
import assert from 'node:assert/strict';
import {exponentialWeight, interpolateAngle, interpolateRenderState, limitJump, smoothCamera} from '../frame-pacing.mjs';

const close = (actual, expected, tolerance = 1e-11) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);
function freeze(value) {
  if (value && typeof value === 'object') { Object.freeze(value); for (const child of Object.values(value)) freeze(child); }
  return value;
}
const state = (players, ball = {x: 0, y: 0.2, z: 0, owner: null, state: 'free'}) => ({phase: 'playing', half: 1, attackDir: 1, players, ball, score: [0, 0], events: []});

test('interpolation matches stable IDs across reordering and keeps discrete current state', () => {
  const before = freeze(state([{id: 0, x: 0, y: 0, z: 2, face: 0, energy: 1}, {id: 'b', x: 20, z: 0}]));
  const after = state([{id: 'b', x: 24, z: 4}, {id: 0, x: 4, y: 2, z: 6, face: 1, energy: 0.5}, {id: 'new', x: 80, z: 10}]);
  after.score = [2, 0]; after.events = [{type: 'contact', time: 4}]; after.ball.x = 8;
  freeze(after);
  const shown = interpolateRenderState(before, after, 0.25);
  assert.equal(shown.players[0].x, 21);
  assert.equal(shown.players[1].x, 1);
  assert.equal(shown.players[1].y, 0.5);
  assert.equal(shown.players[1].z, 3);
  assert.equal(shown.players[1].face, 0.25);
  assert.equal(shown.players[1].energy, 0.5);
  assert.equal(shown.players[2].x, 80);
  assert.equal(shown.ball.x, 2);
  assert.deepEqual(shown.score, [2, 0]);
  assert.deepEqual(shown.events, after.events);
  shown.events[0].time = 100; shown.score[0] = 99;
  assert.equal(after.events[0].time, 4);
  assert.equal(after.score[0], 2);
});

test('alpha clamps without extrapolating and rejects non-finite values', () => {
  const a = state([{id: 1, x: 2, z: 0}]), b = state([{id: 1, x: 10, z: 0}]);
  assert.equal(interpolateRenderState(a, b, -10).players[0].x, 2);
  assert.equal(interpolateRenderState(a, b, 9).players[0].x, 10);
  for (const alpha of [NaN, Infinity, -Infinity]) assert.throws(() => interpolateRenderState(a, b, alpha), RangeError);
});

test('yaw and soccer heading take the short arc, including opposite direction vectors', () => {
  const degrees = Math.PI / 180;
  close(interpolateAngle(179 * degrees, -179 * degrees, 0.5), Math.PI);
  assert.equal(interpolateAngle(179 * degrees, -179 * degrees, 1), -179 * degrees);
  const a = state([{id: 1, x: 0, z: 0, fx: -1, fz: 0}]);
  const b = state([{id: 1, x: 0, z: 0, fx: 1, fz: 0}]);
  const p = interpolateRenderState(a, b, 0.5).players[0];
  close(Math.hypot(p.fx, p.fz), 1);
  close(p.fx, 0);
  close(Math.abs(p.fz), 1);
});

test('owner, ball mode and projectile changes are contact cuts', () => {
  const a = state([], {x: 0, z: 0, owner: 1, state: 'held'});
  for (const ball of [{x: 12, z: 2, owner: 2, state: 'held'}, {x: 12, z: 2, owner: 1, state: 'shot'}, {x: 12, z: 2, owner: 1, state: 'held', shot: {id: 3}}]) {
    assert.deepEqual(interpolateRenderState(a, state([], ball), 0.25).ball, ball);
  }
});

test('phase, half, quarter, direction and explicit cuts do not bridge teleports', () => {
  const a = state([{id: 1, x: 0, z: 0}]), b = state([{id: 1, x: 100, z: 0}]);
  for (const change of [{phase: 'goal'}, {half: 2}, {quarter: 2}, {attackDir: -1}, {seed: 42}]) {
    const current = {...b, ...change};
    assert.deepEqual(interpolateRenderState(a, current, 0.2), current);
  }
  assert.deepEqual(interpolateRenderState(a, b, 0.2, {cut: true}), b);
  assert.deepEqual(interpolateRenderState(null, b, 0.2), b);
  assert.equal(interpolateRenderState(a, b, 0.2).players[0].x, 20);
  assert.equal(interpolateRenderState(a, b, 0.2, {maxPlayerDistance: 2}).players[0].x, 100);
});

test('ambiguous duplicate IDs fail instead of blending with a wrong player', () => {
  assert.throws(() => interpolateRenderState(state([{id: 1}, {id: 1}]), state([{id: 1}]), 0.5), TypeError);
  assert.throws(() => interpolateRenderState(state([{id: 1}]), state([{id: 1}, {id: 1}]), 0.5), TypeError);
});

test('constant 60Hz physics velocity remains constant at 30/60/90/120Hz presentation', () => {
  for (const hz of [30, 60, 90, 120]) {
    let previousX = null, previousTime = null;
    for (let frame = 3; frame < hz; frame++) {
      const time = frame / hz, tick = Math.floor(time * 60 + 1e-9), alpha = Math.max(0, (time - tick / 60) * 60);
      const a = state([{id: 0, x: (tick - 1) / 60 * 5, z: 0}]), b = state([{id: 0, x: tick / 60 * 5, z: 0}]);
      const shown = interpolateRenderState(a, b, alpha).players[0].x;
      if (previousX !== null) close((shown - previousX) / (time - previousTime), 5, 1e-10);
      previousX = shown; previousTime = time;
    }
  }
});

test('exponential camera lag is invariant to constant-target timestep partitions', () => {
  const target = freeze({x: 10, y: 8, z: -4, tx: 5, ty: 1, tz: 3, distance: 24, fov: 48, direction: 1, mode: 'follow'});
  const origin = freeze({x: 0, y: 2, z: 0, tx: 0, ty: 0, tz: 0, distance: 12, fov: 36, direction: 1, mode: 'old'});
  const expected = smoothCamera(origin, target, 1, {tau: 0.17});
  for (const hz of [30, 60, 90, 120]) {
    let camera = origin;
    for (let frame = 0; frame < hz; frame++) camera = smoothCamera(camera, target, 1 / hz, {tau: 0.17});
    for (const key of ['x', 'y', 'z', 'tx', 'ty', 'tz', 'distance', 'fov']) close(camera[key], expected[key]);
    assert.equal(camera.direction, 1);
    assert.equal(camera.mode, 'follow');
  }
  close(exponentialWeight(1e-12, 0.12), 1e-12 / 0.12, 1e-21);
  assert.equal(exponentialWeight(0, 0), 0);
  assert.equal(exponentialWeight(1, 0), 1);
});

test('speed limiter uses real dt through 1/3/10 skipped presentation frames', () => {
  const start = freeze({x: 0, y: 0, z: 0}), target = freeze({x: 60, y: 80, z: 0, mode: 'tracking'});
  for (const hz of [30, 60, 90, 120]) for (const skipped of [0, 1, 3, 10]) {
    const dt = (skipped + 1) / hz;
    const result = limitJump(start, target, dt, 7);
    close(Math.hypot(result.x, result.y, result.z), 7 * dt);
    assert.equal(result.mode, 'tracking');
    close(result.x / result.y, 0.75);
  }
  assert.deepEqual(limitJump(start, target, 0, Infinity), {...target, ...start});
  assert.deepEqual(limitJump(start, target, 1, Infinity), target);
  assert.deepEqual(limitJump(start, target, 0, 1, {cut: true}), target);
});

test('camera bounds position, look and scalar zoom independently without mutating inputs', () => {
  const a = freeze({x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, distance: 20, fov: 40, direction: 1});
  const b = freeze({x: 30, y: 40, z: 0, tx: 6, ty: 8, tz: 0, distance: 100, fov: 80, direction: 1});
  const out = smoothCamera(a, b, 0.1, {tau: 0, maxSpeed: 5, lookSpeed: 2, scalarSpeeds: {distance: 3, fov: 10}});
  close(Math.hypot(out.x, out.y), 0.5);
  close(Math.hypot(out.tx, out.ty), 0.2);
  close(out.distance, 20.3);
  close(out.fov, 41);
  assert.equal(b.distance, 100);
});

test('reset and direction cuts discard the old camera without delayed traversal', () => {
  const a = {x: -100, distance: 20, direction: 1}, b = {x: 100, distance: 40, direction: 1};
  assert.deepEqual(smoothCamera(null, b, 0), b);
  assert.deepEqual(smoothCamera(a, b, 0, {cut: true, maxSpeed: 0}), b);
  assert.deepEqual(smoothCamera(a, {...b, direction: -1}, 0, {maxSpeed: 0}), {...b, direction: -1});
  const out = smoothCamera(a, b, 0);
  assert.equal(out.x, a.x);
  assert.equal(out.distance, a.distance);
});

test('invalid timing and limits fail rather than propagating NaN into a view', () => {
  for (const dt of [-1, NaN, Infinity]) assert.throws(() => smoothCamera({}, {}, dt), RangeError);
  for (const tau of [-1, NaN, Infinity]) assert.throws(() => smoothCamera({}, {}, 0.1, {tau}), RangeError);
  for (const maxSpeed of [-1, NaN, -Infinity]) assert.throws(() => limitJump({}, {}, 0.1, maxSpeed), RangeError);
  assert.throws(() => smoothCamera({}, {}, 0.1, {scalarSpeeds: {fov: -2}}), RangeError);
});

test('FOH exact ramp integral is invariant across 30/60/90/120Hz and 1/3/10 skipped callbacks', () => {
  const tau = 0.17;
  const targetAt = t => ({x: 4 + 3 * t, y: 2 + t, z: -2 - 2 * t, tx: 8 + t, ty: 1 + 2 * t, tz: -5 + t, distance: 20 + 4 * t, fov: 36 + 2 * t, direction: 1});
  const initial = targetAt(0), finalTarget = targetAt(2);
  const expected = smoothCamera(initial, finalTarget, 2, {tau, previousTarget: initial});
  for (const hz of [30, 60, 90, 120]) for (const skipped of [0, 1, 3, 10]) {
    let camera = initial, previousTarget = initial, previousTime = 0;
    for (let slot = 1; slot <= hz * 2; slot++) {
      if (slot > hz / 2 && slot <= hz / 2 + skipped) continue;
      const time = slot / hz, target = targetAt(time);
      camera = smoothCamera(camera, target, time - previousTime, {tau, previousTarget});
      previousTarget = target; previousTime = time;
    }
    for (const key of ['x', 'y', 'z', 'tx', 'ty', 'tz', 'distance', 'fov']) close(camera[key], expected[key], 1e-10);
  }
  // Closed-form unit ramp response from an initially aligned camera.
  close(expected.x, finalTarget.x - 3 * tau * (1 - Math.exp(-2 / tau)));
});

test('FOH optional mode preserves old defaults, tiny dt stability and exact zero/tau endpoints', () => {
  const a = freeze({x: 0, distance: 20, direction: 1}), target = freeze({x: 10, distance: 40, direction: 1});
  const weight = exponentialWeight(0.2, 0.12);
  assert.deepEqual(smoothCamera(a, target, 0.2), {x: 10 * weight, distance: 20 + 20 * weight, direction: 1});
  assert.deepEqual(smoothCamera(a, target, 0.2), smoothCamera(a, target, 0.2, {previousTarget: null, gapThreshold: Infinity, gapMotionScale: 1}));
  assert.deepEqual(smoothCamera(a, target, 0, {previousTarget: a}), a);
  assert.deepEqual(smoothCamera(a, target, 0.2, {tau: 0, previousTarget: a}), target);
  const tiny = smoothCamera({x: 0}, {x: 1e-12}, 1e-12, {tau: 1, previousTarget: {x: 0}});
  close(tiny.x, 0.5e-24, 1e-35);
  const reset = smoothCamera(a, target, 0, {previousTarget: a, cut: true, gapThreshold: 0, gapMotionScale: 0});
  assert.deepEqual(reset, target);
});

test('gap budget follows target world displacement and has a strict time threshold', () => {
  const camera = freeze({x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, distance: 10});
  const oldTarget = freeze({x: 10, y: 10, z: 0, tx: 20, ty: 20, tz: 0, distance: 20});
  const target = freeze({x: 13, y: 14, z: 0, tx: 26, ty: 28, tz: 0, distance: 30});
  const options = {tau: 0, previousTarget: oldTarget, gapThreshold: 0.04, gapMotionScale: 0.9};
  const bounded = smoothCamera(camera, target, 0.2, options);
  close(Math.hypot(bounded.x, bounded.y), 4.5);
  close(Math.hypot(bounded.tx, bounded.ty), 9);
  assert.equal(bounded.distance, target.distance); // Scalar rates stay explicit, in their own units.
  assert.deepEqual(smoothCamera(camera, target, 0.04, options), target);
  assert.deepEqual(smoothCamera(camera, target, 0.2, {...options, gapThreshold: Infinity}), target);
  const speedLimited = smoothCamera(camera, target, 0.2, {...options, maxSpeed: 2, lookSpeed: 3});
  close(Math.hypot(speedLimited.x, speedLimited.y), 0.4);
  close(Math.hypot(speedLimited.tx, speedLimited.ty), 0.6);
  assert.deepEqual(smoothCamera(camera, target, 0.2, {...options, cut: true}), target);
});

test('stationary target holds camera only during qualifying gap and preserves inputs', () => {
  const camera = freeze({x: 0, z: 0, tx: 0, tz: 0}), target = freeze({x: 10, z: 20, tx: 20, tz: 30});
  const options = {previousTarget: target, gapThreshold: 0.04, gapMotionScale: 0.9};
  assert.deepEqual(smoothCamera(camera, target, 0.2, options), camera);
  const ordinary = smoothCamera(camera, target, 1 / 60, options);
  assert.ok(ordinary.x > 0 && ordinary.x < target.x);
  assert.deepEqual(camera, {x: 0, z: 0, tx: 0, tz: 0});
  assert.deepEqual(target, {x: 10, z: 20, tx: 20, tz: 30});
  assert.throws(() => smoothCamera(camera, target, 0.1, {...options, gapThreshold: -1}), RangeError);
  assert.throws(() => smoothCamera(camera, target, 0.1, {...options, gapMotionScale: Infinity}), RangeError);
});
