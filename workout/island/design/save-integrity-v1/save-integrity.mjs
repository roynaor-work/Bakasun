const FORMAT = 'island-save-v1';
export const BACKUP_KEY = 'island.saveIntegrity.v1';
export const LOCK_NAME = 'island.saveIntegrity';
export const MAX_FILE_BYTES = 3_000_000;
const MAX_PAYLOAD_BYTES = 2_200_000;
const MAX_KEYS = 512;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true});
const own = Object.hasOwn;
const keyPattern = /^[a-zA-Z0-9][\w.:-]{0,159}$/;

export class SaveIntegrityError extends Error {
  constructor(code, {key, cause} = {}) {
    super(key ? `${code} (${key})` : code, {cause});
    this.name = 'SaveIntegrityError';
    this.code = code;
    if (key) this.key = key;
  }
}

const problem = (code, details) => { throw new SaveIntegrityError(code, details); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const rawMap = () => Object.create(null);
const writeOrder = (before, writes) => Object.keys(writes).sort((a, b) =>
  (writes[a].length - (before[a]?.length ?? 0)) - (writes[b].length - (before[b]?.length ?? 0)));

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

function base64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

function checkEntries(entries) {
  if (!object(entries) || Object.keys(entries).length > MAX_KEYS) problem('invalid-entries');
  for (const [key, raw] of Object.entries(entries)) {
    if (!keyPattern.test(key) || key === BACKUP_KEY || typeof raw !== 'string') problem('invalid-entry', {key});
  }
}

/** Raw, explicitly selected Storage values. The checksum detects accidental corruption. */
export function encodeSave(entries) {
  checkEntries(entries);
  const bytes = encoder.encode(JSON.stringify(Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))));
  if (bytes.length > MAX_PAYLOAD_BYTES) problem('too-large');
  return `${FORMAT}.${crc32(bytes)}.${base64(bytes)}`;
}

export function decodeSave(text) {
  if (typeof text !== 'string' || text.length > MAX_FILE_BYTES) problem('too-large');
  const trimmed = text.trim();
  const [format, checksum, payload, extra] = trimmed.split('.');
  if (format !== FORMAT) problem('unsupported-format');
  if (extra !== undefined || !/^[a-f0-9]{8}$/.test(checksum ?? '') || !payload) problem('invalid-envelope');
  let bytes;
  try { bytes = Uint8Array.from(atob(payload), c => c.charCodeAt(0)); }
  catch (cause) { problem('invalid-envelope', {cause}); }
  if (bytes.length > MAX_PAYLOAD_BYTES) problem('too-large');
  if (base64(bytes) !== payload) problem('invalid-envelope');
  if (crc32(bytes) !== checksum) problem('checksum');
  let entries;
  try { entries = JSON.parse(decoder.decode(bytes)); }
  catch (cause) { problem('invalid-envelope', {cause}); }
  checkEntries(entries);
  // Enforce the encoder's canonical representation, including unique keys.
  if (encodeSave(entries) !== trimmed) problem('invalid-envelope');
  return Object.assign(rawMap(), entries);
}

let ownership;

export async function browserSaveLock(task) {
  const locks = globalThis.navigator?.locks;
  if (!locks) problem('lock-unavailable');
  // A per-operation lock alone can hand off before Chromium's other renderer has
  // observed localStorage updates. One document owns the writer for its lifetime.
  const request = ownership ??= new Promise((resolve, reject) => {
    locks.request(LOCK_NAME + '.owner', {mode: 'exclusive', ifAvailable: true}, lock => {
      resolve(Boolean(lock));
      if (lock) return new Promise(() => {}); // The browser releases it when the document closes.
    }).catch(reject);
  });
  let acquired;
  try { acquired = await request; }
  finally { if (!acquired && ownership === request) ownership = undefined; }
  if (!acquired) problem('writer-busy');
  return locks.request(LOCK_NAME, {mode: 'exclusive'}, task);
}

/**
 * select(key) returns a codec with normalize(raw, key) and merge(local, incoming, key).
 * Both codec methods return {raw: string, conflicts?: string[]}. The caller supplies
 * game-specific rules. A migration plan is synchronous and returns changed raw values.
 */
export function createSaveIntegrity({storage, select, exclusive = browserSaveLock, now = Date.now}) {
  function read(key) {
    try { return storage.getItem(key); }
    catch (cause) { problem('storage-read', {key, cause}); }
  }

  function write(key, raw) {
    try {
      if (raw === null) storage.removeItem(key);
      else storage.setItem(key, raw);
    } catch (cause) { problem(cause?.name === 'QuotaExceededError' ? 'quota' : 'storage-write', {key, cause}); }
  }

  function capture() {
    const entries = rawMap();
    let keys;
    try { keys = Array.from({length: storage.length}, (_, index) => storage.key(index)); }
    catch (cause) { problem('storage-read', {cause}); }
    for (const key of keys) {
      if (key === null || key === BACKUP_KEY || !select(key)) continue;
      const raw = read(key);
      if (raw !== null) entries[key] = raw;
    }
    return entries;
  }

  function journal() {
    const raw = read(BACKUP_KEY);
    if (raw === null) return {version: 1, copies: [], pending: null};
    let log;
    try {
      log = JSON.parse(raw);
      if (log?.version !== 1 || !Array.isArray(log.copies) || log.copies.length > 3 || !own(log, 'pending')) throw new Error('shape');
      for (const copy of log.copies) {
        if (!Number.isSafeInteger(copy.at) || copy.at < 0 || !['import', 'migration'].includes(copy.kind)) throw new Error('copy');
        decodeSave(copy.save);
      }
      if (log.pending !== null) {
        if (!log.copies.length) throw new Error('baseline');
        checkEntries(log.pending);
        if (!Object.keys(log.pending).length || Object.keys(log.pending).some(key => !select(key))) throw new Error('pending');
      }
    } catch (cause) { problem('backup-invalid', {cause}); }
    return log;
  }

  const storeJournal = log => write(BACKUP_KEY, JSON.stringify(log));
  const same = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([key, raw]) => b[key] === raw);

  function recover() {
    const log = journal();
    if (log.pending === null) return {recovered: false};
    const before = decodeSave(log.copies[0].save);
    const changed = Object.entries(log.pending);
    // A newer writer could have touched a key while a tab was closed. Check all keys
    // before restoring any, and do not undo an unrelated value.
    for (const [key, after] of changed) {
      const value = read(key);
      if (value !== after && value !== (before[key] ?? null)) problem('recovery-conflict', {key});
    }
    for (const key of writeOrder(before, log.pending).reverse()) {
      const original = before[key] ?? null;
      const value = read(key);
      if (value === original) continue;
      if (value !== log.pending[key]) problem('recovery-conflict', {key});
      write(key, original);
    }
    storeJournal({...log, pending: null});
    return {recovered: true};
  }

  function requireSettled() {
    if (journal().pending !== null) problem('recovery-required');
  }

  function transact(kind, plan) {
    return exclusive(() => {
      requireSettled();
      const before = capture();
      const {changes, conflicts = []} = plan(Object.freeze(before));
      const writes = Object.fromEntries(Object.entries(changes).filter(([key, raw]) => raw !== before[key]));
      checkEntries(writes);
      if (!Object.keys(writes).length) return {changed: [], conflicts};
      const next = {...before, ...writes};
      checkEntries(next);
      if (encoder.encode(JSON.stringify(next)).length > MAX_PAYLOAD_BYTES) problem('too-large');
      const at = now();
      if (!Number.isSafeInteger(at) || at < 0) problem('invalid-time');
      const log = journal();
      const entry = {kind, at, save: encodeSave(before)};
      if (!same(before, capture())) problem('stale-save');
      // One atomic key update rotates the three snapshots and records the intended writes.
      // Failure here leaves the old journal and all game keys intact.
      const pending = {version: 1, copies: [entry, ...log.copies].slice(0, 3), pending: writes};
      storeJournal(pending);
      try {
        if (!same(before, capture())) problem('stale-save');
        // Shrink first to make room for growing values and undo in the reverse order.
        for (const key of writeOrder(before, writes)) {
          if (read(key) !== (before[key] ?? null)) problem('stale-save', {key});
          write(key, writes[key]);
        }
        storeJournal({...pending, pending: null});
      } catch (cause) {
        try { recover(); }
        catch (rollback) { problem('recovery-required', {cause: new AggregateError([cause, rollback])}); }
        throw cause;
      }
      return {changed: Object.keys(writes), conflicts};
    });
  }

  function codec(key) {
    const value = select(key);
    if (!value || key === BACKUP_KEY) problem('unsupported-key', {key});
    return value;
  }

  const exportText = async () => exclusive(() => {
    requireSettled();
    return encodeSave(capture());
  });
  const importText = async text => {
    const incoming = decodeSave(text);
    return transact('import', before => {
      const changes = rawMap(), conflicts = [];
      for (const [key, raw] of Object.entries(incoming)) {
        const policy = codec(key);
        const right = policy.normalize(raw, key);
        if (!own(before, key)) { changes[key] = right.raw; continue; }
        const left = policy.normalize(before[key], key);
        const merged = left.raw === right.raw ? left : policy.merge(left, right, key);
        // A no-op import keeps the exact local bytes, including legacy data.
        const normalized = policy.normalize(merged.raw, key);
        changes[key] = normalized.raw === left.raw ? before[key] : normalized.raw;
        for (const field of merged.conflicts ?? []) conflicts.push({key, field});
      }
      return {changes, conflicts};
    });
  };

  return {
    exportText,
    async exportFile() {
      return new Blob([await exportText(), '\n'], {type: 'text/plain;charset=utf-8'});
    },
    importText,
    async importFile(file) {
      if (!Number.isSafeInteger(file?.size) || file.size < 0 || file.size > MAX_FILE_BYTES || typeof file.text !== 'function') problem('too-large');
      return importText(await file.text());
    },
    async migrate(plan) {
      return transact('migration', before => {
        const requested = plan(before);
        checkEntries(requested);
        const changes = rawMap();
        for (const [key, raw] of Object.entries(requested)) {
          if (raw !== before[key]) changes[key] = codec(key).normalize(raw, key).raw;
        }
        return {changes};
      });
    },
    async backups() {
      return exclusive(() => journal().copies.map(copy => ({...copy})));
    },
    async recover() { return exclusive(recover); },
  };
}
