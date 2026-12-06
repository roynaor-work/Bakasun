import assert from 'node:assert/strict';
import test from 'node:test';
import { attachRendererQuality, autoQualityEnabled, createAutoQuality, SCALES } from '../auto-quality.mjs';

function setup() {
  const changes = [];
  const quality = createAutoQuality({search:'?autoQuality=1', applyLevel:(...change)=>changes.push(change)});
  let now = 0;
  function advance(duration, milliseconds, active = true) {
    const until = now + duration;
    for (; now < until; now += milliseconds) quality.sample(now, active);
  }
  return {quality, changes, advance};
}

test('the feature requires the exact flag and yields to a fixed renderQ', () => {
  for (const search of ['', '?autoQuality', '?autoQuality=0', '?autoQuality=true',
    '?autoQuality=1&renderQ=1', '?autoQuality=1&renderQ=Low',
    '?autoQuality=1&renderQ=mid', '?autoQuality=1&renderQ=high']) {
    assert.equal(autoQualityEnabled(search), false);
    assert.equal(createAutoQuality({search, applyLevel:assert.fail}), null);
    assert.equal(attachRendererQuality({search}), null);
  }
  assert.equal(autoQualityEnabled('?autoQuality=1&renderQ=0'), true);
});

test('slow frames lower quality one step at a time and sustained recovery raises it', () => {
  const {quality, changes, advance} = setup();
  advance(3500, 33.4);
  assert.equal(quality.level, 0);
  advance(700, 33.4);
  assert.equal(quality.level, 1);
  advance(4500, 33.4);
  assert.equal(quality.level, 2);
  advance(7000, 16.7);
  assert.equal(quality.level, 2);
  advance(3500, 16.7);
  assert.equal(quality.level, 1);
  advance(11_000, 16.7);
  assert.equal(quality.level, 0);
  assert.deepEqual(changes, [1,2,1,0].map(n=>[n,SCALES[n]]));
});

test('long gaps, hidden time, isolated stutters and warmup do not count as sustained load', () => {
  const {quality, changes, advance} = setup();
  advance(1100, 95);
  advance(2500, 16.7);
  advance(10_000, 100, false);
  advance(1800, 75);
  advance(1100, 16.7);
  advance(3000, 1200);
  advance(7500, 8.3);
  assert.equal(quality.level, 0);
  assert.deepEqual(changes, []);
});

test('a failed recovery holds the lower level before a new upward probe', () => {
  const {quality, advance} = setup();
  advance(4200, 33.4);
  assert.equal(quality.level, 1);
  advance(10_400, 16.7);
  assert.equal(quality.level, 0);
  advance(4400, 33.4);
  assert.equal(quality.level, 1);
  advance(15_000, 16.7);
  assert.equal(quality.level, 1);
  advance(15_100, 16.7);
  assert.equal(quality.level, 0);
});

test('renderer changes preserve the caller baseline, notify the viewport owner, and restore on dispose', () => {
  let current = 1.5, resized = 0;
  const renderer = {
    getPixelRatio:()=>current,
    setPixelRatio(value) { current = value; },
  };
  const a = attachRendererQuality({renderer,search:'?autoQuality=1',afterResize:()=>resized++});
  for (let t = 0; t < 8500; t += 33.4) a.sample(t);
  assert.equal(a.level, 2);
  assert.equal(current, 1.5 * .72);
  assert.equal(resized, 2);
  a.setBasePixelRatio(1);
  assert.equal(current, .75);
  a.setBasePixelRatio(.7);
  assert.equal(current, .7);
  a.setBasePixelRatio(1.25);
  a.setBasePixelRatio(NaN);
  a.dispose();
  assert.equal(current, 1.25);
  assert.equal(a.level, 0);
  assert.equal(resized, 6);
  a.setBasePixelRatio(1);
  a.sample(90_000);
  a.dispose();
  assert.equal(current, 1.25);
  assert.equal(resized, 6);
});
