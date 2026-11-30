import assert from 'node:assert/strict';
import test from 'node:test';
import {
  adaptiveDifficultyEnabled, adjustedValue, classifyAttempt,
  GAMES, MAX_STEP, MIN_STEP, nextDifficulty,
} from './adaptive-difficulty.mjs';
import {createAdaptiveDifficulty, STORAGE_KEY} from './storage.mjs';

const loss = {won: false};
const easyTennis = {won: true, margin: 2};

function memoryStorage(raw = null) {
  return {
    raw, reads: 0, writes: 0,
    getItem(key) {
      assert.equal(key, STORAGE_KEY);
      this.reads++;
      return this.raw;
    },
    setItem(key, value) {
      assert.equal(key, STORAGE_KEY);
      this.writes++;
      this.raw = value;
    },
  };
}

test('a pair moves one step and consumes the streak', () => {
  let state;
  const outcomes = ['loss', 'loss', 'loss', 'loss', 'easy-win', 'easy-win', 'easy-win', 'easy-win'];
  const steps = outcomes.map(result => (state = nextDifficulty(state, result)).step);
  assert.deepEqual(steps, [0, 1, 1, 2, 2, 1, 1, 0]);
  assert.deepEqual(state, {step: 0, pending: null});
  state = nextDifficulty(undefined, 'easy-win');
  assert.equal(nextDifficulty(state, 'easy-win').step, -1);
});

test('a close win resets the streak and an ignored attempt preserves it', () => {
  const initial = Object.freeze({step: 0, pending: 'loss'});
  assert.deepEqual(nextDifficulty(initial, null), initial);
  assert.deepEqual(nextDifficulty(initial, 'win'), {step: 0, pending: null});
  assert.deepEqual(nextDifficulty(initial, 'easy-win'), {step: 0, pending: 'easy-win'});
  assert.equal(classifyAttempt('tennis', {won: true, margin: 1}), 'win');
  assert.equal(classifyAttempt('tennis', easyTennis), 'easy-win');
  assert.equal(classifyAttempt('tennis', {won: true, margin: NaN}), 'win');
  assert.equal(classifyAttempt('tennis', {won: false, margin: 50}), 'loss');
  assert.equal(classifyAttempt('tennis', {}), null);
});

test('all game variables obey the floor, ceiling, direction and relative step limit', () => {
  for (const [id, {easier}] of Object.entries(GAMES)) {
    const base = 10;
    assert.equal(adjustedValue(id, base, {}), base);
    assert.equal(adjustedValue(id, base, {step: 100}), adjustedValue(id, base, {step: MAX_STEP}));
    assert.equal(adjustedValue(id, base, {step: -100}), adjustedValue(id, base, {step: MIN_STEP}));
    for (let step = MIN_STEP; step < MAX_STEP; step++) {
      const smallerStep = adjustedValue(id, base, {step});
      const largerStep = adjustedValue(id, base, {step: step + 1});
      assert.equal(largerStep > smallerStep, easier === 'higher', id);
      assert.ok(Math.abs(largerStep / smallerStep - 1) <= .1, id);
      assert.ok(Math.abs(smallerStep / largerStep - 1) <= .1, id);
    }
  }
  assert.deepEqual(nextDifficulty({step: MAX_STEP, pending: 'loss'}, 'loss'), {step: MAX_STEP, pending: null});
  assert.deepEqual(nextDifficulty({step: MIN_STEP, pending: 'easy-win'}, 'easy-win'), {step: MIN_STEP, pending: null});
});

test('the kill switch leaves the input and storage untouched', () => {
  assert.equal(adaptiveDifficultyEnabled(''), false);
  assert.equal(adaptiveDifficultyEnabled('?adaptiveDifficulty=1'), true);
  assert.equal(adaptiveDifficultyEnabled('?adaptiveDifficulty=1&adaptiveDifficulty=0', true), false);
  assert.equal(adaptiveDifficultyEnabled('?kidsLevel=0', true), true);
  const storage = memoryStorage('{"version":1,"games":{"tennis":{"step":4,"pending":"loss"}}}');
  const attempt = createAdaptiveDifficulty({storage}).startAttempt('tennis', 2.1);
  assert.equal(attempt.finish(loss), false);
  assert.equal(attempt.value, 2.1);
  assert.equal(storage.reads, 0);
  assert.equal(storage.writes, 0);
});

test('a reload preserves the pending result and step for each game', () => {
  const storage = memoryStorage();
  let adaptive = createAdaptiveDifficulty({enabled: true, storage});
  assert.equal(adaptive.startAttempt('tennis', 10).finish(loss), true);
  adaptive.startAttempt('alienDefense', 10).finish(loss);
  adaptive = createAdaptiveDifficulty({enabled: true, storage});
  const second = adaptive.startAttempt('tennis', 10);
  assert.equal(second.finish(loss), true);
  assert.equal(second.value, 10);
  assert.ok(adaptive.startAttempt('tennis', 10).value > 10);
  assert.equal(adaptive.startAttempt('alienDefense', 10).value, 10);
  assert.deepEqual(JSON.parse(storage.raw), {version: 1, games: {
    tennis: {step: 1, pending: null}, alienDefense: {step: 0, pending: 'loss'},
  }});
});

test('duplicate callbacks, cancellation and an old attempt cannot advance the streak', () => {
  const storage = memoryStorage();
  const adaptive = createAdaptiveDifficulty({enabled: true, storage});
  const old = adaptive.startAttempt('tennis', 10);
  const first = adaptive.startAttempt('tennis', 10);
  assert.equal(old.finish(loss), false);
  assert.equal(first.finish(loss), true);
  assert.equal(first.finish(loss), false);
  const cancelled = adaptive.startAttempt('tennis', 10);
  assert.equal(cancelled.finish(null), false);
  assert.equal(cancelled.finish(loss), false);
  assert.equal(storage.writes, 1);
  assert.equal(adaptive.startAttempt('tennis', 10).value, 10);
});

test('a close win separates easy wins, and two easy wins harden the next attempt', () => {
  const storage = memoryStorage();
  const adaptive = createAdaptiveDifficulty({enabled: true, storage});
  adaptive.startAttempt('tennis', 10).finish(easyTennis);
  adaptive.startAttempt('tennis', 10).finish({won: true, margin: 1});
  adaptive.startAttempt('tennis', 10).finish(easyTennis);
  const fourth = adaptive.startAttempt('tennis', 10);
  assert.equal(fourth.value, 10);
  fourth.finish(easyTennis);
  assert.ok(adaptive.startAttempt('tennis', 10).value < 10);
  assert.deepEqual(JSON.parse(storage.raw).games.tennis, {step: -1, pending: null});
});

test('corrupt, blocked and unknown storage entries cannot break attempts', () => {
  for (const data of ['{', '{"version":2,"games":{"tennis":{"step":4}}}']) {
    const storage = memoryStorage(data);
    const adaptive = createAdaptiveDifficulty({enabled: true, storage});
    assert.equal(adaptive.startAttempt('tennis', 10).value, 10);
  }
  const blocked = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('quota'); },
  };
  const adaptive = createAdaptiveDifficulty({enabled: true, storage: blocked});
  adaptive.startAttempt('tennis', 10).finish(loss);
  adaptive.startAttempt('tennis', 10).finish(loss);
  assert.ok(adaptive.startAttempt('tennis', 10).value > 10);
  assert.equal(adaptive.startAttempt('__proto__', 10).finish(loss), false);
});
