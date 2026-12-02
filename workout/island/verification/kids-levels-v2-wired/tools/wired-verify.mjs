// Wired variant of design/kids-levels-patches-v2/tools/verify.mjs (02/12/2026): the code already carries the patch behind ?kidsLevelV2=1,
// so nothing is substituted; only the address gets the flag. No release/base pin; engineCommit = HEAD. Runs the engine-bots-v1 harness
// (commit c58394eb, git archive). Env: KIDS_V2_REPOSITORY=<repo root>/, PLAYWRIGHT_MODULE, CHROMIUM_PATH.
import {execFileSync, spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile, writeFile, mkdtemp, rm, lstat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';

const BASE = '54a94b1c17751b88581f8c91a0cc8697e1498e49';
const RELEASE = 'island-v2-20261107-34';
const BOT = 'c58394eb488221e6cf9a06a142ec0153b5ac5a71';
const BOT_DIR = 'workout/island/design/engine-bots-v1/tools';
const PATCH_DIR = 'workout/island/design/kids-levels-patches-v2';
const local = process.env.KIDS_V2_REPOSITORY ||
  fileURLToPath(new URL('../../../../../', import.meta.url));
const {values: args} = parseArgs({options: {
  help: {type: 'boolean'}, list: {type: 'boolean'}, quick: {type: 'boolean'},
  games: {type: 'string'}, stages: {type: 'string'}, ages: {type: 'string'},
  jobs: {type: 'string', default: '2'}, seed: {type: 'string'},
  out: {type: 'string'}, journal: {type: 'string'}, reuse: {type: 'string'}, 'repeat-ready': {type: 'boolean'},
  'fast-repeat': {type: 'boolean'},
  'kids-level-v2': {type: 'string'}, patch: {type: 'string', multiple: true},
}});

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

if (args.help) {
  console.log(`node ${PATCH_DIR}/tools/verify.mjs --out FILE [--quick] [--games ID,ID]
  [--stages 1,15] [--ages 7,9,12] [--seed 1] [--jobs 2] [--journal FILE] [--reuse FILE] [--repeat-ready]
  [--fast-repeat] [--kids-level-v2 VALUE] [--patch FILE ...]
  Exact value 1 enables the patches. Omit the flag for the baseline.
  --patch selects candidate manifests. With the flag present, the default is the packaged manifests.
  --fast-repeat additionally avoids reconstructing a validated racing, ski, naval or tennis view on repeats.
  --list prints game IDs and stage selections.`);
} else {
  if (!args.list && !args.out) throw new Error('Provide a fresh --out path.');
  await main();
}

function git(...argv) {
  return execFileSync('git', argv, {cwd: local, encoding: 'utf8'}).trim();
}

function replaceOnce(source, before, after, label) {
  const start = source.indexOf(before);
  if (!before || start === -1 || source.indexOf(before, start + 1) !== -1) {
    throw new Error(`Expected exactly one match for ${label}`);
  }
  return source.slice(0, start) + after + source.slice(start + before.length);
}

async function loadPatches() {
  const inputs = []; // wired variant: no response substitution, the flag only reaches the address
  const files = new Map();
  const manifest = [];
  for (const input of inputs) {
    const raw = await readFile(input, 'utf8');
    const edits = JSON.parse(raw);
    if (!Array.isArray(edits) || !edits.length) throw new Error(`Empty or invalid manifest: ${input}`);
    manifest.push({name: basename(input), sha256: sha256(raw)});
    for (const {path, before, after} of edits) {
      if (typeof path !== 'string' || !/^workout\/island\/(?:[\w-]+\/)*[\w.-]+\.(?:mjs|js|json)$/.test(path) ||
          typeof before !== 'string' || typeof after !== 'string' || before === after) {
        throw new Error(`Invalid file or replacement in ${input}: ${path}`);
      }
      const file = resolve(local, path);
      const source = files.get(file) ?? await readFile(file, 'utf8');
      files.set(file, replaceOnce(source, before, after, path));
    }
  }
  return {manifest, files: Object.fromEntries(files)};
}

async function main() {
  const outputs = [args.out, args.journal].filter(Boolean).map(path => resolve(local, path));
  if (new Set(outputs).size !== outputs.length) throw new Error('Output and journal must have distinct paths.');
  for (const output of outputs) {
    const exists = await lstat(output).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (exists) throw new Error(`Output path already exists: ${output}`);
  }
  git('rev-parse', '--verify', BOT + '^{commit}');
  const release = JSON.parse(await readFile(resolve(local, 'workout/island/release.json'), 'utf8')).version;
  console.error('engine release', release, 'HEAD', git('rev-parse', 'HEAD'));
  const sourceChanges = git('diff', '--name-only', BASE, '--', 'workout/island',
    'tests/helpers/naval-kid-bot.mjs', `:(exclude)${PATCH_DIR}`);
  void sourceChanges; // wired variant: the code itself carries the patch
  const untrackedSources = git('ls-files', '--others', '--exclude-standard', '--',
    'workout/island', 'tests/helpers/naval-kid-bot.mjs', `:(exclude)${PATCH_DIR}`);
  if (untrackedSources) console.error('untracked engine sources (served as-is):', untrackedSources);

  const temp = await mkdtemp(join(tmpdir(), 'kids-level-v2-'));
  try {
    const archive = spawnSync('git', ['archive', BOT, BOT_DIR], {cwd: local, maxBuffer: 2 * 1024 * 1024});
    if (archive.error || archive.status !== 0) throw archive.error ?? new Error(archive.stderr.toString());
    const extracted = spawnSync('tar', ['-x', '-C', temp], {input: archive.stdout});
    if (extracted.error || extracted.status !== 0) throw extracted.error ?? new Error(extracted.stderr.toString());
    const harness = resolve(temp, BOT_DIR);
    const patches = await loadPatches();
    await writeFile(join(harness, 'patched-responses.json'), JSON.stringify(patches.files));
    await prepareHarness(harness, patches.manifest);
    const runnerArgs = Object.entries(args).flatMap(([name, value]) => {
      if (['kids-level-v2', 'patch', 'help', 'fast-repeat'].includes(name) || value === undefined) return [];
      return value === true ? ['--' + name] : ['--' + name, value];
    });
    if (args['fast-repeat'] && !args['repeat-ready']) runnerArgs.push('--repeat-ready');
    const exit = await new Promise((done, reject) => {
      const child = spawn(process.execPath, [join(harness, 'run.mjs'), ...runnerArgs], {
        cwd: local, stdio: 'inherit', env: {...process.env, KIDS_V2_ENGINE_SOURCE: local},
      });
      child.once('error', reject);
      child.once('exit', (code, signal) => code === null ? reject(new Error(`Browser run ended with ${signal}`)) : done(code));
    });
    process.exitCode = exit;
  } finally {
    await rm(temp, {recursive: true, force: true});
  }
}

async function prepareHarness(harness, manifest) {
  const runner = join(harness, 'run.mjs');
  let source = await readFile(runner, 'utf8');
  source = replaceOnce(source, "const root = fileURLToPath(new URL('../../../../../', import.meta.url));",
    'const root = process.env.KIDS_V2_ENGINE_SOURCE;', 'engine source root');
  source = replaceOnce(source, "const engineCommit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim();",
    `const engineCommit = ${JSON.stringify(git('rev-parse', 'HEAD'))};`, 'engine commit metadata');
  source = replaceOnce(source, 'const metadata = {baseCommit: BASE_COMMIT,',
    `const metadata = {wired: true, engineBotsCommit: ${JSON.stringify(BOT)}, patchManifest: ${JSON.stringify(manifest)},
    kidsLevelV2: ${JSON.stringify(args['kids-level-v2'] ?? null)}, fastRepeat: ${Boolean(args['fast-repeat'])},
    baseCommit: BASE_COMMIT,`, 'variant metadata');
  await writeFile(runner, source);

  const browser = join(harness, 'browser.mjs');
  source = await readFile(browser, 'utf8');
  source = replaceOnce(source, '  const files = new Map();', `  const files = new Map();
  const patchBodies = JSON.parse(await readFile(new URL('./patched-responses.json', import.meta.url), 'utf8'));
  const flag = ${JSON.stringify(args['kids-level-v2'] ?? null)};
  const botDir = fileURLToPath(new URL('./', import.meta.url));
  const adapterPrefix = '/${BOT_DIR}/adapters/';`, 'browser variant fixtures');
  source = replaceOnce(source, '    let draws = 0;', `    let draws = 0;
    let patchEnabled = false;
    const patchedLocalFiles = new Set();`, 'worker variant tracking');
  source = replaceOnce(source, '      const pathname = decodeURIComponent(url.pathname);', `      const pathname = decodeURIComponent(url.pathname);
      if (route.request().isNavigationRequest() && pathname === islandPath) {
        patchEnabled = url.searchParams.get('kidsLevelV2') === '1';
      }`, 'document flag routing');
  source = replaceOnce(source, "      const file = pathname === navalHelper ? resolve(root, 'tests/helpers/naval-kid-bot.mjs') :",
    `      const adapter = pathname.startsWith(adapterPrefix) && /^[a-z]+\\.mjs$/.test(pathname.slice(adapterPrefix.length));
      const file = adapter ? resolve(botDir, 'adapters', pathname.slice(adapterPrefix.length)) :
        pathname === navalHelper ? resolve(root, 'tests/helpers/naval-kid-bot.mjs') :`, 'adapter lookup');
  source = replaceOnce(source, '      if (!file || (pathname !== navalHelper && !file.startsWith(islandRoot + sep))) {',
    '      if (!file || (!adapter && pathname !== navalHelper && !file.startsWith(islandRoot + sep))) {', 'adapter path validation');
  source = replaceOnce(source, '        if (!files.has(file)) files.set(file, localFile(file));\n        result = await files.get(file);',
    `        if (patchEnabled && Object.hasOwn(patchBodies, file)) {
          patchedLocalFiles.add(pathname);
          result = { body: patchBodies[file] };
        } else {
          if (!files.has(file)) files.set(file, localFile(file));
          result = await files.get(file);
        }`, 'patched response routing');
  source = replaceOnce(source, '        localFixtureResponses: fixtures,', '        patchedLocalFiles: [...patchedLocalFiles].sort(), localFixtureResponses: fixtures,', 'patch audit');
  source = replaceOnce(source, "      await page.goto(origin + islandPath + '?dev=1', { waitUntil: 'domcontentloaded' });",
    `      const url = new URL(islandPath, origin);
      url.searchParams.set('dev', '1');
      url.searchParams.set('howTo', '0');
      if (flag !== null) url.searchParams.set('kidsLevelV2', flag);
      await page.goto(url.href, { waitUntil: 'domcontentloaded' });`, 'browser URL flag');
  source = replaceOnce(source, "      if (first) await page.locator('[data-action=game-understood]').tap({ force: true });", `      let launchFallback = false;
      if (first) {
        const intro = page.locator('[data-action=game-understood]');
        await intro.tap({ force: true });
        launchFallback = await page.evaluate(() => {
          const introButton = document.querySelector('[data-action=game-understood]');
          if (window.__island.games.current?.session || !introButton || introButton.disabled) return false;
          introButton.click();
          return true;
        });
      }`, 'initial game button retry');
  source = replaceOnce(source, '      evidence.browserRenderer = evidence.renderer || await browserRenderer();',
    '      evidence.launchFallback = launchFallback;\n      evidence.browserRenderer = evidence.renderer || await browserRenderer();', 'launch retry audit');
  source = replaceOnce(source, '          game, stage, seed, shellStage:', "          kidsLevelV2: new URL(location.href).searchParams.get('kidsLevelV2'), game, stage, seed, shellStage:", 'observed URL flag');
  if (args['fast-repeat']) source = await addFastRepeat(source, harness);
  await writeFile(browser, source);
}

async function addFastRepeat(browser, harness) {
  const modules = {
    'racing-view.mjs': {
      anchor: 'export async function createRacingView(',
      name: 'createRacingView',
      wrapper: `
const rendered = new Map();
export async function createRacingView(canvas, track, options) {
  const key = track.stage.id;
  if (window.__kidsV2SkipView === 'islandRacing') {
    if (!rendered.has(key)) throw new Error('Racing repeat lacks captured track obstacles');
    return {obstacles: () => structuredClone(rendered.get(key)), dispose() {}, render() {},
      observeFrame() {}, metrics: () => ({mode: 'verification-repeat'})};
  }
  const view = await originalView(canvas, track, options);
  rendered.set(key, view.obstacles());
  return view;
}
`,
    },
    'alpine-runner-view.mjs': {
      anchor: 'export async function createAlpineRunnerView(',
      name: 'createAlpineRunnerView',
      wrapper: `
export async function createAlpineRunnerView(host, options) {
  if (window.__kidsV2SkipView === 'alpineRush') {
    return {mode: 'verification-repeat', setTheme() {}, setQuality() {}, render() {}, dispose() {}, metrics: () => ({})};
  }
  return originalView(host, options);
}
`,
    },
    'naval-view.mjs': {
      anchor: 'export function createNavalView(',
      name: 'createNavalView',
      wrapper: `
export function createNavalView(ctx, model, adapters) {
  if (window.__kidsV2SkipView === 'navalDuel') {
    return {mode: 'verification-repeat', draw: () => false, resize() {}, degrade() {}, dispose() {}};
  }
  return originalView(ctx, model, adapters);
}
`,
    },
    'tennis-view.mjs': {
      anchor: 'export async function createTennisView(',
      name: 'createTennisView',
      wrapper: `
export async function createTennisView(canvas, config, options) {
  if (window.__kidsV2SkipView === 'tennis') {
    return {render() {}, observeFrame() {}, dispose() {}, metrics: () => ({mode: 'verification-repeat', quality: 0})};
  }
  return originalView(canvas, config, options);
}
`,
    },
  };
  const views = {};
  for (const [filename, spec] of Object.entries(modules)) {
    const path = `workout/island/minigames/${filename}`;
    const original = await readFile(resolve(local, path), 'utf8');
    views['/' + path] = replaceOnce(original, spec.anchor,
      spec.anchor.includes('async') ? 'async function originalView(' : 'function originalView(', spec.name) + spec.wrapper;
  }
  await writeFile(join(harness, 'repeat-views.json'), JSON.stringify(views));
  browser = replaceOnce(browser, "const independentSportViews = new Set(['soccer', 'tennis', 'streetSlam']);",
    "const independentSportViews = new Set(['soccer', 'tennis', 'streetSlam', 'islandRacing', 'alpineRush', 'navalDuel']);", 'repeated view IDs');
  browser = replaceOnce(browser, '  const files = new Map();', `  const files = new Map();
  const repeatViews = JSON.parse(await readFile(new URL('./repeat-views.json', import.meta.url), 'utf8'));`, 'repeat view bodies');
  browser = replaceOnce(browser, '      let result;\n      try {', `      if (Object.hasOwn(repeatViews, pathname)) {
        fixtures++;
        return route.fulfill({ status: 200, body: repeatViews[pathname], contentType: mime[extname(file)] }).catch(() => {});
      }
      let result;
      try {`, 'repeat view routing');
  browser = replaceOnce(browser, '({ game, stage, seed, first, renderOptions }) => {', '({ game, stage, seed, first, renderOptions, modelOnlyWait }) => {', 'repeat preparation arguments');
  browser = replaceOnce(browser, '        ui.closeModal();', `        ui.closeModal();
        window.__kidsV2SkipView = modelOnlyWait ? game : null;`, 'worker repeat view guard');
  browser = replaceOnce(browser, 'first, renderOptions: soccerRender });', 'first, renderOptions: soccerRender, modelOnlyWait });', 'repeat preparation call');
  browser = replaceOnce(browser, '          return Boolean(session.debug?.model) && { ready: true };', `          if (game === 'alpineRush') return session.ready && session.debug?.engine && { ready: true };
          if (game === 'islandRacing') return session.ready && session.debug?.model && { ready: true };
          if (game === 'navalDuel') return Boolean(session.debug?.drive) && { ready: true };
          return Boolean(session.debug?.model) && { ready: true };`, 'repeat readiness');
  return browser;
}
