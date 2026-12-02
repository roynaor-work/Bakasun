import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readabilityEnabled, strokeWidths} from '../readability.mjs';

test('only the explicit readable=1 flag opts in', () => {
  for (const query of ['', '?readable', '?readable=0', '?readable=on', '?readablePlayers=1']) {
    assert.equal(readabilityEnabled(query), false, query);
  }
  assert.equal(readabilityEnabled('?quality=high&readable=1'), true);
});

test('projected height controls both widths within a bounded CSS pixel range', () => {
  const far = strokeWidths(20);
  const near = strokeWidths(120);
  assert.ok(far.inner < near.inner);
  assert.ok(far.outer < near.outer);
  assert.ok(near.inner < near.outer);
  assert.deepEqual(strokeWidths(10_000), {inner: 1.45, outer: 1.7});
  assert.deepEqual(strokeWidths(0), {inner: .85, outer: 1.1});
});
