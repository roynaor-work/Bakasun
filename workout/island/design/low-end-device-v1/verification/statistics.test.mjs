import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize} from '../tools/statistics.mjs';

test('30 Hz approximation passes with no missed intervals', () => {
  const rows = Array.from({length: 60}, () => [1000 / 30, 40, 1, 1000000]);
  const stats = summarize(rows);
  assert.ok(Math.abs(stats.fps - 30) < 0.0001);
  assert.equal(stats.p50, 1000 / 30);
  assert.equal(stats.p95, 1000 / 30);
  assert.equal(stats.p99, 1000 / 30);
  assert.equal(stats.drops30, 0);
  assert.equal(stats.stable30, true);
  assert.deepEqual(stats.gl, {p50: 40, p95: 40, max: 40});
  assert.deepEqual(stats.canvas2d, {p50: 1, p95: 1, max: 1});
});

test('repeated misses fail stability and still produce nearest-rank tails', () => {
  const rows = Array.from({length: 100}, (_, index) => [index < 94 ? 17 : 100, 12, 0, 0]);
  const stats = summarize(rows);
  assert.ok(stats.fps > 30);
  assert.equal(stats.p50, 17);
  assert.equal(stats.p95, 100);
  assert.equal(stats.p99, 100);
  assert.equal(stats.drops30, 12);
  assert.equal(stats.late, 6);
  assert.equal(stats.stable30, false);
});

test('an empty trace leaves percentiles unavailable', () => {
  const {frames, fps, p50, stable30} = summarize([]);
  assert.deepEqual({frames, fps, p50, stable30}, {frames: 0, fps: null, p50: null, stable30: false});
});
