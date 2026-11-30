export const STORAGE_KEY = 'island.adaptiveDifficulty.v1';
export const FLAG = 'adaptiveDifficulty';
export const STEP_FACTOR = 1.09;
export const MIN_STEP = -4;
export const MAX_STEP = 4;

function rule(parameter, easier, easyWinMargin) {
  return Object.freeze({parameter, easier, easyWinMargin});
}

export const GAMES = Object.freeze({
  boarDefense: rule('enemyHpScale', 'lower', .6),
  alienDefense: rule('boltSecondsMult', 'higher', -2),
  tennis: rule('reach', 'higher', 2),
  islandRacing: rule('aiCorner', 'lower', .15),
  navalDuel: rule('enemyLives', 'lower', .7),
  fireRescue: rule('extinguishPerSecond', 'higher', .25),
  streetSlam: rule('baseLevel', 'lower', 6),
  soccer: rule('keeper', 'lower', 2),
  catchCriminal: rule('radiusScale', 'higher', .8),
  alpineRush: rule('collisionHalfWidthScale', 'lower', 2),
});

const NEUTRAL = Object.freeze({step: 0, pending: null});
const LOSS = 'loss';
const EASY = 'easy-win';
const WIN = 'win';

export function adaptiveDifficultyEnabled(search = '', rollout = false) {
  const values = new URLSearchParams(search).getAll(FLAG);
  if (values.includes('0')) return false;
  return values.includes('1') || rollout === true;
}

export function classifyAttempt(gameId, {won, margin} = {}) {
  if (!Object.hasOwn(GAMES, gameId)) return null;
  if (won === false) return LOSS;
  if (won !== true) return null;
  return Number.isFinite(margin) && margin >= GAMES[gameId].easyWinMargin ? EASY : WIN;
}

function normalize(state) {
  const step = Number.isSafeInteger(state?.step)
    ? Math.max(MIN_STEP, Math.min(MAX_STEP, state.step))
    : 0;
  const pending = state?.pending === LOSS || state?.pending === EASY ? state.pending : null;
  return {step, pending};
}

export function nextDifficulty(state, outcome) {
  const current = normalize(state);
  if (outcome === WIN) return {step: current.step, pending: null};
  if (outcome !== LOSS && outcome !== EASY) return current;
  if (current.pending !== outcome) return {step: current.step, pending: outcome};

  const delta = outcome === LOSS ? 1 : -1;
  return {
    step: Math.max(MIN_STEP, Math.min(MAX_STEP, current.step + delta)),
    pending: null,
  };
}

export function adjustedValue(gameId, base, state) {
  if (!Object.hasOwn(GAMES, gameId) || !Number.isFinite(base) || base <= 0) return base;
  const {step} = normalize(state);
  const exponent = GAMES[gameId].easier === 'higher' ? step : -step;
  const value = base * STEP_FACTOR ** exponent;
  return Number.isFinite(value) && value > 0 ? value : base;
}

function load(storage) {
  const games = Object.create(null);
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null');
    if (saved?.version === 1 && saved.games && typeof saved.games === 'object') {
      for (const id of Object.keys(GAMES)) {
        if (Object.hasOwn(saved.games, id)) games[id] = normalize(saved.games[id]);
      }
    }
  } catch {
    // Storage can be blocked. The same state machine still runs in memory.
  }
  return games;
}

const ignored = () => false;

// Pass localStorage from the host. Importing this module never accesses the browser.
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
      const outcome = classifyAttempt(gameId, result ?? {});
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
