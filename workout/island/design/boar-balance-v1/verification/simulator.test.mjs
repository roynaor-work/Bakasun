// SPDX-License-Identifier: CC0-1.0
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshSave } from '../../../minigames/boar-island/chain.mjs';
import { getStageData } from '../tools/levels-data.mjs';
import { simulateStage } from '../tools/simulator.mjs';

const passive = { reaction: 100, noise: 1, miss: 1 };
const stageOne = getStageData(1);
const syntheticData = (plan, stats) => ({ ...stageOne, plan, stats: { ...stageOne.stats, ...stats } });

test('same seed is deterministic and campaign inputs are read-only', () => {
  const options = {
    stage: 1, player: 7, seed: 1, save: freshSave(),
    progress: { upgrades: [] }, stageData: getStageData(1),
  };
  const previous = structuredClone(options);
  const events = [];
  const first = simulateStage({ ...options, trace: (event) => events.push(event) });
  assert.deepEqual(simulateStage(options), first);
  assert.deepEqual(options, previous);
  assert.equal(first.won, true);
  assert.equal(first.coins, events.filter(({ event }) => event === 'kill').reduce((sum, e) => sum + e.reward, 0));
  assert.equal(first.pending, 0);
});

test('scripted lanes affect spawn positions except bosses and shark depth', () => {
  const lane = [12, -65, 0];
  const plan = ['scout', 'shark', 'king', 'leviathan'].map(kind => ({ time: 0, kind, lane }));
  const events = [];
  simulateStage({
    stage: 1, player: passive, maxSeconds: 1 / 30, stageData: syntheticData(plan, {}),
    trace: (event) => events.push(event),
  });
  const [scout, shark, king, leviathan] = events.filter(({ event }) => event === 'spawn');
  assert.deepEqual([scout.x, scout.z], [12, -65]);
  assert.equal(shark.x, 12);
  assert.ok(shark.z >= -104 && shark.z <= -84);
  assert.equal(king.z, -115);
  assert.deepEqual([leviathan.x, leviathan.z], [0, -118]);
});

test('king launches a pair of fixed damage shells while still advancing', () => {
  const stats = { king: { ...stageOne.stats.king, speed: 6, damage: 90 } };
  const result = [];
  simulateStage({
    stage: 1, player: passive, maxSeconds: 9,
    stageData: syntheticData([{ time: 0, kind: 'king' }], stats),
    trace: (event) => result.push(event),
  });
  const launches = result.filter(({ event }) => event === 'launch');
  assert.equal(launches.length, 2);
  for (const e of launches) {
    assert.equal(e.kind, 'king');
    assert.equal(e.type, 'shell');
    assert.equal(e.amount, 10);
    assert.ok(e.time >= 25 / 6 && e.time < 109 / 6);
  }
  assert.equal(launches[0].time, launches[1].time);
  assert.equal(result.filter(({ event, mechanism }) => event === 'hurt' && mechanism === 'king').length, 0);
});

test('hive releases reduced-health drones before it reaches its firing range', () => {
  const events = [];
  simulateStage({
    stage: 1, player: passive, stageData: syntheticData([{ time: 0, kind: 'hive' }], {}), maxSeconds: 7,
    trace: (event) => events.push(event),
  });
  const drones = events.filter(e => e.event === 'spawn' && e.kind === 'drone');
  assert.equal(drones.length, 2);
  for (const drone of drones) {
    assert.ok(drone.subspawn && drone.z < -100);
    assert.ok(drone.time >= 3 && drone.time < 3.1);
  }
  for (const drone of events.filter(({ event }) => event === 'reinforcement')) {
    assert.equal(drone.hp, Math.round(stageOne.stats.drone.hp * .7));
    assert.equal(drone.reward, Math.round(stageOne.stats.drone.reward * .5));
  }
  assert.equal(events.some(({ event }) => event === 'launch'), false);
});

test('last stand restores the wall once and postpones incoming melee', () => {
  const scout = { ...stageOne.stats.scout, damage: 250 };
  const plan = Array.from({ length: 2 }, () => ({ time: 0, kind: 'scout', lane: [0, 2, 0] }));
  const events = [];
  const result = simulateStage({
    stage: 1, player: passive, stageData: syntheticData(plan, { scout }),
    trace: (event) => events.push(event),
  });
  const recoveries = events.filter(({ event }) => event === 'last-stand');
  assert.equal(recoveries.length, 1);
  assert.equal(recoveries[0].hp, 30);
  assert.equal(result.firstStandAt, recoveries[0].time);
  assert.ok(result.seconds - recoveries[0].time >= 2.5);
  assert.equal(result.damageTaken, 500);
  assert.equal(result.hp, 0);
  assert.equal(result.reason, 'wall');
});
