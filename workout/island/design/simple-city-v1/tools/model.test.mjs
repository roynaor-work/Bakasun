import assert from 'node:assert/strict';
import test from 'node:test';
import { cityAvailability, planLaunch, readCitySave, SAVE_KEY, simpleCityEnabled, venues } from '../city-model.mjs';

test('only an explicit simpleCity=1 activates the overlay', () => {
  for (const query of ['', '?simpleCity', '?simpleCity=0', '?simpleCity=true', '?openStages=1']) {
    assert.equal(simpleCityEnabled(query), false);
  }
  assert.equal(simpleCityEnabled('?openStages=0&simpleCity=1'), true);
});

test('all ten destinations open on a new map and legacy gates still work', () => {
  assert.equal(venues.length, 10);
  assert.equal(new Set(venues.map(venue => venue.id)).size, venues.length);
  const legacy = id => ({ ok: false, reason: 'minigame.' + id + '.locked' });
  for (const { id } of venues) {
    assert.deepEqual(cityAvailability(id, { enabled: true, legacy }), { ok: true });
    assert.deepEqual(cityAvailability(id, { enabled: false, legacy }), legacy(id));
    assert.deepEqual(cityAvailability(id, { enabled: true, legacy, eligible: () => false }),
      { ok: false, reason: 'reason.locked' });
    assert.equal(planLaunch(id, null).stage, 1);
  }
  assert.deepEqual(cityAvailability('extension', { enabled: true, legacy }), legacy('extension'));
});

test('a launch reads but never rewrites storage or mutates the loaded state', () => {
  const initial = {
    version: 18, money: 4711, buildings: [{ typeId: 'basketball', x: 2, z: 4, level: 3 }],
    minigameProgress: { soccer: { stage: 19, stars: [3, 2, 1] }, tennis: { stage: 7 } },
    highScores: { tennis: 316 }, tennisDifficulty: 'hard',
  };
  const raw = JSON.stringify(initial, null, 2);
  const storage = Object.freeze({
    getItem(key) { assert.equal(key, SAVE_KEY); return raw; },
    setItem() { assert.fail('unexpected storage write'); },
    removeItem() { assert.fail('unexpected storage removal'); },
  });
  const state = readCitySave(storage);
  assert.deepEqual(planLaunch('tennis', state), { id: 'tennis', stage: 7, difficulty: 'easy' });
  assert.deepEqual(planLaunch('streetSlam', state), { id: 'streetSlam', stage: 1, difficulty: 'easy' });
  assert.equal(planLaunch('soccer', state).stage, 15);
  assert.equal(planLaunch('boarDefense', state).stage, 1);
  assert.deepEqual(state, initial);
  assert.equal(storage.getItem(SAVE_KEY), raw);
});

test('unsupported or inaccessible storage falls back to playable default stages', () => {
  for (const value of [null, 'false', '[]', 'broken', '0']) {
    assert.equal(readCitySave({ getItem: () => value }), null);
  }
  assert.equal(readCitySave({ getItem() { throw new Error('unavailable'); } }), null);
  assert.equal(planLaunch('tennis', { minigameProgress: { tennis: { stage: -5 } } }).stage, 1);
  assert.throws(() => planLaunch('unknown', null), RangeError);
});
