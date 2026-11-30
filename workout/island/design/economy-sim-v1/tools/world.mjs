import {readFile} from 'node:fs/promises';
import {loadData} from '../../../engine/load-data.mjs';
import {createEngine} from '../../../engine/engine.mjs';
import {STORAGE_KEY, validateSave} from '../../../engine/persistence.mjs';
import {createActivity} from '../../../activity/runtime.mjs';
import {gameContext, seededRandom} from '../../../minigames/context.mjs';
import {createCityMissionRuntime} from '../../../assets/city-missions-v1/runtime.mjs';
import missionCatalog from '../../../assets/city-missions-v1/catalog.mjs';
import {installLearningV2} from '../../../assets/learning-v2/src/integration-runtime.mjs';
import {DATA_VERSION} from '../../../release.mjs';

export const baseCommit = 'c59996e92114cbe2f5d1d7dae6c311126e6bef71';
export const release = 'island-v2-20261107-30';
export const island = new URL('../../../', import.meta.url);
const epoch = Date.parse('2026-11-30T08:00:00+02:00');

export function applyPricePatch(config, patch) {
  if (!Array.isArray(patch) || patch.length % 2) throw new Error('Expected paired JSON Patch test/replace operations');
  const seen = new Set();
  for (let i = 0; i < patch.length; i += 2) {
    const [test, replacement] = patch.slice(i, i + 2);
    const shape = /^\/(?:buildings\/\w+(?:\/levels\/\d+)?\/cost|minigameLevels\/\w+\/\d+\/cost|minigames\/\w+\/equipment\/\w+\/levels\/\d+\/cost)$/;
    if (test.op !== 'test' || replacement.op !== 'replace' || test.path !== replacement.path || !shape.test(test.path) || seen.has(test.path) || !Number.isSafeInteger(replacement.value) || replacement.value <= 0) {
      throw new Error(`Invalid price change at operation ${i}`);
    }
    const path = test.path.slice(1).split('/');
    const leaf = path.pop();
    const parent = path.reduce((node, key) => node && Object.hasOwn(node, key) ? node[key] : undefined, config);
    if (!Number.isSafeInteger(test.value) || test.value <= 0 || parent?.[leaf] !== test.value) throw new Error(`Unexpected original value at ${test.path}`);
    parent[leaf] = replacement.value;
    seen.add(test.path);
  }
  return config;
}

export async function loadWorldData(patch) {
  const metadata = JSON.parse(await readFile(new URL('release.json', island), 'utf8'));
  if (metadata.version !== release || DATA_VERSION !== release) throw new Error(`Expected release ${release}`);
  // The production loader resolves the bundled file URLs; this adapter only reads disk.
  const data = await loadData(island, async url => {
    if (url.protocol !== 'file:' || !url.pathname.startsWith(island.pathname)) throw new Error(`Unexpected data URL ${url}`);
    const json = JSON.parse(await readFile(url, 'utf8'));
    return {ok: true, json: () => url.pathname.endsWith('/data/config.json') && patch ? applyPricePatch(json, patch) : json};
  });
  data.strings = JSON.parse(await readFile(new URL('data/strings.he.json', island), 'utf8'));
  return data;
}

export function createWorld(input, {seed = 24681357, search = ''} = {}) {
  // The pinned release deliberately differs between a page and bare Node.
  globalThis.location = {search};
  let elapsed = 0;
  const memory = new Map();
  const storage = {getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, String(value)), removeItem: key => memory.delete(key)};
  const data = {...input, extensionInstallers: input.extensionInstallers.map(install => (registry, data) => {
    const registerMinigame = record => registry.registerMinigame({
      ...record,
      // Replace the renderer/session only. Keep the original onResult and lifecycle.
      start: context => ({context})
    });
    install({...registry, registerMinigame}, data);
  })};
  const options = {
    storage,
    now: () => epoch + Math.round(elapsed * 1000),
    createCityMissions: engine => createCityMissionRuntime(engine, missionCatalog, {random: seededRandom(seed ^ 0x7463)}),
    installLearningV2: (engine, options) => installLearningV2(engine, {...options, load: () => { throw new Error('The offline simulation does not open learning questions'); }, random: seededRandom(seed ^ 0x1689)})
  };
  const engine = createEngine(data, options);
  const activity = createActivity(engine, {now: options.now, scheduling: !engine.cityMissions});
  requireOk(engine.enableReadyBuilding(), 'ready plan');
  requireOk(engine.setAvatar({created: true}), 'avatar');
  return {
    engine, activity, storage, memory, random: seededRandom(seed),
    get elapsed() { return elapsed; },
    advance: seconds => { elapsed += seconds; },
    readSave: () => JSON.parse(storage.getItem(STORAGE_KEY)),
    validate: () => validateSave(JSON.parse(storage.getItem(STORAGE_KEY)), data, engine.registry),
    reload: () => createEngine(data, options),
    start(id, level, extra = {}) {
      const context = gameContext(engine, data.config.minigames, Math.floor(this.random() * 0x100000000), id, level);
      return engine.startMinigame(id, {...context, config: data.config.minigames, gameId: id, ...extra});
    }
  };
}

export function gameIds({engine}) {
  return [...engine.registry.minigames.values()].filter(game => engine.flags.minigames && (!game.featureFlag || engine.flags[game.featureFlag])).map(game => game.id);
}

export function requireOk(result, operation) {
  if (!result?.ok) throw new Error(`${operation}: ${result?.reason ?? 'invalid result'}`);
  return result;
}
