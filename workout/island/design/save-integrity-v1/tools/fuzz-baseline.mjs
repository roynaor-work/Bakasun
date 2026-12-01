import {openBase, MemoryStorage, NOW} from './base-source.mjs';
import {verifiedProfile} from './base-profile.mjs';

const base = await openBase(process.argv[2]);
const {data, from, persistence, createEngine, createRegistry} = base;
const {select} = await verifiedProfile(base);
const registry = createRegistry(data);
const [open, ski, alpine, records, ghost, board] = await Promise.all([
  from('kids-tonight.mjs'), from('minigames/alpine-league-store.mjs'), from('minigames/alpine-league-core.mjs'),
  from('minigames/alpine-records.mjs'), from('minigames/alpine-league-ghost.mjs'),
  from('assets/progress-board-v1/src/store.mjs'),
]);
const {STORAGE_KEY: key, CURRENT_VERSION, createInitialState, loadWorld, exportWorld, resetWorld} = persistence;
const fresh = createInitialState(data, NOW);
const sentinel = 4871;
const source = {...fresh, money: sentinel, completedMissions: ['fixture']};
const rawSource = exportWorld(source);
const engine = storage => createEngine(data, {storage, now: () => NOW});
const min = n => JSON.stringify(n);
const quota = () => new DOMException('Injected storage quota error', 'QuotaExceededError');

function scenario(name, run) {
  try { return {scenario: name, ...run()}; }
  catch (error) { return {scenario: name, error: `${error.name}: ${error.message}`}; }
}

function inspectWorld(raw, probe) {
  const storage = new MemoryStorage({[key]: raw});
  const result = loadWorld(storage, data, registry, NOW);
  const instance = engine(storage);
  const firstSave = instance.save();
  const after = storage.getItem(key);
  return {
    load: result.ok ? 'accepted' : result.reason,
    routedToFreshWorld: instance.state.money !== sentinel,
    backup: storage.getItem(`${key}.corrupt.${NOW}`) === raw,
    save: firstSave.ok ? 'written' : firstSave.reason,
    exactOriginal: after === raw,
    ...(probe ? {probe: probe(instance)} : {}),
  };
}

const changed = (modify, state = source) => {
  const value = structuredClone(state);
  modify(value);
  return min(value);
};

const manual = [
  ['malformed JSON', () => inspectWorld(rawSource.slice(0, -10))],
  ['NaN literal', () => inspectWorld(rawSource.replace(`"money": ${sentinel}`, '"money": NaN'))],
  ['NaN serialized as null', () => inspectWorld(changed(s => { s.money = NaN; }))],
  ['negative currency', () => inspectWorld(changed(s => { s.money = -1; }))],
  ['number overflow to Infinity', () => inspectWorld(rawSource.replace(`"money": ${sentinel}`, '"money": 1e309'))],
  ['missing resources', () => inspectWorld(changed(s => { delete s.resources; }))],
  ['missing schema with modern shape', () => inspectWorld(changed(s => { delete s.version; s.hangar.coins = 200; }),
    e => ({hangarCoins: e.state.hangar.coins}))],
  ['future world schema', () => inspectWorld(changed(s => { s.version = CURRENT_VERSION + 1; }))],
  ['v18 future nested racing schema', () => inspectWorld(changed(s => { s.version = 18; s.islandRacingLeague.version = 99; s.islandRacingLeague.coins = 321; }),
    e => ({league: e.state.islandRacingLeague.version, coins: e.state.islandRacingLeague.coins}))],
  ['v19 future nested racing schema', () => inspectWorld(changed(s => { s.islandRacingLeague.version = 99; }))],
  ['corrupt hoops schedule round', () => inspectWorld(changed(s => { s.hoops.season.schedule[0] = null; }),
    e => e.hoops.summary())],
  ['write after transient getItem refusal', () => {
    const storage = new MemoryStorage({[key]: rawSource});
    const get = storage.getItem.bind(storage);
    let once = true;
    storage.getItem = k => { if (k === key && once) { once = false; throw quota(); } return get(k); };
    const tab = engine(storage);
    const save = tab.save();
    return {save: save.ok, priorMoney: sentinel, persistedMoney: JSON.parse(get(key)).money};
  }],
  ['quota on normal save and fresh boot', () => {
    const storage = new MemoryStorage({[key]: rawSource}, () => true);
    const tab = engine(storage);
    tab.state.money += 777;
    return {save: tab.save(), originalExact: storage.getItem(key) === rawSource, memory: tab.state.money, reload: engine(storage).state.money};
  }],
  ['quota after reset removes active value', () => {
    const storage = new MemoryStorage({[key]: rawSource}, k => k === key);
    const reset = resetWorld(storage, fresh);
    return {reset, activePresent: storage.getItem(key) !== null, attempts: storage.attempts.length};
  }],
  ['two tabs with stale world snapshots', () => {
    const storage = new MemoryStorage({[key]: rawSource}), a = engine(storage), b = engine(storage);
    a.state.completedMissions.push('tab-a');
    b.state.completedMissions.push('tab-b');
    const aSaved = a.save().ok, bSaved = b.save().ok;
    return {aSaved, bSaved, persisted: engine(storage).state.completedMissions};
  }],
  ['open stars future schema on next win', () => {
    const k = open.OPEN_STAGES_KEY;
    const storage = new MemoryStorage({[k]: min({version: 2, stars: {soccer: {1: 3}}})});
    const awarded = open.recordOpenStars(storage, 'tennis', 2, 2);
    return {awarded, persisted: JSON.parse(storage.getItem(k))};
  }],
  ['open stars damaged JSON and missing stars', () => {
    return {cases: ['{', min({version: 1}), min({version: 1, stars: {soccer: {4: -1, 5: null, 6: 3}}})].map(raw => {
      const k = open.OPEN_STAGES_KEY, storage = new MemoryStorage({[k]: raw});
      return {loaded: open.readOpenStars(storage), written: open.recordOpenStars(storage, 'tennis', 2, 2), unchanged: storage.getItem(k) === raw};
    })};
  }],
  ['open stars interleaved read/write', () => {
    const k = open.OPEN_STAGES_KEY, storage = new MemoryStorage();
    const get = storage.getItem.bind(storage);
    let once = true;
    storage.getItem = key => {
      const stale = get(key);
      if (once) { once = false; open.recordOpenStars(storage, 'tennis', 2, 2); }
      return stale;
    };
    open.recordOpenStars(storage, 'soccer', 2, 3);
    return {persisted: open.readOpenStars(storage)};
  }],
  ['ski league two cached tabs', () => {
    const storage = new MemoryStorage({[ski.LEAGUE_KEY]: min(alpine.createLeague())});
    const a = ski.createLeagueStore(storage), b = ski.createLeagueStore(storage);
    a.state.coins = 100;
    b.state.runs = 1;
    a.save(); b.save();
    return {coins: ski.loadLeague(storage).state.coins, runs: ski.loadLeague(storage).state.runs};
  }],
  ['ski league corrupt with quota during backup', () => {
    let once = true;
    const storage = new MemoryStorage({[ski.LEAGUE_KEY]: '{'}, k => k.endsWith('.corrupt') && once && !(once = false));
    const tab = ski.createLeagueStore(storage), status = tab.status;
    return {status, save: tab.save(), originalRetained: storage.getItem(ski.LEAGUE_KEY) === '{', backup: storage.getItem(ski.LEAGUE_KEY + '.corrupt') !== null};
  }],
  ['ski records legacy load then write', () => {
    const cfg = data.config.minigames.alpineRush.records, k = cfg.storageKey;
    const raw = min({best: {'ice-peak': {ms: 71000, rank: 2}}}), storage = new MemoryStorage({[k]: raw});
    const loaded = records.loadRecords(storage, cfg);
    const result = records.recordRun(storage, cfg, loaded, {trackId: 'ice-peak', elapsedMs: 62000, rank: 1, runId: 'fixture', completed: true});
    return {status: loaded.status, recorded: result.recorded, originalRetained: [...storage.map.values()].includes(raw), best: loaded.data.best};
  }],
  ['ghost quota retries by evicting other records', () => {
    const k = ghost.GHOST_KEY, run = ms => ({v: 1, step: .25, ms, d: [0, 0, 0, 3, 0, 0]});
    const raw = min({version: 1, stages: {1: run(40000), 2: run(45000)}});
    const storage = new MemoryStorage({[k]: raw}, (key, value) => value.length > raw.length);
    const result = ghost.saveGhost(storage, 3, run(42000));
    return {result, attempts: storage.attempts.length, stages: Object.keys(JSON.parse(storage.getItem(k)).stages)};
  }],
].map(([name, run]) => scenario(name, run));

const boardStorage = new MemoryStorage({}, k => k === board.DB_NAME);
const progress = await board.createStore({storage: boardStorage, now: () => NOW});
try {
  await progress.record({id: 'e-1', activity: 'soccer', kind: 'game', source: 'island', at: NOW, stars: 3, won: true});
  manual.push({scenario: 'progress board quota after successful probe', rejects: false});
} catch (error) { manual.push({scenario: 'progress board quota after successful probe', rejects: true, error: error.name}); }

// Deterministic mutation corpus. Classifies the loader independently of the engine.
// Valid JSON primitives are allowed to reach the real migration and validation code.
const seed = 0x515e2026;
let rng = seed;
function random(n) { rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0; return rng % n; }
const invalidValues = [null, -1, 0, 42, 'bad', '', {}, [], true, false, 1e100];
const paths = [];
function visit(value, path = []) {
  if (!value || typeof value !== 'object' || path.length >= 5) return;
  for (const [key, item] of Object.entries(value)) {
    paths.push([...path, key]);
    visit(item, [...path, key]);
  }
}
visit(source);
const counts = {}, errors = {}, accessErrors = {}, proposalCounts = {};
let acceptedRegressions = 0;
for (let i = 0; i < 1200; i++) {
  const value = structuredClone(source);
  const path = paths[random(paths.length)], parent = path.slice(0, -1).reduce((row, key) => row[key], value), leaf = path.at(-1);
  const mode = random(7);
  if (mode === 0) delete parent[leaf];
  else parent[leaf] = invalidValues[random(invalidValues.length)];
  let raw = min(value);
  if (mode === 1) raw = raw.slice(0, random(raw.length));
  const storage = new MemoryStorage({[key]: raw});
  let proposal = 'accepted';
  try { select(key).normalize(raw, key); }
  catch (error) { proposal = error.code ?? error.name; }
  proposalCounts[proposal] = (proposalCounts[proposal] ?? 0) + 1;
  try {
    const result = loadWorld(storage, data, registry, NOW);
    const status = result.ok ? 'accepted' : result.reason;
    counts[status] = (counts[status] ?? 0) + 1;
    if (result.ok) {
      if (result.state.money < sentinel || !result.state.completedMissions.includes('fixture')) acceptedRegressions++;
      try { engine(new MemoryStorage({[key]: raw})).hoops.summary(); }
      catch (e) {
        const signature = `${e.name}: ${e.message}`;
        (accessErrors[signature] ??= {count: 0, firstPath: path.join('.')}).count++;
      }
    }
  } catch (e) {
    counts.threw = (counts.threw ?? 0) + 1;
    const signature = `${e.name}: ${e.message}`;
    (errors[signature] ??= {count: 0, firstPath: path.join('.')}).count++;
  }
}

console.log(JSON.stringify({version: CURRENT_VERSION, seed, corpus: 1200, paths: paths.length, counts,
  proposalCounts, acceptedRegressions, loaderErrors: errors, engineAccessErrors: accessErrors, manual}, null, 2));
