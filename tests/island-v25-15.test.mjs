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

// ---- B: ?autoQuality=1 (design/phone-perf-v1) in view/island-view.mjs ---------------------------------------------------------------
test('autoQuality: the runtime copy is the Codex module, in the offline shell, and loaded only behind its flag', async () => {
  assert.equal(await read('view/auto-quality.mjs'), await read('design/phone-perf-v1/auto-quality.mjs'));
  const manifest = JSON.parse(await read('offline-manifest.json'));
  assert.ok(JSON.stringify(manifest).includes('view/auto-quality.mjs'), 'listed in the offline manifest');
  const view = await read('view/island-view.mjs');
  assert.ok(!/^import[^\n]*auto-quality/m.test(view), 'no static import');
  assert.match(view, /if\(autoQualityRequested\(\)\)import\('\.\/auto-quality\.mjs\?v=island-v2-\d+-\d+'\)/);
  for (const hook of ['this.autoQuality?.setBasePixelRatio(pixelRatio);', 'this.autoQuality?.sample(now,!document.hidden&&!this.paused&&!this.preview);',
    'this.autoQuality?.dispose();this.autoQuality=null;', 'this.autoQuality?.reset();']) assert.ok(view.includes(hook), hook);
  // the view's own gate reads the URL the same way as the module
  const gate = view.match(/const autoQualityRequested=\(search=[^;]*;return [^;]*;\};/)?.[0];
  assert.ok(gate);
  const requested = new Function(gate.replace('const autoQualityRequested=', 'return ').replace(/;$/, ''))();
  const {autoQualityEnabled} = await import('../workout/island/view/auto-quality.mjs');
  for (const search of ['', '?autoQuality=1', '?autoQuality=0', '?autoQuality=true', '?autoQuality=1&renderQ=1', '?autoQuality=1&renderQ=Low', '?autoQuality=1&renderQ=0',
    '?autoQuality=1&renderQ=mid', '?autoQuality=1&renderQ=high', '?autoQuality=1&renderQ=%20high'])
    assert.equal(requested(search), autoQualityEnabled(search), search);
});

test('autoQuality: frame times move the renderer ratio one step at a time, within the base and the 0.75 floor', async () => {
  const {attachRendererQuality} = await import('../workout/island/view/auto-quality.mjs');
  assert.equal(attachRendererQuality({renderer: {getPixelRatio: () => 1.5}, search: ''}), null);
  let ratio = 1.5, resized = 0;
  const renderer = {getPixelRatio: () => ratio, setPixelRatio: r => { ratio = r; }};
  const q = attachRendererQuality({renderer, search: '?autoQuality=1', afterResize: () => resized++});
  let now = 0;
  const run = (ms, step, active = true) => { for (const end = now + ms; now < end; now += step) q.sample(now, active); };
  run(4200, 33.4); assert.equal(q.level, 1); assert.equal(ratio, 1.5 * .85);
  run(4500, 33.4); assert.equal(q.level, 2); assert.equal(ratio, 1.5 * .72);
  run(20000, 33.4, false); assert.equal(q.level, 2, 'no step while hidden or paused');
  q.setBasePixelRatio(1); assert.equal(ratio, .75, 'the view lowers its own ratio: the floor holds');
  run(25000, 16.7); assert.equal(q.level, 0); assert.equal(ratio, 1);
  q.setBasePixelRatio(1.5); q.dispose(); assert.equal(ratio, 1.5); assert.ok(resized >= 4);
});

// ---- C: ?soccerFraming=2 (codex/soccer-framing-v2-v37) in minigames/soccer-view.mjs ----------------------------------------------------
test('soccerFraming=2: the runtime copy is the Codex module, the gate reads only soccerFraming=2, and every new path waits for it', async () => {
  assert.equal(await read('minigames/soccer-framing-v2.mjs'), await read('design/soccer-framing-v2/framing-v2.mjs'));
  const {soccerFramingV2Enabled} = await import('../workout/island/minigames/soccer-framing-v2.mjs');
  for (const [search, on] of [['', false], ['?soccerFraming=1', false], ['?soccerFraming=true', false], ['?soccerFraming=2', true], ['?cameraDirector=1&soccerFraming=2', true]])
    assert.equal(soccerFramingV2Enabled(search), on, search);
  const view = await read('minigames/soccer-view.mjs');
  assert.match(view, /^import \{createFramingPresentation,soccerFramingV2Enabled\} from '\.\/soccer-framing-v2\.mjs\?v=island-v2-\d+-\d+';$/m);
  assert.ok(view.includes("const framingV2=framingV2On?createFramingPresentation({T,scene,canvas,ballRoot,config,profile:'near'"), 'built only with the flag');
  assert.ok(view.includes('const director=!framingV2On&&cameraDirectorEnabled('), 'the director stays off the soccer camera with the flag');
  for (const hook of ['if(framingV2)framed=framingV2.apply(camera,s,dt);', 'const drawnProjection=director||framed,', 'if(framingV2){const rect=canvas.getBoundingClientRect();framingV2.draw(',
    'dispose(){if(disposed)return;disposed=true;framingV2?.dispose();']) assert.ok(view.includes(hook), hook);
  // without the flag framed stays null and framingV2 is null: the old expressions are what runs
  assert.ok(view.includes('liveTarget[0]=director?director.pose.target.x:framed?framed.x:cameraState.x;'));
  const manifest = JSON.stringify(JSON.parse(await read('offline-manifest.json')));
  assert.ok(manifest.includes('minigames/soccer-framing-v2.mjs'), 'listed in the offline manifest');
});
