import {SaveIntegrityError} from './save-integrity.mjs';

export const WORLD = 'island.v1';
export const FORK = 'island.cityProgress.v1';
export const OPEN_STAGES = 'island.openStages.v1';
export const BOARD = 'bakasun-progress-board-v1';
export const BOARS = 'boar-island-v1';
const SKI_LEAGUE = 'island.alpine.league.v1';
const SKI_GHOSTS = 'island.alpine.ghosts.v1';
const RUNNER = 'island.alpine.runner.best.v1';
const own = Object.hasOwn;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => count(value) && value > 0;
const id = value => typeof value === 'string' && /^[a-zA-Z0-9][\w.:/,-]{0,127}$/.test(value);
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const union = (a, b) => [...new Set([...a, ...b])];
const lower = (a, b) => a === undefined ? b : b === undefined ? a : Math.min(a, b);
const fail = (key, code = 'invalid-save') => { throw new SaveIntegrityError(code, {key}); };
const values = (row, valid) => object(row) && Object.entries(row).every(([key, v]) => valid(v, key));
const maxMap = (a, b) => join(a, b, Math.max);

function join(a, b, merge) {
  return Object.fromEntries(union(Object.keys(a), Object.keys(b)).map(key =>
    [key, !own(a, key) ? b[key] : !own(b, key) ? a[key] : merge(a[key], b[key])]));
}

function parse(raw, key) {
  let value;
  try { value = JSON.parse(raw); } catch { fail(key); }
  const pending = [[value, 0]];
  while (pending.length) {
    const [item, depth] = pending.pop();
    if (depth > 48 || typeof item === 'number' && !Number.isFinite(item)) fail(key);
    if (item !== null && typeof item === 'object') {
      for (const [field, child] of Object.entries(item)) {
        if (['__proto__', 'prototype', 'constructor'].includes(field)) fail(key);
        pending.push([child, depth + 1]);
      }
    }
  }
  return value;
}

function version(value, max, key, field = 'version') {
  if (object(value) && Number.isInteger(value[field]) && value[field] > max) fail(key, 'future-schema');
}

function jsonPolicy(normalize, merge) {
  return {
    normalize(raw, key) {
      const value = normalize(parse(raw, key), key);
      return {value, raw: JSON.stringify(value)};
    },
    merge(left, right, key) {
      const conflicts = [];
      const value = merge(left.value, right.value, conflicts, key);
      return {raw: JSON.stringify(value), conflicts};
    },
  };
}

function validateHoops(club, key) {
  const score = value => value === null || Array.isArray(value) && value.length === 2 && value.every(count);
  const game = g => object(g) && id(g.id) && id(g.home) && id(g.away) && score(g.score);
  if (!object(club) || !object(club.season) || !positive(club.season.n) ||
      !Array.isArray(club.season.schedule) || !club.season.schedule.every(r =>
        object(r) && Number.isInteger(r.round) && Array.isArray(r.games) && r.games.every(game)) ||
      !Array.isArray(club.rewarded) || !club.rewarded.every(id)) fail(key);
}

function preserveHoops(out, local, incoming, conflicts) {
  if (local.team !== incoming.team) {
    conflicts.push('hoops.team');
    return local;
  }
  const sameSeason = local.season.n === incoming.season.n;
  const result = structuredClone(sameSeason ? local : out);
  const other = incoming;
  const oldGames = new Map(other.season.schedule.flatMap(round => round.games.map(g => [g.id, g])));
  if (sameSeason) {
    for (const round of result.season.schedule) {
      for (const game of round.games) {
        const previous = oldGames.get(game.id);
        if (!previous) continue;
        if (previous.home !== game.home || previous.away !== game.away) {
          if (previous.score !== null) conflicts.push('hoops.season.schedule');
          continue;
        }
        if (game.score === null) game.score = previous.score;
        else if (previous.score !== null && !equal(game.score, previous.score)) conflicts.push('hoops.season.score');
      }
    }
    result.season.champion ??= other.season.champion;
    const awarded = union(local.rewarded, incoming.rewarded);
    if (awarded.length > 200) conflicts.push('hoops.rewarded');
    result.rewarded = awarded.slice(0, 200);
  }
  result.credits = Math.max(local.credits, incoming.credits);
  result.together = Math.max(local.together, incoming.together);
  const leftPlayers = new Map(local.roster.map(player => [player.id, player]));
  const rightPlayers = new Map(incoming.roster.map(player => [player.id, player]));
  if (leftPlayers.size !== rightPlayers.size || [...leftPlayers.keys()].some(player => !rightPlayers.has(player))) {
    conflicts.push('hoops.roster');
    return local;
  }
  for (const player of result.roster) {
    const a = leftPlayers.get(player.id), b = rightPlayers.get(player.id);
    for (const stat of ['gp', 'pts', 'reb', 'ast', 'stl', 'blk']) player[stat] = Math.max(a[stat], b[stat]);
    for (const rating of Object.keys(player.ratings)) {
      if (rating !== 'height' && Number.isFinite(a.ratings[rating]) && Number.isFinite(b.ratings[rating])) {
        player.ratings[rating] = Math.max(a.ratings[rating], b.ratings[rating]);
      }
    }
  }
  result.lineup = local.lineup;
  result.tactics = local.tactics;
  result.difficulty = local.difficulty;
  result.profile = local.profile;
  result.autoSub = local.autoSub;
  return result;
}

function worldPolicy({data, registry, persistence, mergeMissionSaves, validMissionState}, isFork) {
  return jsonPolicy((value, key) => {
    if (!object(value)) fail(key);
    version(value, persistence.CURRENT_VERSION, key);
    // An untagged modern world otherwise gets routed through v1 and can lose progress.
    if (value.version == null && ['minigameProgress', 'hangar', 'hoops', 'islandRacingLeague', 'cityDepthVersion'].some(k => own(value, k))) fail(key);
    version(value.islandRacingLeague, 1, key);
    version(value.hoops, 1, key, 'v');
    version(value.cityProgress, 1, key);
    version(value.cityMissions, 1, key);
    if (own(value, 'hoops')) validateHoops(value.hoops, key);
    if (own(value, 'cityMissions') && !validMissionState?.(value.cityMissions)) fail(key);
    if (!isFork && own(value, 'cityProgress')) fail(key);
    let result;
    try { result = persistence.migrateSave(value, data, registry); }
    catch { fail(key); }
    if (!result.ok) fail(key, result.reason === 'reason.future' ? 'future-schema' : 'invalid-save');
    return result.state;
  }, (a, b, conflicts, key) => {
    let result;
    try {
      result = persistence.importWorld(b, a, data, registry, {
        mergeCityMissions(target, incoming) {
          if (!incoming.cityMissions) return;
          target.cityMissions = mergeMissionSaves(target.cityMissions, incoming.cityMissions);
          if (target.cityMissions.completedConstruction.length < new Set([
            ...(a.cityMissions?.completedConstruction ?? []), ...incoming.cityMissions.completedConstruction,
          ]).size) conflicts.push('cityMissions.completedConstruction');
        },
      });
    } catch { fail(key, 'merge-rejected'); }
    if (!result.ok) fail(key, 'merge-rejected');
    const out = result.state;
    if (result.conflicts) conflicts.push('buildings');
    // Volatile settings, policies and timestamps belong to the open city.
    out.updatedAt = a.updatedAt;
    out.tennisDifficulty = a.tennisDifficulty;
    out.learning.age = a.learning.age;
    out.learning.required = a.learning.required;
    if (a.learning.v2 && out.learning.v2) out.learning.v2.age = a.learning.v2.age;
    for (const [station, left] of Object.entries(a.learning.stations)) {
      const merged = out.learning.stations[station];
      merged.level = Math.max(left.level, b.learning.stations[station].level);
    }
    out.hoops = preserveHoops(out.hoops, a.hoops, b.hoops, conflicts);
    const localRaces = a.islandRacingLeague.history;
    const incomingRaces = b.islandRacingLeague.history.filter(row => !localRaces.some(race => equal(race, row)));
    // Keep local career history first when the game's bounded history fills.
    if (incomingRaces.length + localRaces.length > 150) conflicts.push('islandRacingLeague.history');
    out.islandRacingLeague.history = [...localRaces, ...incomingRaces.slice(0, 150 - localRaces.length)];
    for (const [season, champion] of Object.entries(a.islandRacingLeague.champion)) {
      if (champion === 'player') out.islandRacingLeague.champion[season] = champion;
    }
    out.islandRacingLeague.seasonRank = join(a.islandRacingLeague.seasonRank, b.islandRacingLeague.seasonRank, lower);
    out.islandRacingLeague.shortRaces = a.islandRacingLeague.shortRaces;
    if (a.cityProgress && b.cityProgress) {
      out.cityProgress.unlocked = union(a.cityProgress.unlocked, b.cityProgress.unlocked);
      if (!equal(a.cityProgress.projects, b.cityProgress.projects) ||
          a.cityProgress.activeSeconds < b.cityProgress.activeSeconds) conflicts.push('cityProgress.timeline');
    } else if (b.cityProgress) {
      // Project IDs and clocks belong to the city where the project started.
      conflicts.push('cityProgress.timeline');
    }
    try { if (!persistence.validateSave(out, data, registry).ok) fail(key, 'merge-rejected'); }
    catch { fail(key, 'merge-rejected'); }
    return out;
  });
}

const stage = key => /^[1-9]\d{0,2}$/.test(key);
const openStars = jsonPolicy((value, key) => {
  version(value, 1, key);
  if (value?.version !== 1 || !values(value.stars, (row, game) =>
    id(game) && values(row, (stars, n) => stage(n) && positive(stars) && stars <= 3))) fail(key);
  return value;
}, (a, b) => ({version: 1, stars: join(a.stars, b.stars, maxMap)}));

function recordsPolicy(cfg, alpineRecords) {
  return jsonPolicy((value, key) => {
    version(value, cfg.version, key);
    const record = object(value) && !own(value, 'version') ? {version: cfg.version, best: value.best, runs: []} : value;
    if (!alpineRecords.validRecords(record, cfg)) fail(key);
    return record;
  }, (a, b) => ({version: cfg.version, best: join(a.best, b.best, (x, y) =>
    (x.ms < y.ms || x.ms === y.ms && x.rank <= y.rank) ? x : y),
  runs: union(a.runs, b.runs).slice(-cfg.runHistory)}));
}

function ghostsPolicy(ghosts) {
  return jsonPolicy((value, key) => {
    version(value, ghosts.GHOST_VERSION, key);
    if (value?.version !== ghosts.GHOST_VERSION || !values(value.stages, (g, n) => stage(n) && ghosts.validGhost(g))) fail(key);
    return value;
  }, (a, b) => ({...a, stages: join(a.stages, b.stages, (x, y) => x.ms <= y.ms ? x : y)}));
}

const runner = jsonPolicy((v, key) => {
  version(v, 1, key);
  if (!object(v) || !['pine', 'ice', 'lava', 'aurora', 'village', 'peak'].includes(v.theme) ||
      ![1, 2, 3].includes(v.difficulty) || !['score', 'distance', 'coins', 'elapsed'].every(k => count(v[k])) ||
      v.score !== v.distance + 5 * v.coins) fail(key);
  return v;
}, (a, b) => a.score >= b.score ? a : b);

const lap = {
  normalize(raw, key) {
    if (!/^\d+(\.\d+)?(e[+-]?\d+)?$/i.test(raw) || !Number.isFinite(Number(raw)) || Number(raw) <= 0) fail(key);
    return {raw, value: Number(raw)};
  },
  merge: (a, b) => a.value <= b.value ? a : b,
};

function boarPolicy(boars) {
  return jsonPolicy((v, key) => {
    version(v, 2, key);
    if (!object(v) || ![1, 2].includes(v.version) ||
      !['coins', 'kills', 'bestWave'].every(k => count(v[k]) && v[k] <= 1e7) ||
      !positive(v.nextWave) || v.nextWave > 1e7 ||
      !values(v.upgrades, count) || (v.version === 2 && !values(v.weapons, count))) fail(key);
    const normalized = boars.sanitizeSave(v);
    if (v.version === 2) {
      for (const field of ['upgrades', 'weapons']) {
        if (!Object.entries(v[field]).every(([k, n]) => own(normalized[field], k) && normalized[field][k] === n)) fail(key);
      }
    }
    const campaign = v.campaignLevelsV1;
    if (campaign !== undefined) {
      if (!object(campaign) || !positive(campaign.unlocked) ||
        !Array.isArray(campaign.cleared) || !campaign.cleared.every(positive) ||
        !Array.isArray(campaign.upgrades) || !campaign.upgrades.every(id)) fail(key);
      normalized.campaignLevelsV1 = campaign;
    }
    return normalized;
  }, (a, b) => {
    const result = {...a, weapons: maxMap(a.weapons, b.weapons), upgrades: maxMap(a.upgrades, b.upgrades)};
    for (const field of ['coins', 'nextWave', 'bestWave', 'kills']) result[field] = Math.max(a[field], b[field]);
    const x = a.campaignLevelsV1, y = b.campaignLevelsV1;
    if (x && y) result.campaignLevelsV1 = {unlocked: Math.max(x.unlocked, y.unlocked),
      cleared: union(x.cleared, y.cleared).sort((m, n) => m - n), upgrades: union(x.upgrades, y.upgrades)};
    else if (y) result.campaignLevelsV1 = y;
    return result;
  });
}

function validTrack(t) {
  return object(t) && typeof t.label === 'string' && ['points', 'targets', 'hits'].includes(t.unit) &&
    count(t.best) && (t.maximum === null || positive(t.maximum)) && count(t.lastAt) &&
    [null, true, false].includes(t.lastOutcome) && typeof t.improved === 'boolean' && Array.isArray(t.points) &&
    t.points.length <= 6 && t.points.every(p => object(p) && count(p.at) && count(p.value));
}

const boardStats = [
  'activities', 'activeDays', 'longestStreak', 'improvements', 'workoutImprovements', 'gameImprovements',
  'improvedTracks', 'gameKinds', 'workoutKinds', 'activityKinds', 'rescueRounds', 'helpMissions',
  'masteredStages', 'mostWins', 'retries', 'hardFeedback',
];

const progressBoard = jsonPolicy((v, key) => {
  version(v, 1, key);
  const s = v?.state;
  if (!object(s) || !count(s.stars) || !count(s.lastAt) ||
      !['activityCounts', 'wins', 'stats', 'badges'].every(k => values(s[k], count)) ||
      !boardStats.every(k => own(s.stats, k)) ||
      !values(s.mastered, b => b === true) ||
      !values(s.days, (day, n) => /^-?\d+$/.test(n) && object(day) && count(day.stars) && count(day.praises)) ||
      !values(s.tracks, validTrack) || !object(s.preferences) ||
      ![null, '6-8', '9-12'].includes(s.preferences.ageBand) ||
      ![null, 'masculine', 'feminine'].includes(s.preferences.form) || !object(s.praise) ||
      !(s.praise.latest === null || object(s.praise.latest) && id(s.praise.latest.reason) &&
        count(s.praise.latest.slot) && count(s.praise.latest.at)) ||
      !Array.isArray(s.praise.recent) || !s.praise.recent.every(x => typeof x === 'string') ||
      !Array.isArray(v.events) || v.events.length > 400 || !v.events.every(id)) fail(key);
  return v;
}, (a, b, conflicts) => {
  const x = a.state, y = b.state;
  const tracks = join(x.tracks, y.tracks, (left, right) => {
    if (left.unit !== right.unit) { conflicts.push('tracks.unit'); return left; }
    const last = left.lastAt >= right.lastAt ? left : right;
    const points = new Map([...left.points, ...right.points].map(p => [`${p.at}:${p.value}`, p]));
    return {...last, best: Math.max(left.best, right.best), improved: left.improved || right.improved,
      points: [...points.values()].sort((p, q) => p.at - q.at).slice(-6)};
  });
  return {...a, state: {...x, stars: Math.max(x.stars, y.stars), lastAt: Math.max(x.lastAt, y.lastAt),
    tracks, days: join(x.days, y.days, (u, v) => maxMap(u, v)), activityCounts: maxMap(x.activityCounts, y.activityCounts),
    wins: maxMap(x.wins, y.wins), stats: maxMap(x.stats, y.stats), badges: join(x.badges, y.badges, lower),
    mastered: {...x.mastered, ...y.mastered}}, events: union(a.events, b.events).slice(-400)};
});

/**
 * Explicit allowlist for the audited release. Supply the actual save validators
 * from the engine, plus the fork's prepared data/registry if that key is in use.
 */
export function createIslandProfile({world, fork, alpineLeague, alpineRecords, alpineGhosts, boars}) {
  const cfg = world.data.config.minigames.alpineRush.records;
  const skiRecords = recordsPolicy(cfg, alpineRecords), ghosts = ghostsPolicy(alpineGhosts);
  const league = jsonPolicy((value, key) => {
    version(value, alpineLeague.VERSION, key);
    if (!alpineLeague.validLeague(value)) fail(key);
    return value;
  }, alpineLeague.mergeLeague);
  const forkPolicy = fork ? worldPolicy(fork, true) : {
    normalize(raw, key) { fail(key, 'fork-context-required'); },
  };
  const policies = new Map([[WORLD, worldPolicy(world, false)], [FORK, forkPolicy], [OPEN_STAGES, openStars],
    [cfg.storageKey, skiRecords], [SKI_GHOSTS, ghosts], [SKI_LEAGUE, league], [RUNNER, runner],
    [BOARD, progressBoard], [BOARS, boarPolicy(boars)]]);
  const rulesSuffix = /^\.rules-v241-[0-9a-f]{16}$/;
  return key => {
    if (policies.has(key)) return policies.get(key);
    if (key.startsWith(cfg.storageKey) && rulesSuffix.test(key.slice(cfg.storageKey.length))) return skiRecords;
    if (key.startsWith(SKI_GHOSTS) && rulesSuffix.test(key.slice(SKI_GHOSTS.length))) return ghosts;
    if (/^island\.racing\.best\.[\w-]{1,80}$/.test(key)) return lap;
    return null;
  };
}
