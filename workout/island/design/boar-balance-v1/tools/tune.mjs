// SPDX-License-Identifier: CC0-1.0
import { availableParallelism } from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { LEVELS } from '../../../minigames/boar-island/levels.mjs';
import { BASE_COMMIT, getStageData } from './levels-data.mjs';
import { ARTILLERY_STAGES, playCell, WORKSHEET_LABEL } from './measure.mjs';
import { AGES, SAMPLE_COUNT, STAGE_COUNT, cohortSeeds, summarize, targetRate } from './statistics.mjs';

const seeds = cohortSeeds(WORKSHEET_LABEL);
const round = number => Math.round(number * 1000) / 1000;
const target = stage => AGES.map(age => SAMPLE_COUNT * targetRate(age, stage));
const isEndpoint = stage => stage === 1 || stage === STAGE_COUNT;

// Each factor acts on a native difficulty field. The identity candidate
// preserves the original difficulty, including independent scripted pulse gaps.
function difficultyFor(stage, { hp, speed, gap, boss, damage }) {
  const base = LEVELS[stage - 1].difficulty;
  const result = {
    hp: round(base.hp * hp),
    speed: round(base.speed * speed),
    damage: round(base.damage * damage),
    gap: stage <= 20 ? round(base.gap * gap) : base.gap,
  };
  if (stage > 20) {
    result.spawnGap = round(base.spawnGap * gap);
    result.interWave = round(base.interWave * gap);
    if (base.bossHp) result.bossHp = Math.max(1, Math.round(base.bossHp * boss));
  }
  return result;
}

function loss(wins, aims) {
  return wins.reduce((total, n, i) => total + (n - aims[i]) ** 2, 0);
}

function changeCost(shape) {
  const { hp, speed, gap, boss, damage } = shape;
  return Math.log(hp) ** 2 + Math.log(speed) ** 2 + Math.log(gap) ** 2
    + 0.5 * Math.log(boss) ** 2 + 0.35 * Math.log(damage) ** 2;
}

function finalScore(stage, { difficulty, wins }) {
  const base = LEVELS[stage - 1].difficulty;
  const hp = difficulty.hp / base.hp;
  const speed = difficulty.speed / base.speed;
  const damage = difficulty.damage / base.damage;
  const boss = base.bossHp ? difficulty.bossHp / base.bossHp : hp;
  const spawn = stage > 20 ? difficulty.spawnGap / base.spawnGap : difficulty.gap / base.gap;
  const between = stage > 20 ? difficulty.interWave / base.interWave : spawn;
  const timingCost = .09 * (Math.log(spawn) ** 2 + Math.log(between) ** 2);
  const burstPenalty = 3 * Math.max(0, Math.log(damage / 3)) ** 2;
  const speedPenalty = 3 * Math.max(0, Math.log(speed / 2)) ** 2;
  return loss(wins, target(stage)) + .18 * changeCost({ hp, speed, gap: 1, boss, damage })
    + timingCost + burstPenalty + speedPenalty;
}

function measureCandidate(stage, difficulty) {
  const stageData = getStageData(stage, difficulty);
  const wins = AGES.map(age => summarize(playCell(stage, age, seeds, stageData)).wins);
  return { difficulty, wins };
}

const initialShapes = [
  [1, 1, 1],
  [.7, 1, 1],
  [1.45, 1, 1],
  [.45, .85, 1.2],
  [2.15, 1.25, .85],
  [3.2, 1.55, .68],
  [.27, .66, 1.35],
  [4.8, 1.9, .55],
];

function fitStage(stage, extraShapes = 0) {
  const aims = target(stage);
  const aimSum = aims[0] + aims[1];
  const cache = new Map();
  const byCounts = new Map();

  function evaluate(shape) {
    const difficulty = difficultyFor(stage, shape);
    const key = JSON.stringify(difficulty);
    if (cache.has(key)) return cache.get(key);
    const { wins } = measureCandidate(stage, difficulty);
    const score = loss(wins, aims) + 0.18 * changeCost(shape);
    const result = { difficulty, wins, score, shape };
    cache.set(key, result);
    const countKey = wins.join(',');
    if (score < (byCounts.get(countKey)?.score ?? Infinity)) byCounts.set(countKey, result);
    return result;
  }

  function searchDamage(hp, speed, gap, boss = hp, maxSteps = 7) {
    const shape = { hp, speed, gap, boss };
    let easier = .035;
    let harder = 18;
    let damage = 1;
    for (let step = 0; step < maxSteps; step++) {
      const { wins } = evaluate({ ...shape, damage });
      if (wins[0] + wins[1] > aimSum) easier = damage;
      else harder = damage;
      damage = Math.sqrt(easier * harder);
    }
  }

  const best = () => [...byCounts.values()].sort((a, b) => a.score - b.score)[0];
  const good = () => best().wins.every((n, index) => Math.abs(n - aims[index]) <= (isEndpoint(stage) ? 0.001 : 1.25));

  for (const [index, shape] of initialShapes.entries()) {
    searchDamage(...shape);
    if (index >= 2 && good()) break;
  }

  // When both ages do not cross their targets at the same damage, vary
  // enemy durability and the time available to clear the next group.
  const variations = [
    [1.28, 1, 1], [.78, 1, 1], [1, 1.28, 1], [1, .78, 1],
    [1, 1, 1.26], [1, 1, .79], [1.25, .8, 1.18], [.8, 1.25, .8],
    [1.4, 1, .72], [.72, 1, 1.4], [1.1, 1.12, .91], [.9, .9, 1.1],
    [1.65, 1.2, 1.25], [.61, .83, .8], [1.32, .68, .85], [.76, 1.47, 1.18],
  ];
  const maxVariations = (isEndpoint(stage) ? variations.length : 6) + extraShapes;
  for (let index = 0; index < maxVariations && (!good() || index < extraShapes); index++) {
    const { hp, speed, gap, boss } = best().shape;
    const [h, s, g] = variations[index % variations.length];
    searchDamage(hp * h, speed * s, gap * g, boss * h, isEndpoint(stage) ? 9 : 7);
  }

  return { stage, evaluations: cache.size, candidates: [...byCounts.values()].sort((a, b) => a.score - b.score) };
}

function chooseSeries(fitted) {
  let previous = [];
  for (const { stage, candidates } of fitted) {
    const aim = target(stage);
    const eligible = candidates.filter(candidate => !isEndpoint(stage)
      || candidate.wins.every((n, index) => Math.abs(n - aim[index]) < .001));
    const states = [];
    for (const raw of eligible) {
      const candidate = { ...raw, score: finalScore(stage, raw) };
      if (stage === 1) {
        states.push({ ...candidate, cost: candidate.score, path: [] });
        continue;
      }
      let best;
      for (const prior of previous) {
        const change = candidate.wins.map((n, index) => n - prior.wins[index]);
        if (change.some(n => Math.abs(n) / SAMPLE_COUNT > .15)) continue;
        const wiggle = change.reduce((sum, n) => sum + n ** 2 + 2 * Math.max(0, n) ** 2, 0);
        const cost = prior.cost + candidate.score + .22 * wiggle;
        if (!best || cost < best.cost) best = { ...candidate, cost, path: [...prior.path, prior] };
      }
      if (best) states.push(best);
    }
    if (!states.length) return { blocked: stage };
    previous = states;
  }

  const best = previous.reduce((a, b) => a.cost <= b.cost ? a : b);
  return { series: [...best.path, best] };
}

function workerFor(stage, extraShapes) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { stage, extraShapes } });
    worker.on('message', resolve);
    worker.on('error', reject);
    worker.on('exit', code => {
      if (code) reject(new Error(`Worker for stage ${stage} exited with ${code}`));
    });
  });
}

function argument(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

async function main() {
  const cachePath = argument('--cache');
  const only = argument('--stages')?.split(',').map(Number);
  const extra = Number(argument('--extra') ?? 0);
  let fitted = [];
  if (cachePath) {
    try {
      fitted = JSON.parse(readFileSync(cachePath, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  const wanted = only ?? Array.from({ length: STAGE_COUNT }, (_, i) => i + 1);
  const requested = new Set(wanted);
  if (wanted.some(stage => !Number.isInteger(stage) || stage < 1 || stage > STAGE_COUNT)) {
    throw new RangeError('Stages must be integers from 1 to 40');
  }
  fitted = fitted.filter(row => !ARTILLERY_STAGES.includes(row.stage) && (!only || !requested.has(row.stage)));
  const pending = wanted.filter(stage => !ARTILLERY_STAGES.includes(stage) && !fitted.some(row => row.stage === stage));
  const concurrency = Math.min(4, availableParallelism(), pending.length);
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (pending.length) {
      const stage = pending.shift();
      const result = await workerFor(stage, extra);
      fitted.push(result);
      fitted.sort((a, b) => a.stage - b.stage);
      if (cachePath) writeFileSync(cachePath, JSON.stringify(fitted));
      const best = result.candidates[0];
      process.stderr.write(`Stage ${stage} · ${result.evaluations} candidates · ${best.wins.join('/')}\n`);
    }
  }));

  const supplementPath = argument('--supplement') ?? new URL('../verification/tuning-supplement.json', import.meta.url);
  const extraCandidates = JSON.parse(readFileSync(supplementPath, 'utf8'));
  for (const stage of ARTILLERY_STAGES) fitted.push({ stage, candidates: [] });
  for (const { stage, difficulty } of extraCandidates) {
    const row = fitted.find(candidateSet => candidateSet.stage === stage);
    if (row) row.candidates.push(measureCandidate(stage, difficulty));
  }
  if (fitted.length !== STAGE_COUNT) return;
  fitted.sort((a, b) => a.stage - b.stage);
  const { series, blocked } = chooseSeries(fitted);
  if (blocked) throw new Error(`No smooth path through candidate sets at stage ${blocked}`);
  const patch = {
    baseCommit: BASE_COMMIT,
    levels: series.map(({ difficulty }, index) => ({ stage: index + 1, difficulty })),
  };
  const output = JSON.stringify(patch, null, 2) + '\n';
  if (process.argv.includes('--write')) writeFileSync(new URL('../level-patch.json', import.meta.url), output);
  else process.stdout.write(output);
}

if (isMainThread) await main();
else parentPort.postMessage(fitStage(workerData.stage, workerData.extraShapes));
