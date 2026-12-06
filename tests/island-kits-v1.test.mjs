// Kits v1 (02/12/2026): the Codex accessible kits (design/kits-v1) behind `?kitsV1=1`. Off by default; the flag-off identity of soccer and
// basketball is proven in the browser (tools/kits-v1-browser.mjs, verification/kits-v1-wire/). Here: the flag, the outfits, the runtime copy,
// the offline packs, and the pack's body loading through the v3 path with the clothes mesh found and dressed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as T from '../workout/island/vendor/three.module.js';
import {GLTFLoader} from '../workout/island/vendor/GLTFLoader.js';
import {clone as cloneSkinned} from '../workout/island/vendor/SkeletonUtils.js';
import {kitsV1Enabled, kitsV1PairIndex, kitsV1Outfit, kitsV1Colors, KITS_V1, loadKitsV1Bodies, kitsV1TextileMeshes, createKitsV1Wardrobe} from '../workout/island/minigames/kits-v1.mjs';
import {createAthleteV3Instance, loadAthleteV3} from '../workout/island/minigames/athlete-body-v3.mjs?v=island-v2-20261107-39';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../workout/island');
const manifest = JSON.parse(await readFile(path.join(island, 'offline-manifest.json'), 'utf8'));

test('kits v1: off unless ?kitsV1=1; the pair comes from ?kitsV1Pair=1..8', () => {
  for (const s of ['', '?kitsV1=0', '?kitsV1=true', '?kitsV1Pair=3']) assert.equal(kitsV1Enabled(s), false, s);
  assert.equal(kitsV1Enabled('?kitsV1=1'), true);
  assert.equal(kitsV1PairIndex(''), 0);
  assert.equal(kitsV1PairIndex('?kitsV1Pair=8'), 7);
  for (const bad of ['0', '9', '2.5', 'x']) assert.equal(kitsV1PairIndex('?kitsV1Pair=' + bad), 0, bad);
});

test('kits v1: team 0 wears the light outfit, the opponent the dark one, with the pack file names and colours', () => {
  const home = kitsV1Outfit('soccer', 0, ''), away = kitsV1Outfit('soccer', 1, '');
  assert.deepEqual([home.texture, away.texture], ['textures/soccer-01-a.png', 'textures/soccer-01-b.png']);
  assert.deepEqual(kitsV1Colors('soccer', 0, ''), ['#fff0c9', '#b9a781']);
  assert.equal(kitsV1Outfit('hoops', 1, '?kitsV1Pair=7').texture, 'textures/hoops-07-b.png');
  assert.throws(() => kitsV1Outfit('tennis', 0, ''));
  const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  for (const sport of Object.keys(KITS_V1)) for (let i = 0; i < 8; i++) {
    const [, a, b] = KITS_V1[sport].pairs[i], ratio = (lum(a[0]) + 0.05) / (lum(b[0]) + 0.05);
    assert.ok(ratio >= 3, `${sport} pair ${i + 1}: shirts ${ratio.toFixed(2)}:1`);
  }
});

test('kits v1: the runtime copy holds the two bodies and the 32 atlases only, and both are in the offline packs', async () => {
  assert.deepEqual((await readdir(path.join(island, 'assets/kits-v1'))).sort(), ['models', 'textures']);
  assert.deepEqual((await readdir(path.join(island, 'assets/kits-v1/models'))).sort(), ['soccer.glb', 'wing.glb']);
  const textures = (await readdir(path.join(island, 'assets/kits-v1/textures'))).sort();
  assert.equal(textures.length, 32);
  for (const [game, sport, model] of [['soccer', 'soccer', 'soccer'], ['hoops', 'hoops', 'wing']]) {
    assert.ok(manifest.games[game].includes(`assets/kits-v1/models/${model}.glb`), game);
    for (let i = 1; i <= 8; i++) for (const side of 'ab') {
      const f = `textures/${sport}-${String(i).padStart(2, '0')}-${side}.png`;
      assert.ok(textures.includes(f.slice(9)), f);
      assert.ok(manifest.games[game].includes('assets/kits-v1/' + f), game + ' ' + f);
      const png = await readFile(path.join(island, 'assets/kits-v1', f));
      assert.equal(png.readUInt32BE(16), 256); assert.equal(png.readUInt32BE(20), 256);
    }
  }
});

const parse = async url => {
  globalThis.self ??= globalThis;
  const b = await readFile(fileURLToPath(url));
  return new Promise((resolve, reject) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '', resolve, reject));
};

test('kits v1: the pack body loads through the v3 path (own cache, v3 hair), keeps AthleteFull only, and the clothes mesh is dressed', async () => {
  const src = await loadKitsV1Bodies(parse, {T, bodies: ['soccer', 'guard', 'wing', 'center']});
  assert.equal(src.kitsV1, true); assert.equal(src.v3, true);
  const v3 = await loadAthleteV3(parse, {T, bodies: ['soccer']});
  assert.notEqual(v3.bodies.soccer.scene, src.bodies.soccer.scene, 'the v3 cache is not shared');
  assert.equal(src.bodies.wing.scene, src.bodies.center.scene, 'guard / wing / centre share wing.glb');
  for (const id of ['soccer', 'wing']) {
    assert.equal(src.bodies[id].scene.getObjectByName('AthleteLOD'), undefined, id);
    assert.ok(src.bodies[id].scene.getObjectByName('AthleteFull'), id);
  }
  const inst = createAthleteV3Instance(T, src, {bodyId: 'soccer', cloneRig: cloneSkinned, appearance: {skin: '#c08a68', hair: '#1f1712', hairStyle: 'buzz'},
    kit: {primary: '#fff0c9', secondary: '#b9a781'}, style: 'soccer', number: 7});
  const textile = kitsV1TextileMeshes(inst);
  assert.equal(textile.length, 1, 'one clothes mesh');
  assert.ok(inst.meshes.full.some(m => !m.geometry.attributes.uv && !m.userData.v22Hair), 'skin / shoes mesh stays on vertex colours');
  // the wardrobe: a texture that loads synchronously stands in for TextureLoader
  const made = [];
  const orig = T.TextureLoader.prototype.load;
  T.TextureLoader.prototype.load = function (url, onLoad) { const t = new T.Texture(); t.userData.url = url; onLoad(t); return t; };
  try {
    const wardrobe = createKitsV1Wardrobe(T, {track: x => (made.push(x), x), base: 'kits/'});
    const dressed = wardrobe.dress(inst, kitsV1Outfit('soccer', 0, ''));
    assert.equal(dressed.ready(), true);
    assert.equal(textile[0].material.name, 'kits_v1_textile');
    assert.equal(textile[0].material.map.userData.url, 'kits/textures/soccer-01-a.png');
    assert.equal(textile[0].material.map.flipY, false);
    assert.equal(textile[0].material.map.colorSpace, T.SRGBColorSpace);
    const again = createAthleteV3Instance(T, src, {bodyId: 'soccer', cloneRig: cloneSkinned, appearance: {}, kit: {}, style: 'soccer'});
    wardrobe.dress(again, kitsV1Outfit('soccer', 0, ''));
    assert.equal(kitsV1TextileMeshes(again)[0].material, textile[0].material, 'one material per outfit');
    assert.equal(made.length, 2, 'one texture + one material');
    wardrobe.dispose(); again.dispose();
  } finally { T.TextureLoader.prototype.load = orig; }
  inst.dispose();
});
