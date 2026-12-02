// Logic puzzles (v25.12): the Codex bank design/logic-puzzles-v1 as a sixth learning-v3 subject behind `?logicPuzzles=1`
// (off by default). Here: the flag, every bank row converted, the drawn option cards where the buttons are laid, the
// selector serving the subject with the drawn order kept, the runtime copy (600 SVG from the archive, byte-identical),
// the offline lists and app.mjs reaching it only behind the flag (the v3 path is unchanged without it).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {logicPuzzlesOn, toQuestion, loadLogicBank, resetLogicCache, OPTION_BOXES, KINDS, DOMAINS_WITH_LOGIC, LOGIC, installLearningV3} from '../workout/island/assets/logic-puzzles-v1/src/integration.mjs';
import {V3_DOMAINS} from '../workout/island/assets/learning-v3/src/bank.mjs';
import {createAdaptiveSelector} from '../workout/island/assets/learning-v2/src/adaptive.mjs';
import {V2_STATIONS} from '../workout/island/assets/learning-v2/src/integration-runtime.mjs';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../workout/island');
const read = p => readFile(path.join(island, p), 'utf8');
const manifest = JSON.parse(await read('offline-manifest.json'));
const bank = JSON.parse(await read('assets/logic-puzzles-v1/puzzles.json'));

test('logic puzzles: off unless ?logicPuzzles=1', () => {
  for (const s of ['', '?logicPuzzles=0', '?logicPuzzles=true', '?learningV3=1']) assert.equal(logicPuzzlesOn(s), false, s);
  assert.equal(logicPuzzlesOn('?logicPuzzles=1'), true);
});

test('logic puzzles: all 600 rows become questions, 100 per age, eight kinds, the answer index matches the bank letter', () => {
  const qs = bank.puzzles.map(toQuestion);
  assert.equal(qs.filter(Boolean).length, 600);
  for (let age = 7; age <= 12; age++) assert.equal(qs.filter(q => q.age === age).length, 100, String(age));
  assert.deepEqual([...new Set(qs.map(q => q.topic))].sort(), Object.keys(KINDS).sort());
  for (const [i, q] of qs.entries()) {
    assert.equal(q.domain, LOGIC); assert.equal(q.options.length, 4); assert.equal(q.speech.options.length, 4);
    assert.equal('abcd'[q.answer], bank.puzzles[i].answer, q.id);
    assert.ok(q.prompt && q.hint && q.speech.prompt, q.id);
  }
  assert.equal(toQuestion({...bank.puzzles[0], answer: 'e'}), null);
  assert.equal(toQuestion({...bank.puzzles[0], type: 'riddle'}), null);
  assert.equal(toQuestion({...bank.puzzles[0], svg: '../x.svg'}), null);
});

test('logic puzzles: every SVG draws the four option cards where the buttons are laid (a..d, left to right)', async () => {
  const files = (await readdir(path.join(island, 'assets/logic-puzzles-v1/svg'))).sort();
  assert.equal(files.length, 600);
  assert.deepEqual(files, bank.puzzles.map(p => p.svg).sort());
  for (const f of files) {
    const svg = await read('assets/logic-puzzles-v1/svg/' + f);
    assert.match(svg, /viewBox="0 0 640 400"/, f);
    assert.doesNotMatch(svg, /<script|<text|href="(?!#)/i, f);
    for (const [i, id] of ['a', 'b', 'c', 'd'].entries()) {
      const box = OPTION_BOXES[i];
      const m = svg.match(new RegExp(`<g id="${id}" transform="translate\\((\\d+) (\\d+)\\)"><rect x="0" y="0" width="(\\d+)" height="(\\d+)"`));
      assert.ok(m, `${f} ${id}`);
      assert.deepEqual(m.slice(1).map(Number), [box.x * 640, box.y * 400, box.w * 640, box.h * 400].map(v => Math.round(v)), `${f} ${id}`);
    }
  }
});

test('logic puzzles: the bank loads lazily once; the selector serves the subject by age; the drawn order is never rearranged', async () => {
  resetLogicCache();
  let calls = 0;
  const fetchFn = async url => { calls++; assert.match(String(url), /assets\/logic-puzzles-v1\/puzzles\.json/); return {ok: true, json: async () => bank}; };
  const qs = await loadLogicBank({fetchFn}); await loadLogicBank({fetchFn});
  assert.equal(calls, 1); assert.equal(qs.length, 600);
  assert.deepEqual(DOMAINS_WITH_LOGIC, [...V3_DOMAINS, LOGIC]);
  const sel = createAdaptiveSelector(qs, {age: 8, domains: DOMAINS_WITH_LOGIC, random: () => 0});
  for (let i = 0; i < 20; i++) { const q = sel.select({domains: [LOGIC]}); assert.ok(q && Math.abs(q.age - 8) <= 1, q?.id); }
  // installLearningV3 with the logic bank: a round in the logic subject keeps option order and answer from the bank.
  const state = {learning: {age: 8, v2: {age: 8}}, buildings: [{id: 'b1', typeId: V2_STATIONS.puzzles.building}], claimedRewards: [], money: 0};
  const engine = {state, now: () => 0, registry: {buildings: new Map()}, setLearningAge: () => ({ok: true}), subscribe: () => () => {}, isMinigameActive: () => false};
  engine.learningV2 = installLearningV3(engine, {changed: () => true, load: async () => qs, random: () => 0.3});
  await engine.learningV2.prepare();
  const started = engine.learningV2.startRound('puzzles', LOGIC);
  assert.equal(started.ok, true, JSON.stringify(started));
  const q = engine.learningV2.current().question, row = bank.puzzles.find(p => p.id === q.id);
  assert.equal('abcd'[q.answer], row.answer); assert.deepEqual(q.options, ['1', '2', '3', '4']);
  assert.ok(Object.keys(state.learning.v2.adaptiveV3.subjects).includes(LOGIC));
  resetLogicCache();
});

test('logic puzzles: runtime copy = puzzles.json and the 600 SVG of the archive, byte for byte; offline lists; flag-only path in app.mjs', async () => {
  assert.equal(await read('assets/logic-puzzles-v1/puzzles.json'), await read('design/logic-puzzles-v1/puzzles.json'));
  const listing = execFileSync('python3', ['-I', '-c', 'import sys,zipfile,hashlib\nz=zipfile.ZipFile(sys.argv[1])\nfor n in sorted(z.namelist()): print(n, hashlib.sha256(z.read(n)).hexdigest())', path.join(island, 'design/logic-puzzles-v1/puzzles-svg.zip')], {encoding: 'utf8'}).trim().split('\n');
  assert.equal(listing.length, 600);
  const {createHash} = await import('node:crypto');
  for (const line of listing) {
    const [name, hash] = line.split(' ');
    assert.equal(createHash('sha256').update(await readFile(path.join(island, 'assets/logic-puzzles-v1/svg', name))).digest('hex'), hash, name);
    assert.ok(manifest.games.city.includes('assets/logic-puzzles-v1/svg/' + name), name);
  }
  assert.ok(manifest.games.city.includes('assets/logic-puzzles-v1/puzzles.json'));
  for (const f of ['assets/logic-puzzles-v1/src/integration.mjs', 'assets/logic-puzzles-v1/src/integration.css']) assert.ok(manifest.shell.includes(f), f);
  assert.doesNotMatch(await read('assets/logic-puzzles-v1/src/integration.mjs'), /from\s+['"][^'"]*design\//);
  const app = await read('app.mjs');
  assert.match(app, /const logicPuzzles = query\.get\('logicPuzzles'\) === '1';/);
  assert.match(app, /const learningV3 = learningV3Base && logicPuzzles\s+\? await import\('\.\/assets\/logic-puzzles-v1\/src\/integration\.mjs/);
  assert.match(app, /learningV2 && \(logicPuzzles \|\| query\.get\('learningV3'\) === '1'\s+\? await import/);
  for (const f of ['assets/learning-v3/src/integration.mjs', 'assets/learning-v3/src/bank.mjs', 'assets/learning-v2/src/integration.mjs']) assert.doesNotMatch(await read(f), /logic-puzzles|logicPuzzles/, f);
});
