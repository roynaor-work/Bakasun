import {availableParallelism} from 'node:os';
import {isMainThread, parentPort, Worker, workerData} from 'node:worker_threads';
import {classifyAttempt, createAdaptiveDifficulty, GAMES, STEP_FACTOR, MIN_STEP, MAX_STEP} from '../adaptive-difficulty.mjs';
import {AGES, STAGES, playAttempt} from './games.mjs';

const RUNS = 30;
const ATTEMPTS = 5;
const BASE = '6806a715a5507a62b6e07193e89c91b2519187be';

function armStats() {
  return {
    winsByAttempt: Array(ATTEMPTS).fill(0), firstWins: Array(ATTEMPTS).fill(0),
    easyWins: 0, censored: 0, eased: 0, hardened: 0,
  };
}

function record(stats, result, game, index, firstWin) {
  if (result.censored) stats.censored++;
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
  for (let runSeed = 1; runSeed <= RUNS; runSeed++) {
    const off = createAdaptiveDifficulty();
    const on = createAdaptiveDifficulty({enabled: true});
    let firstBefore = false;
    let firstAfter = false;
    let previousScale = 1;
    for (let index = 0; index < ATTEMPTS; index++) {
      const args = {game, stage, age, runSeed, seed: runSeed + RUNS * index};
      const baseline = off.startAttempt(game, 1);
      const adjusted = on.startAttempt(game, 1);
      const a = await playAttempt({...args, scale: baseline.value});
      const b = adjusted.value === baseline.value ? a : await playAttempt({...args, scale: adjusted.value});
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
  return {game, stage, age, runs: RUNS, before: summarize(before), after: summarize(after), beforeOnly, afterOnly};
}

async function measureGame(game) {
  const rows = [];
  for (const stage of STAGES[game]) {
    for (const age of AGES) rows.push(await measure(game, stage, age));
    console.error(game + ' ' + stage + ' complete');
  }
  return rows;
}

function runWorker(game) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), {workerData: game});
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', code => {
      if (code) reject(new Error(game + ' worker exited with ' + code));
    });
  });
}

if (isMainThread) {
  const games = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(STAGES);
  if (new Set(games).size !== games.length || games.some(game => !Object.hasOwn(STAGES, game))) {
    throw new RangeError('Select distinct games from ' + Object.keys(STAGES).join(', '));
  }
  let next = 0;
  const result = new Array(games.length);
  const poolSize = Math.min(4, availableParallelism(), games.length);
  await Promise.all(Array.from({length: poolSize}, async () => {
    while (next < games.length) {
      const index = next++;
      result[index] = await runWorker(games[index]);
    }
  }));
  console.log(JSON.stringify({
    base: BASE, node: process.version, runsPerCell: RUNS, attemptsPerRun: ATTEMPTS,
    stepFactor: STEP_FACTOR, minStep: MIN_STEP, maxStep: MAX_STEP,
    staticKidsLevel: true, fireNoGear: Boolean(process.env.KIDS_FIRE_NOGEAR),
    games, rows: result.flat(),
  }, null, 2));
} else {
  parentPort.postMessage(await measureGame(workerData));
}
