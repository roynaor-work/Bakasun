import {BASE, RELEASE, STAGES, BROWSER_IDS, SAMPLES, cells, firstSeed, keyOf} from './matrix.mjs';

const mean = rows => rows.length ? rows.reduce((sum, value) => sum + value, 0) / rows.length : null;
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length ? (sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2 : null;
};
const validOutcomes = ['win', 'loss', 'timeout', 'impossible'];
const isResult = row => row && validOutcomes.includes(row.outcome) && Number.isFinite(row.seconds) && row.seconds >= 0;
const outcome = rows => ({
  wins: rows.filter(row => row.outcome === 'win').length,
  medianWinSeconds: median(rows.filter(row => row.outcome === 'win').map(row => row.seconds)),
  timeouts: rows.filter(row => row.outcome === 'timeout').length,
});

function index(sources, samples) {
  const rows = new Map();
  for (const source of sources) {
    if (source.base !== BASE || source.release !== RELEASE || source.samples !== samples) {
      throw new Error('Wrong base, release or sample count');
    }
    for (const row of source.results) {
      const key = keyOf(row);
      if (rows.has(key)) throw new Error('Duplicate trial ' + key);
      rows.set(key, row);
    }
  }
  return rows;
}

const timeGap = (value, reference) => value === null || reference === null || reference <= 0
  ? null : 100 * Math.abs(value - reference) / reference;

export function score({browsers, models, samples = SAMPLES}) {
  const browser = index(browsers, samples);
  const model = index(models, samples);
  const expected = Object.keys(STAGES).flatMap(game => cells(game));
  if (browser.size !== expected.length * samples || model.size !== browser.size) {
    throw new Error('Incomplete matrix or unexpected trials');
  }
  const rows = expected.map(cell => {
    const arms = {browser: [], before: [], after: []};
    for (let i = 0; i < samples; i++) {
      const seed = firstSeed(cell.split) + i;
      const key = keyOf({...cell, seed});
      const actual = browser.get(key);
      const paired = model.get(key);
      const setup = actual?.setup;
      if (!isResult(actual) || actual.split !== cell.split || paired?.split !== cell.split ||
          !isResult(paired.before) || !isResult(paired.after) ||
          setup?.wasmDisabled !== true || setup.game !== BROWSER_IDS[cell.game] ||
          setup.shellStage !== cell.stage || setup.seed !== seed) throw new Error('Missing or invalid paired trial ' + key);
      arms.browser.push(actual);
      arms.before.push(paired.before);
      arms.after.push(paired.after);
    }
    const totals = Object.fromEntries(Object.entries(arms).map(([arm, trials]) => [arm, outcome(trials)]));
    const comparison = arm => ({
      winGapPP: 100 * Math.abs(totals[arm].wins - totals.browser.wins) / samples,
      winTimeGapPct: timeGap(totals[arm].medianWinSeconds, totals.browser.medianWinSeconds),
      seedOutcomeMismatches: arms[arm].filter((result, i) => result.outcome !== arms.browser[i].outcome).length,
    });
    return {...cell, samples, ...totals, beforeGap: comparison('before'), afterGap: comparison('after')};
  });
  const groups = Object.fromEntries(Object.keys(STAGES).map(game => [
    game, Object.fromEntries(['all', 'fit', 'holdout'].map(split => {
      const subset = rows.filter(row => row.game === game && (split === 'all' || row.split === split));
      const compare = arm => ({
        meanWinGapPP: mean(subset.map(row => row[arm + 'Gap'].winGapPP)),
        maxWinGapPP: Math.max(...subset.map(row => row[arm + 'Gap'].winGapPP)),
        meanWinTimeGapPct: mean(subset.map(row => row[arm + 'Gap'].winTimeGapPct).filter(value => value !== null)),
        timedCells: subset.filter(row => row[arm + 'Gap'].winTimeGapPct !== null).length,
        seedOutcomeMismatches: subset.reduce((sum, row) => sum + row[arm + 'Gap'].seedOutcomeMismatches, 0),
        wins: subset.reduce((sum, row) => sum + row[arm].wins, 0),
      });
      const browserTimedCells = subset.filter(row => row.browser.medianWinSeconds !== null).length;
      return [split, {cells: subset.length, browserTimedCells, before: compare('before'), after: compare('after')}];
    })),
  ]));
  return {rows, groups};
}

export const passes = ({groups}) => Object.values(groups).every(group =>
  group.all.after.meanWinGapPP <= 10 && group.holdout.after.meanWinGapPP <= 10,
) && ['all', 'holdout'].every(split =>
  groups.fire[split].browserTimedCells > 0 &&
  groups.fire[split].after.timedCells === groups.fire[split].browserTimedCells &&
  groups.fire[split].after.meanWinTimeGapPct <= 10,
);
