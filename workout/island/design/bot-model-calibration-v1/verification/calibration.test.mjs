import assert from 'node:assert/strict';
import test from 'node:test';
import {GAMES as ORIGINAL} from '../../../tools/kids-level-bots.mjs';
import {GAMES, PROFILES, modelGame} from '../tools/kids-level-bots.mjs';
import {loadConfig, measure} from '../tools/kids-level-sim.mjs';
import {STAGES, BROWSER_IDS, SAMPLES, cells, BASE, RELEASE, firstSeed} from '../tools/matrix.mjs';
import {passes, score} from '../tools/score.mjs';
import {trialRandom} from '../tools/trial-random.mjs';

const config = loadConfig(true);
const input = (stage, age, seed = 1) => ({config, stage, seed, profile: PROFILES['k' + age], search: '', kids: true});

test('basketball uses the fresh franchise, base equipment and the final buzzer', async () => {
  const {win, seconds, details} = await modelGame('hoops').play(input(5, 9));
  assert.equal(win, true);
  assert.equal(details.profile, 'quick');
  assert.equal(details.quarter, 4);
  assert.equal(details.remainingSeconds, 0);
  assert.equal(details.opponent, 'stars');
  assert.deepEqual(details.equipment, {shoes: 1, touch: 0, spring: 1});
  assert.ok(seconds > 360 && seconds < details.limitSeconds);
  assert.ok(details.score[0] > details.score[1]);
});

test('tennis uses the actual seed and starter racket with the browser stroke policy', async () => {
  const sample = input(15, 9);
  const result = await modelGame('tennis').play(sample);
  assert.deepEqual(result.details.ranks, {speed: 1, hit: 1, serve: 1});
  assert.equal(result.details.phase, 'complete');
  assert.ok(result.details.presses.drop > 0);
  assert.ok(result.details.matchClockSeconds < result.seconds);
  assert.deepEqual(await modelGame('tennis').play(sample), result);
});

test('fire entry freezes the street and counts floor transitions in addition to room time', async () => {
  const outside = await modelGame('fire').play(input(1, 9));
  const inside = await modelGame('fire').play(input(15, 9));
  assert.equal(outside.win, true);
  assert.equal(outside.details.insideElapsed, 0);
  assert.equal(outside.seconds, outside.details.streetSeconds);
  assert.equal(inside.win, true);
  assert.deepEqual(inside.details.equipment, {pressure: 1, range: 1, tank: 1, hose: 0});
  assert.equal(inside.details.floors, 7);
  assert.equal(inside.details.door[2].toFixed(2), '-10.59');
  const lateStage = await modelGame('fire').play(input(30, 9));
  assert.equal(lateStage.details.buildingIndex, 2);
  assert.equal(lateStage.details.door[0], 12.96);
  assert.ok(inside.details.insideElapsed > inside.details.insideClockSeconds);
  assert.ok(Math.abs(inside.seconds - inside.details.streetSeconds - inside.details.insideElapsed) < .002);
});

test('the query restores all three legacy adapters and preserves the CLI aggregates', async () => {
  for (const game of Object.keys(STAGES)) {
    assert.equal(modelGame(game, '?botModel=legacy'), GAMES[game]);
    assert.notEqual(modelGame(game).play, GAMES[game].play);
  }
  assert.equal(modelGame('naval'), GAMES.naval);
  const sample = input(15, 9);
  assert.deepEqual(await GAMES.tennis.play(sample), await ORIGINAL.tennis.play(sample));
  const legacy = await measure('tennis', 15, 'k9', true, 1, 1, '?botModel=legacy');
  const actual = await ORIGINAL.tennis.play(sample);
  assert.equal(legacy.win, actual.win ? 100 : 0);
  assert.equal(legacy.seconds, actual.seconds);
});

test('matrix isolates half of each game and independent policy random streams are repeatable', () => {
  for (const game of Object.keys(STAGES)) {
    const rows = cells(game);
    assert.equal(rows.filter(cell => cell.split === 'fit').length, 6);
    assert.equal(rows.filter(cell => cell.split === 'holdout').length, 6);
    assert.equal(new Set(rows.map(cell => cell.stage + '/' + cell.age)).size, 12);
  }
  assert.ok(firstSeed('fit') + SAMPLES <= firstSeed('holdout'));
  assert.equal(trialRandom(1, 7)(), trialRandom(1, 7)());
  assert.notEqual(trialRandom(1, 7)(), trialRandom(1, 9)());
});

test('scoring counts absolute cell gaps, rejects missing trials and distinguishes zero wins', () => {
  const rows = Object.keys(STAGES).flatMap(game => cells(game));
  const meta = {base: BASE, release: RELEASE, samples: 1};
  const valid = {outcome: 'win', seconds: 20};
  const browsers = [{...meta, results: rows.map(cell => ({...cell, seed: firstSeed(cell.split), ...valid, setup: {wasmDisabled: true, game: BROWSER_IDS[cell.game], shellStage: cell.stage, seed: firstSeed(cell.split)}}))}];
  const models = [{...meta, results: rows.map(cell => ({...cell, seed: firstSeed(cell.split), before: valid, after: valid}))}];
  const args = {browsers, models, samples: 1};
  assert.equal(passes(score(args)), true);
  const fireCell = row => row.game === 'fire' && row.split === 'holdout';
  browsers[0].results.find(fireCell).outcome = 'loss';
  models[0].results.find(fireCell).after = {outcome: 'loss', seconds: 40};
  assert.equal(score(args).groups.fire.holdout.browserTimedCells, 5);
  assert.equal(passes(score(args)), true);
  models[0].results.find(row => row.game === 'tennis' && row.split === 'holdout').after = {outcome: 'loss', seconds: 40};
  assert.equal(score(args).groups.tennis.holdout.after.meanWinGapPP, 100 / 6);
  assert.equal(score(args).groups.tennis.holdout.after.timedCells, 5);
  assert.equal(passes(score(args)), false);
  models[0].results.pop();
  assert.throws(() => score(args), /Incomplete matrix/);
});
