import {availableParallelism} from 'node:os';
import {isMainThread, parentPort, Worker, workerData} from 'node:worker_threads';
import {classifyAttempt, GAMES, STEP_FACTOR, MIN_STEP, MAX_STEP} from '../adaptive-difficulty.mjs';
import {createAdaptiveDifficulty} from '../storage.mjs';
import {AGES, STAGES, playAttempt} from './games.mjs';

const RUNS = 30;
const ATTEMPTS = 5;
const SEED_OFFSET = 7;
const BASE = '6806a715a5507a62b6e07193e89c91b2519187be';

function armStats() {
  return {
    winsByAttempt: Array(ATTEMPTS).fill(0), firstWins: Array(ATTEMPTS).fill(0),
    easyWins: 0, censored: 0, eased: 0, hardened: 0,
  };
}

function record(stats, result, game, index, firstWin) {
  if (result.censored) stats.censored++;
  if (typeof result.leagueRankWin === 'boolean') {
    stats.leagueRankWins ??= Array(ATTEMPTS).fill(0);
    stats.leagueRankWins[index] += Number(result.leagueRankWin);
  }
  if (result.won !== true) return firstWin;
  stats.winsByAttempt[index]++;
  if (classifyAttempt(game, result) === 'easy-win') stats.easyWins++;
  if (!firstWin) stats.firstWins[index]++;
  return true;
}

function summarize(stats) {
  const wins = stats.firstWins.reduce((a, b) => a + b, 0);
  return {
    ...stats, winsWithin5: wins, noWin: RUNS - wins,
    meanAttemptsToWin: wins ? stats.firstWins.reduce((sum, count, index) => sum + count * (index + 1), 0) / wins : null,
  };
}

async function measure(game, stage, age) {
  const before = armStats();
  const after = armStats();
  let beforeOnly = 0;
  let afterOnly = 0;
  const scenarios = new Map();
  async function play(seed, scale) {
    const key = seed + ':' + scale;
    if (!scenarios.has(key)) scenarios.set(key, await playAttempt({game, stage, age, seed, scale}));
    return scenarios.get(key);
  }

  for (let runSeed = 1; runSeed <= RUNS; runSeed++) {
    const off = createAdaptiveDifficulty();
    const on = createAdaptiveDifficulty({enabled: true});
    let firstBefore = false;
    let firstAfter = false;
    let previousScale = 1;
    for (let index = 0; index < ATTEMPTS; index++) {
      const seed = (runSeed - 1 + SEED_OFFSET * index) % RUNS + 1;
      const baseline = off.startAttempt(game, 1);
      const adjusted = on.startAttempt(game, 1);
      const a = await play(seed, baseline.value);
      const b = await play(seed, adjusted.value);
      firstBefore = record(before, a, game, index, firstBefore);
      firstAfter = record(after, b, game, index, firstAfter);
      baseline.finish(a);
      adjusted.finish(b);
      const easier = GAMES[game].easier === 'higher'
        ? adjusted.value > previousScale : adjusted.value < previousScale;
      if (adjusted.value !== previousScale) {
        if (easier) after.eased++;
        else after.hardened++;
      }
      previousScale = adjusted.value;
    }
    beforeOnly += Number(firstBefore && !firstAfter);
    afterOnly += Number(firstAfter && !firstBefore);
  }
  return {
    game, stage, age, runs: RUNS, modelExecutions: scenarios.size,
    before: summarize(before), after: summarize(after), beforeOnly, afterOnly,
  };
}

async function measureGame({game, ages}) {
  const rows = [];
  for (const stage of STAGES[game]) {
    for (const age of ages) {
      rows.push(await measure(game, stage, age));
      console.error(game + ' ' + stage + ' ' + age + ' complete');
    }
  }
  return rows;
}

function runWorker(job) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), {workerData: job});
    let rows;
    worker.once('message', result => { rows = result; });
    worker.once('error', reject);
    worker.once('exit', code => {
      if (code || !rows) reject(new Error(job.game + ' worker exited without results, code ' + code));
      else resolve(rows);
    });
  });
}

if (isMainThread) {
  const games = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(STAGES);
  if (new Set(games).size !== games.length || games.some(game => !Object.hasOwn(STAGES, game))) {
    throw new RangeError('Select distinct games from ' + Object.keys(STAGES).join(', '));
  }
  const priority = ['soccer', 'islandRacing', 'navalDuel', 'streetSlam', 'alienDefense', ...games];
  const jobs = [...new Set(priority)].filter(game => games.includes(game)).flatMap(game =>
    ['boarDefense', 'fireRescue'].includes(game) ? [{game, ages: AGES}] : AGES.map(age => ({game, ages: [age]})));
  let next = 0;
  const result = new Array(jobs.length);
  const poolSize = Math.min(4, availableParallelism(), jobs.length);
  await Promise.all(Array.from({length: poolSize}, async () => {
    while (next < jobs.length) {
      const index = next++;
      result[index] = await runWorker(jobs[index]);
    }
  }));
  const rows = result.flat().sort((a, b) =>
    games.indexOf(a.game) - games.indexOf(b.game) || a.stage - b.stage || AGES.indexOf(a.age) - AGES.indexOf(b.age));
  console.log(JSON.stringify({
    base: BASE, node: process.version, runsPerCell: RUNS, attemptsPerRun: ATTEMPTS,
    seedOffset: SEED_OFFSET,
    stepFactor: STEP_FACTOR, minStep: MIN_STEP, maxStep: MAX_STEP,
    staticKidsLevel: true, fireNoGear: Boolean(process.env.KIDS_FIRE_NOGEAR),
    games, rows,
  }, null, 2));
} else {
  parentPort.postMessage(await measureGame(workerData));
}
