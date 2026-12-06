// v25.15 (06/12/2026): behind flags that are off by default. Here: the fire friend's walk under ?gaitV2=1 (fire-v24-scene.mjs) and the
// wiring that must stay behind its flag. The browser checks are in workout/island/tools/v25-15-browser.mjs (verification/v25-15).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as T from '../workout/island/vendor/three.module.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const island = path.join(repo, 'workout/island');
const read = file => readFile(path.join(island, file), 'utf8');

test('fire: the friend walk keeps the v25.14 clip without ?gaitV2=1 and starts after the set-down with it', async () => {
  const scene = await read('minigames/fire-v24-scene.mjs');
  // flag off: the same clip as before (the whole Root.position track dropped)
  assert.ok(scene.includes("if(c.name==='walk_out'){const w=c.clone();w.tracks=w.tracks.filter(t=>!/^Root\\.position/.test(t.name));clips.set('walk',groundV2On()?walkFromSetDown(c):w);}"));
  const source = scene.match(/const walkFromSetDown=c=>\{[\s\S]*?w\.resetDuration\(\);return w;\};/)?.[0];
  assert.ok(source, 'walkFromSetDown is defined in the scene');
  const walkFromSetDown = new Function('return ' + source.replace(/^const walkFromSetDown=/, '').replace(/;$/, ''))();
  // the girl's shape: Root y -0.48 at 0, back to 0 at 1/3 s, then forward travel; a bone track keyed at the same 24 fps
  const times = Array.from({length: 37}, (_, i) => i / 24);
  const root = new T.VectorKeyframeTrack('Root.position', times, times.flatMap(t => [0, t < 1 / 3 ? -.48 * (1 - 3 * t) : 0, Math.max(0, t - 1 / 3)]));
  const bone = new T.QuaternionKeyframeTrack('Hips.quaternion', times, times.flatMap(t => [0, Math.sin(t), 0, Math.cos(t)]));
  const clip = new T.AnimationClip('walk_out', 1.5, [root, bone]);
  const walk = walkFromSetDown(clip);
  assert.deepEqual(walk.tracks.map(t => t.name), ['Hips.quaternion'], 'no root travel or set-down height');
  assert.ok(Math.abs(walk.tracks[0].times[0]) < 1e-9 && Math.abs(walk.duration - (1.5 - 8 / 24)) < 1e-6, 'starts at the end of the set-down');
  assert.ok(Math.abs(walk.tracks[0].values[1] - Math.sin(8 / 24)) < 1e-6, 'the first pose is the one at the end of the set-down');
  assert.equal(clip.tracks.length, 2, 'the loaded clip is not changed');
  // a clip without a set-down is kept whole
  const plain = walkFromSetDown(new T.AnimationClip('walk_out', 1.5, [new T.VectorKeyframeTrack('Root.position', [0, 1.5], [0, 0, 0, 0, 0, 1]), bone]));
  assert.equal(plain.duration, 1.5);
});
