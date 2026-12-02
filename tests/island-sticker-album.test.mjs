// Sticker album (v25.12): the Codex package design/sticker-album-v1 behind `?stickerAlbum=1` (off by default).
// Here: the flag, the album state (own key, ids only, placed ⊆ earned, union, safe to place twice), eligibility from a real
// save shape, the runtime copy (byte-identical, no import from design/), the offline lists and app.mjs reaching it only behind the flag.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ALBUM_KEY, stickerAlbumOn, readAlbum, mergeEarned, placeSticker, writeAlbum} from '../workout/island/ui/sticker-album.mjs';
import {eligibleIds} from '../workout/island/assets/sticker-album-v1/eligibility.mjs';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../workout/island');
const read = p => readFile(path.join(island, p), 'utf8');
const manifest = JSON.parse(await read('offline-manifest.json'));
const album = JSON.parse(await read('assets/sticker-album-v1/achievements.json'));
const memory = (init = {}) => { const m = new Map(Object.entries(init)); return {getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m}; };

test('sticker album: off unless ?stickerAlbum=1; its own key', () => {
  for (const s of ['', '?stickerAlbum=0', '?stickerAlbum=true', '?x=1']) assert.equal(stickerAlbumOn(s), false, s);
  assert.equal(stickerAlbumOn('?stickerAlbum=1'), true);
  assert.equal(ALBUM_KEY, 'island.stickerAlbum.v1');
});

test('sticker album: state is ids only; unknown ids, duplicates and placed-but-not-earned are dropped; broken values read as empty', () => {
  const known = new Set(album.stickers.map(s => s.id));
  const s = memory({[ALBUM_KEY]: JSON.stringify({version: 1, earnedIds: ['soccer.ball', 'soccer.ball', 'nope', 3], placedIds: ['soccer.ball', 'tennis.racket']})});
  assert.deepEqual(readAlbum(s, known), {version: 1, earnedIds: ['soccer.ball'], placedIds: ['soccer.ball']});
  for (const bad of ['{', '[]', '{"version":2,"earnedIds":["soccer.ball"]}', 'null']) assert.deepEqual(readAlbum(memory({[ALBUM_KEY]: bad}), known), {version: 1, earnedIds: [], placedIds: []}, bad);
  assert.deepEqual(readAlbum(memory(), known), {version: 1, earnedIds: [], placedIds: []});
});

test('sticker album: earned is a union that never shrinks; placing is idempotent and only for earned stickers', () => {
  let a = mergeEarned({version: 1, earnedIds: ['soccer.ball'], placedIds: []}, ['tennis.racket']);
  assert.deepEqual(a.earnedIds, ['soccer.ball', 'tennis.racket']);
  a = mergeEarned(a, []);
  assert.deepEqual(a.earnedIds, ['soccer.ball', 'tennis.racket']);
  assert.equal(placeSticker(a, 'space.capsule'), a);
  const b = placeSticker(a, 'soccer.ball');
  assert.deepEqual(b.placedIds, ['soccer.ball']);
  assert.equal(placeSticker(b, 'soccer.ball'), b);
  const s = memory({'island.v1': '{"version":19}'});
  assert.equal(writeAlbum(s, b), true);
  assert.deepEqual(JSON.parse(s.map.get(ALBUM_KEY)), {version: 1, earnedIds: ['soccer.ball', 'tennis.racket'], placedIds: ['soccer.ball']});
  assert.equal(s.map.get('island.v1'), '{"version":19}', 'the save is not touched');
  assert.equal(writeAlbum({setItem() { throw new Error('quota'); }}, b), false);
});

test('sticker album: eligibility from a save shape (a new save earns nothing; a soccer win earns the ball)', () => {
  assert.deepEqual(eligibleIds(album, {version: 19, minigameWins: {}, minigameProgress: {}, completedMissions: [], city: {claimedGoals: []}}), []);
  const won = eligibleIds(album, {version: 19, minigameWins: {soccer: 1}, minigameProgress: {soccer: {stars: [3, 2]}}});
  assert.ok(won.includes('soccer.ball'));
  assert.ok(won.every(id => id.startsWith('soccer.')));
  assert.equal(album.stickers.length, 60);
  assert.equal(album.pages.length, 6);
});

test('sticker album: runtime copy is byte-identical, in the offline lists, and reached only behind the flag', async () => {
  const walk = async d => (await Promise.all((await readdir(path.join(island, d), {withFileTypes: true})).map(e => (e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name])))).flat();
  const files = await walk('assets/sticker-album-v1');
  assert.equal(files.filter(f => f.endsWith('.svg')).length, 66);
  for (const f of files) {
    const src = f.endsWith('eligibility.mjs') ? 'design/sticker-album-v1/tools/eligibility.mjs' : f.replace('assets/', 'design/');
    assert.equal(await read(f), await read(src), f);
    if (/\.(svg|json)$/.test(f)) assert.ok(manifest.games.city.includes(f), f);
  }
  for (const f of ['ui/sticker-album.mjs', 'ui/sticker-album.css', 'assets/sticker-album-v1/animation.css', 'assets/sticker-album-v1/eligibility.mjs']) assert.ok(manifest.shell.includes(f), f);
  assert.doesNotMatch(await read('ui/sticker-album.mjs'), /from\s+['"][^'"]*design\//);
  const lines = (await read('app.mjs')).split('\n').filter(l => l.includes('sticker-album'));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /query\.get\('stickerAlbum'\) === '1'\) import\(/);
  for (const f of ['engine/persistence.mjs', 'engine/engine.mjs', 'engine/save-guard.mjs']) assert.doesNotMatch(await read(f), /stickerAlbum/, f);
});
