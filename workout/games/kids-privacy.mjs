/** Kids privacy (v25.18, 09/12/2026; Roy's privacy decisions of 07/12/2026, items 4-8). One address flag, `?kidsPrivacy=1`, OFF by default:
 * `=0`, any other value or no flag = the island exactly as before. Everything a child or a parent sees changes only with the flag on.
 *  5  the three links from the island to the separate training app are hidden (ui/city-access.mjs); football practice stays in the island.
 *  6  no age: a start level (easy / medium / challenging, default easy) chosen at first run beside the character, and in the parent window
 *     in place of the learning stations' "age of the child" buttons (LEARNING_AGE sets the stations' start age from the level).
 *     The level is stored on the device only (island.startLevel.v1) and is turned into the existing address switches by `levelSearch`:
 *       easy        = kidsLevelV2=1 + kidsControls=1&kidsControlsAge=7 (the 6-8 profile) + adaptiveEase=1
 *       medium      = kidsControls=1&kidsControlsAge=9 + adaptiveEase=1
 *       challenging = adaptiveEase=1 (touch controls as they are, the stages as written)
 *     adaptiveEase then moves the difficulty by the results, as in design/adaptive-difficulty-v1. A switch written in the address always wins.
 *  7  a full reset in the parent window (behind the existing hold gate and a confirm dialog) removes every island key on this device
 *     (`islandOwnedKey`), never another app's keys on the same origin (the training app's kidfit.*, the events app's bakasun.*).
 *     Cache API entries and the service worker stay. Before the wipe, island writes are switched off for the rest of this page
 *     (`freezeIslandWrites`), because the page's own unload saves (engine, save guard) would otherwise write the old city back.
 *  8  the parent window has no "copy the full save to the clipboard"; backup to a file and restore from a file stay.
 * Also under the flag (PR 489 scan, two old address escapes): ?racingCredit=old (a browser tab out of the race) and ?privacy=v246 (network voices)
 * are ignored. Pure helpers, no DOM; storage is passed in or read from globalThis. */
export const KIDS_PRIVACY_FLAG = 'kidsPrivacy';
/** On only with `?kidsPrivacy=1` (the last value wins). */
export function kidsPrivacyOn(search = globalThis.location?.search ?? '') {
  try { return new URLSearchParams(search || '').getAll(KIDS_PRIVACY_FLAG).at(-1) === '1'; } catch { return false; }
}

export const START_LEVEL_KEY = 'island.startLevel.v1';
export const START_LEVELS = Object.freeze(['easy', 'medium', 'challenging']);
export const DEFAULT_START_LEVEL = 'easy';
export const LEVEL_LABELS = Object.freeze({ easy: 'קלה', medium: 'בינונית', challenging: 'מאתגרת' });
/** The learning stations asked for an exact age (4..12 in the parent window); with the flag the level replaces that question and
 * sets the age the stations start from: easy = 6 (the 6-8 audience), medium = 8, challenging = 10. The answers move it on from there. */
export const LEARNING_AGE = Object.freeze({ easy: 6, medium: 8, challenging: 10 });
export const LEVEL_PARAMS = Object.freeze({
  easy: Object.freeze({ kidsLevelV2: '1', kidsControls: '1', kidsControlsAge: '7', adaptiveEase: '1' }),
  medium: Object.freeze({ kidsControls: '1', kidsControlsAge: '9', adaptiveEase: '1' }),
  challenging: Object.freeze({ adaptiveEase: '1' }),
});

function localStore(storage) {
  if (storage !== undefined) return storage;
  try { return globalThis.localStorage || null; } catch { return null; }
}
/** The stored choice, or null when none was made on this device. */
export function storedStartLevel(storage) {
  try {
    const saved = JSON.parse(localStore(storage)?.getItem(START_LEVEL_KEY) ?? 'null');
    return saved?.version === 1 && START_LEVELS.includes(saved.level) ? saved.level : null;
  } catch { return null; }
}
export const readStartLevel = storage => storedStartLevel(storage) ?? DEFAULT_START_LEVEL;
export function saveStartLevel(level, storage) {
  if (!START_LEVELS.includes(level)) return false;
  try { localStore(storage)?.setItem(START_LEVEL_KEY, JSON.stringify({ version: 1, level })); return true; } catch { return false; }
}

/** The address the difficulty readers see. Without the flag: the very same string. With it: the start level's switches added,
 * each only when the address does not already name it. */
export function levelSearch(search = globalThis.location?.search ?? '', storage) {
  const q = new URLSearchParams(search || '');
  const home = q.getAll('gamesHome').at(-1) === '1';
  if (!home && !kidsPrivacyOn(search)) return search;
  const level = home && !kidsPrivacyOn(search) ? 'easy' : readStartLevel(storage);
  for (const [key, value] of Object.entries(LEVEL_PARAMS[level])) if (!q.has(key)) q.set(key, value);
  return '?' + q.toString();
}

/** Keys this island owns on the shared origin. Everything the island writes starts with "island." (saves, corrupt copies, the guard,
 * settings, hand choices, how-to, records, offline status, load reports, adaptive difficulty, the start level), plus the boar campaign
 * ("boar-island-*") and the progress board ("bakasun-progress-board-v1" and its probe). Nothing else. */
export function islandOwnedKey(key) {
  return typeof key === 'string' && (key.startsWith('island.') || key.startsWith('boar-island-') || key.startsWith('bakasun-progress-board-v1'));
}
/** Remove every island key from one Storage. Returns the removed keys (a key that fails to go is left and not listed). */
export function wipeIslandStorage(storage) {
  const keys = [];
  try { for (let i = 0; i < storage.length; i++) { const key = storage.key(i); if (islandOwnedKey(key)) keys.push(key); } } catch { return []; }
  const removed = [];
  for (const key of keys) { try { storage.removeItem(key); removed.push(key); } catch { /* leave it */ } }
  return removed;
}
/** From now on, in this document only, a write of an island key to localStorage or sessionStorage does nothing (other keys pass).
 * The next page starts with the ordinary Storage again. Returns true when the switch is in place. */
export function freezeIslandWrites(proto = globalThis.Storage?.prototype) {
  if (!proto || typeof proto.setItem !== 'function') return false;
  if (proto.setItem.islandFrozen) return true;
  const write = proto.setItem;
  const frozen = function setItem(key, value) { if (islandOwnedKey(String(key))) return undefined; return write.call(this, key, value); };
  frozen.islandFrozen = true;
  try { Object.defineProperty(proto, 'setItem', { configurable: true, writable: true, enumerable: true, value: frozen }); return true; } catch { return false; }
}
/** The full reset. Switches island writes off, removes every island key, and returns the address to open: the same page without a
 * hash, so the island opens as on first run. */
export function fullReset({ local = localStore(), session = (() => { try { return globalThis.sessionStorage || null; } catch { return null; } })(), href = globalThis.location?.href, proto } = {}) {
  const frozen = freezeIslandWrites(proto);
  const removed = local ? wipeIslandStorage(local) : [];
  if (session) wipeIslandStorage(session);
  let next = href;
  try { const url = new URL(href); url.hash = ''; next = url.href; } catch { /* keep */ }
  return { ok: true, frozen, removed, href: next };
}
