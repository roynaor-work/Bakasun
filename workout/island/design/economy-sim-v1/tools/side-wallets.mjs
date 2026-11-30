import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as boar from '../../../minigames/boar-island/chain.mjs';
import * as campaign from '../../../minigames/boar-island/levels.mjs';
import * as racing from '../../../minigames/racing-league-core.mjs';
import * as alpine from '../../../minigames/alpine-league-core.mjs';
import { createLeagueStore, LEAGUE_KEY } from '../../../minigames/alpine-league-store.mjs';
import * as hoops from '../../../minigames/hoops-franchise.mjs';
import { hangarAction, initialHangar } from '../../../activity/hangar.mjs';
import { initialSoccerCard, trainingOffer } from '../../../activity/soccer-card.mjs';

const islandSource = path => `workout/island/${path}`;

function boarOffers(save, progress) {
  const weapons = boar.WEAPON_ORDER.map(id => ({
    id, kind: 'weapon', rank: save.weapons[id] + 1, cost: boar.weaponCost(save, id),
    buy: () => boar.buyWeapon(save, id),
  }));
  const upgrades = Object.entries(boar.UPGRADE_DEFS)
    .filter(([id, def]) => save.upgrades[id] < def.max)
    .map(([id]) => ({
      id, kind: 'defense', rank: save.upgrades[id] + 1, cost: boar.upgradeCost(save, id),
      buy: () => boar.buyUpgrade(save, id),
    }));
  const special = campaign.WEAPON_UPGRADES.filter(row => campaign.upgradeStatus(progress, save, row.id) === 'available')
    .map(({ id, cost }) => ({ id, kind: 'special', rank: 1, cost, buy: () => campaign.buyLevelUpgrade(progress, save, id) }));
  return [...weapons, ...upgrades, ...special].filter(({ cost }) => Number.isFinite(cost) && cost <= save.coins)
    .sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id, 'en'));
}

function boarKillRevenue(plan, stage) {
  return plan.reduce((total, { kind }) => total + campaign.levelEnemyStats(kind, stage).reward, 0);
}

function boarEvidence() {
  const save = boar.freshSave();
  const progress = campaign.sanitizeProgress(null, save);
  const startingCoins = save.coins;
  const ledger = [];
  const stageEvidence = [];
  const purchase = afterStage => {
    let offer = boarOffers(save, progress)[0];
    while (offer) {
      const { buy, ...entry } = offer;
      const before = save.coins;
      assert.equal(buy(), true);
      assert.equal(save.coins, before - entry.cost);
      ledger.push({ afterStage, ...entry, balance: save.coins });
      offer = boarOffers(save, progress)[0];
    }
  };

  // Skip to an open-by-default stage in a throwaway save. Kills award coins there,
  // while the campaign refuses an early clear as a progression event.
  const earlyStage = campaign.LEVELS.length;
  const earlyKillRevenue = boarKillRevenue(campaign.levelPlan(earlyStage), earlyStage);
  assert.ok(earlyKillRevenue > 0);
  assert.equal(campaign.completeLevel(progress, earlyStage), false);
  assert.equal(progress.unlocked, 1);
  assert.equal(boar.buyWeapon(save, 'mg2'), false);
  purchase(0);

  for (const { id } of campaign.LEVELS) {
    const plan = campaign.levelPlan(id);
    const killRevenue = boarKillRevenue(plan, id);
    assert.equal(campaign.completeLevel(progress, id), true);
    assert.equal(campaign.completeLevel(progress, id), false);
    const firstClearBonus = boar.waveBonus(id);
    save.coins += killRevenue + firstClearBonus;
    save.kills += plan.length;
    save.bestWave = id;
    save.nextWave = id + 1;
    purchase(id);
    stageEvidence.push({ stage: id, enemies: plan.length, lastSpawnSeconds: plan.at(-1).time, killRevenue, firstClearBonus, balance: save.coins });
  }
  const atFinalClear = { bought: ledger.length, balance: save.coins, weapons: { ...save.weapons }, defense: { ...save.upgrades }, special: [...progress.upgrades] };

  // Demonstrate reachability beyond the finite campaign using the already open
  // final stage's repeatable kill rewards. No one-time bonus is credited again.
  const replayRevenue = stageEvidence.at(-1).killRevenue;
  const allPurchaseCount = boar.WEAPON_ORDER.length * boar.weaponMax() - 1
    + Object.values(boar.UPGRADE_DEFS).reduce((total, def) => total + def.max, 0)
    + campaign.WEAPON_UPGRADES.length;
  let supplementalReplays = 0;
  while (supplementalReplays < 1000 && ledger.length < allPurchaseCount) {
    assert.equal(campaign.completeLevel(progress, earlyStage), false);
    save.coins += replayRevenue;
    supplementalReplays++;
    purchase(earlyStage + supplementalReplays);
  }
  assert.equal(ledger.length, allPurchaseCount);
  const costAll = ledger.reduce((sum, row) => sum + row.cost, 0);
  const earnedCampaign = stageEvidence.reduce((sum, row) => sum + row.killRevenue + row.firstClearBonus, 0);
  assert.equal(save.coins, startingCoins + earnedCampaign + replayRevenue * supplementalReplays - costAll);
  const roundTrip = JSON.parse(JSON.stringify({ ...save, campaignLevelsV1: progress }));
  assert.deepEqual(boar.sanitizeSave(roundTrip), save);
  const restored = campaign.sanitizeProgress(roundTrip.campaignLevelsV1, save);
  assert.deepEqual({ ...restored, upgrades: [...restored.upgrades].sort() }, { ...progress, upgrades: [...progress.upgrades].sort() });
  for (const id of boar.WEAPON_ORDER) {
    const stats = boar.weaponStats(save, id);
    assert.deepEqual(campaign.applyWeaponUpgrades(stats, restored, id), campaign.applyWeaponUpgrades(stats, progress, id));
  }

  return {
    wallet: 'boar-island-v1.coins', startingCoins, earnedCampaign, costAll, allPurchaseCount, atFinalClear,
    replayRevenue, supplementalReplays, finalBalance: save.coins,
    earlyStage: { stage: earlyStage, possibleKillCoins: earlyKillRevenue, clearAwardAndProgress: false },
    scope: 'הרצת מנגנוני הקנייה והשלמת השלבים. הונחה השמדה של כל אויב בכל שלב, לפי לוח ההופעה. הושמטו בונוס שלל, יירוט פגזים, זמן כיוון ופסילות. זמני ההופעה הם נתוני קוד. הם אינם משכי סיבוב שנמדדו אצל שחקנים.',
    sources: [
      islandSource('extensions/boar-defense.mjs:5'), islandSource('minigames/boar-session.mjs:58'),
      islandSource('minigames/boar-island/game.js:88'), islandSource('minigames/boar-island/game.js:652'),
      islandSource('minigames/boar-island/game.js:877'), islandSource('minigames/boar-island/game.js:883'),
      islandSource('minigames/boar-island/chain.mjs:35'), islandSource('minigames/boar-island/chain.mjs:49'),
      islandSource('minigames/boar-island/core.mjs:59'), islandSource('minigames/boar-island/core.mjs:172'),
      islandSource('minigames/boar-island/levels.mjs:147'), islandSource('minigames/boar-island/levels.mjs:261'),
      islandSource('minigames/boar-island/levels.mjs:268'),
    ],
    stages: stageEvidence, purchases: ledger,
  };
}

function racingEvidence() {
  const state = racing.createLeague();
  assert.equal(racing.buyUpgrade(state, 'engine').ok, false);
  const order = ['player', ...racing.DRIVERS.map((_, i) => `ai-${i + 1}`)];
  const prize = racing.applyRace(state, { order, fastestLapId: 'player' });
  const purchase = racing.buyUpgrade(state, 'engine');
  assert.equal(purchase.ok, true);
  assert.equal(state.coins, prize.coins - purchase.cost);
  assert.ok(racing.validLeague(state));
  return {
    wallet: 'island.v1.islandRacingLeague.coins', islandMoneyAward: 0,
    firstPlaceWithFastestLap: prize.coins, firstUpgrade: purchase.cost, balance: state.coins,
    finishPrizes: racing.PRIZE, fastestLapBonus: racing.FASTEST_LAP_COINS, costs: racing.UPGRADE_COST,
    sources: [islandSource('minigames/racing-league-core.mjs:142'), islandSource('minigames/racing-league-core.mjs:177'), islandSource('engine/engine.mjs:497')],
  };
}

function alpineEvidence() {
  const citySave = '{"money":1200}';
  const memory = new Map([['island.v1', citySave]]);
  const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  const store = createLeagueStore(storage);
  assert.equal(alpine.buyGear(store.state, 'skis').ok, false);
  const run = { n: 1, passed: true, stars: 3, place: 1, ms: 80000, completed: true, coins: 0,
    order: ['player', 'rival-1', 'rival-2', 'rival-3', 'rival-4', 'rival-5'] };
  const prize = alpine.applyStage(store.state, run);
  const replay = alpine.applyStage(store.state, run);
  assert.equal(replay.coins, 0);
  const purchase = alpine.buyGear(store.state, 'skis');
  assert.equal(purchase.ok, true);
  assert.equal(store.save().ok, true);
  assert.equal(store.reload(), 'ok');
  assert.equal(store.state.coins, prize.coins - purchase.cost);
  assert.equal(memory.get('island.v1'), citySave);
  return {
    wallet: LEAGUE_KEY, islandMoneyAward: 0, firstPlaceWithThreeStarsAndNoCourseCoins: prize.coins,
    identicalReplay: replay.coins, firstUpgrade: purchase.cost, balance: store.state.coins, costs: alpine.GEAR_COST,
    sources: [islandSource('minigames/alpine-league-core.mjs:39'), islandSource('minigames/alpine-league-core.mjs:102'), islandSource('minigames/alpine-league-store.mjs:6'), islandSource('engine/engine.mjs:517')],
  };
}

function hoopsEvidence(balance) {
  const club = hoops.initialHoops(balance);
  const startsWith = club.credits;
  const at = Date.UTC(2026, 10, 7);
  const game = {
    gameId: hoops.nextGame(club).id, won: true, score: [20, 10], box: [],
  };
  const prize = hoops.applyResult(club, game, balance, at);
  assert.equal(hoops.applyResult(club, game, balance, at).reason, 'duplicate');
  const purchase = hoops.train(club, club.lineup[0], 'shooting', balance, at);
  assert.equal(purchase.ok, true);
  assert.equal(club.credits, startsWith + prize.credits - purchase.cost);
  return {
    wallet: 'island.v1.hoops.credits', startsWith, victoryCredits: prize.credits, firstTraining: purchase.cost, balance: club.credits,
    sources: [islandSource('minigames/hoops-franchise.mjs:15'), islandSource('minigames/hoops-franchise.mjs:97'), islandSource('minigames/hoops-franchise.mjs:131'), islandSource('engine/engine.mjs:548')],
  };
}

function hangarEvidence(balance) {
  const hangar = initialHangar();
  const noRankWithoutAWin = !hangarAction(hangar, 'rapid', balance);
  hangar.coins += balance.winCoins;
  hangar.credits++;
  hangar.damage = 2;
  assert.equal(hangarAction(hangar, 'rapid', balance), true);
  assert.equal(hangarAction(hangar, 'repair', balance), true);
  return {
    wallets: ['island.v1.hangar.coins', 'island.v1.hangar.credits'], winCoins: balance.winCoins, lossCoins: balance.lossCoins,
    noRankWithoutAWin, creditsSpentOnRank: hangar.spent, coinsSpentOnDamageTwo: balance.winCoins - hangar.coins, final: hangar,
    sources: [islandSource('activity/hangar.mjs:2'), islandSource('activity/hangar.mjs:4'), islandSource('engine/engine.mjs:547')],
  };
}

function soccerEvidence(balance) {
  const card = initialSoccerCard(null, balance);
  const at = Date.UTC(2026, 10, 7);
  const fresh = trainingOffer(card, 'power', balance, at);
  card.stars = fresh.cost;
  const funded = trainingOffer(card, 'power', balance, at);
  assert.equal(fresh.ok, false);
  assert.equal(funded.ok, true);
  card.trainings = 1;
  card.lastTrainingAt = at;
  const waiting = trainingOffer(card, 'power', balance, at);
  assert.equal(waiting.ok, false);
  return {
    wallet: 'island.v1.soccerCard.stars', offerWithoutStars: fresh, offerWithTrainingStars: funded, cooldownSeconds: waiting.remaining / 1000,
    sources: [islandSource('activity/soccer-card.mjs:27'), islandSource('engine/engine.mjs:416'), islandSource('engine/engine.mjs:560')],
  };
}

export function verifySideWallets() {
  const { minigames } = JSON.parse(readFileSync(new URL('../../../data/config.json', import.meta.url), 'utf8'));
  return {
    scope: 'עסקאות לדוגמה ושערי התקדמות דרך פונקציות המשחק, עם תוצאות סבב סינתטיות. ערכי הארנקים אינם משוקללים כיתרת מטבעות האי. לא נאמד כאן זמן רכישה לפי גיל.',
    boar: boarEvidence(), racingLeague: racingEvidence(), alpineLeague: alpineEvidence(),
    basketballClub: hoopsEvidence(minigames.streetSlam), alienHangar: hangarEvidence(minigames.alienDefense.hangar),
    soccerTraining: soccerEvidence(minigames.soccer),
  };
}
