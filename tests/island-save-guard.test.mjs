import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fingerprint} from './helpers/island-save-fingerprint.mjs';
import {loadData} from '../workout/island/engine/load-data.mjs';
import {createEngine} from '../workout/island/engine/engine.mjs';
import {migrateSave} from '../workout/island/engine/persistence.mjs';
import {recordOpenStars} from '../workout/island/kids-tonight.mjs';
import {hoopsSummary} from '../workout/island/minigames/hoops-franchise.mjs';
import {createSaveGuard,saveGuardOn,GUARD_KEY} from '../workout/island/engine/save-guard.mjs';
import {decodeSave} from '../workout/island/design/save-integrity-v1/save-integrity.mjs';

/** Step A of the save guard (v25.8): without `?saveGuard=1` the save path is byte-for-byte the one of main ab98084.
 * BASE_FINGERPRINT was measured on `git archive ab98084 workout/island` with the same helper (52 storage calls and results). */
const BASE_FINGERPRINT = 'bee74b913811bdda';

test('without the flag every save read, write, reset, import and open-stage write matches the release before the guard', async () => {
  const {hash, operations} = await fingerprint(new URL('../workout/island/', import.meta.url).pathname);
  assert.equal(operations, 52);
  assert.equal(hash, BASE_FINGERPRINT);
});

// ---- Step B: the seven findings of the save-integrity-v1 audit. Each one is shown on the ordinary path first
// (the finding exists), then with the guard the game gets from `?saveGuard=1`.
const data = await loadData(new URL('../workout/island/', import.meta.url), async url => ({ok: true, json: async () => JSON.parse(await readFile(url, 'utf8'))}));
const NOW = 1_794_000_000_000, now = () => NOW;
const quota = () => Object.assign(new Error('quota'), {name: 'QuotaExceededError'});
/** A Storage with an optional size limit (UTF-16 units, like the browser) and injected faults. */
function store(entries = {}, {limit = Infinity, fail = () => null} = {}) {
  const map = new Map(Object.entries(entries));
  const used = () => [...map].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return {map,
    get length() { return map.size; }, key: i => [...map.keys()][i] ?? null,
    getItem(key) { const f = fail('get', key); if (f) throw f; return map.get(key) ?? null; },
    setItem(key, value) {
      const f = fail('set', key); if (f) throw f;
      value = String(value);
      if (used() - (map.has(key) ? key.length + map.get(key).length : 0) + key.length + value.length > limit) throw quota();
      map.set(key, value);
    },
    removeItem(key) { map.delete(key); }};
}
const guarded = (raw, options = {}) => { const guard = createSaveGuard(raw, {owner: true, now, timers: null, ...options}); return {guard, engine: createEngine(data, {storage: guard.storage, saveGuard: guard, now})}; };
const plain = raw => createEngine(data, {storage: raw, now});
const money = raw => JSON.parse(raw.map.get('island.v1')).money;
function rich() {
  const raw = store(), e = plain(raw);
  e.skipTutorial(); e.state.money = 4871; e.state.hangar.coins = 200; e.save();
  return raw.map.get('island.v1');
}
const SAVED = rich();

test('the flag is read from the page address only and is off by default', () => {
  assert.equal(saveGuardOn(''), false); assert.equal(saveGuardOn('?saveGuard=0'), false);
  assert.equal(saveGuardOn('?saveGuard=1'), true); assert.equal(saveGuardOn(undefined), false);
});

test('finding 1: a read that failed once never lets the default city overwrite the save', () => {
  const failOnce = () => { let once = true; return (op, key) => op === 'get' && key === 'island.v1' && once && !(once = false) ? new Error('read') : null; };
  let raw = store({'island.v1': SAVED}, {fail: failOnce()});
  const before = plain(raw); before.save();
  assert.equal(money(raw), 1200, 'ordinary path: 4,871 coins replaced by the starting 1,200');
  raw = store({'island.v1': SAVED}, {fail: failOnce()});
  const {engine, guard} = guarded(raw);
  assert.equal(engine.storageStatus.reason, 'reason.storage');
  assert.equal(engine.save().ok, false); engine.state.money += 50; assert.equal(engine.save().ok, false);
  assert.equal(engine.reset().ok, false); assert.equal(engine.importJSON(engine.exportJSON()).ok, false);
  assert.equal(raw.map.get('island.v1'), SAVED, 'guard: the stored save is untouched');
  assert.throws(() => guard.storage.setItem('island.v1', '{}'), /read-failed|stale|not-read/);
  // A save that really is empty: once a read succeeds the new city is written as usual.
  const empty = store({}, {fail: failOnce()}), fresh = guarded(empty).engine;
  assert.equal(fresh.save().ok, true); assert.equal(money(empty), 1200);
});

test('finding 2: two engines on one save: the late, stale writer cannot overwrite progress', () => {
  let raw = store({'island.v1': SAVED});
  const a = plain(raw), b = plain(raw);
  a.state.money += 500; a.save(); b.state.money += 1; b.save();
  assert.equal(money(raw), 4872, 'ordinary path: the 500 coins of the first engine are gone');
  raw = store({'island.v1': SAVED});
  const ga = guarded(raw, {owner: null}), gb = guarded(raw, {owner: null});
  ga.engine.state.money += 500; assert.equal(ga.engine.save().ok, true);
  gb.engine.state.money += 1; assert.equal(gb.engine.save().ok, false);
  assert.equal(money(raw), 5371); assert.equal(gb.guard.status().readOnly, 'stale-save');
  // The tab that lost the Web Lock never writes at all.
  const busy = guarded(raw, {owner: false});
  busy.engine.state.money = 1; assert.equal(busy.engine.save().ok, false); assert.equal(money(raw), 5371);
  assert.equal(recordOpenStars(busy.guard.storage, 'soccer', 3, 3), 0);
  assert.equal(raw.map.has('island.openStages.v1'), false);
});

test('finding 3: a reset refused for quota keeps the save; a reset that works leaves a copy behind', () => {
  let full = false;
  const failing = (op, key) => full && op === 'set' && key === 'island.v1' ? quota() : null;
  let raw = store({'island.v1': SAVED, 'island.sound': 'off'}, {fail: failing});
  const e = plain(raw); full = true;
  assert.equal(e.reset().ok, false);
  assert.equal(raw.map.has('island.v1'), false, 'ordinary path: the active save is removed and stays missing');
  full = false;
  raw = store({'island.v1': SAVED, 'island.sound': 'off'}, {fail: failing});
  const g = guarded(raw); full = true;
  assert.equal(g.engine.reset().ok, false);
  assert.equal(raw.map.get('island.v1'), SAVED, 'guard: the previous save stays in place');
  full = false;
  assert.equal(g.engine.reset().ok, true); assert.equal(money(raw), 1200);
  assert.equal(raw.map.has('island.sound'), false);
  const index = g.guard.backups().findIndex(c => c.kind === 'reset');
  assert.ok(index >= 0); assert.equal(decodeSave(g.guard.backupText(index))['island.v1'], SAVED);
});

test('finding 4: a modern world without its version tag, or a v18 world with a future league, is kept, not reshaped', () => {
  const untagged = JSON.parse(SAVED); delete untagged.version;
  const registry = plain(store()).registry;
  const old = migrateSave(structuredClone(untagged), data, registry);
  assert.equal(old.ok, true); assert.equal(old.state.hangar.coins, 0, 'ordinary path: read as v1, the 200 hangar coins are gone');
  const text = JSON.stringify(untagged);
  const raw = store({'island.v1': text});
  const {engine} = guarded(raw);
  assert.equal(engine.storageStatus.reason, 'reason.invalid'); assert.equal(engine.save().ok, false);
  assert.equal(raw.map.get('island.v1'), text); assert.ok([...raw.map.keys()].some(k => k.startsWith('island.v1.corrupt.')));
  const v18 = JSON.parse(SAVED); v18.version = 18; v18.islandRacingLeague = {...v18.islandRacingLeague, version: 2, coins: 321};
  const loose = migrateSave(structuredClone(v18), data, registry);
  assert.equal(loose.ok, true); assert.equal(loose.state.islandRacingLeague.coins, 0, 'ordinary path: the future league is replaced');
  assert.equal(migrateSave(structuredClone(v18), data, registry, {strict: true}).reason, 'reason.future');
});

test('finding 5: open-stage stars of a newer schema (or damaged) are never written over', () => {
  const future = JSON.stringify({version: 2, stars: {soccer: {9: 3}}});
  let raw = store({'island.openStages.v1': future});
  assert.equal(recordOpenStars(raw, 'tennis', 2, 1), 1);
  assert.notEqual(raw.map.get('island.openStages.v1'), future, 'ordinary path: the newer stars are replaced');
  raw = store({'island.openStages.v1': future});
  const {guard} = guarded(raw);
  assert.equal(recordOpenStars(guard.storage, 'tennis', 2, 1), 0); assert.equal(raw.map.get('island.openStages.v1'), future);
  raw.map.set('island.openStages.v1', '{bad'); assert.equal(recordOpenStars(guard.storage, 'tennis', 2, 1), 0);
  assert.equal(raw.map.get('island.openStages.v1'), '{bad');
  // A read that throws: the stars computed without the stored ones are not written; the next good read writes.
  let fail = true;
  const flaky = store({'island.openStages.v1': JSON.stringify({version: 1, stars: {soccer: {4: 3}}})}, {fail: (op, key) => fail && op === 'get' && key === 'island.openStages.v1' ? new Error('read') : null});
  const g2 = guarded(flaky);
  assert.equal(recordOpenStars(g2.guard.storage, 'tennis', 2, 1), 0); fail = false;
  assert.equal(recordOpenStars(g2.guard.storage, 'tennis', 2, 1), 1);
  assert.deepEqual(JSON.parse(flaky.map.get('island.openStages.v1')).stars, {soccer: {4: 3}, tennis: {2: 1}});
});

test('finding 6: a damaged basketball schedule is refused at load instead of breaking the club summary', () => {
  const bad = JSON.parse(SAVED); bad.hoops.season.schedule[0] = {round: 1};
  const loose = migrateSave(structuredClone(bad), data, plain(store()).registry);
  assert.equal(loose.ok, true);
  assert.throws(() => hoopsSummary(loose.state.hoops, data.config.minigames.streetSlam), TypeError, 'ordinary path: the summary throws');
  const text = JSON.stringify(bad), raw = store({'island.v1': text});
  const {engine} = guarded(raw);
  assert.equal(engine.storageStatus.reason, 'reason.invalid');
  assert.doesNotThrow(() => engine.hoops.summary());
  engine.save(); assert.equal(raw.map.get('island.v1'), text);
});

test('finding 7: a save refused for quota keeps the last good value and the coins held in memory reach storage', () => {
  const filler = 'x'.repeat(40000), grow = e => { e.state.money += 777; e.state.claimedRewards.push('z'.repeat(300)); };
  const limit = SAVED.length + 9 + filler.length + 23 + 200;
  let raw = store({'island.v1': SAVED, 'island.soccer.telemetry': filler}, {limit});
  const e = plain(raw); grow(e);
  assert.equal(e.save().ok, false); assert.equal(money(raw), 4871, 'ordinary path: the 777 coins never reach storage');
  // Guard: local diagnostics make room, the save goes through.
  raw = store({'island.v1': SAVED, 'island.soccer.telemetry': filler}, {limit});
  let g = guarded(raw); grow(g.engine);
  assert.equal(g.engine.save().ok, true); assert.equal(money(raw), 5648); assert.equal(raw.map.has('island.soccer.telemetry'), false);
  // Nothing to free: the last good save stays, the newest value is retried and written once there is room.
  const timers = {fn: null, setTimeout(fn) { this.fn = fn; return 1; }};
  raw = store({'island.v1': SAVED, 'other.app': filler}, {limit: SAVED.length + 9 + filler.length + 9 + 200});
  g = guarded(raw, {timers}); grow(g.engine);
  assert.equal(g.engine.save().ok, false); assert.equal(raw.map.get('island.v1'), SAVED); assert.equal(g.guard.status().pending, true);
  raw.map.delete('other.app'); timers.fn();
  assert.equal(money(raw), 5648); assert.equal(g.guard.status().pending, false);
  assert.equal(plain(raw).state.money, 5648, 'reload: the coins are there');
});

test('rolling backup: three copies at most, a schema change is copied first and not written without its copy', () => {
  const v18 = JSON.parse(SAVED); v18.version = 18; const old = JSON.stringify(v18);
  const raw = store({'island.v1': old});
  let g = guarded(raw); assert.equal(g.engine.save().ok, true);
  assert.equal(g.guard.backups()[0].kind, 'migration'); assert.equal(decodeSave(g.guard.backupText(0))['island.v1'], old);
  for (let i = 0; i < 4; i++) { g = guarded(raw); g.engine.state.money += 1; assert.equal(g.engine.save().ok, true); }
  assert.equal(g.guard.backups().length, 3); assert.equal(JSON.parse(raw.map.get(GUARD_KEY)).copies.length, 3);
  // No room for the copy of a schema change: the old save is kept as it is.
  const tight = store({'island.v1': old}, {limit: old.length + 9 + 200});
  const t = guarded(tight); assert.equal(t.engine.save().ok, false); assert.equal(tight.map.get('island.v1'), old);
});
