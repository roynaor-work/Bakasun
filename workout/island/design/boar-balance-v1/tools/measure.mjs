// SPDX-License-Identifier: CC0-1.0
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { simulateStage } from './simulator.mjs';
import { stageLoadout } from './shop.mjs';
import { BASE_COMMIT, getStageData } from './levels-data.mjs';
import { AGES, SAMPLE_COUNT, STAGE_COUNT, cohortSeeds, summarize, targetRate } from './statistics.mjs';

export const WORKSHEET_LABEL = 'worksheet';
export const HOLDOUT_LABEL = 'holdout';
// The artillery scenario is paired across profiles, seeds and before/after.
export const ARTILLERY_STAGES = Object.freeze([36, 38, 39]);

const loadoutCache = new Map();
function loadoutFor(stage, seed) {
  const key = `${stage}:${seed}`;
  if (!loadoutCache.has(key)) {
    const loadout = stageLoadout(stage, { seed });
    if (ARTILLERY_STAGES.includes(stage)) {
      if (!loadout.save.weapons.cannon) throw new Error(`Stage ${stage} artillery is not owned`);
      loadout.current = 'cannon';
    }
    loadoutCache.set(key, loadout);
  }
  return loadoutCache.get(key);
}

export function playTrial(stage, player, seed, stageData) {
  const { save, progress, current, perk } = loadoutFor(stage, seed);
  return simulateStage({ stage, player, seed, save, progress, current, perk, stageData });
}

export function playCell(stage, player, seeds, stageData = getStageData(stage)) {
  return seeds.map(seed => playTrial(stage, player, seed, stageData).won ? '1' : '0').join('');
}

export function measure(patch) {
  const cohorts = {
    worksheet: cohortSeeds(WORKSHEET_LABEL),
    holdout: cohortSeeds(HOLDOUT_LABEL),
  };
  const rows = [];
  for (let stage = 1; stage <= STAGE_COUNT; stage++) {
    const baseline = getStageData(stage);
    const patched = getStageData(stage, patch.levels[stage - 1].difficulty);
    for (const age of AGES) {
      rows.push({
        stage, age,
        before: playCell(stage, age, cohorts.worksheet, baseline),
        after: playCell(stage, age, cohorts.worksheet, patched),
        holdoutAfter: playCell(stage, age, cohorts.holdout, patched),
      });
    }
  }
  return { baseCommit: BASE_COMMIT, samples: SAMPLE_COUNT, cohorts, rows };
}

const percent = value => (value * 100).toFixed(1);
function cell(outcomes) {
  const { wins, n, rate, low, high } = summarize(outcomes);
  return `${wins}/${n} · ${percent(rate)}% [${percent(low)}–${percent(high)}]`;
}

export function markdownTable({ rows }) {
  const table = [
    '| שלב | יעד גיל 7 | גיל 7 לפני | גיל 7 אחרי | גיל 7 דגימת ביקורת | יעד גיל 12 | גיל 12 לפני | גיל 12 אחרי | גיל 12 דגימת ביקורת |',
    '| ---: | ---: | --- | --- | --- | ---: | --- | --- | --- |',
  ];
  for (let index = 0; index < rows.length; index += 2) {
    const [young, older] = rows.slice(index, index + 2);
    const columns = [young.stage];
    for (const row of [young, older]) {
      columns.push(`${percent(targetRate(row.age, row.stage))}%`, cell(row.before), cell(row.after), cell(row.holdoutAfter));
    }
    table.push(`| ${columns.join(' | ')} |`);
  }
  return table.join('\n');
}

export function measureSensitivity(patch, results) {
  const scales = [.98, 1.02];
  const { worksheet } = results.cohorts;
  return patch.levels.flatMap(({ stage, difficulty }, index) => {
    const variants = scales.map(scale => {
      const changed = { ...difficulty, hp: difficulty.hp * scale, damage: difficulty.damage * scale };
      if (changed.bossHp) changed.bossHp = Math.round(changed.bossHp * scale);
      return getStageData(stage, changed);
    });
    return AGES.map((age, ageIndex) => {
      const before = summarize(results.rows[index * AGES.length + ageIndex].after).wins;
      const wins = variants.map(data => summarize(playCell(stage, age, worksheet, data)).wins);
      return { stage, age, wins, reference: before, maxChange: Math.max(...wins.map(n => Math.abs(n - before))) };
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const patch = JSON.parse(readFileSync(new URL('../level-patch.json', import.meta.url), 'utf8'));
  const resultsPath = new URL('../verification/results.json', import.meta.url);
  if (process.argv.includes('--sensitivity')) {
    const results = JSON.parse(readFileSync(resultsPath, 'utf8'));
    const rows = measureSensitivity(patch, results);
    process.stdout.write(JSON.stringify(rows, null, 2) + '\n');
  } else {
    const result = measure(patch);
    if (process.argv.includes('--write')) writeFileSync(resultsPath, JSON.stringify(result, null, 2) + '\n');
    process.stdout.write(markdownTable(result) + '\n');
  }
}
