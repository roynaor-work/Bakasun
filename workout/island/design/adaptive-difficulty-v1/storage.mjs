import {adjustedValue, classifyAttempt, GAMES, nextDifficulty} from './adaptive-difficulty.mjs';

export const STORAGE_KEY = 'island.adaptiveDifficulty.v1';
const NEUTRAL = Object.freeze(nextDifficulty());
const ignored = () => false;

function load(storage) {
  const games = Object.create(null);
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null');
    if (saved?.version === 1 && saved.games && typeof saved.games === 'object') {
      for (const id of Object.keys(GAMES)) {
        if (Object.hasOwn(saved.games, id)) games[id] = nextDifficulty(saved.games[id]);
      }
    }
  } catch {
    // Storage may be blocked. The same state machine still runs in memory.
  }
  return games;
}

// The host supplies localStorage. This module has no browser side effects at import time.
export function createAdaptiveDifficulty({enabled = false, storage} = {}) {
  const open = new Map();
  let games;

  function startAttempt(gameId, base) {
    if (enabled !== true || !Object.hasOwn(GAMES, gameId) || !Number.isFinite(base) || base <= 0) {
      return Object.freeze({value: base, finish: ignored});
    }
    games ??= load(storage);
    const state = games[gameId] ?? NEUTRAL;
    const token = Symbol();
    open.set(gameId, token);
    const value = adjustedValue(gameId, base, state);

    function finish(result) {
      if (open.get(gameId) !== token) return false;
      open.delete(gameId);
      const outcome = classifyAttempt(gameId, result);
      if (outcome === null) return false;
      const next = nextDifficulty(state, outcome);
      if (next.step === state.step && next.pending === state.pending) return true;
      games[gameId] = next;
      try {
        storage?.setItem(STORAGE_KEY, JSON.stringify({version: 1, games}));
      } catch {
        // Keep the current session's calibration even when persistence fails.
      }
      return true;
    }

    return Object.freeze({value, finish});
  }

  return Object.freeze({startAttempt});
}
