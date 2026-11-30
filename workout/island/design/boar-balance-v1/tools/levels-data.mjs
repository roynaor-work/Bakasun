// SPDX-License-Identifier: CC0-1.0
import { ENEMIES, enemyStats, isBoss, wavePlan } from '../../../minigames/boar-island/chain.mjs';
import { BOARS_V1 } from '../../../minigames/boar-island/levels-v1-data.mjs';
import { LEVELS, WEATHERS, levelEnemyStats, levelPlan } from '../../../minigames/boar-island/levels.mjs';

export const BASE_COMMIT = '6806a715a5507a62b6e07193e89c91b2519187be';
export const REFERENCE_COMMIT = '27083ac64dc4906111f69e086fce3e9d9da04bbf';

const roundTime = time => Math.round(time * 100) / 100;

function planWithDifficulty(level, difficulty) {
  if (!level.v1) {
    const original = wavePlan(level.id);
    return difficulty.gap === 1 ? original : original.map(event => ({
      ...event,
      time: roundTime(event.time * difficulty.gap),
    }));
  }

  const lanes = BOARS_V1.layouts[level.layout].lanes;
  const plan = [];
  let time = 0;
  let last = 0;
  for (const [attack, groups] of level.waves.entries()) {
    if (attack) time = last + difficulty.interWave;
    let first = true;
    for (const [kind, lane, count] of groups) {
      for (let index = 0; index < count; index++) {
        const event = { kind, time: roundTime(time), lane: lanes[lane] };
        if (attack && first) event.pulse = attack + 1;
        plan.push(event);
        first = false;
        last = time;
        time += difficulty.spawnGap;
      }
    }
  }
  return plan;
}

function statsWithDifficulty(kind, level, difficulty) {
  const original = enemyStats(kind, level.v1 ? BOARS_V1.statReferenceWave : level.id);
  const { hp, speed, damage, bossHp } = difficulty;
  return {
    ...original,
    hp: level.v1 && bossHp && isBoss(kind) ? bossHp : Math.round(original.hp * hp),
    speed: original.speed * speed,
    damage: Math.round(original.damage * damage * 10) / 10,
  };
}

const cache = new Map();
export function getStageData(stage, difficulty) {
  const level = LEVELS[stage - 1];
  if (!Number.isInteger(stage) || !level) throw new RangeError(`Unknown stage ${stage}`);
  if (!difficulty && cache.has(stage)) return cache.get(stage);
  const plan = difficulty ? planWithDifficulty(level, difficulty) : levelPlan(stage);
  const stats = Object.fromEntries(Object.keys(ENEMIES).map(kind => [
    kind, difficulty ? statsWithDifficulty(kind, level, difficulty) : levelEnemyStats(kind, stage),
  ]));
  const data = { level, plan, stats, weather: WEATHERS[level.weather] };
  if (!difficulty) cache.set(stage, data);
  return data;
}
