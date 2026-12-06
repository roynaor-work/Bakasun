// Camera director v1 (Codex design/camera-director-v1, wired behind ?cameraDirector=1 in basketball and soccer, off by default).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {PerspectiveCamera} from '../workout/island/vendor/three.module.js';
import {createCameraDirector} from '../workout/island/minigames/camera-director.mjs';
import {cameraDirectorEnabled, cameraDirectorFit, createDirectorCamera, soccerYaw, soccerFraming, SOCCER_NEAR, SWITCH_GLIDE} from '../workout/island/minigames/camera-director-wire.mjs';

const island = new URL('../workout/island/', import.meta.url);
const read = p => readFile(new URL(p, island), 'utf8');
const sha = async p => createHash('sha256').update(await readFile(new URL(p, island))).digest('hex');

/** A scripted run (both sports, both orientations, a teleport and a switch); the digest of every pose. */
export function directorDigest(create) {
  const out = [];
  for (const sport of ['hoops', 'soccer']) for (const aspect of [844 / 390, 390 / 844]) {
    const d = create({sport, aspect});
    for (let i = 0; i < 600; i++) {
      const t = i / 60, dt = i % 37 === 0 ? .05 : 1 / 60, k = sport === 'soccer' ? 1 : 0;
      const ball = {x: Math.sin(t * .7) * (k ? 40 : 12) + (i === 300 ? 20 : 0), y: Math.abs(Math.sin(t * 3)) * 2, z: Math.cos(t * .5) * (k ? 20 : 6)};
      const active = {id: i < 400 ? 'a' : 'b', x: ball.x - 2 + (i >= 400 ? 15 : 0), y: 0, z: ball.z + 1, vx: 1, vz: 0};
      const p = d.update({sport, ball, active, players: [active], goal: {x: k ? 52.5 : 12.75, y: 1, z: 0}}, dt);
      out.push([p.position.x, p.position.y, p.position.z, p.target.x, p.target.z, p.distance, p.fov, p.safetyFit].map(v => typeof v === 'number' ? v.toFixed(9) : String(v)).join(','));
    }
  }
  return createHash('sha256').update(out.join('\n')).digest('hex');
}
// directorDigest of origin/codex/camera-director-v1:workout/island/design/camera-director-v1/director.mjs
const CODEX_DIGEST = 'f9e7f56f30736f4aed30db0d6675cf734e2fdd9f95994ed93fbf5e5c8c0a30f8';

test('runtime copies: geometry and adapters byte for byte, the director computes what the Codex director computes without `framing`', async () => {
  assert.equal(await sha('minigames/camera-director-geometry.mjs'), '62d2bdfedc77bec1a599d48984967af9d9ff6aa7e1dec41ae40ed9ace4434336');
  assert.equal(await sha('minigames/camera-director-adapters.mjs'), '00976943b075eb4a211c33507a360b0b243b409883d312541346ebdc06971a75');
  assert.equal(directorDigest(createCameraDirector), CODEX_DIGEST);
});

test('the flags: only cameraDirector=1 turns it on; the soccer fit is `near` unless cameraDirectorFit=codex', () => {
  for (const q of ['', '?cameraDirector=0', '?cameraDirector=true', '?cameradirector=1']) assert.equal(cameraDirectorEnabled(q), false, q);
  assert.equal(cameraDirectorEnabled('?cameraDirector=1'), true);
  assert.equal(cameraDirectorFit(''), 'near'); assert.equal(cameraDirectorFit('?cameraDirectorFit=codex'), 'codex');
  assert.deepEqual(JSON.parse(JSON.stringify(SOCCER_NEAR)), {floor: {landscape: 14, portrait: 35}, limits: {x: 44, z: 24}});
  assert.equal(SWITCH_GLIDE, 1.2);
});

test('the views create the director only behind the flag, skip the camera kick and the score cut while it owns the camera, never import design/', async () => {
  const hoops = await read('minigames/hoops-view.mjs'), soccer = await read('minigames/soccer-view.mjs');
  assert.match(hoops, /const director=cameraDirectorEnabled\(search\)\?createDirectorCamera\(\{sport:'hoops',/);
  assert.match(hoops, /else if\(director&&!state\.replay\)\{if\(state\.snap\)\{director\.reset\(\);state\.snap=false;\}director\.apply\(camera,s,dt,ball\.position\);directed=true;\}/);
  assert.match(hoops, /if\(!state\.override&&!directed\)\{if\(!state\.replay\)camera\.fov\+=feedback\.fov;/);
  assert.match(hoops, /if\(!director&&!vfx\.reducedMotion&&state\.landscape&&\(V\.mode\|\|'broadcast'\)==='broadcast'&&!state\.replay\)\{/);
  // v25.15: with ?soccerFraming=2 the framing camera is preferred in soccer (soccer-framing-v2 INTEGRATION.md), so the director line may carry its gate
  assert.match(soccer, /const director=(?:!framingV2On&&)?cameraDirectorEnabled\(globalThis\.location\?\.search\|\|''\)\?createDirectorCamera\(\{sport:'soccer',/);
  assert.match(soccer, /camera\.updateMatrixWorld\(\);if\(director\)director\.apply\(camera,s,dt,null\);(?:if\(framingV2\)framed=framingV2\.apply\(camera,s,dt\);)?if\(poseFocus!==null\)/);
  assert.match(soccer, /const (?:drawnProjection=director\|\|framed,)?ballProjection=(?:director|drawnProjection)\?projectDrawn\(s\.ball\):projectSoccerPoint\(/);
  for (const text of [hoops, soccer]) assert.doesNotMatch(text, /(?:from|import\()\s*['"][^'"]*design\//);
  const manifest = JSON.parse(await read('offline-manifest.json'));
  for (const file of ['minigames/camera-director.mjs', 'minigames/camera-director-geometry.mjs', 'minigames/camera-director-adapters.mjs', 'minigames/camera-director-wire.mjs']) {
    assert.ok(manifest.shell.includes(file), file + ' is in the offline shell');
    assert.ok(manifest.files[file], file + ' is hashed');
  }
});

const soccerState = (attackDir, controlled = 0, bx = 0) => ({phase: 'playing', elapsed: 1, attackDir, controlled, eventId: 0,
  ball: {x: bx, y: 0, z: 0, vx: 0, vz: 0}, players: [{id: 0, x: bx - 1, y: 0, z: 0}, {id: 1, x: bx + 30, y: 0, z: 10}]});

test('soccer: the camera stands on the attackDir side (screen right = +x * attackDir, as the stick assumes)', () => {
  for (const dir of [1, -1]) {
    const cam = new PerspectiveCamera(50, 844 / 390, .1, 500), d = createDirectorCamera({sport: 'soccer', aspect: 844 / 390, pitch: {length: 105}});
    d.apply(cam, soccerState(dir), 1 / 60);
    assert.equal(Math.sign(cam.position.z), dir, 'camera on the +z side when attackDir is 1');
    cam.updateMatrixWorld(); const e = cam.matrixWorld.elements; // screen right in world = first column
    assert.ok(Math.abs(e[0] - dir) < 1e-9 && Math.abs(e[2]) < 1e-9, 'screen right = +x*attackDir');
  }
  assert.equal(soccerYaw({attack: 1}), Math.PI); assert.equal(soccerYaw({attack: -1}), 0);
  assert.equal(soccerFraming('codex').floor, undefined, 'codex fit keeps the pack framing presets');
});

test('soccer near: a control switch glides the framed subject instead of a safety zoom; codex fit does not glide', () => {
  const run = fit => {
    const cam = new PerspectiveCamera(50, 844 / 390, .1, 500), d = createDirectorCamera({sport: 'soccer', aspect: 844 / 390, pitch: {length: 105}, fit});
    for (let i = 0; i < 120; i++) d.apply(cam, soccerState(1, 0), 1 / 60);
    for (let i = 0; i < 120; i++) d.apply(cam, soccerState(1, 1), 1 / 60);
    return d.metrics();
  };
  const near = run('near'), codex = run('codex');
  assert.equal(near.switches, 1); assert.equal(near.safetyFit, 0, 'no safety zoom on the switch');
  assert.equal(codex.switches, 0); assert.equal(codex.fit, 'codex');
  assert.ok(near.distance < codex.distance / 2, `near frames closer: ${near.distance} vs ${codex.distance}`);
});

test('basketball: hoops snapshots without a top-level controlled id use the controlled flag; dt is clamped to 0..1', () => {
  const cam = new PerspectiveCamera(50, 844 / 390, .1, 500), d = createDirectorCamera({sport: 'hoops', aspect: 844 / 390, court: {rimX: 12.75}});
  const s = {tick: 1, phase: 'live', possession: 0, dir: [1, -1], ball: {x: 2, y: 1, z: 0}, players: [{id: 'p1', x: 0, y: 0, z: 0, controlled: false}, {id: 'p2', x: 3, y: 0, z: 1, controlled: true}]};
  const pose = d.apply(cam, s, 5);
  assert.ok(Number.isFinite(pose.distance) && pose.yaw === 0);
  assert.deepEqual(d.metrics().frames, 1);
});
