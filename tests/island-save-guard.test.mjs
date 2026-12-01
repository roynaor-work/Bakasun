import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerprint} from './helpers/island-save-fingerprint.mjs';

/** Step A of the save guard (v25.8): without `?saveGuard=1` the save path is byte-for-byte the one of main ab98084.
 * BASE_FINGERPRINT was measured on `git archive ab98084 workout/island` with the same helper (52 storage calls and results). */
const BASE_FINGERPRINT = 'bee74b913811bdda';

test('without the flag every save read, write, reset, import and open-stage write matches the release before the guard', async () => {
  const {hash, operations} = await fingerprint(new URL('../workout/island/', import.meta.url).pathname);
  assert.equal(operations, 52);
  assert.equal(hash, BASE_FINGERPRINT);
});
