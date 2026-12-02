// Game transitions (v25.12): the Codex package design/game-transitions-v1 behind `?gameTransitions=1` (off by default).
// Here: the flag, the runtime copy (byte-identical, no import from design/), the offline lists, the CSS budget (transform and
// opacity only, reduced motion) and that app.mjs reaches the module only behind the flag. The browser check is
// workout/island/tools/content-v25-12-browser.mjs (verification/content-v25-12/).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {transitionsOn, isTransitionGame, rewardOf} from '../workout/island/ui/game-transitions.mjs';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../workout/island');
const read = p => readFile(path.join(island, p), 'utf8');
const manifest = JSON.parse(await read('offline-manifest.json'));

test('game transitions: off unless ?gameTransitions=1', () => {
  for (const s of ['', '?gameTransitions=0', '?gameTransitions=true', '?gameTransitions', '?x=1']) assert.equal(transitionsOn(s), false, s);
  assert.equal(transitionsOn('?gameTransitions=1'), true);
  assert.equal(transitionsOn(undefined), false);
});

test('game transitions: the nine HOWTO games only; catchCriminal keeps the existing path', () => {
  for (const id of ['soccer', 'streetSlam', 'tennis', 'islandRacing', 'alpineRush', 'fireRescue', 'alienDefense', 'navalDuel', 'boarDefense']) assert.ok(isTransitionGame(id), id);
  for (const id of ['catchCriminal', 'toString', '__proto__', '', undefined]) assert.equal(isTransitionGame(id), false, String(id));
});

test('game transitions: reward = stars 0..3 and a prize only when money, parts or a certificate were really received', () => {
  assert.deepEqual(rewardOf({stars: 2, money: 0, parts: 0}), {stars: 2, hasReward: false});
  assert.deepEqual(rewardOf({stars: 7, money: 30}), {stars: 3, hasReward: true});
  assert.deepEqual(rewardOf({stars: -1, parts: 1}), {stars: 0, hasReward: true});
  assert.deepEqual(rewardOf({stars: '1', certificate: {id: 'x'}}), {stars: 1, hasReward: true});
  assert.deepEqual(rewardOf(null), {stars: 0, hasReward: false});
});

test('game transitions: the runtime copy is the four package files, byte for byte, and in the offline lists', async () => {
  const files = (await readdir(path.join(island, 'assets/game-transitions-v1'))).sort();
  assert.deepEqual(files, ['icons.svg', 'transitions.css', 'transitions.mjs', 'visuals.svg']);
  for (const f of files) assert.equal(await read('assets/game-transitions-v1/' + f), await read('design/game-transitions-v1/' + f), f);
  for (const f of ['icons.svg', 'visuals.svg']) assert.ok(manifest.games.city.includes('assets/game-transitions-v1/' + f), f);
  for (const f of ['assets/game-transitions-v1/transitions.mjs', 'assets/game-transitions-v1/transitions.css', 'ui/game-transitions.mjs', 'ui/game-transitions.css'])
    assert.ok(manifest.shell.includes(f), f);
});

test('game transitions: no runtime import from design/, and app.mjs reaches the module only behind the flag', async () => {
  for (const f of ['ui/game-transitions.mjs', 'assets/game-transitions-v1/transitions.mjs'])
    assert.doesNotMatch(await read(f), /from\s+['"][^'"]*design\//, f);
  const app = await read('app.mjs');
  const lines = app.split('\n').filter(l => l.includes('game-transitions'));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /query\.get\('gameTransitions'\) === '1'\) import\(/);
  for (const f of ['ui/activity.mjs', 'ui/game-shell.mjs', 'ui/how-to.mjs', 'ui/boot-splash.mjs', 'ui/boot-splash-start.mjs'])
    assert.doesNotMatch(await read(f), /game-transitions|gameTransitions/, f);
});

test('game transitions: animations move transform and opacity only, and reduced motion stops them', async () => {
  for (const f of ['assets/game-transitions-v1/transitions.css', 'ui/game-transitions.css']) {
    const css = await read(f);
    for (const [, body] of css.matchAll(/@keyframes[^{]+\{((?:[^{}]*\{[^}]*\})*)\s*\}/g))
      for (const [, decls] of body.matchAll(/\{([^}]*)\}/g))
        for (const d of decls.split(';').map(x => x.trim()).filter(Boolean)) assert.match(d, /^(transform|opacity)\s*:/, `${f}: ${d}`);
    for (const [, value] of css.matchAll(/transition\s*:\s*([^;}]+)/g)) assert.match(value, /^(transform|none)\b/, `${f}: transition ${value}`);
  }
  assert.match(await read('assets/game-transitions-v1/transitions.css'), /prefers-reduced-motion: reduce[\s\S]*animation: none/);
});
