import test from 'node:test';
import assert from 'node:assert/strict';
import { createParentGate, LIMITS } from '../parent-gate.mjs';
import { parentSummary } from '../metrics.mjs';
function fixture() {
  let t = 0, n = 0;
  const gate = createParentGate({ now: () => t, randomDirection: () => n++ % 4 });
  return { gate, set: value => { t = value; }, add: value => { t += value; } };
}
function challenge(f, action = 'parent-view') {
  assert.equal(f.gate.open(action), true);
  f.gate.press('left', 1); f.gate.press('right', 2); f.add(LIMITS.holdMs);
  assert.equal(f.gate.tick().phase, 'challenge');
}
function solve(f) {
  for (let i = 0; i < LIMITS.rounds; i++) {
    const { direction, round } = f.gate.snapshot(); assert.equal(round, i);
    assert.equal(f.gate.answer((direction + 2) % 4), true);
  }
}
test('closed by default; unknown action rejected', () => {
  const { gate } = fixture(); assert.equal(gate.snapshot().phase, 'closed');
  assert.equal(gate.consume('parent-view'), false); assert.throws(() => gate.open('arbitrary-url'), RangeError);
});
test('one pointer cannot fill two pads; clicks never grant', () => {
  const f = fixture(); f.gate.open('external');
  assert.equal(f.gate.press('left', 7), true); assert.equal(f.gate.press('right', 7), false);
  f.add(4000); assert.equal(f.gate.tick().phase, 'hold');
  f.gate.release(7); assert.equal(f.gate.consume('external'), false);
});
test('duration starts at second contact and includes exact 3000 ms boundary', () => {
  const f = fixture(); f.gate.open('settings'); f.gate.press('left', 1); f.add(2000); f.gate.press('right', 2);
  f.add(2999); assert.equal(f.gate.tick().phase, 'hold'); f.add(1); assert.equal(f.gate.tick().phase, 'challenge');
});
test('release interrupts hold; a new hold must last the entire duration', () => {
  const f = fixture(); f.gate.open('download'); f.gate.press('left', 1); f.gate.press('right', 2);
  f.add(2999); f.gate.release(1); f.add(5000); assert.equal(f.gate.tick().progress, 0);
  f.gate.press('left', 3); f.add(2999); assert.equal(f.gate.tick().phase, 'hold'); f.add(1); assert.equal(f.gate.tick().phase, 'challenge');
});
test('all four opposite directions required before a single action-bound grant', () => {
  const f = fixture(); challenge(f, 'reset-save');
  for (let i = 0; i < 3; i++) f.gate.answer((f.gate.snapshot().direction + 2) % 4);
  assert.equal(f.gate.snapshot().phase, 'challenge');
  f.gate.answer((f.gate.snapshot().direction + 2) % 4);
  assert.equal(f.gate.consume('reset-save'), true); assert.equal(f.gate.consume('reset-save'), false);
});
test('a grant cannot be used for another action and mismatched consumption revokes it', () => {
  const f = fixture(); challenge(f); solve(f);
  assert.equal(f.gate.consume('purchase'), false); assert.equal(f.gate.consume('parent-view'), false);
});
test('wrong answer locks for 10 seconds across close and reopen', () => {
  const f = fixture(); challenge(f); f.gate.answer(f.gate.snapshot().direction);
  f.gate.cancel(); assert.equal(f.gate.open('parent-view'), false);
  f.add(9999); assert.equal(f.gate.open('parent-view'), false);
  f.add(1); assert.equal(f.gate.open('parent-view'), true);
});
test('invalid answer is never interpreted as a direction', () => {
  for (const value of [null, undefined, '2', -1, 4, NaN, Infinity]) {
    const f = fixture(); challenge(f); assert.equal(f.gate.answer(value), false); assert.equal(f.gate.snapshot().phase, 'cooldown');
  }
});
test('attempt timeout and grant expiry fail closed on exact boundaries', () => {
  const a = fixture(); a.gate.open('mail'); a.add(30000); assert.equal(a.gate.tick().phase, 'closed');
  const b = fixture(); challenge(b); solve(b); b.add(10000); assert.equal(b.gate.consume('parent-view'), false);
  const c = fixture(); challenge(c); solve(c); c.add(9999); assert.equal(c.gate.consume('parent-view'), true);
});
test('cancel and re-open always require a fresh sequence', () => {
  const f = fixture(); challenge(f); solve(f); f.gate.cancel(); assert.equal(f.gate.consume('parent-view'), false);
  assert.equal(f.gate.open('reset-save'), true); assert.equal(f.gate.snapshot().phase, 'hold');
});
test('clock rollback or nonfinite clocks revoke access', () => {
  for (const value of [-1, NaN, Infinity]) { const f = fixture(); challenge(f); solve(f); f.set(value); assert.equal(f.gate.consume('parent-view'), false); }
});
test('bad entropy provider closes gate', () => {
  const gate = createParentGate({ now: () => 0, randomDirection: () => 9 });
  // Production randomness returns an integer in [0,3]; injected test faults must fail closed.
  let t = 0; const faulty = createParentGate({ now: () => t, randomDirection: () => 9 });
  faulty.open('share'); faulty.press('left', 1); faulty.press('right', 2); t = 3000;
  assert.throws(() => faulty.tick(), RangeError); assert.equal(faulty.consume('share'), false);
  assert.equal(gate.snapshot().phase, 'closed');
});
test('throwing entropy provider cannot leave a solvable challenge', () => {
  let t = 0;
  const gate = createParentGate({ now: () => t, randomDirection: () => { throw Error('entropy unavailable'); } });
  gate.open('purchase'); gate.press('left', 1); gate.press('right', 2); t = 3000;
  assert.throws(() => gate.tick(), /entropy unavailable/);
  assert.equal(gate.answer(2), false); assert.equal(gate.consume('purchase'), false);
});
test('all supported action types get their own fresh gate', () => {
  for (const action of ['parent-view', 'reset-save', 'external', 'purchase', 'settings', 'share', 'mail', 'download']) {
    const f = fixture(); challenge(f, action); solve(f); assert.equal(f.gate.consume(action), true);
  }
});
test('summary has only bounded aggregates, unique valid games and whole minutes', () => {
  assert.deepEqual(parentSummary({ todaySeconds: 1139, opened: [0, 0, 2, 50, -1, '1'], totalGames: 6, name: 'ignored' }), { minutes: 18, opened: 2, totalGames: 6 });
  assert.deepEqual(parentSummary({ todaySeconds: NaN, opened: null, totalGames: Infinity }), { minutes: 0, opened: 0, totalGames: 0 });
  assert.equal(parentSummary({ todaySeconds: 1e9 }).minutes, 1440);
});
