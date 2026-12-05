export const SAVE_KEY = 'island.v1';

function venue(id, buildingId, requiresBuilding, title, lastStage) {
  return Object.freeze({ id, buildingId, requiresBuilding, title, lastStage });
}

// Order follows the map from right to left, top to bottom in both orientations.
export const venues = Object.freeze([
  venue('streetSlam', 'basketball', 'basketball', 'כדורסל', 10),
  venue('soccer', 'soccer', 'soccer', 'כדורגל', 15),
  venue('tennis', 'tennis', 'tennis', 'טניס', 30),
  venue('islandRacing', 'racePark', null, 'מרוצים', 30),
  venue('alpineRush', 'skiLodge', null, 'סקי', 3),
  venue('fireRescue', 'fireStation', 'fireStation', 'כיבוי אש', 30),
  venue('catchCriminal', 'lookout', null, 'תפוס את הפושע', 10),
  venue('alienDefense', 'airbase', 'airbase', 'חלליות', 30),
  venue('boarDefense', 'orchard', null, 'אי החזירים', 1),
  venue('navalDuel', 'harbor', 'harbor', 'ספינות', 30),
]);

export function simpleCityEnabled(search) {
  return new URLSearchParams(search).get('simpleCity') === '1';
}

export function readCitySave(storage) {
  try {
    const raw = storage.getItem(SAVE_KEY);
    const state = raw === null ? null : JSON.parse(raw);
    return state && typeof state === 'object' && !Array.isArray(state) ? state : null;
  } catch {
    return null;
  }
}

export function cityAvailability(id, { enabled, legacy, eligible = () => true }) {
  if (!enabled || !venues.some(venue => venue.id === id)) return legacy(id);
  return eligible(id) ? { ok: true } : { ok: false, reason: 'reason.locked' };
}

export function planLaunch(id, state) {
  const venue = venues.find(row => row.id === id);
  if (!venue) throw new RangeError('Unknown game: ' + id);
  const reached = state?.minigameProgress?.[id]?.stage;
  const stage = Number.isSafeInteger(reached) ? Math.max(1, Math.min(venue.lastStage, reached)) : 1;
  // Games with manual difficulty use a session-only preset in the child menu.
  return Object.freeze({ id, stage, ...(['tennis', 'streetSlam'].includes(id) ? { difficulty: 'easy' } : {}) });
}
