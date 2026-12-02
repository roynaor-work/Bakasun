// Frame pacing v1 (Codex design/frame-pacing-v1, wired behind ?smoothFrames=1 in basketball and soccer, off by default).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {PerspectiveCamera, Vector3} from '../workout/island/vendor/three.module.js';
import {smoothFramesEnabled, createCameraPacer, hoopsCameraState, pacingCutKey, PACING_CAMERA, PACING_HOOPS, CUT_JUMP, CUT_WINDOW} from '../workout/island/minigames/frame-pacing-wire.mjs';

const island = new URL('../workout/island/', import.meta.url);
const read = p => readFile(new URL(p, island), 'utf8');

test('the runtime module is the Codex module byte for byte (origin/codex/frame-pacing-v1, design/frame-pacing-v1/frame-pacing.mjs)', async () => {
  const sha = createHash('sha256').update(await readFile(new URL('minigames/frame-pacing.mjs', island))).digest('hex');
  assert.equal(sha, '7a17889621d58d420995ee48ee8b849f945dd88be0bb44edd6aa19a53ad01e92');
});

test('the flag: only "1" turns it on; the parameters are the measured envelope', () => {
  for (const q of ['', '?smoothFrames=0', '?smoothFrames=true', '?smoothframes=1', '?x=1']) assert.equal(smoothFramesEnabled(q), false, q);
  assert.equal(smoothFramesEnabled('?smoothFrames=1'), true);
  assert.deepEqual({...PACING_CAMERA, scalarSpeeds: {...PACING_CAMERA.scalarSpeeds}}, {tau: .08, maxSpeed: 30, lookSpeed: 40, scalarSpeeds: {fov: 45}});
  assert.equal(PACING_HOOPS.gapThreshold, .04); assert.equal(PACING_HOOPS.gapMotionScale, .9);
});

test('the views create the pacer only behind the flag and never import from design/', async () => {
  for (const [file, foh] of [['minigames/hoops-view.mjs', 'true'], ['minigames/soccer-view.mjs', 'false']]) {
    const text = await read(file);
    assert.match(text, new RegExp(`const pacer=smoothFramesEnabled\\(globalThis\\.location\\?\\.search\\|\\|''\\)\\?createCameraPacer\\(\\{foh:${foh},`));
    assert.doesNotMatch(text, /(?:from|import\()\s*['"][^'"]*design\//);
    // every unguarded `pacer.` call sits inside `if(pacer){...}` (one line in each view)
    const bare = text.split('\n').filter(l => /[^?]pacer\.(apply|reset)/.test(l));
    assert.equal(bare.length, 1, file); assert.match(bare[0], /if\(pacer\)\{/);
  }
  const hoops = await read('minigames/hoops-view.mjs');
  assert.match(hoops, /cameraFor\(pacer&&!state\.replay\?hoopsCameraState\(prev,cur,alpha\):s,dt\)/);
  assert.match(hoops, /if\(pacer\)\{if\(state\.override\|\|state\.replay\|\|state\.cut\|\|snapped\)pacer\.reset\(\);else pacer\.apply\(camera,dt,pacingCutKey\(cur\)\);\}/);
  const manifest = JSON.parse(await read('offline-manifest.json'));
  for (const file of ['minigames/frame-pacing.mjs', 'minigames/frame-pacing-wire.mjs']) {
    assert.ok(manifest.shell.includes(file), file + ' is in the offline shell');
    assert.ok(manifest.files[file], file + ' is hashed');
  }
});

function cam(x, z, fov = 30) {const c = new PerspectiveCamera(fov, 844 / 390, .1, 500); c.position.set(x, 7, z); c.lookAt(x, 1, z + 10); c.updateMatrixWorld(true); return c;}

test('the pacer: first frame, teleports and resets pass the controller camera through; a jump is limited by real time; reset starts over', () => {
  const pacer = createCameraPacer({foh: true, dir: new Vector3()});
  const a = cam(0, -20), shown = pacer.apply(a, 1 / 60, 'live');
  assert.ok(Math.abs(a.position.x) < 1e-12 && Math.abs(shown.fov - 30) < 1e-12, 'first frame = target');
  const b = cam(3, -20); pacer.apply(b, 1 / 60, 'live');
  assert.ok(b.position.x > 0 && b.position.x <= 30 / 60 + 1e-9, 'a 3 m jump moves at most 30 m/s x dt: ' + b.position.x);
  const x1 = b.position.x, c = cam(3, -20); pacer.apply(c, 1 / 60, 'dead');
  assert.ok(c.position.x > x1 && c.position.x < 3 - 1, 'a phase change alone keeps filtering (no one-frame snap)');
  const e = cam(-20, -20); pacer.apply(e, 1 / 60, 'dead');
  assert.ok(Math.abs(e.position.x + 20) < 1e-9, `a jump over ${CUT_JUMP} m within ${CUT_WINDOW} s of a key change is a cut`);
  const f = cam(0, -20); pacer.apply(f, 1 / 60, 'dead');
  assert.ok(f.position.x < -19, 'the same jump without a key change is filtered (the soccer hard-fit shake)');
  pacer.reset(); const d = cam(-8, -20); pacer.apply(d, 1 / 60, 'dead');
  assert.ok(Math.abs(d.position.x + 8) < 1e-9, 'reset = pass through');
  assert.deepEqual(pacer.metrics(), {enabled: true, foh: true, frames: 6, cuts: 1, keyChanges: 1, active: true});
});

test('the camera copy of the basketball state blends positions only; discrete fields stay current; teleports snap', () => {
  const prev = {phase: 'live', tick: 1, score: [0, 0], players: [{id: 'a', x: 0, y: 0, z: 0, face: 0, act: 'run'}], ball: {x: 0, y: 1, z: 0, owner: 'a', state: 'held'}};
  const cur = {phase: 'live', tick: 2, score: [2, 0], players: [{id: 'a', x: 1, y: 0, z: 0, face: 1, act: 'shoot'}], ball: {x: 5, y: 1, z: 0, owner: 'a', state: 'held'}};
  const s = hoopsCameraState(prev, cur, .5);
  assert.equal(s.players[0].x, .5); assert.equal(s.players[0].act, 'shoot'); assert.deepEqual(s.score, [2, 0]); assert.equal(s.tick, 2);
  assert.equal(s.ball.x, 5, 'a 5 m ball jump (> 3 m) snaps');
  assert.notEqual(s.players, cur.players, 'never aliases the engine snapshot');
  assert.equal(pacingCutKey({phase: 'live', quarter: 2}), 'live//2/');
});
