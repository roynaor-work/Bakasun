/** CC0-1.0. Execute unchanged historical checkers and independent motion checks.
 * No external requests or input edits. Start a repository-root HTTP server.
 * PLAYWRIGHT_MODULE=/absolute/path/playwright/index.mjs node tools/verify.mjs
 * Historical assertions remain intact. A v2 retained-vertex failure is reported
 * as a failed/inapplicable legacy invariant, never silently removed or passed.
 */
import {readFile, writeFile, mkdir, mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(here, '../../../..');
const island = '/workout/island/';
const origin = process.env.PREVIEW_ORIGIN || 'http://127.0.0.1:8791';
const playwright = process.env.PLAYWRIGHT_MODULE || process.env.ISLAND_PLAYWRIGHT ||
  '/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
const chromiumPath = process.env.CHROMIUM_PATH || '/usr/bin/chromium';
const temporary = await mkdtemp(path.join(tmpdir(), 'athlete-v4-verification-'));
const out = path.join(here, 'verification');
await mkdir(out, {recursive: true});
const hash = data => createHash('sha256').update(data).digest('hex');

// This wrapper changes only page/request routing and output destinations. It
// does not alter the original checker's evaluation function or assertions.
function installWrapper(chromium, mode, temporary) {
  const fs = require('node:fs');
  const path = require('node:path');
  const launch = chromium.launch.bind(chromium);
  const redirect = name => path.join(temporary, path.basename(name));
  const originalWrite = fs.writeFileSync;
  fs.writeFileSync = (name, ...args) => originalWrite.call(fs,
    String(name).includes('/athlete-body-v2/verification/') ? redirect(name) : name, ...args);
  return {launch: async options => {
    const browser = await launch(options);
    const newPage = browser.newPage.bind(browser);
    browser.newPage = async (...args) => {
      const page = await newPage(...args);
      await page.route('**/*', async route => {
        const u = new URL(route.request().url());
        if (!['127.0.0.1', 'localhost'].includes(u.hostname)) return route.abort('blockedbyclient');
        if (mode === 'v4' && u.pathname === '/workout/island/minigames/athlete-body-v3.mjs') {
          return route.fulfill({contentType: 'text/javascript', body:
            'export {createAthleteV4Instance as createAthleteV3Instance,' +
            'loadAthleteV4 as loadAthleteV3,V4_BODIES as V3_BODIES}' +
            ' from "/workout/island/design/athlete-body-v4/runtime/athlete.mjs";'});
        }
        if (mode === 'v2' && /^\/workout\/island\/design\/athlete-body-v2\/runtime\/models\/[^/]+\.glb$/.test(u.pathname)) {
          return route.fulfill({contentType: 'model/gltf-binary', body: fs.readFileSync(
            process.env.VERIFY_HERE + '/runtime/' + path.basename(u.pathname))});
        }
        return route.continue();
      });
      if (mode === 'v4') {
        await page.addInitScript(() => Object.defineProperty(window, 'v3Preview', {get: () => window.v4Preview}));
        const goto = page.goto.bind(page);
        page.goto = (url, ...rest) => goto(url.replace('/athlete-body-v3/preview.html', '/athlete-body-v4/preview.html'), ...rest);
      }
      // Original v2 screenshots would overwrite its committed evidence. Keep
      // any produced images in a temporary directory outside the repository.
      if (mode === 'v2') {
        page.on('pageerror', error => process.stderr.write('Browser pageerror: ' + error.message + '\n'));
        page.on('console', message => {
          if (message.type() === 'error') process.stderr.write('Browser console: ' + message.text() + '\n');
        });
        const screenshot = page.screenshot.bind(page);
        page.screenshot = options => screenshot({...options, path: redirect(options.path)});
        const locator = page.locator.bind(page);
        page.locator = (...args) => {
          const result = locator(...args), shot = result.screenshot.bind(result);
          result.screenshot = options => shot({...options, path: redirect(options.path)});
          return result;
        };
      }
      return page;
    };
    return browser;
  }};
}

const cjsShim = path.join(temporary, 'playwright-wrapper.cjs');
await writeFile(cjsShim, `const {chromium}=require(${JSON.stringify(playwright.replace(/index\.mjs$/, 'index.js'))});\n` +
  `module.exports={chromium:(${installWrapper.toString()})(chromium,process.env.VERIFY_MODE,${JSON.stringify(temporary)})};\n`);
const esmShim = path.join(temporary, 'playwright-wrapper.mjs');
await writeFile(esmShim, `import wrapper from ${JSON.stringify(cjsShim)}; export const chromium=wrapper.chromium;\n`);

async function command(program, args, env = {}, timeout = 600000) {
  return new Promise(resolve => {
    const child = spawn(program, args, {cwd: repo, env: {...process.env, ...env}});
    let stdout = '', stderr = '', timedOut = false;
    child.stdout.on('data', data => stdout += data);
    child.stderr.on('data', data => stderr += data);
    const timer = setTimeout(() => {timedOut = true; child.kill('SIGTERM');}, timeout);
    child.on('close', code => {clearTimeout(timer); resolve({exitCode: code, timedOut,
      stdout: stdout.slice(-12000), stderr: stderr.slice(-8000)});});
  });
}

const v3Path = path.join(repo, 'workout/island/design/athlete-body-v3/tools/check.mjs');
const v2Path = path.join(repo, 'workout/island/design/athlete-body-v2/tools/review.cjs');
const original = {generated: new Date().toISOString(), originalV3: {path: path.relative(repo, v3Path),
  sha256: hash(await readFile(v3Path)), sourceUnchanged: true, samplesPerClip: 8,
  note: 'v3 checker measures inter-body lowest-contact displacement, not temporal sliding. '
    + 'It tests local skinned coordinates, before actor-root world transforms.'}, runs: []};
for (const mode of ['v3', 'v4']) {
  const destination = path.join(temporary, mode + '.json');
  console.log('Running unchanged original v3 checker on', mode);
  const execution = await command(process.execPath, [v3Path, destination, '8', 'soccer,guard,wing,center'], {
    ISLAND_PLAYWRIGHT: esmShim, CHROMIUM_PATH: chromiumPath, PREVIEW_ORIGIN: origin, VERIFY_MODE: mode});
  let result = null;
  try {result = JSON.parse(await readFile(destination, 'utf8'));} catch {}
  const finite = execution.exitCode === 0 && result && !result.errors?.length &&
    Object.values(result.result || {}).every(item => item.nonFinite === 0);
  if (!finite) process.exitCode = 1;
  original.runs.push({body: mode, finiteExecutionPassed: Boolean(finite), adapter: mode === 'v4' ?
    'Read-only HTTP export alias and v4 preview URL. Unchanged test logic.' : 'Network guard only.',
    execution, result});
  console.log(mode, execution.exitCode, result?.result || execution.stderr);
}
console.log('Running unchanged original v2 browser reviewer with v4 assets');
original.originalV2Review = {path: path.relative(repo, v2Path), sha256: hash(await readFile(v2Path)),
  sourceUnchanged: true, adapter: 'HTTP route substitutes v4 GLBs for v2 runtime/models; outputs redirected to temporary directory.',
  limitation: 'v2 review assumes retained original vertex indices, _glove and original sport morphs; v4 is a new mesh.',
  execution: await command(process.execPath, [v2Path], {ATHLETE_PLAYWRIGHT: cjsShim,
    ATHLETE_CHROMIUM: chromiumPath, ATHLETE_PREVIEW_ORIGIN: origin, VERIFY_MODE: 'v2', VERIFY_HERE: here}, 100000)};
await writeFile(path.join(out, 'original-checkers.json'), JSON.stringify(original, null, 2) + '\n');

// Independent world-space temporal measurements. Same unchanged clips, same
// instance height, no floor correction or IK added. Planted intervals require
// BOTH adjacent samples to be within 3 cm of y=0. The tracked material point
// is a fixed sole-centre vertex, so identity does not change each frame.
const {chromium} = await import(playwright);
const browser = await chromium.launch({executablePath: chromiumPath, headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport: {width: 844, height: 390}});
  const blocked = [], errors = [];
  await page.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (!['127.0.0.1', 'localhost'].includes(u.hostname)) {blocked.push(u.href); return route.abort();}
    return route.continue();
  });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + island + 'design/athlete-body-v4/preview.html');
  await page.waitForFunction(() => window.previewReady, null, {timeout: 120000});
  const result = await page.evaluate(async () => {
    const api = window.v4Preview, T = api.THREE;
    const {GLTFLoader} = await import('/workout/island/vendor/GLTFLoader.js');
    const {clone} = await import('/workout/island/vendor/SkeletonUtils.js');
    const old = await import('/workout/island/minigames/athlete-body-v3.mjs');
    const next = await import('/workout/island/design/athlete-body-v4/runtime/athlete.mjs');
    const loader = new GLTFLoader(), load = url => loader.loadAsync(url);
    const roles = ['soccer', 'goalkeeper', 'guard', 'wing', 'center'];
    const source3 = await old.loadAthleteV3(load, {T, bodies: ['soccer', 'guard', 'wing', 'center']});
    const source4 = api.source;
    const kit = {primary: '#1f5fbf', secondary: '#ffd35c', shorts: '#14305f',
      shortsTrim: '#ffd35c', socks: '#1f5fbf', boots: '#1b1d22'};
    const vector = new T.Vector3(), result = [];
    function fullMesh(instance) {
      let found = instance.meshes?.full?.find(m => m.isSkinnedMesh && !m.userData.v22Hair);
      if (!found) instance.root.traverse(m => {if (!found && m.isSkinnedMesh) found = m;});
      return found;
    }
    function setup(version, role) {
      const id = version === 'v3' && role === 'goalkeeper' ? 'soccer' : role;
      const height = next.V4_BODIES[role].height;
      const instance = (version === 'v3' ? old.createAthleteV3Instance : next.createAthleteV4Instance)(
        T, version === 'v3' ? source3 : source4, {bodyId: id, height, cloneRig: clone,
          appearance: {skin: '#bd8058', hairStyle: 'crop'}, kit,
          style: ['soccer', 'goalkeeper'].includes(role) ? 'soccer' : 'basketball',
          number: 23, gloves: role === 'goalkeeper'});
      const mesh = fullMesh(instance), geometry = mesh.geometry;
      const p = geometry.attributes.position, si = geometry.attributes.skinIndex, sw = geometry.attributes.skinWeight;
      const foot = [[], []];
      for (let i = 0; i < p.count; i++) {
        let best = -1, joint = 0;
        for (let k = 0; k < 4; k++) {const w = sw.array[i * 4 + k]; if (w > best) {best = w; joint = si.array[i * 4 + k];}}
        if (/Foot$/.test(mesh.skeleton.bones[joint].name)) foot[p.getX(i) > 0 ? 0 : 1].push(i);
      }
      const anchors = foot.map(ids => {
        const min = Math.min(...ids.map(i => p.getY(i)));
        const low = ids.filter(i => p.getY(i) <= min + .004);
        const center = low.reduce((a, i) => [a[0] + p.getX(i) / low.length, a[1] + p.getZ(i) / low.length], [0, 0]);
        return low.reduce((a, i) => Math.hypot(p.getX(i) - center[0], p.getZ(i) - center[1]) <
          Math.hypot(p.getX(a) - center[0], p.getZ(a) - center[1]) ? i : a, low[0]);
      });
      return {instance, mesh, foot, anchors, mixer: new T.AnimationMixer(instance.root)};
    }
    for (const role of roles) for (const version of ['v3', 'v4']) {
      const actor = setup(version, role), {instance, mesh, mixer} = actor;
      const stats = {role, version, clips: 0, frames: 0, samplesPerClip: 33, nonFiniteBones: 0,
        nonFiniteVertices: 0, belowFloorFrames: 0, worstPenetrationM: 0,
        contactIntervals: 0, temporalSlideMaxM: 0, temporalSlideSumM: 0,
        temporalSlideOver3cmIntervals: 0, maxBonePositionDeltaM: 0,
        maxBoneQuaternionAngularDeltaRad: 0, byLibrary: {}};
      const vertex = (i, target) => {mesh.getVertexPosition(i, target); return mesh.localToWorld(target);};
      for (const [id, clip] of api.clips) {
        const lib = id.split('/')[0], parts = id.split('/');
        if (lib === 'hoops-tall-v12' && parts[1] !== role) continue;
        if (['soccer', 'goalkeeper'].includes(role) ? lib.startsWith('hoops') : lib.startsWith('soccer')) continue;
        stats.clips++; stats.byLibrary[lib] = (stats.byLibrary[lib] || 0) + 1;
        mixer.stopAllAction();
        const action = mixer.clipAction(clip); action.setLoop(T.LoopOnce, 1); action.clampWhenFinished = true; action.play();
        let previousFeet = null, previousBones = null;
        for (let frame = 0; frame < 33; frame++) {
          action.time = clip.duration * frame / 32; mixer.update(0);
          instance.root.updateMatrixWorld(true); mesh.skeleton.update(); stats.frames++;
          const currentBones = mesh.skeleton.bones.map(b => ({p: b.getWorldPosition(new T.Vector3()), q: b.getWorldQuaternion(new T.Quaternion())}));
          for (let i = 0; i < currentBones.length; i++) {
            const b = currentBones[i];
            if (![...b.p.toArray(), ...b.q.toArray()].every(Number.isFinite)) stats.nonFiniteBones++;
            if (previousBones) {
              stats.maxBonePositionDeltaM = Math.max(stats.maxBonePositionDeltaM, b.p.distanceTo(previousBones[i].p));
              stats.maxBoneQuaternionAngularDeltaRad = Math.max(stats.maxBoneQuaternionAngularDeltaRad, b.q.angleTo(previousBones[i].q));
            }
          }
          const feet = actor.foot.map((ids, side) => {
            let minY = Infinity;
            for (const i of ids) {vertex(i, vector); minY = Math.min(minY, vector.y); if (!vector.toArray().every(Number.isFinite)) stats.nonFiniteVertices++;}
            const anchor = vertex(actor.anchors[side], new T.Vector3());
            return {minY, anchor};
          });
          const penetration = Math.max(0, -Math.min(...feet.map(f => f.minY)));
          if (penetration > .01) stats.belowFloorFrames++;
          if (penetration > stats.worstPenetrationM) {
            stats.worstPenetrationM = penetration;
            stats.worstPenetrationCase = {clip: id, frame, timeSeconds: action.time};
          }
          if (previousFeet) for (let side = 0; side < 2; side++) {
            const a = previousFeet[side], b = feet[side];
            if (Math.abs(a.minY) <= .03 && Math.abs(b.minY) <= .03) {
              const slide = Math.hypot(b.anchor.x - a.anchor.x, b.anchor.z - a.anchor.z);
              stats.contactIntervals++; stats.temporalSlideSumM += slide;
              if (slide > stats.temporalSlideMaxM) {
                stats.temporalSlideMaxM = slide;
                stats.worstTemporalSlideCase = {clip: id, frame, side, timeSeconds: action.time,
                  intervalSeconds: clip.duration / 32};
              }
              if (slide > .03) stats.temporalSlideOver3cmIntervals++;
            }
          }
          previousFeet = feet; previousBones = currentBones;
        }
      }
      stats.temporalSlideMeanM = stats.contactIntervals ? stats.temporalSlideSumM / stats.contactIntervals : 0;
      for (const key of Object.keys(stats)) if (typeof stats[key] === 'number' && !Number.isInteger(stats[key])) stats[key] = +stats[key].toFixed(6);
      result.push(stats); mixer.stopAllAction(); instance.dispose();
      console.log('motion', role, version, JSON.stringify(stats));
    }
    return result;
  });
  const report = {generated: new Date().toISOString(), browser: await browser.version(),
    renderer: 'ANGLE SwiftShader', rootCorrectionApplied: false, clipsModified: false,
    method: 'World-space feet, 33 samples per clip, fixed material sole vertex per foot. '
      + 'Temporal sliding is XZ displacement between adjacent samples when both lowest sole heights are within 3 cm of floor. '
      + 'Continuity deltas describe inherited motion; large fast clip steps are not automatically labelled failures.',
    limitation: 'Finite animated vertices checked exhaustively for foot-bound vertices; static audit covers all input attributes and morphs, '
      + 'all canonical bone world poses checked at each sampled time. No microphone or phone hardware test.',
    blockedExternalRequests: blocked, pageErrors: errors, result};
  await writeFile(path.join(out, 'motion.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(result));
  if (errors.length || blocked.length || result.some(r => r.nonFiniteBones || r.nonFiniteVertices)) process.exitCode = 1;
} finally {await browser.close();}
