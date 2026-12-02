import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {openBrowser} from './browser.mjs';
import {PROFILES} from './kids-level-bots.mjs';
import {BASE, RELEASE, STAGES, BROWSER_IDS, SAMPLES, firstSeed, cells, keyOf} from './matrix.mjs';

const path = '/workout/island/design/bot-model-calibration-v1/tools/';
const root = fileURLToPath(new URL('../../../../../', import.meta.url));

async function play({trial, profile, browserId, path}) {
  const {trialRandom} = await import(path + 'trial-random.mjs');
  const {adapters} = await import(path + (trial.game === 'fire' ? 'fire-policy.mjs' : 'sports-policy.mjs'));
  const session = window.__island.games.current.session;
  return adapters[browserId].run({
    ...trial, session, profile, random: trialRandom(trial.seed, profile.age),
    touch: (type, points) => window.__engineBotsTrustedTouch({type, points}),
    advance: ms => window.__engineBotsFrames.step(ms),
  });
}

const {values: args} = parseArgs({options: {
  out: {type: 'string'}, games: {type: 'string'}, samples: {type: 'string'},
  split: {type: 'string'}, jobs: {type: 'string'}, 'seed-start': {type: 'string'}, 'render-sports': {type: 'boolean', default: false}, 'retry-from': {type: 'string'},
}});
const games = (args.games ?? Object.keys(STAGES).join(',')).split(',');
const samples = Number(args.samples ?? SAMPLES);
const jobs = Number(args.jobs ?? 3);
const seedOverride = args['seed-start'] === undefined ? null : Number(args['seed-start']);
if (!args.out || !Number.isSafeInteger(samples) || samples < 1 ||
    !Number.isSafeInteger(jobs) || jobs < 1 || seedOverride !== null && (!Number.isSafeInteger(seedOverride) || seedOverride < 1) ||
    games.some(game => !Object.hasOwn(STAGES, game)) || new Set(games).size !== games.length ||
    ![undefined, 'fit', 'holdout'].includes(args.split)) throw new Error('Invalid browser matrix arguments');
let queue = games.flatMap(game => cells(game).filter(cell => !args.split || cell.split === args.split)
  .flatMap(cell => Array.from({length: samples}, (_, i) => ({...cell, seed: (seedOverride ?? firstSeed(cell.split)) + i}))));
const previous = args['retry-from'] && JSON.parse(await readFile(args['retry-from'], 'utf8'));
if (previous && (previous.base !== BASE || previous.release !== RELEASE || previous.samples !== samples)) {
  throw new Error('The retry source must use the same base, release and sample count');
}
const scheduled = new Map(queue.map(row => [keyOf(row), row]));
const results = [];
const attempts = [...(previous?.retriedErrors ?? [])];
for (const row of previous?.results ?? []) {
  if (!scheduled.has(keyOf(row))) throw new Error('Unexpected retry trial ' + keyOf(row));
  if (row.outcome === 'error') attempts.push(row);
  else { results.push(row); scheduled.delete(keyOf(row)); }
}
queue = [...scheduled.values()];
const audits = [...(previous?.audits ?? [])];
const started = previous?.started ?? new Date().toISOString();
const browser = await openBrowser({root, release: RELEASE, renderSports: args['render-sports']});
if (previous && previous.browser !== browser.version) {
  await browser.close();
  throw new Error('The retry must use the original Chromium version');
}
try {
  await Promise.all(Array.from({length: Math.min(jobs, queue.length)}, async () => {
    const worker = await browser.newWorker();
    try {
      while (queue.length) {
        const trial = queue.shift();
        const browserId = BROWSER_IDS[trial.game];
        const profile = PROFILES['k' + trial.age];
        try {
          const setup = await worker.prepare({...trial, game: browserId});
          const result = await worker.evaluate(play, {trial, browserId, profile, path});
          if (!['win', 'loss', 'timeout', 'impossible'].includes(result.outcome) ||
              !Number.isFinite(result.seconds) || result.seconds < 0) throw new Error('Invalid outcome or clock');
          results.push({...trial, ...result, setup});
          console.error(keyOf(trial), result.outcome);
        } catch (error) {
          results.push({...trial, outcome: 'error', reason: error.message});
          console.error(keyOf(trial), error.message);
        }
      }
    } finally {
      audits.push(worker.audit());
      await worker.close();
    }
  }));
} finally {
  await browser.close();
}
results.sort((a, b) => a.game.localeCompare(b.game) || a.stage - b.stage || a.age - b.age || a.seed - b.seed);
await writeFile(args.out, JSON.stringify({
  base: BASE, release: RELEASE, browser: browser.version, started, samples, seedOverride, results, audits, ...(attempts.length && {retriedErrors: attempts}),
}), {flag: 'wx'});
if (results.some(row => row.outcome === 'error')) process.exitCode = 1;
