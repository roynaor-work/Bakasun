import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {renderCharts} from '../tools/charts.mjs';
import {estimateRound} from '../tools/profiles.mjs';
import {simulate} from '../tools/simulation.mjs';
import {baseCommit, gameIds, createWorld, loadWorldData, release} from '../tools/world.mjs';

const file = name => readFile(new URL(name, import.meta.url), 'utf8');
const json = async name => JSON.parse(await file(name));
const results = await json('results.json');
const patch = await json('../price-proposal.json');

test('six complete curves reconcile with purchases and the coin ledger', () => {
  assert.equal(results.baseCommit, baseCommit);
  assert.equal(results.release, release);
  assert.equal(results.runs.length, 6);
  for (const age of [7, 9, 12]) {
    assert.deepEqual(results.runs.filter(run => run.age === age).map(run => run.scenario), ['baseline', 'proposal']);
  }
  for (const run of results.runs) {
    const {city, games, missions, spent, starting} = run.finance;
    assert.equal(run.points.length, 601);
    assert.deepEqual(run.points[0], {minute: 0, balance: starting, earned: 0, buildings: 0, equipment: 0});
    assert.ok(Math.abs(run.final.balance - (starting + city + games + missions - spent)) < .025);
    assert.equal(run.unlocks.reduce((total, item) => total + item.price, 0), spent);
    assert.equal(run.points.at(-1).balance, run.final.balance);
    assert.equal(run.points.at(-1).buildings, run.unlocks.filter(item => item.kind === 'building' && item.rank === 1).length);
    assert.equal(run.points.at(-1).equipment, run.unlocks.filter(item => item.kind === 'equipment').length);
    assert.equal(run.final.saveVersion, 19);
    run.points.forEach((row, index) => {
      assert.equal(row.minute, index);
      assert.ok(row.balance >= 0);
      if (index > 0) for (const key of ['earned', 'buildings', 'equipment']) assert.ok(row[key] >= run.points[index - 1][key]);
    });
    const paid = [0, ...run.unlocks.filter(item => item.price > 0).map(item => item.minute), 600];
    assert.deepEqual(run.walls.map(row => [row.from, row.to]), paid.slice(1).flatMap((to, i) => to - paid[i] > 45 ? [[paid[i], to]] : []));
  }
});

test('benchmark data cover the default library and all six fire bonus stages without a cash denominator of zero', async () => {
  const data = await loadWorldData();
  const ids = gameIds(createWorld(data));
  assert.equal(results.rates.length, 48);
  for (const age of [7, 9, 12]) {
    const all = results.rates.filter(row => row.age === age);
    assert.deepEqual(all.filter(row => row.mode === 'campaign').map(row => row.id), ids);
    assert.deepEqual(all.filter(row => row.mode !== 'campaign').map(row => row.mode), ['targets-1', 'targets-2', 'targets-3', 'targets-4', 'targets-5', 'interior-1']);
    assert.equal(all.find(row => row.id === 'boarDefense').coins, 0);
    assert.ok(all.every(row => row.seconds === 3600 && row.coinsPerMinute === Math.round(row.coins / 60 * 100) / 100));
  }
  for (const {age, high, low} of results.imbalances) {
    const coins = id => results.rates.find(row => row.age === age && row.id === id && row.mode === 'campaign').coins;
    assert.ok(coins(low) > 0 && coins(high) >= 3 * coins(low));
  }
  assert.deepEqual(results.grantLimits.map(row => [row.id, row.track, row.rank, row.maxStars, row.stars]), ['shoes', 'touch', 'spring'].map(track => ['streetSlam', track, 4, 30, 36]));
});

test('the CSV contains the same measurements as the JSON artifact', async () => {
  const [header, ...rows] = (await file('rates.csv')).trimEnd().split('\n');
  assert.equal(header, 'age,game,mode,attempts,wins,coins,coins_per_minute,reached_stage');
  assert.deepEqual(rows, results.rates.map(({age, id, mode, attempts, wins, coins, coinsPerMinute, stage}) =>
    [age, id, mode, attempts, wins, coins, coinsPerMinute, stage].join(',')));
});

test('price patch checks current values, changes only costs, and preserves optional rank gates', async () => {
  const original = await loadWorldData();
  const next = await loadWorldData(patch);
  assert.equal(patch.length, 148);
  assert.equal(original.config.buildings.airport.cost, 420);
  assert.equal(next.config.buildings.airport.cost, 340);
  const reversible = structuredClone(next.config);
  for (let i = 0; i < patch.length; i += 2) {
    const keys = patch[i].path.slice(1).split('/');
    const key = keys.pop();
    const node = keys.reduce((row, part) => row[part], reversible);
    assert.equal(key, 'cost');
    assert.equal(node[key], patch[i + 1].value);
    node[key] = patch[i].value;
  }
  assert.deepEqual(reversible, original.config);
  await assert.rejects(() => loadWorldData([{...patch[0], value: -1}, patch[1]]), /Unexpected original value/);
});

test('a synthetic run is repeatable with the seeded policy', async () => {
  const data = await loadWorldData();
  const options = {age: 7, scenario: 'baseline', estimateRound, hours: .2};
  assert.deepEqual(await simulate(data, options), await simulate(data, options));
});

test('the HTML is generated from the committed measurements and has no outbound resources', async () => {
  const html = await file('curves.html');
  assert.equal(html, renderCharts(results.runs));
  assert.equal((html.match(/<svg /g) ?? []).length, 12);
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(html, /<(?:script|iframe|img|link)\b|https?:|[\p{Script=Arabic}]/u);
});
