import test from 'node:test';
import assert from 'node:assert/strict';
import {createSaveIntegrity, decodeSave, encodeSave, BACKUP_KEY} from '../save-integrity.mjs';
import {WORLD, FORK, OPEN_STAGES, BOARD, BOARS} from '../island-profile.mjs';
import {openBase, MemoryStorage, NOW} from '../tools/base-source.mjs';
import {verifiedProfile} from '../tools/base-profile.mjs';

const base = await openBase(process.env.ISLAND_SOURCE);
const {world, fork, select, alpineLeague, boars} = await verifiedProfile(base);
const {createInitialState, exportWorld, CURRENT_VERSION} = base.persistence;
const start = (branch = world) => createInitialState(branch.data, NOW);
const save = (storage = new MemoryStorage()) => createSaveIntegrity({storage, select, exclusive: task => task(), now: () => NOW});
const text = (key, raw) => encodeSave({[key]: raw});
const json = value => JSON.stringify(value);

test('round-trips a real schema 19 world with Hebrew and distinct fork geometry', async () => {
  const main = start(), city = start(fork);
  main.avatar.name = 'שם דוגמה';
  fork.registry.cityProgress.init(city, fork.registry);
  const storage = new MemoryStorage({[WORLD]: exportWorld(main), [FORK]: exportWorld(city), 'island.soccer.telemetry': 'excluded'});
  const exported = await save(storage).exportText();
  const restored = new MemoryStorage();
  const {changed} = await save(restored).importText(exported);
  assert.deepEqual(changed.sort(), [FORK, WORLD]);
  assert.equal(JSON.parse(restored.getItem(WORLD)).avatar.name, 'שם דוגמה');
  assert.equal(JSON.parse(restored.getItem(FORK)).cityProgress.version, 1);
  assert.equal(restored.getItem('island.soccer.telemetry'), null);
});

test('merges higher world progress, open-stage stars, basketball training and faster lap independently', async () => {
  const a = start(), b = start();
  const lap = 'island.racing.best.coast';
  a.money = 6000;
  a.completedMissions = ['one'];
  b.completedMissions = ['two'];
  a.learning.stations.math.level = 4;
  b.learning.stations.math.stars = 10;
  a.hoops.roster[0].ratings.three = 98;
  b.hoops.rewarded.push('r1g1');
  b.hoops.season.schedule[0].games[0].score = [7, 3];
  const storage = new MemoryStorage({[WORLD]: exportWorld(a), [lap]: '42.1',
    [OPEN_STAGES]: json({version: 1, stars: {soccer: {1: 3}}})});
  await save(storage).importText(encodeSave({[WORLD]: exportWorld(b), [lap]: '47',
    [OPEN_STAGES]: json({version: 1, stars: {soccer: {1: 1, 4: 2}, tennis: {1: 3}}})}));
  const merged = JSON.parse(storage.getItem(WORLD));
  assert.equal(merged.money, 6000);
  assert.deepEqual(merged.completedMissions, ['one', 'two']);
  assert.equal(merged.learning.stations.math.level, 4);
  assert.equal(merged.learning.stations.math.stars, 10);
  assert.equal(merged.hoops.roster[0].ratings.three, 98);
  assert.deepEqual(merged.hoops.season.schedule[0].games[0].score, [7, 3]);
  assert.deepEqual(JSON.parse(storage.getItem(OPEN_STAGES)).stars, {soccer: {1: 3, 4: 2}, tennis: {1: 3}});
  assert.equal(storage.getItem(lap), '42.1');
});

test('rejects broken and future saves before touching live bytes, including weakly checked nested sections', async () => {
  const existing = exportWorld(start()), storage = new MemoryStorage({[WORLD]: existing});
  const saves = save(storage);
  const cases = [
    [s => { s.version = CURRENT_VERSION + 1; }, 'future-schema'],
    [s => { s.version = 18; s.islandRacingLeague.version = 99; }, 'future-schema'],
    [s => { delete s.version; }, 'invalid-save'],
    [s => { delete s.resources; }, 'invalid-save'],
    [s => { s.money = -1; }, 'invalid-save'],
    [s => { s.money = NaN; }, 'invalid-save'],
    [s => { s.hoops.season.schedule[0] = null; }, 'invalid-save'],
  ];
  for (const [mutate, code] of cases) {
    const snapshot = start();
    mutate(snapshot);
    await assert.rejects(saves.importText(text(WORLD, json(snapshot))), {code});
  }
  await assert.rejects(saves.importText(text(WORLD, '{')), {code: 'invalid-save'});
  await assert.rejects(saves.importText(text(WORLD, existing.replace('"money": 1200', '"money": 1e309'))), {code: 'invalid-save'});
  await assert.rejects(saves.importText(text(OPEN_STAGES, '{"version":1,"stars":{"__proto__":{"1":3}}}')), {code: 'invalid-save'});
  assert.deepEqual(storage.attempts, []);
  assert.equal(storage.getItem(WORLD), existing);
  assert.equal(storage.getItem(BACKUP_KEY), null);
});

test('legacy v18 world and unversioned ski records migrate with original bytes backed up', async () => {
  const old = start();
  old.version = 18;
  delete old.islandRacingLeague;
  const recordsKey = world.data.config.minigames.alpineRush.records.storageKey;
  const raw = json(old), oldRecords = '{"best":{"ice-peak":{"ms":16540,"rank":2}}}';
  const storage = new MemoryStorage({[WORLD]: raw, [recordsKey]: oldRecords});
  const saves = save(storage);
  await saves.migrate(snapshot => ({
    [WORLD]: select(WORLD).normalize(snapshot[WORLD], WORLD).raw,
    [recordsKey]: select(recordsKey).normalize(snapshot[recordsKey], recordsKey).raw,
  }));
  assert.equal(JSON.parse(storage.getItem(WORLD)).version, 19);
  assert.equal(JSON.parse(storage.getItem(recordsKey)).version, 1);
  assert.deepEqual({...decodeSave((await saves.backups())[0].save)}, {[recordsKey]: oldRecords, [WORLD]: raw});
});

test('ruleset ski records and ghosts stay isolated and retain faster results', async () => {
  const recordsKey = world.data.config.minigames.alpineRush.records.storageKey;
  const suffix = '.rules-v241-0123456789abcdef';
  const ghostsKey = 'island.alpine.ghosts.v1' + suffix;
  const rec = ms => json({version: 1, best: {'ice-peak': {ms, rank: 2}}, runs: ['fixture']});
  const ghost = ms => json({version: 1, stages: {1: {v: 1, step: .25, ms, d: [0, 0, 0, 3, 0, 0]}}});
  const storage = new MemoryStorage({[recordsKey]: rec(70_000), [recordsKey + suffix]: rec(50_000), [ghostsKey]: ghost(55_000)});
  await save(storage).importText(encodeSave({[recordsKey + suffix]: rec(65_000), [ghostsKey]: ghost(40_000)}));
  assert.equal(JSON.parse(storage.getItem(recordsKey)).best['ice-peak'].ms, 70_000);
  assert.equal(JSON.parse(storage.getItem(recordsKey + suffix)).best['ice-peak'].ms, 50_000);
  assert.equal(JSON.parse(storage.getItem(ghostsKey)).stages[1].ms, 40_000);
});

test('shared board, boar campaign, ski league and ski runner merge their own progress', async () => {
  const {createState} = await base.from('assets/progress-board-v1/src/progress.mjs');
  const board = (stars, events) => json({state: {...createState(), stars}, events});
  const boar = (coins, kills) => json({...boars.freshSave(), coins, kills});
  const league = (coins, runs) => json({...alpineLeague.createLeague(), coins, runs});
  const runner = distance => json({distance, theme: 'pine', difficulty: 1, elapsed: 1000, score: distance + 5, coins: 1, crashed: true});
  const leagueKey = 'island.alpine.league.v1', runnerKey = 'island.alpine.runner.best.v1';
  const storage = new MemoryStorage({[BOARD]: board(11, ['a']), [BOARS]: boar(400, 7),
    [leagueKey]: league(30, 2), [runnerKey]: runner(120)});
  await save(storage).importText(encodeSave({[BOARD]: board(10, ['b']), [BOARS]: boar(100, 15),
    [leagueKey]: league(20, 8), [runnerKey]: runner(150)}));
  const data = key => JSON.parse(storage.getItem(key));
  assert.equal(data(BOARD).state.stars, 11);
  assert.deepEqual(data(BOARD).events, ['a', 'b']);
  assert.equal(data(BOARS).coins, 400);
  assert.equal(data(BOARS).kills, 15);
  assert.equal(data(leagueKey).coins, 30);
  assert.equal(data(leagueKey).runs, 8);
  assert.equal(data(runnerKey).score, 155);
});

test('damaged local save and future sidecars are never silently replaced', async () => {
  const local = new MemoryStorage({[OPEN_STAGES]: '{"version":2,"stars":{}}'});
  const future = text(OPEN_STAGES, '{"version":2,"stars":{"soccer":{"2":3}}}');
  await assert.rejects(save().importText(future), {code: 'future-schema'});
  await assert.rejects(save(local).importText(text(OPEN_STAGES, '{"version":1,"stars":{"soccer":{"2":3}}}')), {code: 'future-schema'});
  const corrupt = new MemoryStorage({[OPEN_STAGES]: '{'});
  await assert.rejects(save(corrupt).importText(text(OPEN_STAGES, '{"version":1,"stars":{}}')), {code: 'invalid-save'});
  assert.equal(corrupt.getItem(OPEN_STAGES), '{');
  assert.equal(corrupt.getItem(BACKUP_KEY), null);
});


test('a board missing counters cannot enter a state that fails the next event', async () => {
  const {createState} = await base.from('assets/progress-board-v1/src/progress.mjs');
  const state = createState();
  delete state.stats.activities;
  const storage = new MemoryStorage();
  await assert.rejects(save(storage).importText(text(BOARD, json({state, events: []}))), {code: 'invalid-save'});
  assert.deepEqual(storage.attempts, []);
});
