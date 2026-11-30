import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadData} from '../../../engine/load-data.mjs';
import {createEngine} from '../../../engine/engine.mjs';
import {CURRENT_VERSION, STORAGE_KEY, validateSave} from '../../../engine/persistence.mjs';
import {createActivity} from '../../../activity/runtime.mjs';
import {equipmentOffer} from '../../../activity/equipment.mjs';
import {OPEN_STAGES_KEY} from '../../../kids-tonight.mjs';
import {gameContext, seededRandom} from '../../../minigames/context.mjs';
import {getRacingStage} from '../../../minigames/racing-tracks.mjs';
import {leagueIds} from '../../../minigames/racing-league-result.mjs';
import {PRIZE, UPGRADE_COST} from '../../../minigames/racing-league-core.mjs';
import {createCityMissionRuntime} from '../../../assets/city-missions-v1/runtime.mjs';
import cityMissions from '../../../assets/city-missions-v1/catalog.mjs';
import {installLearningV2} from '../../../assets/learning-v2/src/integration-runtime.mjs';

const island = new URL('../../../', import.meta.url);
const readJson = async url => JSON.parse(await readFile(url, 'utf8'));
const data = await loadData(island, async url => ({ok: true, json: () => readJson(url)}));

function fixture(t, search = '') {
  const locationDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', {value: {search}, configurable: true});
  t.after(() => {
    if (locationDescriptor) Object.defineProperty(globalThis, 'location', locationDescriptor);
    else delete globalThis.location;
  });

  const entries = new Map();
  const storage = {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
  };
  let clock = Date.UTC(2026, 10, 30, 12);
  const now = () => clock;
  const options = {
    now,
    storage,
    createCityMissions: engine => createCityMissionRuntime(engine, cityMissions, {random: seededRandom(27)}),
    installLearningV2,
  };
  const engine = createEngine(data, options);
  const activity = createActivity(engine, {now, scheduling: false});
  t.after(() => activity.dispose());
  const advanceClock = seconds => { clock += seconds * 1000; };
  const advance = seconds => {
    advanceClock(seconds);
    return engine.tick(seconds);
  };
  return {engine, activity, storage, advance, advanceClock, reload: () => createEngine(data, options)};
}

// Replace only the visual session entry. The shipped validation, settlement and storage still run.
function captureSession(engine, gameId) {
  const game = engine.registry.minigames.get(gameId);
  let context;
  engine.registry.minigames.set(gameId, {...game, start(ctx) {
    context = ctx;
    return {dispose() {}};
  }});
  return () => context;
}

test('pinned release defaults permit a game without its building and remove the morning lock', async t => {
  const {engine, advanceClock} = fixture(t);
  assert.equal((await readJson(new URL('release.json', island))).version, 'island-v2-20261107-30');
  assert.equal(engine.learningV2.setAge(12).ok, true);
  assert.equal(engine.learningV2.age(), 12);
  advanceClock(24 * 60 * 60);
  assert.equal(engine.learningStatus().firstDay, false);
  assert.equal(engine.learningStatus().locked, false);
  assert.equal(engine.openStages.on(), true);
  assert.equal(engine.state.buildings.some(row => row.typeId === 'fireStation'), false);
  captureSession(engine, 'fireRescue');
  const run = engine.startMinigame('fireRescue', {level: 2, seed: 47});
  assert.equal(run.ok, true);
  assert.equal(run.cancel().ok, true);
});

test('opt-in earlier rules require the building and close the daily learning gate after the first day', t => {
  const {engine, advanceClock} = fixture(t, '?openStages=0&morningLearning=1');
  assert.equal(engine.openStages.on(), false);
  assert.equal(engine.learningV2.setAge(9).ok, true);
  advanceClock(24 * 60 * 60);
  assert.equal(engine.learningStatus().locked, true);
  captureSession(engine, 'fireRescue');
  assert.deepEqual(engine.startMinigame('fireRescue', {level: 1}), {
    ok: false, reason: 'minigame.fireRescue.locked', buildingId: 'fireStation',
  });
});

test('prepared house purchase advances the tutorial and credits real passive income', t => {
  const {engine, advance, storage, reload} = fixture(t);
  assert.equal(engine.enableReadyBuilding().ok, true);
  assert.equal(engine.setAvatar({created: true}).ok, true);
  assert.equal(engine.state.world.size, data.config.readyWorldStages[0].size);
  assert.equal(engine.state.money, data.config.startingMoney);
  const plot = engine.readyPlotForType('house');
  const before = engine.state.money;
  const purchase = engine.buildReadyPlot(plot.id);
  assert.equal(purchase.ok, true);
  assert.equal(engine.state.money, before - engine.registry.buildings.get('house').cost
    + data.config.tutorialRewards.house.money + data.config.tutorialRewards.road.money);
  assert.equal(engine.nextObjective().id, 'fireStation');

  const income = engine.incomePerMinute();
  assert.ok(income > 18);
  const afterPurchase = engine.state.money;
  assert.equal(advance(60).gained.money, income);
  assert.equal(engine.state.money, afterPurchase + income);
  assert.equal(STORAGE_KEY, 'island.v1');
  const persisted = JSON.parse(storage.getItem(STORAGE_KEY));
  assert.equal(persisted.version, CURRENT_VERSION);
  assert.equal(validateSave(persisted, data, engine.registry).ok, true);
  assert.equal(reload().state.money, engine.state.money);
  assert.ok(reload().state.buildings.some(row => row.id === purchase.id));
});

test('city mission payout uses the production tick and is persisted after tutorial skip', t => {
  const {engine, advance, storage} = fixture(t);
  assert.equal(engine.enableReadyBuilding().ok, true);
  assert.equal(engine.setAvatar({created: true}).ok, true);
  assert.equal(engine.cityMissions.ready(), false);
  assert.equal(engine.skipTutorial().ok, true);
  assert.equal(engine.cityMissions.ready(), true);
  const active = engine.cityMissions.current().active;
  assert.ok(active);
  const mission = engine.cityMissions.definition(active);
  let payout;
  const stop = engine.subscribe((_, event) => { if (event.cityMissionReward) payout = event.cityMissionReward; });
  t.after(stop);
  if (mission.kind === 'build') {
    assert.equal(engine.buildReadyPlot(engine.readyPlotForType(active.target).id).ok, true);
  } else {
    assert.equal(mission.kind, 'collect');
    for (let i = 0; i < 60 && !payout; i++) advance(1);
  }
  assert.deepEqual(payout, mission.reward);
  assert.deepEqual(JSON.parse(storage.getItem(STORAGE_KEY)).cityMissions, engine.cityMissions.current());
});

test('early wins pay the island wallet, while only ordinary stars enable equipment', t => {
  const {engine, activity, storage, reload} = fixture(t);
  const gameId = 'fireRescue';
  const captured = captureSession(engine, gameId);
  const balance = data.config.minigames[gameId];
  const raw = {outcome: 'win', score: balance.pointsPerCoin * 2, performance: 1};
  const start = level => engine.startMinigame(gameId, gameContext(engine, data.config.minigames, 47, gameId, level));
  const trackId = Object.keys(balance.equipment).find(id => {
    const [first, second] = balance.equipment[id].levels;
    return first.stars === 0 && second?.stars > 0 && second.stars <= 3;
  });
  assert.ok(trackId);
  const secondRank = balance.equipment[trackId].levels[1];
  assert.equal(activity.upgrade(gameId, trackId).ok, true);
  const before = engine.state.money;
  assert.equal(start(2).ok, true);
  const early = captured().finish(raw);
  assert.equal(early.ok, true);
  assert.equal(early.result.money, balance.levels[1].winMoney + 2);
  assert.equal(engine.state.money, before + early.result.money);
  assert.deepEqual(engine.openStages.stars(gameId), {2: 3});
  assert.deepEqual(JSON.parse(storage.getItem(OPEN_STAGES_KEY)).stars[gameId], {2: 3});
  assert.equal(engine.state.minigameProgress[gameId].stage, 1);
  assert.equal(equipmentOffer(engine.state, data, gameId, trackId).reason, 'equipment.starsReason');

  assert.equal(start(1).ok, true);
  const regular = captured().finish(raw);
  assert.equal(regular.ok, true);
  assert.equal(engine.state.minigameProgress[gameId].stage, 2);
  assert.equal(engine.state.minigameProgress[gameId].stars[0], 3);
  const offer = equipmentOffer(engine.state, data, gameId, trackId);
  assert.equal(offer.ok, true);
  const beforePurchase = engine.state.money;
  assert.equal(activity.upgrade(gameId, trackId).ok, true);
  assert.equal(engine.state.money, beforePurchase - secondRank.cost);
  assert.equal(reload().state.minigameEquipment[gameId][trackId], 2);
  assert.equal(captured().finish(raw).reason, 'reason.duplicate');
});

test('a racing league finish and shop debit use league coins while saving island schema 19', t => {
  const {engine, storage, reload} = fixture(t);
  const captured = captureSession(engine, 'islandRacing');
  const balance = engine.state.money;
  const campaign = structuredClone(engine.state.minigameProgress.islandRacing);
  assert.equal(engine.startMinigame('islandRacing', {league: true, seed: 79}).ok, true);
  const context = captured();
  const stage = {...getRacingStage(context.level), ...context.league.stageOverride};
  const checkpoints = 16 * stage.laps;
  const race = context.finish({
    outcome: 'win', score: stage.opponents + 1,
    racing: {
      won: true, stars: 3, rank: 1, stage: context.level, seed: context.seed,
      durationSeconds: 100, laps: stage.laps, checkpoints, requiredCheckpoints: checkpoints, finished: true,
    },
    league: {order: leagueIds(stage.opponents)},
  });
  assert.equal(race.ok, true);
  assert.equal(race.result.money, 0);
  assert.equal(engine.state.islandRacingLeague.coins, PRIZE[0]);
  assert.equal(engine.racingLeague.buy('engine').ok, true);
  assert.equal(engine.state.islandRacingLeague.coins, PRIZE[0] - UPGRADE_COST[0]);
  assert.equal(engine.state.money, balance);
  assert.deepEqual(engine.state.minigameProgress.islandRacing, campaign);
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).version, 19);
  assert.equal(reload().state.islandRacingLeague.upgrades.engine, 1);
});

for (const gameId of ['islandRacing', 'tennis', 'streetSlam']) {
  test(`${gameId} accepts a paid generic level while leaving the starting game snapshot unchanged`, t => {
    const {engine, activity} = fixture(t);
    const seed = 35;
    const context = () => gameContext(engine, data.config.minigames, seed, gameId, 1);
    const snapshot = () => {
      const run = engine.startMinigame(gameId, context());
      assert.equal(run.ok, true);
      const result = structuredClone(run.session.snapshot);
      assert.equal(run.cancel().ok, true);
      return result;
    };
    const before = context();
    const oldState = snapshot();
    const wallet = engine.state.money;
    const price = data.config.minigameLevels[gameId][1].cost;
    assert.equal(activity.upgrade(gameId).ok, true);
    assert.equal(engine.state.money, wallet - price);
    assert.ok(context().power > before.power);
    assert.deepEqual(context().equipment, before.equipment);
    assert.deepEqual(snapshot(), oldState);
  });
}
