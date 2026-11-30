// SPDX-License-Identifier: CC0-1.0
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  freshSave, UPGRADE_DEFS, waveBonus, weaponMax, WEAPON_ORDER, weaponStats,
} from '../../../minigames/boar-island/chain.mjs';
import {
  applyWeaponUpgrades, sanitizeProgress, WEAPON_UPGRADES,
} from '../../../minigames/boar-island/levels.mjs';
import { perkOffers, settleAttempt, stageLoadout } from '../tools/shop.mjs';

test('stage 1 starts from the game save and receives a first-clear bonus once', () => {
  const starting = stageLoadout(1);
  assert.deepEqual(starting, {
    save: freshSave(),
    progress: sanitizeProgress(null, freshSave()),
    current: 'mg',
    perk: '',
  });

  const win = { won: true, coins: 111, kills: 10 };
  const first = settleAttempt(starting, 1, win, { buy: false, seed: 9 });
  assert.equal(first.firstClear, true);
  assert.equal(first.save.coins, starting.save.coins + win.coins + waveBonus(1));
  assert.equal(first.save.kills, 10);
  assert.equal(first.save.bestWave, 1);
  assert.equal(first.save.nextWave, 2);
  assert.deepEqual(first.progress.cleared, [1]);
  assert.equal(first.progress.unlocked, 2);
  assert.ok(perkOffers(9, 1).includes(first.perk));

  const replay = settleAttempt(first, 1, win, { buy: false });
  assert.equal(replay.firstClear, false);
  assert.equal(replay.save.coins, first.save.coins + win.coins);
  assert.equal(replay.save.kills, 20);
  assert.deepEqual(replay.progress, first.progress);

  const early = settleAttempt(starting, 2, win, { buy: false });
  assert.equal(early.firstClear, false);
  assert.equal(early.save.coins, starting.save.coins + win.coins);
  assert.deepEqual(early.progress, starting.progress);

  const loss = settleAttempt(first, 2, { won: false, coins: 9, kills: 1 }, { buy: false });
  assert.equal(loss.firstClear, false);
  assert.equal(loss.perk, '');
  assert.equal(loss.save.coins, first.save.coins + 9);
  assert.equal(loss.save.kills, 11);
  assert.deepEqual(loss.progress, first.progress);
  assert.equal(starting.save.coins, 250);
});

test('the stage 21 shop enforces unlocks and charges native prices once', () => {
  const starting = stageLoadout(20);
  const lost = settleAttempt(starting, 20, { won: false, coins: 1_000_000 });
  assert.equal(lost.purchases.some(({ type }) => type === 'campaign'), false);

  const won = settleAttempt(lost, 20, { won: true, coins: 20 });
  assert.equal(won.progress.unlocked, 21);
  const availableIds = WEAPON_UPGRADES.filter(({ minLevel }) => minLevel === 21)
    .map(({ id }) => id);
  assert.ok(availableIds.length > 0);
  assert.deepEqual(won.progress.upgrades.slice().sort(), availableIds.slice().sort());
  assert.ok(lost.purchases.some(({ type }) => type === 'weapon'));
  assert.ok(lost.purchases.some(({ type }) => type === 'general'));

  const paid = won.purchases.reduce((sum, { cost }) => sum + cost, 0);
  assert.equal(won.save.coins, lost.save.coins + 20 + waveBonus(20) - paid);
  assert.ok(WEAPON_ORDER.every(key => won.save.weapons[key] === weaponMax()));
  for (const [key, { max }] of Object.entries(UPGRADE_DEFS)) {
    assert.equal(won.save.upgrades[key], max);
  }

  const replay = settleAttempt(won, 20, { won: true, coins: 30 });
  assert.deepEqual(replay.purchases, []);
  assert.equal(replay.save.coins, won.save.coins + 30);
  assert.deepEqual(replay.progress, won.progress);

  const relevant = WEAPON_UPGRADES.find(({ id }) => id === availableIds[0]);
  const base = { [relevant.stat]: 100 };
  const upgraded = applyWeaponUpgrades(base, won.progress, relevant.weapon);
  assert.equal(upgraded[relevant.stat], 100 * (relevant.multiplier ?? 1) + (relevant.add ?? 0));
  assert.deepEqual(applyWeaponUpgrades(base, won.progress, 'mg'), base);
});

test('shop perks are seeded and campaign projection snapshots are independent', () => {
  const seed = 105;
  assert.equal(new Set(perkOffers(seed, 24)).size, 3);
  assert.deepEqual(perkOffers(seed, 24), perkOffers(seed, 24));
  const starting = stageLoadout(25, { seed });
  assert.ok(perkOffers(seed, 24).includes(starting.perk));

  const otherSeed = stageLoadout(25, { seed: 108 });
  assert.deepEqual(starting.save, otherSeed.save);
  assert.deepEqual(starting.progress, otherSeed.progress);
  assert.equal(starting.current, otherSeed.current);

  starting.save.weapons.mg = 0;
  starting.progress.cleared.length = 0;
  assert.deepEqual(stageLoadout(25, { seed }).save, otherSeed.save);
  assert.deepEqual(stageLoadout(25, { seed }).progress, otherSeed.progress);

  const finalStage = stageLoadout(40);
  const finalWin = settleAttempt(finalStage, 40, { won: true, coins: 0 }, { buy: false });
  assert.equal(finalWin.progress.unlocked, 40);
  assert.ok(finalWin.progress.cleared.includes(40));
  assert.equal(finalWin.save.nextWave, 41);
});

test('projected cannon loadouts use purchased rate and splash modifiers', () => {
  for (const stage of [25, 35]) {
    const { save, progress, current } = stageLoadout(stage);
    assert.equal(current, 'cannon');
    assert.ok(progress.upgrades.includes('brass-fuse'));
    assert.ok(progress.upgrades.includes('return-spring'));

    const base = weaponStats(save, current);
    const equipped = applyWeaponUpgrades(base, progress, current);
    assert.equal(equipped.splash, base.splash * 1.12);
    assert.equal(equipped.rate, base.rate * 1.1);
  }
});
