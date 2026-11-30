import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir, open, readFile, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {BASE_COMMIT, BASE_RELEASE, GAMES, PROFILES} from './catalog.mjs';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const {values: args} = parseArgs({options: {
  help: {type: 'boolean'}, list: {type: 'boolean'}, quick: {type: 'boolean'},
  games: {type: 'string'}, stages: {type: 'string'}, ages: {type: 'string'},
  jobs: {type: 'string', default: '3'}, seed: {type: 'string', default: '1'},
  out: {type: 'string'}, report: {type: 'string'}, reuse: {type: 'string'}, journal: {type: 'string'},
  'repeat-ready': {type: 'boolean'},
}});

if (args.help) {
  console.log(`node workout/island/design/engine-bots-v1/tools/run.mjs [--quick]
  [--games soccer,tennis] [--stages 1,15] [--ages 7,9,12]
  [--jobs 3] [--seed 1] [--out /tmp/engine-bots.json] [--report /tmp/engine-bots.md]
  [--reuse /tmp/engine-bots-quick.json] [--journal /tmp/engine-bots-trials.jsonl]
  --repeat-ready  For repeated sports stages, measure when the live engine is ready.
  --list  Print the game IDs and representative stages.`);
} else if (args.list) {
  for (const [id, {stages}] of Object.entries(GAMES)) console.log(id, stages.join(','));
} else {
  await main();
}

function integer(value, label, min, max) {
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) {
    throw new Error(`${label} must be a whole number in [${min}, ${max}]`);
  }
  return Number(value);
}

function select(value, valid, label) {
  if (value === undefined) return valid;
  const selected = [...new Set(value.split(','))];
  if (selected.some(item => !valid.includes(item))) {
    throw new Error(`${label} must be selected from ${valid.join(',')}`);
  }
  return selected;
}

// Serialized by Playwright. All simulation and policy work happens in Chromium.
async function play({game, stage, seed, profile, adapter}) {
  const session = window.__island.games.current?.session;
  if (!session) throw new Error(`No mounted session for ${game}`);
  const {adapters} = await import(`/workout/island/design/engine-bots-v1/tools/adapters/${adapter}.mjs`);
  const spec = adapters[game];
  if (!spec?.stages.includes(stage)) throw new Error(`No bot for ${game} stage ${stage}`);
  const frame = game === 'boarDefense' ? document.querySelector('.boar-game-frame')?.contentWindow : window;
  let randomState = Math.imul(seed, 7919) ^ Math.imul(profile.age, 3571);
  const random = () => {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  };
  let touchEvents = 0;
  let advancedMs = 0;
  const result = await spec.run({session, stage, seed, profile, random, frame,
    async touch(type, points) {
      await window.__engineBotsTrustedTouch({type, points});
      touchEvents++;
    },
    advance(ms) {
      window.__engineBotsFrames.step(ms);
      advancedMs += ms;
    },
  });
  return {...result, touchEvents, advancedMs};
}

function validate(result) {
  if (!['win', 'loss', 'timeout', 'impossible'].includes(result?.outcome) ||
      !Number.isFinite(result.seconds) || result.seconds < 0 ||
      (result.outcome === 'impossible' && !result.reason)) {
    throw new Error('The game adapter did not return a valid outcome and elapsed time');
  }
  return {...result, seconds: Math.round(result.seconds * 1000) / 1000};
}

async function save(path, content) {
  await mkdir(dirname(resolve(path)), {recursive: true});
  // Keep prior verification artifacts intact on repeated commands.
  await writeFile(path, content, {flag: 'wx'});
}

async function toolFingerprint() {
  const paths = ['run.mjs', 'browser.mjs', 'catalog.mjs', 'decode-draco.py',
    ...new Set(Object.values(GAMES).map(({adapter}) => `adapters/${adapter}.mjs`))];
  const inputs = await Promise.all(paths.map(path => readFile(new URL(path, import.meta.url))));
  const hash = createHash('sha256');
  for (const [i, input] of inputs.entries()) hash.update(paths[i]).update(input);
  return hash.digest('hex');
}

function trialKey({game, stage, age, seed}) {
  return `${game}/${stage}/${age}/${seed}`;
}

function browserAuditFailed(worker) {
  return Boolean(worker.externalRequests?.length || worker.blockedWasm?.length || worker.pageErrors?.length);
}

async function main() {
  const gameIds = select(args.games, Object.keys(GAMES), '--games');
  const ages = select(args.ages, PROFILES.map(p => String(p.age)), '--ages').map(Number);
  const selectedStages = select(args.stages,
    [...new Set(gameIds.flatMap(game => GAMES[game].stages.map(String)))], '--stages');
  const stages = Object.fromEntries(gameIds.map(game => [game,
    GAMES[game].stages.filter(stage => selectedStages.includes(String(stage))),
  ]).filter(([, values]) => values.length));
  const jobs = integer(args.jobs, '--jobs', 1, 12);
  const seed = integer(args.seed, '--seed', 1, 4294967276);
  const requestedRuns = args.quick ? 3 : 20;
  const release = JSON.parse(await readFile(resolve(root, 'workout/island/release.json'), 'utf8')).version;
  const engineCommit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim();
  const {openBrowser} = await import('./browser.mjs');
  const browser = await openBrowser({root, release, repeatReady: args['repeat-ready']});
  const metadata = {baseCommit: BASE_COMMIT, baseRelease: BASE_RELEASE, engineCommit, release,
    toolFingerprint: await toolFingerprint(),
    repeatReady: args['repeat-ready'] ?? false,
    browser: browser.version, mode: args.quick ? 'quick' : 'full', requestedRuns, seed,
    generatedAt: new Date().toISOString(), gameNames: Object.fromEntries(
      Object.entries(GAMES).map(([id, {name}]) => [id, name])),
  };
  const queue = [];
  for (const [game, levels] of Object.entries(stages)) {
    for (const stage of levels) {
      for (const profile of PROFILES.filter(p => ages.includes(p.age))) {
        for (let offset = 0; offset < requestedRuns; offset++) {
          queue.push({game, stage, profile, seed: seed + offset, adapter: GAMES[game].adapter});
        }
      }
    }
  }
  const runs = new Array(queue.length);
  let next = 0;
  let completed = 0;
  const audit = [];
  let journal;
  console.error(`${release} · ${browser.version} · ${queue.length} trials (${metadata.mode})`);
  try {
    if (args.journal) {
      await mkdir(dirname(resolve(args.journal)), {recursive: true});
      journal = await open(args.journal, 'wx');
      await journal.appendFile(`${JSON.stringify({metadata, stages, ages})}\n`);
    }
    if (args.reuse) {
      const earlier = JSON.parse(await readFile(args.reuse, 'utf8'));
      for (const field of ['engineCommit', 'release', 'browser', 'seed', 'toolFingerprint']) {
        if (earlier.metadata[field] !== metadata[field]) throw new Error(`Incompatible earlier run: ${field}`);
      }
      if (earlier.audit.some(browserAuditFailed)) {
        throw new Error('Earlier run has browser audit errors');
      }
      const saved = new Map(earlier.runs.filter(run => run.outcome !== 'error' &&
          (args['repeat-ready'] || run.setup?.renderCheck === 'rendered'))
        .map(run => [trialKey(run), run]));
      for (const [index, trial] of queue.entries()) {
        const entry = saved.get(trialKey({...trial, age: trial.profile.age}));
        if (!entry) continue;
        runs[index] = entry;
        completed++;
      }
      audit.push(...earlier.audit);
      console.error(`Reusing ${completed} previously measured trials`);
    }
    const workers = Array.from({length: Math.min(jobs, queue.length - completed)}, () => (async () => {
      const worker = await browser.newWorker();
      try {
        while (next < queue.length) {
          const index = next++;
          if (runs[index]) continue;
          const trial = queue[index];
          const {game, stage, profile, seed: trialSeed} = trial;
          let setup;
          let result;
          const startedAt = performance.now();
          let setupMs;
          try {
            setup = await worker.prepare(trial);
            setupMs = Math.round(performance.now() - startedAt);
            result = validate(await worker.evaluate(play, trial));
          } catch (error) {
            result = {outcome: 'error', seconds: null, reason: String(error.message).slice(0, 700)};
            console.error(`${game}/${stage}/${profile.id}/${trialSeed} · ${result.reason}`);
          }
          runs[index] = {game, stage, age: profile.age, seed: trialSeed, ...result, setup, setupMs,
            totalMs: Math.round(performance.now() - startedAt)};
          if (journal) await journal.appendFile(`${JSON.stringify(runs[index])}\n`);
          completed++;
          if (completed % 9 === 0 || completed === queue.length) console.error(`${completed}/${queue.length}`);
        }
        if (worker.audit) audit.push(await worker.audit());
      } finally {
        await worker.close();
      }
    })());
    const settled = await Promise.allSettled(workers);
    const failed = settled.find(worker => worker.status === 'rejected');
    if (failed) throw failed.reason;
  } finally {
    await journal?.close();
    await browser.close();
  }
  const measurement = {metadata, stages, ages, runs, audit};
  if (args.out) await save(args.out, `${JSON.stringify(measurement)}\n`);
  if (args.report) {
    const {writeReport} = await import('./report-files.mjs');
    await save(args.report, await writeReport([measurement]));
  }
  const counts = Object.groupBy(runs, run => run.outcome);
  console.log(JSON.stringify(Object.fromEntries(Object.entries(counts).map(([key, rows]) => [key, rows.length]))));
  if (audit.some(browserAuditFailed)) {
    console.error('Browser audit found external requests, WASM requests or uncaught page errors');
    process.exitCode = 1;
  }
  if (counts.error?.length || counts.impossible?.length) process.exitCode = 1;
}
