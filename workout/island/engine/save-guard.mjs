// Save guard (v25.8, `?saveGuard=1`, off by default). Wires the save-integrity-v1 audit (Codex,
// design/save-integrity-v1) into the island's real save path. Without the flag app.mjs never loads
// this file and every save behaves exactly as before.
//
// What it does, all on the physical localStorage, for the island saves only (other keys pass through):
//   1. a read that failed blocks the writes of that key until a read succeeds (no default written over a save);
//   2. one writer per browser profile: the first tab owns the saves (Web Lock), any other tab is read-only;
//      on top of that every write checks the stored value is still the one this page read (compare and set),
//      which also catches a tab of an older release that does not know the lock;
//   3. a value of a newer schema is never written over by an older one (reset is the one explicit exception);
//   4. three rolling backup copies (island.saveGuard.v1) before the first write of each page load, before a
//      reset and before an import; a schema change that cannot be backed up is not written;
//   5. a write refused for quota keeps the last good value, frees the guard's own backups and local
//      diagnostics, and retries the newest value later, so progress held in memory is not dropped.
// No network, no new text, nothing collected. Export/import of a checksummed file (Codex format
// island-save-v1.<crc32>.<base64>) is offered as functions only; there is no parent gate yet, so no button.
import {encodeSave,decodeSave,browserSaveLock,createSaveIntegrity} from '../design/save-integrity-v1/save-integrity.mjs?v=island-v2-20261107-37';

export const GUARD_KEY = 'island.saveGuard.v1';
export const HELD_KEYS = Object.freeze(['island.v1', 'island.cityProgress.v1']);
export const OPEN_STAGES_KEY = 'island.openStages.v1';
const GUARDED = new Set([...HELD_KEYS, OPEN_STAGES_KEY]);
const COPIES = 3;
/** Local diagnostics only (STORAGE-MAP.md: reports, telemetry, bench samples). Never a save, freed before a save is lost. */
const EXPENDABLE = key => /^island\.[\w-]+\.lastLoadReport$/.test(key) || key === 'island.soccer.telemetry' || key === 'boar-island-bench';

export function saveGuardOn(search = globalThis.location?.search) {
  try { return typeof search === 'string' && new URLSearchParams(search).get('saveGuard') === '1'; } catch { return false; }
}

export class SaveGuardError extends Error {
  constructor(code, key) { super(key ? `${code} (${key})` : code); this.name = 'SaveGuardError'; this.code = code; this.key = key; }
}

const schemaOf = raw => {
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {ok: false};
    return {ok: true, version: Number.isInteger(value.version) ? value.version : null};
  } catch { return {ok: false}; }
};
const quotaError = error => error?.name === 'QuotaExceededError' || error?.code === 22 || error?.code === 1014;

/**
 * Wraps a Storage. `owner`: true (this tab owns the saves), false (another tab does: read-only),
 * null (no Web Locks in this browser: compare-and-set only). `timers` lets tests drive the retry.
 */
export function createSaveGuard(raw, {owner = null, now = Date.now, timers = globalThis, retryMs = 15000} = {}) {
  const known = new Map();          // key -> the value this page last read or wrote
  const failedRead = new Set();     // keys whose last read threw
  const backedUp = new Set();       // held keys already copied in this page load
  let readOnly = owner === false ? 'writer-busy' : null;
  let permitReplace = false;
  let pending = null, timer = null;
  const status = {owner, refused: 0, retried: 0, backups: 0, lastError: null};

  const refuse = (code, key) => { status.refused++; status.lastError = code; throw new SaveGuardError(code, key); };

  function readJournal() {
    let text;
    try { text = raw.getItem(GUARD_KEY); } catch { return null; }
    if (text === null) return {version: 1, copies: []};
    try {
      const log = JSON.parse(text);
      if (log?.version !== 1 || !Array.isArray(log.copies)) return null;
      return log;
    } catch { return null; }
  }
  function writeJournal(copies) {
    for (let keep = copies.length; keep >= 1; keep--) {
      try { raw.setItem(GUARD_KEY, JSON.stringify({version: 1, copies: copies.slice(0, keep)})); return true; }
      catch (error) { if (!quotaError(error)) return false; }
    }
    return false;
  }
  /** Adds one copy of `key`'s stored value. Returns false when the copy could not be stored. */
  function backup(kind, key, value) {
    if (value === null || value === undefined) return true;
    const log = readJournal();
    if (!log) return false;   // a journal this build cannot read is kept as it is
    if (log.copies[0]?.key === key && log.copies[0]?.save && (() => { try { return decodeSave(log.copies[0].save)[key] === value; } catch { return false; } })()) return true;
    let save;
    try { save = encodeSave({[key]: value}); } catch { return false; }
    const ok = writeJournal([{kind, key, at: now(), save}, ...log.copies].slice(0, COPIES));
    if (ok) status.backups++;
    return ok;
  }
  /** keepNewest: a schema change keeps the copy taken just before it. */
  function freeSpace(keepNewest) {
    let freed = false;
    const log = readJournal();
    if (log && log.copies.length > (keepNewest ? 1 : 0)) {
      try { if (keepNewest) freed = writeJournal(log.copies.slice(0, 1)); else { raw.removeItem(GUARD_KEY); freed = true; } } catch {}
    }
    const keys = [];
    try { for (let i = 0; i < raw.length; i++) { const key = raw.key(i); if (key && EXPENDABLE(key)) keys.push(key); } } catch {}
    for (const key of keys) { try { raw.removeItem(key); freed = true; } catch {} }
    return freed;
  }
  function schedule() {
    if (timer || !pending || typeof timers?.setTimeout !== 'function') return;
    timer = timers.setTimeout(() => { timer = null; flush(); }, retryMs);
  }
  /** Writes the newest refused value again (same checks as a normal write). True when nothing is left pending. */
  function flush() {
    if (!pending) return true;
    const {key, value} = pending;
    status.retried++;
    try { guardedSet(key, value, true); return true; }
    catch (error) { if (error?.code === 'quota') schedule(); else pending = null; return false; }
  }

  function guardedSet(key, value, retry = false) {
    value = String(value);
    if (readOnly) refuse(readOnly, key);
    if (failedRead.has(key)) {
      // The writer built this value without the stored one. Write only once a fresh read shows nothing to lose.
      let current;
      try { current = raw.getItem(key); } catch { refuse('read-failed', key); }
      if (current !== null) refuse('read-failed', key);
      failedRead.delete(key); known.set(key, null);
    }
    const held = HELD_KEYS.includes(key);
    let current;
    try { current = raw.getItem(key); } catch { refuse('read-failed', key); }
    if (held) {
      if (!known.has(key)) refuse('not-read', key);
      if (current !== known.get(key) && !permitReplace) { readOnly = 'stale-save'; refuse('stale-save', key); }
    }
    let migration = false;
    if (current !== null) {
      const before = schemaOf(current), after = schemaOf(value);
      if (!held && !before.ok && !permitReplace) refuse('unreadable-value', key);   // a damaged side value is kept, not replaced
      if (before.ok && after.ok && before.version !== null && (after.version === null || after.version < before.version) && !permitReplace) refuse('future-schema', key);
      migration = before.ok && after.ok && before.version !== after.version;
    }
    if (held && !backedUp.has(key) && current !== null) {
      if (!backup(migration ? 'migration' : 'session', key, current) && migration) refuse('backup-failed', key);
      backedUp.add(key);
    }
    try { raw.setItem(key, value); }
    catch (error) {
      if (!quotaError(error)) { status.lastError = 'storage-write'; throw error; }
      // The stored value is still the last good one. Make room from the guard's own copies and diagnostics, try once more.
      let wrote = false;
      if (freeSpace(migration)) { try { raw.setItem(key, value); wrote = true; } catch {} }
      if (!wrote) {
        if (held) { pending = {key, value}; schedule(); }
        status.lastError = 'quota';
        if (!retry) status.refused++;
        throw new SaveGuardError('quota', key);
      }
    }
    known.set(key, value);
    if (pending?.key === key) pending = null;
    return undefined;
  }

  const storage = {
    getItem(key) {
      if (!GUARDED.has(key)) return raw.getItem(key);
      let value;
      try { value = raw.getItem(key); }
      catch (error) { failedRead.add(key); throw error; }
      // A held save read after a failed first read: only an empty one lifts the block (the page holds a default city).
      if (failedRead.has(key) && (!HELD_KEYS.includes(key) || value === null)) failedRead.delete(key);
      if (!failedRead.has(key)) known.set(key, value);
      return value;
    },
    setItem(key, value) {
      if (!GUARDED.has(key)) return raw.setItem(key, value);
      return guardedSet(key, value);
    },
    removeItem(key) {
      if (!GUARDED.has(key)) return raw.removeItem(key);
      // The island never needs to remove a save; a reset replaces it in one write.
      refuse('remove-refused', key);
    },
    get length() { return raw.length; },
    key(index) { return raw.key(index); },
  };

  return {
    storage,
    status: () => ({...status, readOnly, pending: Boolean(pending), failedReads: [...failedRead]}),
    /** Copies every held save as it is stored now (before a reset or an import). */
    snapshot(kind) {
      for (const key of HELD_KEYS) {
        let value;
        try { value = raw.getItem(key); } catch { continue; }
        if (value !== null && backup(kind, key, value)) backedUp.add(key);
      }
    },
    /** While on, a held write may replace a newer or changed value (an explicit reset only; the engine turns it off after). */
    allowReplace(on = true) { permitReplace = Boolean(on); },
    flush,
    backups() { return readJournal()?.copies.map(({kind, key, at}) => ({kind, key, at})) ?? null; },
    /** The stored text of one backup copy (index 0 = newest), for a parent to keep. Never written back by itself. */
    backupText(index = 0) { const copy = readJournal()?.copies[index]; return copy ? copy.save : null; },
    markStale(code = 'reload-required') { readOnly = code; },
  };
}

/** Asks for the one-writer lock (shared with the Codex module, same document-long owner). */
export async function claimOwner() {
  try { await browserSaveLock(() => true); return true; }
  catch (error) { return error?.code === 'writer-busy' ? false : null; }
}

/**
 * Export/import of the checksummed save file (functions only, no interface: there is no parent gate yet).
 * `profile` is built lazily from the modules the Codex profile asks for. After an import the guard turns
 * read-only, so the page in memory cannot overwrite what was imported; the caller reloads the page.
 */
export function createSaveFiles({guard, storage, data, version = 'island-v2-20261107-37'}) {
  let integrity;
  async function open() {
    if (integrity) return integrity;
    const tag = `?v=${version}`;
    const [{createIslandProfile}, persistence, {createRegistry}, missions, alpineLeague, alpineRecords, alpineGhosts, boars, city] = await Promise.all([
      import('../design/save-integrity-v1/island-profile.mjs' + tag), import('./persistence.mjs' + tag), import('./registry.mjs' + tag),
      import('../assets/city-missions-v1/logic.mjs' + tag), import('../minigames/alpine-league-core.mjs' + tag),
      import('../minigames/alpine-records.mjs' + tag), import('../minigames/alpine-league-ghost.mjs' + tag),
      import('../minigames/boar-island/chain.mjs' + tag), import('../assets/city-progression-v1/island-adapter.mjs' + tag),
    ]);
    const plain = {...data}; delete plain.cityProgress;
    const registry = createRegistry(plain);
    const forkData = {...plain, config: structuredClone(plain.config), buildings: structuredClone(plain.buildings), featureFlags: {...plain.featureFlags}};
    city.prepareCityProgressData(forkData);
    const forkRegistry = createRegistry(forkData); forkRegistry.cityProgress = forkData.cityProgress;
    const world = {data: plain, registry, persistence, ...missions};
    const select = createIslandProfile({world, fork: {...world, data: forkData, registry: forkRegistry}, alpineLeague, alpineRecords, alpineGhosts, boars});
    integrity = createSaveIntegrity({storage, select});
    return integrity;
  }
  return {
    async exportText() { guard?.flush(); return (await open()).exportText(); },
    async exportFile() { guard?.flush(); return (await open()).exportFile(); },
    async importText(text) { const result = await (await open()).importText(text); if (result.changed.length) guard?.markStale(); return result; },
    async importFile(file) { const result = await (await open()).importFile(file); if (result.changed.length) guard?.markStale(); return result; },
  };
}
