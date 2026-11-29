// v25.5 (29/11/2026), two defaults for the kids play session. Both are read from the page address.
//   ?openStages=0       brings the stage locks back (stages, leagues, bonus missions, a game that needs its building).
//   ?morningLearning=1  brings the daily learning mission back (the lock on the games, the mission button, the question before a new building).
// Outside a page (unit tests, tools) both keep the earlier behaviour: stages locked, the mission on.
const read = (name, search) => {
  try { return typeof search === 'string' ? new URLSearchParams(search).get(name) : null; } catch { return null; }
};

export function openStagesOn(search = globalThis.location?.search) {
  return typeof search === 'string' && read('openStages', search) !== '0';
}

export function morningLearningOn(search = globalThis.location?.search) {
  return typeof search !== 'string' || read('morningLearning', search) === '1';
}

/** A stage played ahead of the saved progress never touches the save: its stars are kept here, beside it, and only drawn on the
 * stage maps while the stages are open. With `?openStages=0` nothing reads them. Shape: {version:1, stars:{[gameId]:{[stage]:1..3}}}. */
export const OPEN_STAGES_KEY = 'island.openStages.v1';
const validStars = n => Number.isInteger(n) && n >= 1 && n <= 3;

export function readOpenStars(storage) {
  try {
    const raw = JSON.parse(storage.getItem(OPEN_STAGES_KEY) || 'null');
    if (!raw || raw.version !== 1 || !raw.stars || typeof raw.stars !== 'object' || Array.isArray(raw.stars)) return {};
    const out = {};
    for (const [id, row] of Object.entries(raw.stars)) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      for (const [stage, stars] of Object.entries(row)) {
        if (/^[1-9]\d{0,2}$/.test(stage) && validStars(stars)) (out[id] ??= {})[stage] = stars;
      }
    }
    return out;
  } catch { return {}; }
}

/** Keeps the best stars of an early stage. Returns the stars that are new (0 when storage refuses). */
export function recordOpenStars(storage, gameId, stage, stars) {
  if (typeof gameId !== 'string' || !Number.isInteger(stage) || stage < 1 || stage > 999 || !validStars(stars)) return 0;
  try {
    const all = readOpenStars(storage), previous = all[gameId]?.[stage] || 0;
    if (stars <= previous) return 0;
    (all[gameId] ??= {})[stage] = stars;
    storage.setItem(OPEN_STAGES_KEY, JSON.stringify({ version: 1, stars: all }));
    return stars - previous;
  } catch { return 0; }
}
