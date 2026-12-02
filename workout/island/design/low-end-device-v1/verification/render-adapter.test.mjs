import test from 'node:test';
import assert from 'node:assert/strict';
import {adaptRenderer, canvasRatio} from '../tools/render-adapter.mjs';

test('live tier restores canvas scale, shadows and particles, AA changes on context creation', () => {
  const geometry = {
    drawRange: {start: 0, count: 100},
    attributes: {position: {count: 100}},
    setDrawRange(start, count) { this.drawRange = {start, count}; },
  };
  const scene = {traverseVisible(visit) { visit({isPoints: true, geometry}); }};
  class Renderer {
    constructor({antialias}) {
      this.antialias = antialias;
      this.shadowMap = {enabled: true};
      this.ratio = 2;
      this.getPixelRatio = () => this.ratio;
      this.setPixelRatio = value => { this.ratio = value; };
      this.render = () => [this.ratio, this.shadowMap.enabled, geometry.drawRange.count];
    }
    getContext() { return {}; }
    getRenderTarget() { return null; }
  }
  const probe = {
    tier: 'original', mode: 'after',
    get aaOff() { return this.tier === 'low'; },
    isGameRenderer: () => true, register() {}, rendered() {},
  };
  const Experiment = adaptRenderer(Renderer, probe);
  const renderer = new Experiment({antialias: true});
  assert.deepEqual(renderer.render(scene), [2, true, 100]);
  probe.tier = 'low';
  assert.deepEqual(renderer.render(scene), [1, false, 35]);
  assert.equal(renderer.shadowMap.enabled, true);
  assert.equal(geometry.drawRange.count, 100);
  assert.equal(renderer.antialias, true);
  assert.equal(new Experiment({antialias: true}).antialias, false);
  probe.tier = 'original';
  assert.deepEqual(renderer.render(scene), [2, true, 100]);
  assert.equal(new Experiment({antialias: true}).antialias, true);
});

test('Canvas changes its backing pixels and restores the original ratio', () => {
  const canvas = {width: 1688, height: 780};
  const context = {canvas};
  const probe = {tier: 'low'};
  assert.equal(canvasRatio(context, probe, 2, 844, 390), 1);
  assert.deepEqual(canvas, {width: 844, height: 390});
  probe.tier = 'original';
  assert.equal(canvasRatio(context, probe, 2, 844, 390), 2);
  assert.deepEqual(canvas, {width: 1688, height: 780});
});
