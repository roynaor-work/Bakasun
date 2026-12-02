// Wardrobe (v25.12): the Codex package design/avatar-wardrobe-v1 behind `?wardrobe=1` (off by default).
// Here: the flag, the own key (owned/worn cleaned against the catalogue), buying through the existing coin balance (no schema
// change, never below zero, never during a game, nothing spent when the wardrobe cannot be written), the decals on the real
// city avatar bones (kid-full.glb), the runtime copy and app.mjs reaching it only behind the flag.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as T from '../workout/island/vendor/three.module.js';
import {GLTFLoader} from '../workout/island/vendor/GLTFLoader.js';
import {WARDROBE_KEY, SLOTS, wardrobeOn, readWardrobe, writeWardrobe, buyItem, wearItem, createAvatarDressing} from '../workout/island/ui/wardrobe.mjs';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../workout/island');
const read = p => readFile(path.join(island, p), 'utf8');
const manifest = JSON.parse(await read('offline-manifest.json'));
const {items} = JSON.parse(await read('assets/avatar-wardrobe-v1/wardrobe.json'));
const anchors = JSON.parse(await read('assets/avatar-wardrobe-v1/anchors.json'));
const memory = (init = {}) => { const m = new Map(Object.entries(init)); return {getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m}; };
const engineWith = (money, active = false) => { let saves = 0; return {state: {money, version: 19}, save() { saves++; return true; }, isMinigameActive: () => active, saves: () => saves}; };
const empty = {version: 1, owned: [], worn: {head: null, accessory: null, shoes: null, ball: null}};

test('wardrobe: off unless ?wardrobe=1; 38 items priced 60..160 coins in four slots', () => {
  for (const s of ['', '?wardrobe=0', '?wardrobe=true']) assert.equal(wardrobeOn(s), false, s);
  assert.equal(wardrobeOn('?wardrobe=1'), true);
  assert.equal(WARDROBE_KEY, 'island.wardrobe.v1');
  assert.equal(items.length, 38);
  for (const i of items) { assert.ok(SLOTS.includes(i.slot), i.id); assert.ok(i.priceCoins >= 60 && i.priceCoins <= 160, i.id); }
});

test('wardrobe: stored state is cleaned (unknown ids, worn not owned, worn in the wrong slot)', () => {
  const s = memory({[WARDROBE_KEY]: JSON.stringify({version: 1, owned: ['sun-cap', 'sun-cap', 'nope', 'high-top'], worn: {head: 'sun-cap', shoes: 'sun-cap', ball: 'pitch-panels', accessory: 7}})});
  assert.deepEqual(readWardrobe(s, items), {version: 1, owned: ['sun-cap', 'high-top'], worn: {head: 'sun-cap', accessory: null, shoes: null, ball: null}});
  for (const bad of ['{', 'null', '{"version":2,"owned":["sun-cap"]}']) assert.deepEqual(readWardrobe(memory({[WARDROBE_KEY]: bad}), items), empty, bad);
});

test('wardrobe: buying spends island coins through the existing balance and save, once', () => {
  const engine = engineWith(500), storage = memory();
  const r = buyItem({engine, storage, items, state: empty, id: 'sun-cap'});
  const price = items.find(i => i.id === 'sun-cap').priceCoins;
  assert.equal(r.ok, true); assert.equal(engine.state.money, 500 - price); assert.equal(engine.saves(), 1);
  assert.deepEqual(r.state.owned, ['sun-cap']); assert.equal(r.state.worn.head, 'sun-cap');
  assert.deepEqual(JSON.parse(storage.map.get(WARDROBE_KEY)).owned, ['sun-cap']);
  assert.deepEqual(Object.keys(engine.state).sort(), ['money', 'version'], 'no new field in the save');
  const again = buyItem({engine, storage, items, state: r.state, id: 'sun-cap'});
  assert.equal(again.ok, true); assert.equal(engine.state.money, 500 - price, 'owned: no second charge');
});

test('wardrobe: no purchase below zero, during a game, for unknown items, or when the wardrobe key cannot be written', () => {
  for (const [engine, id, reason] of [[engineWith(10), 'sun-cap', 'reason.money'], [engineWith(999, true), 'sun-cap', 'reason.gameBusy'], [engineWith(999), 'nope', 'reason.invalid']]) {
    const before = engine.state.money, r = buyItem({engine, storage: memory(), items, state: empty, id});
    assert.deepEqual([r.ok, r.reason], [false, reason]); assert.equal(engine.state.money, before); assert.equal(engine.saves(), 0);
  }
  const engine = engineWith(999), r = buyItem({engine, storage: {setItem() { throw new Error('quota'); }}, items, state: empty, id: 'sun-cap'});
  assert.equal(r.ok, false); assert.equal(engine.state.money, 999); assert.equal(engine.saves(), 0);
  assert.equal(writeWardrobe({setItem() { throw new Error('quota'); }}, empty), false);
});

test('wardrobe: wearing only what is owned, in its own slot; null = the base look', () => {
  const owned = {...empty, owned: ['sun-cap', 'high-top']};
  assert.equal(wearItem(owned, items, 'head', 'sun-cap').worn.head, 'sun-cap');
  assert.equal(wearItem(owned, items, 'shoes', 'sun-cap'), owned);
  assert.equal(wearItem(owned, items, 'head', 'bob'), owned);
  assert.equal(wearItem({...owned, worn: {...owned.worn, head: 'sun-cap'}}, items, 'head', null).worn.head, null);
});

test('wardrobe: decals attach to the real city avatar bones (kid-full.glb) and come off cleanly', async () => {
  globalThis.self ??= globalThis;
  const b = await readFile(path.join(island, 'assets/kid-full.glb'));
  const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '', resolve, reject));
  const root = gltf.scene;
  const loader = {load: url => { const t = new T.Texture(); t.userData.url = url; return t; }};
  const dressing = createAvatarDressing(anchors.profiles.kid, {loader});
  const pick = id => items.find(i => i.id === id);
  const count = () => { let n = 0; root.traverse(o => { if (o.name === 'wardrobe-v1') n++; }); return n; };
  const n = dressing.dress(root, [pick('sun-cap'), pick('high-top'), pick('wrist-wide'), pick('pitch-panels')]);
  assert.equal(n, 5, 'hat + two shoes + wrist + ball'); assert.equal(count(), 5);
  for (const surface of anchors.profiles.kid.shoes.surfaces) assert.equal(root.getObjectByName(surface).visible, false, surface);
  assert.equal(root.getObjectByName('Head').children.filter(o => o.name === 'wardrobe-v1').length, 1);
  assert.match(root.getObjectByName('Head').children.find(o => o.name === 'wardrobe-v1').material.map.userData.url, /assets\/avatar-wardrobe-v1\/assets\/head\/sun-cap\.svg$/);
  dressing.dress(root, [pick('court-classic')]);
  assert.equal(count(), 1, 'a new look replaces the old one');
  for (const surface of anchors.profiles.kid.shoes.surfaces) assert.equal(root.getObjectByName(surface).visible, true, surface);
  dressing.dispose(); assert.equal(count(), 0);
});

test('wardrobe: runtime copy is byte-identical (no preview sprites), in the offline lists, reached only behind the flag', async () => {
  const walk = async d => (await Promise.all((await readdir(path.join(island, d), {withFileTypes: true})).map(e => (e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name])))).flat();
  const files = await walk('assets/avatar-wardrobe-v1');
  assert.equal(files.length, 40);
  assert.ok(files.every(f => /\.(svg|json)$/.test(f)));
  for (const f of files) { assert.equal(await read(f), await read(f.replace('assets/avatar-wardrobe-v1', 'design/avatar-wardrobe-v1')), f); assert.ok(manifest.games.city.includes(f), f); }
  for (const i of items) assert.ok(files.includes('assets/avatar-wardrobe-v1/' + i.svg), i.id);
  for (const f of ['ui/wardrobe.mjs', 'ui/wardrobe.css']) assert.ok(manifest.shell.includes(f), f);
  assert.doesNotMatch(await read('ui/wardrobe.mjs'), /from\s+['"][^'"]*design\//);
  const lines = (await read('app.mjs')).split('\n').filter(l => l.includes('wardrobe.mjs'));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /query\.get\('wardrobe'\) === '1'\) import\(/);
  for (const f of ['engine/persistence.mjs', 'engine/engine.mjs', 'view/avatar.mjs']) assert.doesNotMatch(await read(f), /wardrobe/i, f);
});
