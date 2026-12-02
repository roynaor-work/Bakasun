import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';

const {values: paths} = parseArgs({options: {
  before: {type: 'string', multiple: true},
  after: {type: 'string', multiple: true},
  historical: {type: 'string'},
}});
const games = [
  ['soccer', 'כדורגל', [1, 8, 15], []],
  ['tennis', 'טניס', [1, 15, 30], [30]],
  ['streetSlam', 'כדורסל', [1, 5, 10], []],
  ['alpineRush', 'סקי', [1, 2, 3], [3]],
  ['islandRacing', 'מרוצים', [1, 15, 30], [15, 30]],
  ['navalDuel', 'ספינות', [1, 15, 30], [15]],
  ['fireRescue', 'כיבוי אש', [1, 15, 30], []],
  ['alienDefense', 'הגנה מחייזרים', [1, 15, 30], []],
  ['boarDefense', 'אי החזירים', [1, 20, 40], []],
];
const ages = [7, 9, 12];
const cellKey = (game, stage, age) => [game, stage, age].join('/');
const knownCells = new Set(games.flatMap(([game, , stages]) =>
  stages.flatMap(stage => ages.map(age => cellKey(game, stage, age)))));
const expectedSeeds = Array.from({length: 20}, (_, i) => i + 1);
const base = '54a94b1c17751b88581f8c91a0cc8697e1498e49';
const release = 'island-v2-20261107-34';
const bot = 'c58394eb488221e6cf9a06a142ec0153b5ac5a71';
const gamePatches = {
  tennis: 'tennis.json',
  alpineRush: 'ski.json',
  islandRacing: 'race.json',
  navalDuel: 'ships.json',
};
const validOutcomes = ['win', 'loss', 'timeout', 'impossible', 'error'];
const hash = contents => createHash('sha256').update(contents).digest('hex');

function readArm(files, arm) {
  const cells = new Map();
  const browsers = new Set();
  for (const file of files ?? []) {
    const {metadata, audit, runs} = JSON.parse(readFileSync(file, 'utf8'));
    if (metadata.mode !== 'full' || metadata.requestedRuns !== 20 || metadata.seed !== 1) {
      throw new Error(`Expected a full run starting at seed 1 in ${file}`);
    }
    const published = arm === 'historical';
    const served = new Set(audit.flatMap(worker => worker.patchedLocalFiles ?? []));
    const digests = new Map(metadata.patchManifest?.map(({name, sha256}) => [name, sha256]));
    if (!published && (metadata.engineCommit !== base || metadata.release !== release ||
      metadata.engineBotsCommit !== bot)) {
      throw new Error(`Unexpected source revision in ${file}`);
    }
    if (arm === 'before' && (metadata.kidsLevelV2 !== null || served.size !== 0 || digests.size !== 0)) {
      throw new Error(`Expected unmodified baseline in ${file}`);
    }
    if (arm === 'after' && metadata.kidsLevelV2 !== '1') {
      throw new Error(`Expected enabled variant in ${file}`);
    }
    if (audit.some(worker =>
      worker.externalRequests?.length || worker.blockedWasm?.length ||
      (!published && worker.pageErrors?.length))) {
      throw new Error(`Browser audit failed in ${file}`);
    }
    browsers.add(metadata.browser);
    if (arm === 'after') {
      for (const game of new Set(runs.map(run => run.game))) {
        const name = gamePatches[game];
        if (!name) continue;
        const contents = readFileSync(new URL(name, import.meta.url));
        const edits = JSON.parse(contents);
        if (digests.get(name) !== hash(contents)) throw new Error(`Unexpected patch ${name} in ${file}`);
        for (const {path} of edits) {
          if (!served.has('/' + path)) throw new Error(`Missing patched response ${path} in ${file}`);
        }
      }
    }
    for (const run of runs) {
      const key = cellKey(run.game, run.stage, run.age);
      if (!knownCells.has(key) || !expectedSeeds.includes(run.seed) ||
          !validOutcomes.includes(run.outcome)) {
        throw new Error(`Unexpected trial ${key}/${run.seed} in ${file}`);
      }
      if (!published && run.outcome !== 'error' &&
        (run.setup?.kidsLevelV2 !== metadata.kidsLevelV2 || run.setup?.wasmDisabled !== true)) {
        throw new Error(`Unexpected browser setup in ${file}, trial ${key}/${run.seed}`);
      }
      if (!cells.has(key)) cells.set(key, new Map());
      if (cells.get(key).has(run.seed)) throw new Error(`Duplicate trial ${key}/${run.seed}`);
      cells.get(key).set(run.seed, run.outcome);
    }
  }
  if (browsers.size > 1) throw new Error(`Mixed browser revisions in ${arm}`);
  return {cells, browser: [...browsers][0]};
}

function measure(cell) {
  const outcomes = [...(cell?.values() ?? [])];
  const errors = outcomes.filter(outcome => outcome === 'error').length;
  const wins = outcomes.filter(outcome => outcome === 'win').length;
  return {wins, valid: outcomes.length - errors, errors};
}

function wilson(wins, n) {
  const z = 1.959963984540054;
  const p = wins / n;
  const scale = 1 + z ** 2 / n;
  const center = (p + z ** 2 / (2 * n)) / scale;
  const radius = z * Math.sqrt((p * (1 - p) + z ** 2 / (4 * n)) / n) / scale;
  return [Math.max(0, center - radius), Math.min(1, center + radius)];
}

function summarize(cell) {
  const {wins, valid, errors} = measure(cell);
  const result = valid ? `${wins}/${valid} (${(100 * wins / valid).toFixed(0)}%)` : '—';
  const interval = valid ? wilson(wins, valid).map(bound =>
    `${(100 * bound).toFixed(1)}%`).join('–') : '—';
  return [errors ? `${result}, ${errors} שגיאות` : result, interval];
}

function targetStatus(cell, age) {
  const {wins, valid} = measure(cell);
  if (valid < 20) return 'מדידה חסרה';
  if (age === 7) {
    if (wins < 8) return 'מתחת ליעד';
    if (wins > 17) return 'מעל התקרה';
    if (wins > 14) return 'מעל טווח היעד';
  }
  if (age === 12 && wins < 12) return 'מתחת ליעד';
  if (age === 12 && wins > 19) return 'מעל התקרה';
  return age === 9 ? 'ללא יעד מספרי' : 'בטווח';
}

function regressionStatus(before, after) {
  if (measure(before).valid < 20 || measure(after).valid < 20) return 'מדידה חסרה';
  let lost = 0;
  let gained = 0;
  let different = 0;
  for (const seed of expectedSeeds) {
    if (before.get(seed) === after.get(seed)) continue;
    different++;
    if (before.get(seed) === 'win') lost++;
    if (after.get(seed) === 'win') gained++;
  }
  return different ? `${different} שינויים, ${lost} ניצחונות אבדו, ${gained} נוספו` : 'זהה בכל הזרעים';
}

function table(header, rows) {
  return [header, header.map(() => '---'), ...rows]
    .map(row => `| ${row.join(' | ')} |`).join('\n');
}

const before = readArm(paths.before, 'before');
const after = readArm(paths.after, 'after');
const historical = readArm(paths.historical ? [paths.historical] : [], 'historical');
if (before.browser && after.browser && before.browser !== after.browser) {
  throw new Error('Browser revision differs between before and after');
}

const targets = [];
const regressions = [];
for (const [game, name, stages, tuned] of games) {
  for (const stage of stages) {
    for (const age of ages) {
      const key = cellKey(game, stage, age);
      const previous = before.cells.get(key);
      const current = after.cells.get(key);
      const oldCell = historical.cells.get(key);
      const historicalSample = measure(oldCell);
      const historicalGreen = historicalSample.valid === 20 && historicalSample.wins >= 12;
      const columns = [name, stage, age, ...summarize(previous), ...summarize(current)];
      if (tuned.includes(stage)) {
        targets.push([...columns, targetStatus(current, age)]);
      } else if (tuned.length || previous || current) {
        regressions.push([...columns, oldCell ? (historicalGreen ? 'כן' : '—') : 'חסר',
          regressionStatus(previous, current)]);
      }
    }
  }
}
const header = ['משחק', 'שלב', 'גיל', 'לפני', 'וילסון 95% לפני', 'אחרי', 'וילסון 95% אחרי'];
console.log(`## שלבי הכוונון\n\n${table([...header, 'עמידה ביעד'], targets)}`);
console.log(`\n## שלבי ביקורת\n\n${table([...header, 'ירוק היסטורי', 'השוואה לפי זרע'], regressions)}`);
