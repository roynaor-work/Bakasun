import test from 'node:test';
import assert from 'node:assert/strict';
import {ceilingFromFrameTimes, createDeviceGovernor, createResolutionGovernor} from '../device-thresholds.mjs';
import {gameProfiles, qualityLevels, readRenderQuality} from '../profiles.mjs';

test('disabled and unknown URL modes select the safe path', () => {
  assert.deepEqual(readRenderQuality('?renderQ=0&renderQLevel=high'), {enabled: false, level: null});
  assert.deepEqual(readRenderQuality(''), {enabled: false, level: null});
  assert.deepEqual(readRenderQuality('?renderQ=1&renderQLevel=bad'), {enabled: true, level: null});
  assert.deepEqual(readRenderQuality('?renderQ=1&renderQLevel=mid'), {enabled: true, level: 'mid'});
});
test('every game provides monotonic native-AA tiers', () => {
  assert.equal(Object.keys(gameProfiles).length, 8);
  for (const profiles of Object.values(gameProfiles)) {
    assert.deepEqual(Object.keys(profiles), qualityLevels);
    assert.ok(profiles.low.scale <= profiles.mid.scale && profiles.mid.scale <= profiles.high.scale);
    assert.ok(qualityLevels.every(name => profiles[name].aa === 'native'));
  }
});
test('warmup, visibility, downgrade, recovery and a user ceiling', () => {
  assert.equal(ceilingFromFrameTimes(Array(59).fill(14)), 'low');
  assert.equal(ceilingFromFrameTimes(Array(60).fill(14)), 'high');
  assert.equal(ceilingFromFrameTimes(Array(60).fill(16.7)), 'mid');
  assert.equal(ceilingFromFrameTimes([...Array(59).fill(12), 300]), 'low');
  const governor = createDeviceGovernor({maximum: 'mid'});
  const feed = (length, ms) => Array.from({length}, () => governor.sample(ms)).filter(Boolean);
  assert.deepEqual(feed(30 + 179, 14), []);
  assert.deepEqual(feed(1, 14), ['mid']);
  assert.deepEqual(feed(60, 38), ['low']);
  assert.deepEqual(feed(100, 14), []);
  governor.sample(1000, false);
  assert.deepEqual(feed(209, 14), []);
  assert.deepEqual(feed(181, 14), ['mid']);
});
test('dynamic resolution sheds work, avoids hidden samples and recovers on refresh cadence', () => {
  const resolution = createResolutionGovernor();
  assert.equal(resolution.sample(250, false), null);
  for (let i = 0; i < 300; i++) resolution.sample(40);
  assert.equal(resolution.scale, .8);
  for (let i = 0; i < 2300; i++) resolution.sample(1000 / 60);
  assert.equal(resolution.scale, 1);
});

test('adapter owns quality changes and restores saved renderer and light values', async () => {
  const three = await import('../../../vendor/three.module.js');
  const {createRenderQuality} = await import('../render-quality.mjs');
  const sun = new three.DirectionalLight(undefined, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const fill = new three.HemisphereLight(undefined, undefined, 1);
  let size = [844, 390], dpr = 1, disposed = 0;
  const renderer = {
    shadowMap: {enabled: true}, getSize: value => value.set(...size),
    getPixelRatio: () => dpr, setPixelRatio: ratio => { dpr = ratio; },
    setSize: (width, height) => { size = [width, height]; },
  };
  sun.shadow.map = {dispose() { disposed++; }};
  const quality = createRenderQuality({three, renderer, game: 'fireRescue', sun, fill});
  assert.throws(() => quality.setLevel('constructor'), RangeError);
  quality.setLevel('mid');
  assert.equal(disposed, 1);
  assert.equal(sun.shadow.mapSize.x, 256);
  assert.equal(renderer.shadowMap.enabled, true);
  assert.equal(fill.intensity, 1.1);
  quality.setLevel('low');
  assert.equal(renderer.shadowMap.enabled, false);
  quality.resize(390, 844, 1, .8);
  assert.deepEqual(size, [390, 844]);
  assert.ok(Math.abs(dpr - .56) < 1e-9);
  quality.dispose();
  assert.equal(renderer.shadowMap.enabled, true);
  assert.equal(sun.shadow.mapSize.x, 1024);
  assert.deepEqual([sun.intensity, fill.intensity, dpr], [3, 1, 1]);
});
