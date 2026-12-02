import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeFrames} from '../tools/metrics.mjs';

const close = (actual, expected, tolerance = 1e-10) => assert.ok(
  Math.abs(actual - expected) <= tolerance,
  `${actual} differs from ${expected}`,
);

function trace(times, position = t => ({x:t,y:0,z:0}), fov = () => 50) {
  return times.map((t, i) => {
    const p = position(t, i);
    return {
      t, dt:i ? t - times[i - 1] : 0, steps:1, cut:false,
      droppedBefore:0, physicsLostSeconds:0,
      player:{...p}, ball:{...p},
      camera:{...p,tx:p.x,ty:p.y,tz:p.z,fov:fov(t, i)},
    };
  });
}

function deepFreeze(object) {
  if (object && typeof object === 'object') {
    Object.freeze(object);
    for (const value of Object.values(object)) deepFreeze(value);
  }
  return object;
}

test('constant velocity stays constant across uneven callback intervals and a drop gap', () => {
  const frames = trace([0,.01,.03,.09,.1,.2], t => ({x:3*t,y:-2*t,z:t}));
  frames[3].droppedBefore = 3;
  const summary = summarizeFrames(frames);
  for (const key of ['player','ball','camera','cameraTarget']) {
    const result = summary[key];
    close(result.speedRms, Math.sqrt(14));
    close(result.speedTimeWeightedRms, Math.sqrt(14));
    close(result.velocityDeviationRms, 0);
    close(result.velocityDeviationTimeWeightedRms, 0);
    close(result.accelerationRms, 0, 1e-9);
    close(result.jerkRms, 0, 1e-7);
    assert.equal(result.velocityDeviationSamples, frames.length - 2);
    assert.equal(result.jerkSamples, frames.length - 3);
  }
  assert.equal(summary.gaps.count, 1);
  assert.equal(summary.gaps.droppedCount, 3);
  close(summary.maxFrameSeconds, .1);
});

test('quadratic positions give constant acceleration at midpoint times with uneven dt', () => {
  const summary = summarizeFrames(trace([0,.01,.03,.09,.1,.2], t => ({x:t*t,y:0,z:0})));
  close(summary.ball.accelerationRms, 2);
  close(summary.ball.accelerationTimeWeightedRms, 2);
  close(summary.ball.jerkRms, 0, 1e-8);
  close(summary.ball.jerkTimeWeightedRms, 0, 1e-8);
});

test('cubic positions and camera FOV yield the expected constant jerk on regular samples', () => {
  const summary = summarizeFrames(trace([0,1,2,3,4], t => ({x:t**3,y:0,z:0}), t => 50+t**3));
  close(summary.camera.jerkRms, 6);
  close(summary.camera.jerkTimeWeightedRms, 6);
  close(summary.cameraFov.jerkRms, 6);
  close(summary.cameraFov.jerkTimeWeightedRms, 6);
  assert.equal(summary.cameraFov.jerkSamples, 2);
});

test('sample RMS and time-weighted RMS have explicit different weights on uneven intervals', () => {
  const frames = trace([0,1,2,4], (_,i) => ({x:[0,1,1,5][i],y:0,z:0}));
  frames[3].droppedBefore = 1;
  const result = summarizeFrames(frames).player;
  close(result.velocityDeviationRms, Math.sqrt(2.5));
  close(result.velocityDeviationTimeWeightedRms, Math.sqrt(2.8));
  close(result.accelerationRms, Math.sqrt((1+16/9)/2));
  close(result.accelerationTimeWeightedRms, Math.sqrt(22/15));
  close(result.jerkRms, 28/15);
  assert.equal(result.velocityDeviationSamples, 2);
});

test('cuts preserve visible jump accounting but reset all derivative histories', () => {
  const frames = trace([0,.01,.02,.03,.04], t => ({x:t<.02?t:100+t,y:0,z:0}));
  frames[2].cut = true;
  const summary = summarizeFrames(frames), result = summary.player;
  assert.equal(summary.cuts, 1);
  assert.equal(result.cutTransitions, 1);
  assert.ok(result.maxJump > 100);
  close(result.maxContinuousJump, .01);
  close(result.pathLength, .03);
  assert.equal(result.continuousIntervals, 3);
  assert.equal(result.accelerationSamples, 1);
  assert.equal(result.jerkSamples, 0);
  close(result.velocityDeviationRms, 0);
});

test('moving and static duplicate labels use adjacent continuous displacement only', () => {
  const frames = trace([0,1,2,3,4,5,6], (_,i) => ({x:[0,1,1,2,2,2,2][i],y:0,z:0}));
  const summary = summarizeFrames(frames);
  assert.equal(summary.player.duplicateCount, 4);
  assert.equal(summary.player.movingDuplicateCount, 2);
  assert.equal(summary.player.staticDuplicateCount, 2);
  assert.equal(summary.cameraFov.duplicateCount, 6);
  assert.equal(summary.cameraFov.movingDuplicateCount, 0);
  assert.equal(summary.cameraFov.staticDuplicateCount, 6);
  frames[3].cut = true;
  const cutSummary = summarizeFrames(frames);
  assert.equal(cutSummary.player.movingDuplicateCount, 1);
  assert.equal(cutSummary.player.staticDuplicateCount, 3);
});

test('steps, consecutive dropped counts and lost physics debt are reported without filtering', () => {
  const frames = trace([0,1,3,7]);
  [0,1,3,8].forEach((value,i) => { frames[i].steps = value; });
  frames[2].droppedBefore = 1; frames[3].droppedBefore = 3;
  frames[2].physicsLostSeconds = .02; frames[3].physicsLostSeconds = .03;
  const summary = summarizeFrames(frames);
  assert.deepEqual(summary.steps, {histogram:{0:1,1:1,3:1,8:1},max:8,total:12});
  assert.deepEqual(summary.gaps, {count:2,droppedCount:4});
  close(summary.physicsLostSeconds, .05);
  close(summary.elapsedSeconds, 7);
  close(summary.summedFrameSeconds, 7);
  close(summary.meanFrameSeconds, 7/4);
  close(summary.maxFrameSeconds, 4);
  assert.equal(summary.player.continuousIntervals, 3);
});

test('analysis accepts deeply frozen inputs and does not mutate any trace field', () => {
  const frames = trace([0,.01,.04,.05]);
  const before = JSON.stringify(frames);
  deepFreeze(frames);
  summarizeFrames(frames);
  assert.equal(JSON.stringify(frames), before);
});

test('empty and singleton traces report finite zero derivatives with sample counts', () => {
  for (const frames of [[],trace([1])]) {
    const summary = summarizeFrames(frames);
    assert.equal(summary.frameCount, frames.length);
    assert.equal(summary.elapsedSeconds, 0);
    for (const subject of ['player','ball','camera','cameraTarget','cameraFov']) {
      assert.equal(summary[subject].velocityDeviationRms, 0);
      assert.equal(summary[subject].accelerationRms, 0);
      assert.equal(summary[subject].jerkRms, 0);
      assert.equal(summary[subject].jerkSamples, 0);
    }
    assert.ok(!JSON.stringify(summary).includes('null'));
  }
});

test('invalid traces fail explicitly instead of silently deleting inconvenient frames', () => {
  assert.throws(() => summarizeFrames({}), /array/);
  assert.throws(() => summarizeFrames(trace([0,0])), /timestamp/);
  assert.throws(() => summarizeFrames(trace([1,0])), /timestamp/);
  for (const [field,value,match] of [
    ['dt',-1,/dt/], ['steps',.5,/steps/], ['droppedBefore',-1,/dropped/],
    ['droppedBefore',.5,/dropped/], ['physicsLostSeconds',-.01,/physics time/],
  ]) {
    const frames = trace([0,1]); frames[1][field] = value;
    assert.throws(() => summarizeFrames(frames), match);
  }
  const frames = trace([0,1]); frames[1].camera.fov = NaN;
  assert.throws(() => summarizeFrames(frames), /camera.fov/);
});
