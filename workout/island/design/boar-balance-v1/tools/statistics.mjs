// SPDX-License-Identifier: CC0-1.0
import { createHash } from 'node:crypto';

export const STAGE_COUNT = 40;
export const SAMPLE_COUNT = 30;
export const AGES = Object.freeze([7, 12]);
export const MAX_ADJACENT_RATE_CHANGE = 0.15;

const endpointRates = new Map([[7, [0.9, 0.3]], [12, [1, 0.6]]]);
const z95 = 1.959963984540054;

export function targetRate(age, stage) {
  const endpoints = endpointRates.get(age);
  if (!endpoints || !Number.isInteger(stage) || stage < 1 || stage > STAGE_COUNT) {
    throw new RangeError(`Invalid target age ${age} or stage ${stage}`);
  }

  const progress = (stage - 1) / (STAGE_COUNT - 1);
  const [start, end] = endpoints;
  return start * (1 - progress) + end * progress;
}

export function cohortSeeds(label, n = SAMPLE_COUNT) {
  if (typeof label !== 'string' || label.length === 0 || !Number.isSafeInteger(n) || n < 1) {
    throw new RangeError('Expected a cohort label and a positive trial count');
  }

  return Array.from({ length: n }, (_, index) => createHash('sha256')
    .update(`boar-balance-v1:${label}:${index}`)
    .digest()
    .readUInt32LE());
}

export function wilson(wins, n) {
  if (!Number.isSafeInteger(n) || n < 1 || !Number.isSafeInteger(wins) || wins < 0 || wins > n) {
    throw new RangeError(`Expected an integer number of wins between zero and ${n}`);
  }

  const rate = wins / n;
  const zSquared = z95 ** 2;
  const denominator = 1 + zSquared / n;
  const center = (rate + zSquared / (2 * n)) / denominator;
  const margin = z95 * Math.sqrt((rate * (1 - rate) + zSquared / (4 * n)) / n) / denominator;

  return {
    low: wins === 0 ? 0 : center - margin,
    high: wins === n ? 1 : center + margin,
  };
}

export function summarize(outcomes) {
  if (typeof outcomes !== 'string' || outcomes.length === 0 || /[^01]/u.test(outcomes)) {
    throw new TypeError('Expected a nonempty string of binary trial outcomes');
  }

  const n = outcomes.length;
  const wins = outcomes.replaceAll('0', '').length;
  return { wins, n, rate: wins / n, ...wilson(wins, n) };
}
