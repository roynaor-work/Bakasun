// v25.11 leak pass (workout/island/minigames/leak-fix.mjs): context release and per-scene sprite quads.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../workout/island/vendor/three.module.js';
import {leakFixEnabled, loseContext, sceneSpriteQuad, adoptSceneSprites, ownSpriteQuad, LEAK_FIX} from '../workout/island/minigames/leak-fix.mjs';

const fakeRenderer = lost => {
  const calls = {lose: 0};
  return {calls, getContext: () => ({isContextLost: () => lost}), forceContextLoss() { calls.lose++; }};
};

test('the flag is on unless ?leakFix=0', () => {
  assert.equal(LEAK_FIX, true, 'node runs with the fixes');
  assert.equal(leakFixEnabled(''), true);
  assert.equal(leakFixEnabled('?leakFix=1'), true);
  assert.equal(leakFixEnabled('?a=1&leakFix=0'), false);
});

test('loseContext gives an open context back once and leaves a lost one alone', () => {
  const open = fakeRenderer(false), lost = fakeRenderer(true);
  loseContext(open); loseContext(lost); loseContext(null);
  assert.equal(open.calls.lose, 1);
  assert.equal(lost.calls.lose, 0, 'a second loseContext would only log a GL error');
  const bare = {calls: 0, forceContextLoss() { this.calls++; }};
  loseContext(bare); assert.equal(bare.calls, 1, 'a renderer without getContext (test doubles) still gets the call');
  assert.doesNotThrow(() => loseContext({getContext() { throw Error('gone'); }, forceContextLoss() {}}), 'cleanup never throws');
});

test('sprites of one scene share one quad of their own; the module-level quad stays untouched', () => {
  const shared = new T.Sprite().geometry, a = new T.Scene(), b = new T.Scene();
  const s1 = sceneSpriteQuad(new T.Sprite(new T.SpriteMaterial()), a), s2 = sceneSpriteQuad(new T.Sprite(new T.SpriteMaterial()), a);
  const s3 = sceneSpriteQuad(new T.Sprite(new T.SpriteMaterial()), b);
  assert.notEqual(s1.geometry, shared); assert.equal(s1.geometry, s2.geometry); assert.notEqual(s3.geometry, s1.geometry);
  assert.deepEqual([...s1.geometry.index.array], [...shared.index.array], 'the same two triangles');
  assert.equal(s1.geometry.attributes.position.count, shared.attributes.position.count);
  let disposed = 0; shared.addEventListener('dispose', () => disposed++);
  s1.geometry.dispose();
  assert.equal(disposed, 0, 'disposing a game scene no longer disposes the quad the city draws');
});

test('adoptSceneSprites moves sprites built by parameter modules onto the scene quad', () => {
  const scene = new T.Scene(), group = new T.Group(), loose = new T.Sprite(new T.SpriteMaterial()), nested = new T.Sprite(new T.SpriteMaterial());
  group.add(nested); scene.add(loose, group);
  const shared = loose.geometry;
  adoptSceneSprites(scene);
  assert.notEqual(loose.geometry, shared); assert.equal(loose.geometry, nested.geometry);
  const own = sceneSpriteQuad(new T.Sprite(new T.SpriteMaterial()), scene);
  assert.equal(own.geometry, loose.geometry, 'one quad per scene whichever helper came first');
  const holder = {}, owned = ownSpriteQuad(new T.Sprite(new T.SpriteMaterial()), holder);
  assert.equal(owned.geometry, holder.quad);
});
