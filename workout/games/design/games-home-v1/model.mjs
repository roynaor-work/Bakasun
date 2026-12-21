import { equipmentOffer } from '../../activity/equipment.mjs?v=island-v2-20261107-43';
import { STORAGE_KEY } from '../../engine/persistence.mjs?v=island-v2-20261107-43';

export {catalog} from './cards.mjs?v=island-v2-20261107-43';

// The experiment never reads or overwrites the original city. Scope auxiliary
// engine keys too (for example the adaptive difficulty history).
export const gameKey = key => key === STORAGE_KEY ? 'island.gamesHome.v1' : 'island.gamesHome.' + key;
export function gameStorage(storage) {
  return {
    getItem: key => storage.getItem(gameKey(key)),
    setItem: (key, value) => storage.setItem(gameKey(key), value),
    removeItem: key => storage.removeItem(gameKey(key))
  };
}

// Use the campaign the engine already advances. No season selection, fees or
// manual unlocking. A fully completed game stays playable at its last stage.
export function stageFor(state, id, config) {
  const progress = state.minigameProgress[id];
  if (!progress) return 1;
  const league = id === 'soccer' ? config.minigames.soccer.league : null;
  const limit = league?.leagues?.length ? league.leagues.length * league.matchesPerLeague : progress.stars.length;
  return Math.min(limit, Math.max(1, progress.stage));
}

// Show one available item per game, preferring the least upgraded track.
// If nothing is affordable, still show the next price or star requirement.
export function nextItem(state, data, { id, items }) {
  if (!items) return null;
  const choices = Object.entries(items).map(([key, art]) => ({
    key, art, ...equipmentOffer(state, data, id, key)
  })).filter(item => item.rank);
  const priority = item => item.ok ? 0 : item.reason === 'reason.money' ? 1 : 2;
  return choices.sort((a,b) => priority(a) - priority(b) || a.rank - b.rank || a.cost - b.cost)[0] ?? null;
}
