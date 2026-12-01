// Save fingerprint (v25.8 save guard, step A): runs one fixed set of save operations on synthetic saves
// against an island source tree and hashes every storage call and every result. The same hash before and
// after the change proves that without `?saveGuard=1` the save path behaves exactly as before.
// Usage: node tests/helpers/island-save-fingerprint.mjs [path/to/workout/island]
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL,fileURLToPath} from 'node:url';
import path from 'node:path';

const sha = text => createHash('sha256').update(String(text)).digest('hex').slice(0, 16);

export function recordingStorage(log, entries = {}, fail = () => null) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(key) { const f = fail('get', key); if (f) { log.push(['get!', key]); throw f; } const v = map.get(key) ?? null; log.push(['get', key, v === null ? null : sha(v)]); return v; },
    setItem(key, value) { const f = fail('set', key, value); if (f) { log.push(['set!', key, sha(value)]); throw f; } map.set(key, String(value)); log.push(['set', key, sha(value)]); },
    removeItem(key) { const f = fail('remove', key); if (f) { log.push(['rm!', key]); throw f; } map.delete(key); log.push(['rm', key]); },
  };
}
const quota = () => Object.assign(new Error('quota'), {name: 'QuotaExceededError'});

export async function fingerprint(root) {
  // Some game modules draw a random id or read the clock while building a city: both are fixed for the run.
  const realRandom = Math.random, realNow = Date.now;
  let seed = 1365123110;
  Math.random = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
  Date.now = () => 1_794_000_000_000;
  try { return await run(root); } finally { Math.random = realRandom; Date.now = realNow; }
}

async function run(root) {
  const base = pathToFileURL(path.resolve(root) + path.sep);
  const from = file => import(new URL(file, base).href);
  const [{loadData}, {createEngine}, persistence, kids] = await Promise.all([
    from('engine/load-data.mjs'), from('engine/engine.mjs'), from('engine/persistence.mjs'), from('kids-tonight.mjs')]);
  const data = await loadData(base, async url => ({ok: true, json: async () => JSON.parse(await readFile(url, 'utf8'))}));
  const log = [], out = r => log.push(['result', JSON.stringify(r)]);
  const now = () => 1_794_000_000_000;
  const engineOn = storage => createEngine(data, {storage, now});

  // 1. a new city: tutorial, money, save, reload, export/import, reset.
  let s = recordingStorage(log);
  let e = engineOn(s);
  out(e.skipTutorial()); e.state.money += 4871; out(e.save());
  const exported = e.exportJSON();
  e = engineOn(s); out([e.state.money, e.storageStatus]);
  out(e.importJSON(exported));
  const saved = s.map.get('island.v1');
  out(e.reset({keepAvatar: true})); out(e.state.money);

  // 2. a read that throws once, then writes (flaw 1 on the old path).
  let once = true;
  s = recordingStorage(log, {'island.v1': saved}, (op, key) => op === 'get' && key === 'island.v1' && once && !(once = false) ? new Error('read') : null);
  e = engineOn(s); out([e.state.money, e.storageStatus]); out(e.save()); out(JSON.parse(s.map.get('island.v1')).money);

  // 3. a damaged save: corrupt copy, blocked writer.
  s = recordingStorage(log, {'island.v1': '{"version":19,'});
  e = engineOn(s); out(e.storageStatus); out(e.save()); out([...s.map.keys()]);

  // 4. quota on the normal save and on the reset.
  let full = false;
  s = recordingStorage(log, {'island.v1': saved, 'island.sound': 'off', 'island.v1.corrupt.5': 'x'}, (op, key) => full && op === 'set' ? quota() : null);
  e = engineOn(s); full = true; e.state.money += 777; out(e.save()); out(e.reset()); out([...s.map.keys()]); full = false;

  // 5. open-stage stars: normal, future schema, damaged value, failed read.
  s = recordingStorage(log);
  out(kids.recordOpenStars(s, 'soccer', 4, 2)); out(kids.recordOpenStars(s, 'soccer', 4, 3)); out(kids.readOpenStars(s));
  s.map.set('island.openStages.v1', JSON.stringify({version: 2, stars: {soccer: {9: 3}}}));
  out(kids.recordOpenStars(s, 'tennis', 2, 1)); out(s.map.get('island.openStages.v1'));
  s.map.set('island.openStages.v1', '{bad');
  out(kids.recordOpenStars(s, 'tennis', 2, 1));

  // 6. untagged modern world and a damaged basketball schedule (loader classification).
  const modern = JSON.parse(saved); delete modern.version;
  out(persistence.migrateSave(modern, data, e.registry).ok);
  const hoops = JSON.parse(saved); hoops.hoops.season.schedule[0] = {round: 1};
  out(persistence.migrateSave(hoops, data, e.registry).ok);

  if (process.env.FP_DUMP) console.error(JSON.stringify(log));
  return {hash: sha(JSON.stringify(log)), operations: log.length};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(await fingerprint(process.argv[2] || fileURLToPath(new URL('../../workout/island/', import.meta.url)))));
}
