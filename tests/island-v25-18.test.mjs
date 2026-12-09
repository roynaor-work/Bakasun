// v25.18 (09/12/2026): ?kidsPrivacy=1, Roy's privacy decisions 4-8 of 07/12/2026 behind one flag that is off by default.
// The browser checks are in workout/island/tools/v25-18-browser.mjs (verification/v25-18).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const island = path.join(repo, 'workout/island');
const read = file => readFile(path.join(island, file), 'utf8');
const load = file => import(pathToFileURL(path.join(island, file)).href);
const noArabic = text => assert.doesNotMatch(text, /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/, 'no Arabic');
const noBang = text => assert.doesNotMatch(text.replace(/!==|!=|!\w|!\(|!\[|!\./g, ''), /[א-ת][^'"`\n]*!/, 'no exclamation marks in Hebrew copy');

function memory(entries = []) {
  const map = new Map(entries);
  return { map, get length() { return map.size; }, key: i => [...map.keys()][i] ?? null, getItem: k => map.has(k) ? map.get(k) : null,
    setItem: (k, v) => { map.set(k, String(v)); }, removeItem: k => { map.delete(k); } };
}
const FOREIGN = [['kidfit.profile', '{"name":"x"}'], ['kidfit.cloudVids', '[]'], ['bakasun.ask', '1'], ['bakasun-files', 'f'], ['bakasun.cloud', 'c'], ['north.cart', '[]'], ['sb-auth', 't'], ['islandish', 'no']];
const OWN = [['island.v1', '{}'], ['island.v1.corrupt.123', '{}'], ['island.sound', 'off'], ['island.saveGuard.v1', '{}'], ['island.startLevel.v1', '{"version":1,"level":"medium"}'],
  ['island.adaptiveDifficulty.v1', '{}'], ['island.alpine.v1.rules-v241-0011223344556677', '{}'], ['island.cityProgress.v1', '{}'], ['boar-island-v1', '{}'], ['boar-island-quality', 'low'],
  ['bakasun-progress-board-v1', '{}'], ['island.offline.status', '{}']];

// ---- the flag -----------------------------------------------------------------------------------------------------------------------
test('kidsPrivacy: on only with =1 (last value wins); levelSearch returns the very same string without it', async () => {
  const {kidsPrivacyOn, levelSearch} = await load('kids-privacy.mjs');
  for (const s of ['', '?kidsPrivacy=0', '?kidsPrivacy=true', '?kidsprivacy=1', '?kidsPrivacy=1&kidsPrivacy=0', '?dev=1']) {
    assert.equal(kidsPrivacyOn(s), false, s);
    assert.equal(levelSearch(s, memory([['island.startLevel.v1', '{"version":1,"level":"easy"}']])), s, s + ': same string');
  }
  assert.equal(kidsPrivacyOn('?kidsPrivacy=1'), true);
  assert.equal(kidsPrivacyOn('?kidsPrivacy=0&kidsPrivacy=1'), true);
  assert.equal(kidsPrivacyOn(), false, 'no address (Node, headless tools): off');
});

// ---- 6: the start level -------------------------------------------------------------------------------------------------------------
test('level: easy is the default and maps to the 6-8 switches; medium and challenging; the address always wins', async () => {
  const {levelSearch, readStartLevel, storedStartLevel, saveStartLevel, START_LEVEL_KEY, LEVEL_LABELS} = await load('kids-privacy.mjs');
  const params = s => Object.fromEntries(new URLSearchParams(s));
  const empty = memory();
  assert.equal(readStartLevel(empty), 'easy'); assert.equal(storedStartLevel(empty), null);
  assert.deepEqual(params(levelSearch('?kidsPrivacy=1', empty)), {kidsPrivacy: '1', kidsLevelV2: '1', kidsControls: '1', kidsControlsAge: '7', adaptiveEase: '1'});
  const store = memory();
  assert.equal(saveStartLevel('medium', store), true); assert.equal(store.getItem(START_LEVEL_KEY), '{"version":1,"level":"medium"}');
  assert.deepEqual(params(levelSearch('?kidsPrivacy=1', store)), {kidsPrivacy: '1', kidsControls: '1', kidsControlsAge: '9', adaptiveEase: '1'});
  saveStartLevel('challenging', store);
  assert.deepEqual(params(levelSearch('?kidsPrivacy=1', store)), {kidsPrivacy: '1', adaptiveEase: '1'});
  assert.equal(saveStartLevel('age9', store), false, 'only the three levels');
  assert.equal(readStartLevel(memory([[START_LEVEL_KEY, '{"version":1,"level":"hard"}']])), 'easy', 'unknown value = easy');
  assert.equal(readStartLevel(memory([[START_LEVEL_KEY, 'not json']])), 'easy');
  assert.deepEqual(params(levelSearch('?kidsPrivacy=1&adaptiveEase=0&kidsControlsAge=11', empty)),
    {kidsPrivacy: '1', adaptiveEase: '0', kidsControlsAge: '11', kidsLevelV2: '1', kidsControls: '1'});
  assert.deepEqual(LEVEL_LABELS, {easy: 'קלה', medium: 'בינונית', challenging: 'מאתגרת'});
});

test('level: the existing readers see the start level only with the flag (kidsControls, adaptiveEase, kidsLevelV2 tuning)', async () => {
  const {kidsControls} = await load('minigames/kids-controls.mjs');
  const {adaptiveEaseOn} = await load('minigames/adaptive-ease.mjs');
  const {applyKidsLevel} = await load('minigames/kids-level.mjs');
  assert.equal(kidsControls(''), null); assert.equal(kidsControls('?kidsPrivacy=0'), null);
  assert.equal(kidsControls('?kidsPrivacy=1').age, 7, 'easy = the age-7 touch profile');
  assert.equal(kidsControls('?kidsPrivacy=1&kidsControls=0'), null, 'an explicit switch wins');
  assert.equal(kidsControls('?kidsControls=1&kidsControlsAge=10').age, 10, 'without the flag as before');
  assert.equal(adaptiveEaseOn(''), false); assert.equal(adaptiveEaseOn('?kidsPrivacy=0'), false);
  assert.equal(adaptiveEaseOn('?kidsPrivacy=1'), true); assert.equal(adaptiveEaseOn('?kidsPrivacy=1&adaptiveEase=0'), false);
  const naval = () => ({minigames: {navalDuel: {levels: Array.from({length: 25}, () => ({base: {}}))}}});
  assert.equal(applyKidsLevel(naval(), '').minigames.navalDuel.levels[14].base.armor, .55);
  assert.equal(applyKidsLevel(naval(), '?kidsPrivacy=0').minigames.navalDuel.levels[14].base.armor, .55);
  assert.equal(applyKidsLevel(naval(), '?kidsPrivacy=1').minigames.navalDuel.levels[14].base.armor, .38, 'easy = kidsLevelV2');
  for (const file of ['minigames/alpine-runner-engine.mjs', 'minigames/racing-session.mjs', 'minigames/tennis-session.mjs'])
    assert.match(await read(file), /new URLSearchParams\(levelSearch\(globalThis\.location\?\.search/, file);
});

test('level: the choice sits beside the character on first run and in the parent window, both only with the flag', async () => {
  const ui = await read('ui/interface.mjs');
  assert.match(ui, /if \(kidsPrivacyOn\(\) && !this\.engine\.state\.avatar\.created\) \{ startLevel = readStartLevel\(\); content\.append\(this\.levelField\(startLevel,/);
  assert.match(ui, /start\.onclick = \(\) => \{ if \(startLevel\) this\.setStartLevel\(startLevel\); this\.engine\.setAvatar/);
  assert.match(ui, /const field = this\.levelField\(readStartLevel\(\), level => \{ this\.setStartLevel\(level\); this\.toast\('level\.saved'\); \}, 'parent\.levelHint'\);/);
  // the learning stations' exact-age buttons (4..12) give way to the level, which sets their start age
  assert.match(ui, /const age = modal\.querySelector\('fieldset\.learning-age'\);\s*if \(age\) age\.replaceWith\(field\); else controls\.before\(field\);/);
  assert.match(ui, /if \(v2\?\.setAge\) v2\.setAge\(age\); else this\.engine\.setLearningAge\?\.\(age\);/);
  const {LEARNING_AGE} = await load('kids-privacy.mjs');
  assert.deepEqual(LEARNING_AGE, {easy: 6, medium: 8, challenging: 10});
  assert.doesNotMatch(ui, /kidsControlsAge|גיל/, 'no age anywhere in the interface');
});

// ---- 5: the training-app links ------------------------------------------------------------------------------------------------------
test('training links: the three links to the separate training app are skipped with the flag; football practice stays', async () => {
  const src = await read('ui/city-access.mjs');
  assert.match(src, /const privacy=kidsPrivacyOn\(\);/);
  assert.match(src, /if\(!privacy\)for\(const \[title,detail,route\]of \[\['האימון של היום'/);
  assert.match(src, /dialog\.append\(button\('תרגול כדורגל בעיר','access-soccer-training',\(\)=>this\.games\.training\(\)\)\);/);
  const links = src.match(/new URL\('\.\.\/\.\.\/'\+route/g) || [];
  assert.equal(links.length, 1, 'the only way out to ../../ is the guarded loop');
});

// ---- 7: full reset ------------------------------------------------------------------------------------------------------------------
class FakeStorage { constructor(entries = []) { this.map = new Map(entries); } get length() { return this.map.size; } key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; } setItem(k, v) { this.map.set(k, String(v)); } removeItem(k) { this.map.delete(k); } }
test('full reset: removes every island key and nothing else; island writes stop for the rest of the page; opens the page without a hash', async () => {
  const {islandOwnedKey, wipeIslandStorage, fullReset} = await load('kids-privacy.mjs');
  for (const [k] of OWN) assert.equal(islandOwnedKey(k), true, k);
  for (const [k] of FOREIGN) assert.equal(islandOwnedKey(k), false, k);
  class Local extends FakeStorage {}
  const local = new Local([...OWN, ...FOREIGN]), session = new Local([['island.x', '1'], ['other', '1']]);
  const result = fullReset({local, session, href: 'https://example.test/Bakasun/workout/island/?kidsPrivacy=1&dev=1#city', proto: Local.prototype});
  assert.equal(result.ok, true); assert.equal(result.frozen, true);
  assert.deepEqual([...local.map.keys()].sort(), FOREIGN.map(([k]) => k).sort(), 'only the foreign keys are left');
  assert.deepEqual(result.removed.sort(), OWN.map(([k]) => k).sort());
  assert.equal(session.getItem('other'), '1'); assert.equal(session.getItem('island.x'), null);
  assert.equal(result.href, 'https://example.test/Bakasun/workout/island/?kidsPrivacy=1&dev=1');
  // the unload save of the old city goes nowhere; another app's key still writes
  local.setItem('island.v1', '{"old":true}'); local.setItem('boar-island-v1', 'x'); local.setItem('kidfit.profile', 'new');
  assert.equal(local.getItem('island.v1'), null); assert.equal(local.getItem('boar-island-v1'), null); assert.equal(local.getItem('kidfit.profile'), 'new');
  assert.equal(fullReset({local, session, href: 'x', proto: Local.prototype}).frozen, true, 'a second reset keeps one switch');
  // without a reset nothing is switched
  const plain = new FakeStorage(); plain.setItem('island.v1', '1'); assert.equal(plain.getItem('island.v1'), '1');
  assert.deepEqual(wipeIslandStorage({get length() { throw Error('blocked'); }}), []);
});

test('full reset: boot-rescue.js and the update paths stay as on main (no key removed there)', async () => {
  // no git history needed (CI checks out one commit): the boot script knows nothing of the flag or the reset;
  // island-update-now.test.mjs already holds it to removing no key but its own marker
  const boot = await read('boot-rescue.js');
  assert.doesNotMatch(boot, /kidsPrivacy|fullReset|startLevel/);
});

test('full reset: behind the parent window (hold gate) and a confirm dialog; the old reset stays', async () => {
  const ui = await read('ui/interface.mjs');
  assert.match(ui, /const full = button\(this\.t\('parent\.fullReset'\), 'full-reset', 'danger-button'\); full\.onclick = \(\) => this\.showFullReset\(\);/);
  assert.match(ui, /showFullReset\(\) \{\s*const modal = this\.openModal\('parent\.fullResetTitle', 'parent\.fullResetWarning'\);/);
  assert.match(ui, /const result = fullReset\(\);\s*window\.location\.replace\(result\.href\);/);
  assert.doesNotMatch(await read('kids-privacy.mjs'), /\.clear\s*\(|indexedDB\.deleteDatabase|caches\.delete/, 'one key at a time, island keys only; caches stay');
  assert.equal((ui.match(/this\.showFullReset\(\)/g) || []).length, 1, 'reached only from the parent window');
  assert.match(ui, /parent\.onclick|this\.setupParentGate\(parent\);/);
});

// ---- 8: no clipboard copy -----------------------------------------------------------------------------------------------------------
test('clipboard: with the flag the parent window has no copy of the full save; backup to a file and restore stay', async () => {
  const ui = await read('ui/interface.mjs');
  assert.match(ui, /const copy = privacy \? null : button\(this\.t\('parent\.copy'\), 'copy', 'secondary-button'\);/);
  assert.match(ui, /if \(!privacy\) controls\.append\(exportButton, importButton, copy, restart, edit, reset, file\);/);
  assert.match(ui, /controls\.append\(exportButton, importButton, restart, edit, reset, full, file\);/);
  assert.equal((ui.match(/navigator\.clipboard\.writeText/g) || []).length, 1);
});

// ---- PR 489 escapes -------------------------------------------------------------------------------------------------------------------
test('PR 489: with the flag ?racingCredit=old and ?privacy=v246 are ignored; without it they work as before', async () => {
  const {racingV252Flags} = await load('minigames/racing-v25-2.mjs');
  assert.equal(racingV252Flags('?racingCredit=old').credit, 'old');
  assert.equal(racingV252Flags('?racingCredit=old&kidsPrivacy=0').credit, 'old');
  assert.equal(racingV252Flags('?racingCredit=old&kidsPrivacy=1').credit, 'intro');
  const {localHebrewVoices} = await load('kid-ux.mjs');
  const engine = {getVoices: () => [{name: 'network', lang: 'he-IL', localService: false}, {name: 'device', lang: 'he-IL', localService: true}]};
  assert.deepEqual(localHebrewVoices(engine, '?privacy=v246').map(v => v.name), ['network', 'device']);
  assert.deepEqual(localHebrewVoices(engine, '?privacy=v246&kidsPrivacy=1').map(v => v.name), ['device']);
  assert.match(await read('learning/voice.mjs'), /get\('privacy'\)==='v246'&&!kidsPrivacyOn\(search\)/);
});

// ---- copy -----------------------------------------------------------------------------------------------------------------------------
test('copy: Hebrew strings for the new screens, no exclamation marks, no Arabic', async () => {
  const strings = JSON.parse(await read('data/strings.he.json'));
  const keys = ['access.trainingHintIsland', 'level.title', 'level.hint', 'level.easy', 'level.medium', 'level.challenging', 'level.saved', 'parent.level', 'parent.levelHint',
    'parent.fullReset', 'parent.fullResetTitle', 'parent.fullResetWarning', 'parent.fullResetKeeps', 'parent.fullResetConfirm', 'parent.fullResetCancel'];
  for (const key of keys) { assert.ok(strings[key], key); noArabic(strings[key]); noBang(strings[key]); }
  assert.equal(strings['level.easy'], 'קלה'); assert.equal(strings['level.medium'], 'בינונית'); assert.equal(strings['level.challenging'], 'מאתגרת');
  assert.match(strings['parent.fullResetWarning'], /הדמות וההעדפות/); assert.match(strings['parent.fullResetKeeps'], /קובץ גיבוי שכבר שמרתם נשאר אצלכם/);
  for (const file of ['kids-privacy.mjs', 'ui/interface.mjs', 'ui/city-access.mjs']) { const text = await read(file); noArabic(text); }
});

// ---- release ----------------------------------------------------------------------------------------------------------------------------
test('release: offline shell, public paths, version', async () => {
  const manifest = JSON.parse(await read('offline-manifest.json'));
  assert.ok(manifest.shell.includes('kids-privacy.mjs'));
  assert.equal(JSON.parse(await read('release.json')).version, 'island-v2-20261107-42');
  let listed;
  try { listed = execFileSync('python3', [path.join(repo, '.github/scripts/stage-pages.py'), '--list'], {cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}); }
  catch { return; }
  assert.ok(listed.split('\n').includes('workout/island/kids-privacy.mjs'));
});
