import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {ages, ageProfiles, estimateRound, gameEvidence} from './profiles.mjs';
import {benchmark, horizon, seed, simulate} from './simulation.mjs';
import {baseCommit, createWorld, gameIds, loadWorldData, release} from './world.mjs';
import {renderCharts} from './charts.mjs';
import {verifySideWallets} from './side-wallets.mjs';

const out = new URL('../verification/', import.meta.url);
const patch = JSON.parse(await readFile(new URL('../price-proposal.json', import.meta.url), 'utf8'));
const base = await loadWorldData();
const proposed = await loadWorldData(patch);
const ids = gameIds(createWorld(base));
const runs = [];
const rates = [];
const benchmarkMinutes = 60;

function watchProgress(label) {
  process.stderr.write(`${label}\n`);
}

function detectGrantLimits(data) {
  return Object.entries(data.config.minigames).flatMap(([id, game]) => {
    if (!Array.isArray(game?.levels)) return [];
    const maxStars = game.levels.length * 3;
    return Object.entries(game.equipment ?? {}).flatMap(([track, spec]) => spec.levels.flatMap((row, index) =>
      row.stars > maxStars ? [{id, track, rank: index + 1, stars: row.stars, maxStars, price: row.cost}] : []));
  });
}

for (const age of ages) {
  for (const [scenario, data] of [['baseline', base], ['proposal', proposed]]) {
    watchProgress(`${age} ${scenario} ${horizon} min`);
    runs.push(await simulate(data, {age, scenario, estimateRound, hours: horizon / 60}));
  }
  for (const id of ids) {
    watchProgress(`${age} benchmark ${id}`);
    rates.push({age, id, mode: 'campaign', ...await benchmark(base, {age, id, estimateRound, minutes: benchmarkMinutes})});
  }
  for (const [fireMode, levels] of [['targets', 5], ['interior', 1]]) {
    for (let fireBonusLevel = 1; fireBonusLevel <= levels; fireBonusLevel++) {
      const mode = `${fireMode}-${fireBonusLevel}`;
      watchProgress(`${age} benchmark fireRescue ${mode}`);
      const row = await benchmark(base, {age, id: 'fireRescue', estimateRound, minutes: benchmarkMinutes, extra: {fireMode, fireBonusLevel}});
      rates.push({age, id: 'fireRescue', mode, ...row});
    }
  }
}

const tables = rates.map(({age, id, mode, attempts, wins, coins, coinsPerMinute, stage}) => [age, id, mode, attempts, wins, coins, coinsPerMinute, stage].join(','));
const imbalances = ages.flatMap(age => {
  const campaign = rates.filter(row => row.age === age && row.mode === 'campaign' && row.coins > 0);
  return campaign.flatMap(low => campaign.filter(high => high.coins >= 3 * low.coins).map(high => ({age, low: low.id, high: high.id, ratio: Math.round(high.coins / low.coins * 100) / 100})));
});
const results = {baseCommit, release, seed, horizonMinutes: horizon, benchmarkMinutes, ageProfiles,
  gameEvidence, grantLimits: detectGrantLimits(base), rates, imbalances, runs};
const side = await verifySideWallets();
const chart = renderCharts(runs);
await mkdir(out, {recursive: true});
await Promise.all([
  writeFile(new URL('results.json', out), `${JSON.stringify(results)}\n`),
  writeFile(new URL('rates.csv', out), ['age,game,mode,attempts,wins,coins,coins_per_minute,reached_stage', ...tables, ''].join('\n')),
  writeFile(new URL('curves.html', out), chart),
  writeFile(new URL('side-wallets.json', out), `${JSON.stringify(side, null, 2)}\n`)
]);
