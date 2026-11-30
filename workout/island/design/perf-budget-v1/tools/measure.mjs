import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir, readFile, realpath, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {cpus, platform, release} from 'node:os';
import {dirname, join, resolve, sep} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {installProbe} from './probe.mjs';

const island = await realpath(fileURLToPath(new URL('../../../', import.meta.url)));
const directory = dirname(fileURLToPath(import.meta.url));
const base = '6806a715a5507a62b6e07193e89c91b2519187be';
const origin = 'https://island-perf.invalid';
const prefix = '/workout/island/';
const stages = {
  city: null, soccer: 'soccer', hoops: 'streetSlam', alpine: 'alpineRush', tennis: 'tennis',
  racing: 'islandRacing', naval: 'navalDuel', fire: 'fireRescue', alien: 'alienDefense', boar: 'boarDefense'
};
const supplemental = {hoopsDefault: 'streetSlam', tennisNoCrowd: 'tennis'};
const mime = {
  '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary'
};
const flags = [
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--disable-background-networking',
  '--host-resolver-rules=MAP * ~NOTFOUND', '--mute-audio', '--no-sandbox'
];
const viewport = {width: 844, height: 390};

function argumentsFor(values) {
  const settings = {scenes: Object.keys(stages), seconds: 6, repeats: 1, output: join(directory, '../verification/runtime.json')};
  for (let i = 0; i < values.length; i += 2) {
    const [option, value] = values.slice(i, i + 2);
    assert(value, 'Missing value for ' + option);
    if (option === '--scenes') settings.scenes = value.split(',');
    else if (option === '--seconds') settings.seconds = Number(value);
    else if (option === '--repeats') settings.repeats = Number(value);
    else if (option === '--out') settings.output = resolve(value);
    else throw Error('Unknown option: ' + option);
  }
  assert(settings.scenes.every(scene => Object.hasOwn(stages, scene) || Object.hasOwn(supplemental, scene)), 'Unknown scene');
  assert(new Set(settings.scenes).size === settings.scenes.length, 'Duplicate scene');
  assert(Number.isInteger(settings.seconds) && settings.seconds >= 3 && settings.seconds <= 45);
  assert(Number.isInteger(settings.repeats) && settings.repeats >= 1 && settings.repeats <= 10);
  return settings;
}

function playwright() {
  const local = createRequire(import.meta.url);
  for (const name of [
    process.env.PLAYWRIGHT_MODULE, 'playwright',
    '/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright',
    '/opt/codex/cua_node/lib/node_modules/playwright'
  ].filter(Boolean)) {
    try { return {chromium: local(name).chromium, version: local(join(name, 'package.json')).version}; }
    catch (error) {
      if (process.env.PLAYWRIGHT_MODULE === name || error.code !== 'MODULE_NOT_FOUND') throw error;
    }
  }
  throw Error('Point PLAYWRIGHT_MODULE to a local Playwright installation');
}

async function serve(context, audit, scene) {
  await context.routeWebSocket('**/*', socket => {
    audit.external.push(socket.url());
    socket.close();
  });
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin || !url.pathname.startsWith(prefix) || request.method() !== 'GET') {
      audit.external.push(url.origin + url.pathname);
      await route.abort();
      return;
    }
    const name = decodeURIComponent(url.pathname.slice(prefix.length)) || 'index.html';
    if (/(?:\.wasm|draco_wasm_wrapper\.js|meshopt_decoder\.module\.js)$/i.test(name)) {
      audit.wasm.push(name);
      await route.fulfill({status: 403, body: ''});
      return;
    }
    let body;
    audit.pending++;
    try {
      const path = await realpath(resolve(island, name));
      assert(path.startsWith(island + sep), 'Request escaped island');
      body = await readFile(path);
      if (scene === 'hoops' && name === 'minigames/hoops-view.mjs') {
        const source = body.toString('utf8');
        const anchor = 'if(!models)models=await replaceArenaAssets(arena,dyn,court,arenaOptions);';
        assert.equal(source.split(anchor).length, 2, 'Hoops arena adapter no longer matches the base');
        const adapter = '../design/perf-budget-v1/tools/hoops-procedural.mjs';
        body = Buffer.from("import {useProceduralCourt} from '" + adapter + "';\n" +
          source.replace(anchor, 'if(!models)models=useProceduralCourt(court);'));
        audit.overrides.push(name);
      }
      audit.served.add(name);
      const contentType = mime[name.slice(name.lastIndexOf('.'))] ?? 'application/octet-stream';
      const headers = {};
      if (/\.m?js$/.test(name)) headers['content-security-policy'] = "script-src 'self'; connect-src 'self' blob:";
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers().range ?? '');
      if (range) {
        const start = Number(range[1]);
        const end = Math.min(body.length - 1, range[2] ? Number(range[2]) : Infinity);
        if (start > end) await route.fulfill({status: 416, headers: {'content-range': 'bytes */' + body.length}});
        else await route.fulfill({status: 206, contentType, headers: {'accept-ranges': 'bytes',
          'content-range': 'bytes ' + start + '-' + end + '/' + body.length}, body: body.subarray(start, end + 1)});
      } else await route.fulfill({body, contentType, headers});
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'EISDIR') throw error;
      audit.missing.add(name);
      await route.fulfill({status: 404, body: ''});
    } finally {
      audit.pending--;
      audit.last = Date.now();
    }
  });
}

const quantile = (values, q) => [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * q) - 1)] ?? null;
function summarize({frames}) {
  assert(frames.length >= 2, 'No sustained drawing in the measured surface');
  const gaps = frames.slice(1).map((f, i) => f.stamp - frames[i].stamp);
  const stats = {};
  for (const metric of ['triangles', 'calls', 'offscreenTriangles', 'offscreenCalls', 'textureBytes']) {
    stats[metric] = Object.fromEntries([['p50', .5], ['p95', .95], ['max', 1]].map(([key, q]) => [key, quantile(frames.map(f => f[metric]), q)]));
  }
  const spanMs = frames.at(-1).stamp - frames[0].stamp;
  return {
    stats, frames: frames.length, spanMs, p95FrameMs: quantile(gaps, .95), relativeFps: (frames.length - 1) * 1000 / spanMs,
    modes: Object.fromEntries(['WebGL', 'Canvas2D'].map(mode => [mode, frames.filter(f => f.mode === mode).length]))
  };
}

async function describe(page) {
  return page.evaluate(() => {
    const {games, view, engine} = window.__island;
    const dialog = document.querySelector('.game-screen');
    if (!dialog) {
      const data = view.metrics();
      return {quality: data.quality, pixelRatio: data.pixelRatio, buildings: engine.state.buildings.length, avatarLoaded: data.avatarLoaded};
    }
    const snap = games.current?.session?.snapshot;
    const info = snap?.renderMetrics;
    return {
      game: dialog.dataset.game, stage: dialog.dataset.stage, phase: snap?.phase ?? snap?.campaign?.mode,
      renderMode: snap?.renderMode ?? snap?.mode, paused: snap?.paused,
      lite: dialog.dataset.lite, loaded: snap?.loaded, characterLoaded: info?.characterLoaded,
      assetStatus: info?.assetStatus, tennisCrowd: info?.stadium12?.crowd,
      tennisCrowdLate: info?.stadium12?.crowdLate, hoopsAthlete: info?.v241?.bodyV2,
      quality: info?.quality ?? snap?.quality, pixelRatio: info?.pixelRatio,
      engineTriangles: info?.triangles ?? info?.rendererTriangles, engineCalls: info?.drawCalls ?? info?.calls ?? info?.rendererDrawCalls,
      error: snap?.error
    };
  });
}

async function measure(browser, scene, iteration, seconds) {
  const context = await browser.newContext({viewport, deviceScaleFactor: 1, hasTouch: true, isMobile: true,
    locale: 'he-IL', timezoneId: 'Asia/Jerusalem', serviceWorkers: 'block'});
  const audit = {external: [], wasm: [], missing: new Set(), served: new Set(), overrides: [], pending: 0, last: 0};
  const errors = new Set();
  const warnings = new Set();
  const row = {scene, iteration, seed: 4242, errors: [], warnings: []};
  try {
    await serve(context, audit, scene);
    await context.addInitScript(() => {
      localStorage.setItem('island.sound', 'off');
      localStorage.setItem('boar-island-quality', 'normal');
      Object.defineProperty(globalThis, 'WebAssembly', {value: undefined, configurable: false});
    });
    await context.addInitScript(installProbe, {city: scene === 'city', seed: row.seed});
    const page = await context.newPage();
    page.setDefaultTimeout(70000);
    page.on('pageerror', error => errors.add(error.message));
    page.on('console', message => {
      if (message.type() === 'warning' || message.type() === 'error') warnings.add(message.text().slice(0, 350));
    });
    const query = new URLSearchParams({dev: '1', quality: 'low', adapt: '1', alpineRunnerSeed: String(row.seed)});
    if (scene === 'hoops') query.set('hoopsTall', '1');
    if (scene === 'tennisNoCrowd') query.set('tennisCrowd3d', '0');
    row.query = query.toString();
    await page.goto(origin + prefix + '?' + query, {waitUntil: 'domcontentloaded', timeout: 70000});
    await page.waitForFunction(() => window.__island && document.documentElement.dataset.ready === 'true');
    const env = await page.evaluate(() => ({
      width: innerWidth, height: innerHeight, dpr: devicePixelRatio, tier: window.__islandQuality,
      wasm: typeof WebAssembly, memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency
    }));
    row.environment = env;
    assert.deepEqual([env.width, env.height, env.dpr], [844, 390, 1]);
    assert.equal(env.tier.tier, 'low');
    assert.equal(env.wasm, 'undefined');
    const cityReadyMs = await page.evaluate(() => performance.now());
    await page.evaluate(() => {
      const {engine, ui} = window.__island;
      engine.setAvatar({created: true});
      ui.closeModal();
      engine.skipTutorial();
    });
    const game = stages[scene] ?? supplemental[scene];
    let surface = page;
    let originMs = await page.evaluate(() => performance.timeOrigin);
    let readyMs;
    if (game) {
      originMs = await page.evaluate(async ({game, origin, prefix}) => {
        const {loadState} = await import(origin + prefix + 'ui/load-rescue.mjs');
        window.__perfLoadState = loadState;
        window.__perfBudget.retarget('.game-screen[data-game="' + game + '"]');
        const begin = performance.timeOrigin + performance.now();
        window.__island.games.launch(game, undefined, 1);
        return begin;
      }, {game, origin, prefix});
      const ready = await page.waitForFunction(game => {
        const session = window.__island.games.current?.session;
        const boar = game === 'boarDefense' ? session?.snapshot : null;
        const state = boar ? (boar.error ? 'failed' : boar.ready ? 'ready' : 'loading') : window.__perfLoadState(session);
        // This legacy session continuously paints even after falling back to Canvas.
        const canvasReady = game === 'alienDefense' && session && window.__perfBudget.status().firstDraw !== null;
        return (state !== 'loading' || canvasReady) &&
          {state: state === 'loading' ? 'ready' : state, stamp: performance.timeOrigin + performance.now()};
      }, game, {polling: 50});
      const status = await ready.jsonValue();
      row.load = {readyMs: status.state === 'ready' ? status.stamp - originMs : null};
      if (status.state === 'failed') row.load.failureMs = status.stamp - originMs;
      assert.equal(status.state, 'ready', JSON.stringify(await describe(page)));
      readyMs = row.load.readyMs;
      if (scene === 'boar') surface = page.frames().find(frame => frame.url().includes('/boar-island/index.html'));
      if (scene === 'alpine') await page.locator('[data-action=alpine-start]').click();
      if (scene === 'boar') {
        assert(surface, 'No boar campaign frame');
        await surface.locator('#start').click();
        const stage = surface.locator('#boar-levels-panel [data-level="1"]');
        if (await stage.isVisible()) await stage.click();
        await surface.waitForFunction(() => window.__boarIsland.snapshot.mode === 'battle');
      }
    } else {
      readyMs = cityReadyMs;
    }
    const painted = await surface.waitForFunction(() => {
      const {firstDraw, frame} = window.__perfBudget.status();
      return frame && firstDraw !== null && performance.timeOrigin + firstDraw;
    });
    row.load = {readyMs, firstDrawMs: (await painted.jsonValue()) - originMs};
    await page.waitForFunction(() => document.querySelector('.game-screen')?.dataset.starting !== 'true');
    if (scene === 'racing') {
      const intro = page.locator('[data-action=racing-intro-go]');
      if (await intro.isVisible()) await intro.dispatchEvent('pointerdown');
    }
    if (scene !== 'alpine') await delay(2500);
    if (scene !== 'alpine') {
      for (let i = 0; i < 40 && (audit.pending || Date.now() - audit.last < 900); i++) await delay(250);
    }
    if (scene === 'city') await page.waitForFunction(() => window.__island.view.quality === 'low');
    row.before = await describe(page);
    const startup = await surface.evaluate(() => {
      const startup = window.__perfBudget.result();
      window.__perfBudget.reset();
      return startup;
    });
    row.startup = startup.frames.filter(frame => frame.mode === 'WebGL');
    await surface.waitForFunction(({seconds, scene}) => {
      const {frameCount, spanMs} = window.__perfBudget.status();
      const runnerFinished = scene === 'alpine' && !window.__island.games.current;
      return frameCount >= 5 && (spanMs >= seconds * 1000 || runnerFinished);
    }, {seconds, scene}, {polling: 250, timeout: 60000});
    const result = await surface.evaluate(() => window.__perfBudget.result());
    row.after = await describe(page);
    const resources = [];
    for (const frame of new Set([page.mainFrame(), surface === page ? page.mainFrame() : surface])) {
      resources.push(...await frame.evaluate(since => performance.getEntriesByType('resource')
        .filter(e => performance.timeOrigin + e.startTime >= since && e.name.startsWith(location.origin))
        .map(e => ({path: new URL(e.name).pathname, doneMs: performance.timeOrigin + e.responseEnd - since, bytes: e.decodedBodySize})), originMs));
    }
    row.load.lastResourceMs = Math.max(0, ...resources.map(resource => resource.doneMs));
    row.load.localResources = resources.length;
    row.load.localResponseBytes = resources.reduce((total, resource) => total + resource.bytes, 0);
    row.summary = summarize(result);
    const gl = result.frames.filter(frame => frame.mode === 'WebGL');
    row.webglSummary = gl.length > 1 ? summarize({frames: gl}) : null;
    row.contexts = result.contexts.length ? result.contexts : startup.contexts;
    row.unknownFormats = result.unknownFormats;
    row.frames = result.frames;
  } catch (error) {
    row.failure = error.message;
  } finally {
    row.errors = [...errors];
    row.warnings = [...warnings];
    row.external = audit.external;
    row.overrides = audit.overrides;
    row.deniedWasm = [...new Set(audit.wasm)];
    row.missing = [...audit.missing];
    row.served = [...audit.served].sort();
    await context.close();
  }
  return row;
}

const settings = argumentsFor(process.argv.slice(2));
const {chromium, version} = playwright();
const git = (...args) => execFileSync('git', ['-C', island, ...args], {encoding: 'utf8'}).trim();
const head = git('rev-parse', 'HEAD');
git('merge-base', '--is-ancestor', base, head);
const changed = git('diff', '--name-only', base, '--', '.', ':(exclude)design/perf-budget-v1');
assert.equal(changed, '', 'Island files differ from the benchmark base: ' + changed);
const browserPath = process.env.CHROMIUM_PATH || '/usr/bin/chromium';
const browser = await chromium.launch({executablePath: browserPath, headless: true, args: flags});
const output = {
  base, checkout: head, release: JSON.parse(await readFile(join(island, 'release.json'))).version,
  started: new Date().toISOString(), viewport, seconds: settings.seconds, repeats: settings.repeats, flags,
  host: {cpu: cpus()[0]?.model, logicalCpus: cpus().length, platform: platform(), kernel: release(), node: process.version,
    browser: browser.version(), playwright: version,
    cpuQuota: (await readFile('/sys/fs/cgroup/cpu.max', 'utf8').catch(() => '')).trim() || null},
  runs: []
};
try {
  await mkdir(dirname(settings.output), {recursive: true});
  for (let i = 1; i <= settings.repeats; i++) for (const scene of settings.scenes) {
    const row = await measure(browser, scene, i, settings.seconds);
    output.runs.push(row);
    await writeFile(settings.output, JSON.stringify(output, null, 2) + '\n');
    console.log(JSON.stringify({scene, iteration: i, ...row.load, before: row.before, after: row.after, ...row.summary,
      missing: row.missing, errors: row.errors, external: row.external, failure: row.failure}));
  }
  output.finished = new Date().toISOString();
  await writeFile(settings.output, JSON.stringify(output, null, 2) + '\n');
  if (output.runs.some(row => {
    const expectedFailure = row.scene === 'hoopsDefault' && /Basketball Draco requires WebAssembly/.test(row.failure ?? '');
    return (row.failure && !expectedFailure) || row.external.length || row.missing.length || row.unknownFormats?.length;
  })) process.exitCode = 1;
} finally {
  await browser.close();
}
