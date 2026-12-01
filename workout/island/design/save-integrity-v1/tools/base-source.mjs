import {readFile} from 'node:fs/promises';
import {resolve, sep} from 'node:path';
import {pathToFileURL} from 'node:url';

export const RELEASE = 'island-v2-20261107-30';
export const NOW = 1_794_000_000_000;

export async function openBase(path) {
  const root = path ? pathToFileURL(resolve(path) + sep) : new URL('../../../', import.meta.url);
  const read = async url => JSON.parse(await readFile(new URL(url), 'utf8'));
  const {version} = await read(new URL('release.json', root));
  if (version !== RELEASE) throw new Error(`Expected ${RELEASE}, found ${version}. Pass the audited workout/island directory.`);
  const from = path => import(new URL(path, root).href);
  const [persistence, engine, registry, loader] = await Promise.all([
    from('engine/persistence.mjs'), from('engine/engine.mjs'), from('engine/registry.mjs'), from('engine/load-data.mjs'),
  ]);
  const data = await loader.loadData(root, async url => ({ok: true, json: () => read(url)}));
  return {root, from, data, persistence, createEngine: engine.createEngine, createRegistry: registry.createRegistry};
}

export class MemoryStorage {
  map;
  attempts = [];
  constructor(entries = {}, fail = () => false) {
    this.map = new Map(Object.entries(entries));
    this.fail = fail;
  }
  get length() { return this.map.size; }
  key(index) { return [...this.map.keys()][index] ?? null; }
  getItem(key) { return this.map.get(key) ?? null; }
  setItem(key, raw) {
    this.attempts.push(key);
    if (this.fail(key, raw, this)) throw new DOMException('Injected write refusal', 'QuotaExceededError');
    this.map.set(key, String(raw));
  }
  removeItem(key) { this.map.delete(key); }
}
