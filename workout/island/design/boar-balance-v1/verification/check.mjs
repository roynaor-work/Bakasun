// SPDX-License-Identifier: CC0-1.0
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { levelFor } from '../../../minigames/boar-island/levels.mjs';
import { BASE_COMMIT } from '../tools/levels-data.mjs';
import {
  AGES,
  MAX_ADJACENT_RATE_CHANGE,
  SAMPLE_COUNT,
  STAGE_COUNT,
  summarize,
  targetRate,
  wilson,
} from '../tools/statistics.mjs';

function checkSeeds(seeds, label) {
  assert.ok(Array.isArray(seeds), `${label} seed list`);
  assert.equal(seeds.length, SAMPLE_COUNT, `${label} seed count`);
  assert.equal(new Set(seeds).size, SAMPLE_COUNT, `${label} unique seed count`);
  for (const seed of seeds) {
    assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xFFFFFFFF, `${label} uint32 seed`);
  }
}

function checkPatch(patch) {
  assert.equal(patch.baseCommit, BASE_COMMIT, 'Patch base commit');
  assert.ok(Array.isArray(patch.levels), 'Patch level list');
  assert.equal(patch.levels.length, STAGE_COUNT, 'Patch level count');
  for (const [index, { stage, difficulty }] of patch.levels.entries()) {
    assert.equal(stage, index + 1, 'Patch stage order');
    assert.ok(difficulty && typeof difficulty === 'object' && !Array.isArray(difficulty), `Stage ${stage} difficulty`);
    const original = levelFor(stage);
    const fields = Object.keys(original.difficulty).filter(field => field !== 'clearBonus').sort();
    assert.deepEqual(Object.keys(difficulty).sort(), fields, `Stage ${stage} combat difficulty fields`);
    for (const [field, value] of Object.entries(difficulty)) {
      assert.ok(Number.isFinite(value) && value > 0, `Invalid stage ${stage} ${field}`);
    }
    if (original.v1) assert.equal(difficulty.gap, original.difficulty.gap, `Stage ${stage} inert gap`);
  }
}

function checkWilson() {
  const extreme = wilson(0, SAMPLE_COUNT);
  assert.equal(extreme.low, 0);
  assert.ok(Math.abs(extreme.high - 0.11351339317396876) < 1e-12, 'Wilson upper limit for 0/30');
  assert.equal(wilson(SAMPLE_COUNT, SAMPLE_COUNT).high, 1);
  assert.deepEqual(summarize('01011'), { wins: 3, n: 5, rate: 0.6, ...wilson(3, 5) });
  assert.throws(() => summarize('01\n'), TypeError);
}

function curveStats(wins) {
  const maxChange = Math.max(...wins.slice(1).map((count, index) => Math.abs(count - wins[index])));
  return { first: wins[0], last: wins.at(-1), maxChange };
}

function checkCell(row, column) {
  const { wins, n, low, high, rate } = summarize(row[column]);
  const context = `Age ${row.age}, stage ${row.stage}, ${column}`;
  assert.equal(n, SAMPLE_COUNT, `${context} trial count`);
  assert.ok(0 <= low && low <= rate && rate <= high && high <= 1, `${context} Wilson interval`);
  return wins;
}

export function checkArtifacts(results, patch) {
  checkWilson();
  checkPatch(patch);
  assert.equal(results.baseCommit, BASE_COMMIT, 'Measurement base commit');
  assert.equal(results.samples, SAMPLE_COUNT, 'Trials per age/configuration/stage');
  const { worksheet, holdout } = results.cohorts;
  checkSeeds(worksheet, 'Worksheet');
  if (holdout !== undefined) {
    checkSeeds(holdout, 'Holdout');
    const worksheetSeeds = new Set(worksheet);
    assert.ok(holdout.every(seed => !worksheetSeeds.has(seed)), 'Worksheet and holdout must use disjoint seeds');
  }

  assert.ok(Array.isArray(results.rows), 'Measurement rows');
  assert.equal(results.rows.length, AGES.length * STAGE_COUNT, 'Measurement row count');
  const rowKey = (age, stage) => JSON.stringify([age, stage]);
  const rows = new Map(results.rows.map(row => [rowKey(row.age, row.stage), row]));
  const checked = [];
  for (const age of AGES) {
    const worksheetWins = [];
    const holdoutWins = [];
    for (let stage = 1; stage <= STAGE_COUNT; stage++) {
      const row = rows.get(rowKey(age, stage));
      assert.ok(row, `Missing age ${age} stage ${stage}`);
      checkCell(row, 'before');
      worksheetWins.push(checkCell(row, 'after'));
      if (holdout !== undefined) holdoutWins.push(checkCell(row, 'holdoutAfter'));
    }

    const fitted = curveStats(worksheetWins);
    assert.equal(fitted.first, Math.round(SAMPLE_COUNT * targetRate(age, 1)), `Age ${age} first stage wins`);
    assert.equal(fitted.last, Math.round(SAMPLE_COUNT * targetRate(age, STAGE_COUNT)), `Age ${age} last stage wins`);
    assert.ok(
      fitted.maxChange <= Math.floor(SAMPLE_COUNT * MAX_ADJACENT_RATE_CHANGE),
      `Age ${age} worksheet maximum of ${fitted.maxChange} wins between adjacent stages`,
    );
    checked.push({ age, worksheet: fitted, holdout: holdoutWins.length ? curveStats(holdoutWins) : undefined });
  }

  return checked;
}

async function main(args) {
  const files = args.filter(arg => arg !== '--replay');
  assert.ok(files.length <= 2 && files.every(path => !path.startsWith('--')), 'Usage: check.mjs [--replay] [results.json] [level-patch.json]');
  const resultsPath = files[0] ?? new URL('./results.json', import.meta.url);
  const patchPath = files[1] ?? new URL('../level-patch.json', import.meta.url);
  const results = JSON.parse(readFileSync(resultsPath, 'utf8'));
  const patch = JSON.parse(readFileSync(patchPath, 'utf8'));
  const checked = checkArtifacts(results, patch);
  for (const { age, worksheet, holdout } of checked) {
    const describe = ({ first, last, maxChange }) => {
      const points = (100 * maxChange / SAMPLE_COUNT).toFixed(2);
      return `from ${first}/${SAMPLE_COUNT} to ${last}/${SAMPLE_COUNT} with a maximum adjacent change of ${points} pp`;
    };
    console.log(`Age ${age} worksheet runs ${describe(worksheet)}`);
    if (holdout) console.log(`Age ${age} holdout runs ${describe(holdout)}`);
  }

  if (args.includes('--replay')) {
    const { measure } = await import('../tools/measure.mjs');
    const replay = measure(patch);
    assert.equal(replay.baseCommit, results.baseCommit, 'Replayed base commit');
    assert.equal(replay.samples, results.samples, 'Replayed sample count');
    assert.deepEqual(replay.cohorts, results.cohorts, 'Replayed seed cohorts');
    assert.equal(replay.rows.length, results.rows.length, 'Replayed row count');
    for (const [index, row] of replay.rows.entries()) {
      assert.deepEqual(row, results.rows[index], `Replayed age ${row.age} stage ${row.stage}`);
    }
    console.log(`Replayed all ${replay.rows.length} measurement rows`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main(process.argv.slice(2));
}
