import {writeFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {PROFILES, modelGame} from './kids-level-bots.mjs';
import {loadConfig} from './kids-level-sim.mjs';
import {BASE, RELEASE, STAGES, SAMPLES, cells, keyOf, firstSeed} from './matrix.mjs';

const {values: args} = parseArgs({options: {
  out: {type: 'string'}, games: {type: 'string'}, split: {type: 'string'},
  samples: {type: 'string'}, 'seed-start': {type: 'string'},
}});
const games = (args.games ?? Object.keys(STAGES).join(',')).split(',');
const samples = Number(args.samples ?? SAMPLES);
if (!args.out || !Number.isSafeInteger(samples) || samples < 1 ||
    games.some(game => !Object.hasOwn(STAGES, game)) || new Set(games).size !== games.length ||
    ![undefined, 'fit', 'holdout'].includes(args.split) ||
    args['seed-start'] !== undefined && (!Number.isSafeInteger(Number(args['seed-start'])) || Number(args['seed-start']) < 1)) {
  throw new Error('Invalid model matrix arguments');
}
if (process.env.KIDS_FIRE_NOGEAR && games.includes('fire')) {
  throw new Error('Unset KIDS_FIRE_NOGEAR to measure the original campaign baseline');
}
const results = [];
for (const game of games) {
  const config = loadConfig(true);
  for (const cell of cells(game).filter(cell => !args.split || cell.split === args.split)) {
    const seed0 = Number(args['seed-start'] ?? firstSeed(cell.split));
    for (let offset = 0; offset < samples; offset++) {
      const trial = {...cell, seed: seed0 + offset};
      const input = {config, stage: cell.stage, seed: trial.seed, profile: PROFILES['k' + cell.age], search: '', kids: true};
      const row = {...trial};
      for (const [arm, search] of [['before', '?botModel=legacy'], ['after', '']]) {
        const start = performance.now();
        const {win, seconds, note, outcome, details} = await modelGame(game, search).play(input);
        row[arm] = {
          outcome: outcome ?? (win ? 'win' : /^stuck:/.test(note) ? 'error' : /^timeout\b/.test(note) ? 'timeout' : 'loss'),
          seconds, note, ...(details && {details}), wallMs: Math.round(performance.now() - start),
        };
      }
      if (row.before.outcome === 'error') throw new Error(keyOf(row) + ' ' + row.before.note);
      results.push(row);
    }
    console.error(keyOf(cell), samples);
  }
}
await writeFile(args.out, JSON.stringify({base: BASE, release: RELEASE, node: process.version, samples, results}), {flag: 'wx'});
