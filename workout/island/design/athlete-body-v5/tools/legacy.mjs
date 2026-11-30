// SPDX-License-Identifier: CC0-1.0
// Run historical scripts from isolated copies, including their original assertions.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {cp, mkdtemp, readFile, rm, symlink, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {browserArgs, browserPath, command, design, extractV4, island, packageDir, playwright, repo, serve, v4Ref} from './local.mjs';

const output = path.join(packageDir, 'verification/original-checkers.json');
const v2 = 'athlete-body-v2', v3 = 'athlete-body-v3', v4 = 'athlete-body-v4';
const v3Ref = 'f69ec55ab6d05e2f78c49d587022016b31e40b1c';
const readSource = (revision, file) => execFileSync('git', ['show', revision + ':' + file], {cwd: repo});
const scratch = await mkdtemp(path.join(tmpdir(), 'athlete-legacy-'));
const sourceHash = file => readFile(file).then(data => createHash('sha256').update(data).digest('hex'));
const root4 = extractV4(scratch);
const scratchIsland = path.join(scratch, island.slice(1));
const designDir = path.join(scratch, design.slice(1));
const root2 = path.join(designDir, v2), root3 = path.join(designDir, v3);
const shim = path.join(scratch, 'index.js'), shimModule = path.join(scratch, 'index.mjs');
const audit = ['audit.py', 'measure.py', 'runtime-check.mjs', 'verify.mjs'];
const old2 = ['measure.py', 'review.cjs', 'validate-glb.cjs'];
const solvedOnly = process.argv.includes('--solved');
const reports = solvedOnly ? JSON.parse(await readFile(output, 'utf8')).reports : {};
let server;

async function loadJSON(root, file) {
  try { return JSON.parse(await readFile(path.join(root, 'verification', file), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

function concise(doc) {
  if (!doc) return null;
  return {
    originalV3: doc.originalV3,
    runs: doc.runs.map(run => ({body: run.body, finiteExecutionPassed: run.finiteExecutionPassed,
      adapter: run.adapter, exitCode: run.execution.exitCode, result: run.result?.result, errors: run.result?.errors})),
    originalV2Review: doc.originalV2Review,
  };
}

try {
  await Promise.all([
    cp(path.join(repo, design.slice(1), v2), root2, {recursive: true}),
    cp(path.join(repo, design.slice(1), v3), root3, {recursive: true}),
    symlink(path.join(repo, island.slice(1), 'assets'), path.join(scratchIsland, 'assets'), 'dir'),
    symlink(path.join(repo, island.slice(1), 'vendor'), path.join(scratchIsland, 'vendor'), 'dir'),
    writeFile(shim, `
      const {chromium}=require(${JSON.stringify(playwright.replace(/index\.mjs$/, 'index.js'))});
      const launch=chromium.launch.bind(chromium);
      module.exports={chromium:{launch:async options=>{
        const browser=await launch({...options,args:[...new Set([...(options.args||[]),...${JSON.stringify(browserArgs)}])]});
        const newPage=browser.newPage.bind(browser);
        browser.newPage=async (...args)=>{
          const page=await newPage(...args);
          await page.route('**/*', route=>new URL(route.request().url()).hostname==='127.0.0.1'
            ? route.continue() : route.abort('blockedbyclient'));
          return page;
        };
        return browser;
      }}};
    `),
    writeFile(shimModule, "import wrapper from './index.js'; export const chromium=wrapper.chromium;\n"),
  ]);
  const overlays = new Map([[design + v4 + '/', root4], [design + v2 + '/', root2], [design + v3 + '/', root3]]);
  server = await serve(0, overlays);
  const env = {ATHLETE_PLAYWRIGHT: shim, ATHLETE_CHROMIUM: browserPath, ATHLETE_PREVIEW_ORIGIN: server.origin,
    ISLAND_PLAYWRIGHT: shimModule, PLAYWRIGHT_MODULE: shimModule, CHROMIUM_PATH: browserPath,
    PREVIEW_ORIGIN: server.origin, PYTHONDONTWRITEBYTECODE: '1'};
  const v3Checker = 'workout/island/design/athlete-body-v3/tools/check.mjs';
  await writeFile(path.join(root3, 'tools/check.mjs'), readSource(v3Ref, v3Checker));
  const hashes = Object.fromEntries(await Promise.all([
    ...old2.map(name => [root2, name, v2]), [root3, 'check.mjs', v3], ...audit.map(name => [root4, name, v4]),
  ].map(async ([root, file, version]) => [version + '/tools/' + file, await sourceHash(path.join(root, 'tools', file))])));
  const run = (root, name, label) => command(name.endsWith('.py') ? 'python3' : process.execPath,
    [path.join(root, 'tools', name)], {cwd: scratch, env, tag: label + '/' + name});

  const motionSourceSha256 = await sourceHash(path.join(packageDir, 'runtime/contact-motion.mjs'));
  const record = () => writeFile(output, JSON.stringify({v4Ref, v3Ref, hashes, motionSourceSha256, reports}, null, 2) + '\n');
  const variants = solvedOnly ? ['v5-solved'] : ['v4', 'v5-raw', 'v5-solved'];
  for (const variant of variants) {
    if (variant !== 'v4') {
      await Promise.all(['soccer', 'goalkeeper', 'guard', 'wing', 'center', 'hair'].map(model =>
        cp(path.join(packageDir, 'runtime', model + '.glb'), path.join(root4, 'runtime', model + '.glb'))));
    }
    if (variant === 'v5-solved') {
      const runtime = design + 'athlete-body-v5/runtime/';
      const adapter = `
        import * as T from '${island}vendor/three.module.js';
        import {createAthleteV5Instance, loadAthleteV5, V5_BODIES, V5_HAIR} from '${runtime}athlete.mjs';
        import {createContactMotion} from '${runtime}contact-motion.mjs';
        export {V5_BODIES as V4_BODIES, V5_HAIR as V4_HAIR, loadAthleteV5 as loadAthleteV4};
        const controllers = new WeakMap();
        export function createAthleteV4Instance(T, source, opts) {
          const actor = createAthleteV5Instance(T, source, opts);
          actor.v4 = actor.v5;
          controllers.set(actor.root, createContactMotion(T, actor));
          return actor;
        }
        class PreviewMixer extends T.AnimationMixer {
          update(delta) {
            super.update(delta);
            const controller = controllers.get(this.getRoot());
            if (controller) {
              const action = this._actions.find(item => item.isScheduled());
              if (action) controller.pose(action.getClip(), action.time);
            }
            return this;
          }
        }
        export const PreviewTHREE = {...T, AnimationMixer: PreviewMixer};
      `;
      const preview = path.join(root4, 'preview.mjs');
      const original = await readFile(preview, 'utf8');
      const adapted = original.replace("import * as T from '../../vendor/three.module.js';",
        "import {PreviewTHREE as T} from './runtime/athlete.mjs';");
      if (adapted === original) throw Error('Unable to adapt v4 preview constructor');
      await Promise.all([writeFile(path.join(root4, 'runtime/athlete.mjs'), adapter), writeFile(preview, adapted)]);
    }
    // Historical outputs were included in the archives. Clear scratch copies
    // so a failed run can never pass by picking up those archived outputs.
    const files = ['geometry.json', 'proportions.json', 'runtime.json', 'motion.json', 'original-checkers.json'];
    await Promise.all(files.map(file => rm(path.join(root4, 'verification', file), {force: true})));
    const checks = variant === 'v5-solved' ? ['verify.mjs'] : audit;
    const executions = Object.fromEntries(await Promise.all(checks.map(async name => [name, await run(root4, name, variant)])));
    reports[variant] = {executions, originalCheckers: concise(await loadJSON(root4, 'original-checkers.json')),
      geometry: await loadJSON(root4, 'geometry.json'), proportions: await loadJSON(root4, 'proportions.json'),
      runtime: await loadJSON(root4, 'runtime.json'), motion: (await loadJSON(root4, 'motion.json'))?.result};
    await record();
  }

  if (!solvedOnly) {
    for (const file of ['invariants.json', 'browser.json', 'gltf-validation.json']) {
      await rm(path.join(root2, 'verification', file), {force: true});
    }
    reports.v2 = {
      executions: Object.fromEntries(await Promise.all(old2.map(async name => [name, await run(root2, name, 'v2-control')]))),
      invariants: await loadJSON(root2, 'invariants.json'), browser: await loadJSON(root2, 'browser.json'),
      gltfValidation: await loadJSON(root2, 'gltf-validation.json'),
    };
  }
  await record();
  const required = Object.entries(reports).flatMap(([mode, report]) =>
    Object.entries(report.executions).filter(([name]) => !(mode === 'v2' && name === 'validate-glb.cjs')));
  if (required.some(([, r]) => r.exitCode !== 0) || ['v4', 'v5-raw', 'v5-solved'].some(mode =>
    reports[mode].originalCheckers?.runs?.length !== 2 ||
    reports[mode].originalCheckers.runs.some(r => !r.finiteExecutionPassed))) process.exitCode = 1;
} finally {
  server?.close();
  if (process.env.ATHLETE_KEEP_SCRATCH === '1') console.log(scratch);
  else await rm(scratch, {recursive: true, force: true});
}
