import test from 'node:test';
import assert from 'node:assert/strict';
import {LOW, autoQualityEnabled, createAutoQuality} from '../tools/auto-quality.mjs';

const enabled = search => autoQualityEnabled(new URLSearchParams(search));
const feed = (policy, ms, count) => Array.from({length: count}, () => policy.observe(ms)).filter(Boolean);

test('feature flag defaults off and a renderQ override takes precedence', () => {
  for (const search of ['', '?autoQuality=0', '?autoQuality=2', '?autoQuality=1&renderQ=', '?autoQuality=1&renderQ=low', '?autoQuality=1&quality=high', '?autoQuality=1&quality=low']) {
    assert.equal(enabled(search), false, search);
  }
  assert.equal(enabled('?autoQuality=1'), true);
  assert.deepEqual(LOW, {resolutionScale: 0.7, maxPixelRatio: 1, shadows: false, particleFraction: 0.35, antialias: false});
});

test('sustained stress lowers quality, recovery needs faster frames and a longer hold', () => {
  const policy = createAutoQuality();
  assert.deepEqual(feed(policy, 40, 49), []);
  assert.deepEqual(feed(policy, 40, 1), ['low']);
  assert.deepEqual(feed(policy, 25, 320), []);
  assert.deepEqual(feed(policy, 20, 249), []);
  assert.deepEqual(feed(policy, 20, 1), ['original']);
  assert.deepEqual(feed(policy, 40, 199), []);
  assert.deepEqual(feed(policy, 40, 1), ['low']);
});

test('visibility or pause cuts the streak, and invalid samples leave it untouched', () => {
  const policy = createAutoQuality();
  assert.deepEqual(feed(policy, 40, 25), []);
  policy.interrupt();
  for (const gap of [0, -1, Infinity, NaN]) assert.equal(policy.observe(gap), null);
  assert.deepEqual(feed(policy, 40, 49), []);
  assert.deepEqual(feed(policy, 40, 1), ['low']);
});

test('regular frames and a single slow window do not change quality', () => {
  const policy = createAutoQuality();
  assert.deepEqual(feed(policy, 1000 / 30, 360), []);
  assert.deepEqual(feed(policy, 16.67, 120), []);
  assert.deepEqual(feed(policy, 40, 25), []);
  assert.deepEqual(feed(policy, 16.67, 120), []);
  assert.equal(policy.tier, 'original');
});
