// SPDX-License-Identifier: CC0-1.0
import assert from 'node:assert/strict';
import test from 'node:test';

import { ENEMIES } from '../../../minigames/boar-island/chain.mjs';
import { LEVELS, levelEnemyStats, levelPlan } from '../../../minigames/boar-island/levels.mjs';
import { getStageData } from '../tools/levels-data.mjs';
import { STAGE_COUNT } from '../tools/statistics.mjs';

test('identity difficulty matches the game plan and enemy statistics across the campaign', () => {
  assert.equal(LEVELS.length, STAGE_COUNT);
  for (const level of LEVELS) {
    const { id, difficulty } = level;
    const { plan, stats } = getStageData(id, { ...difficulty });
    assert.deepEqual(plan, levelPlan(id), `Stage ${id} spawn plan`);
    assert.deepEqual(Object.keys(stats).sort(), Object.keys(ENEMIES).sort(), `Stage ${id} enemy kinds`);
    for (const kind of Object.keys(ENEMIES)) {
      assert.deepEqual(stats[kind], levelEnemyStats(kind, id), `Stage ${id} ${kind} statistics`);
    }
  }
});
