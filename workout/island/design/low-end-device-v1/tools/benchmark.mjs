import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {availableParallelism, cpus, release} from 'node:os';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {islandChromium, serveIsland} from '../../../../../tests/helpers/island-browser.mjs';
import {prepareGameBuildings} from '../../../tests/shell-ready.mjs';
import {KIT_GAMES} from '../../../ui/ui-kit.mjs';
import {summarize} from './statistics.mjs';
import {LATE_FRAME_MS} from './auto-quality.mjs';

const tools = new URL('./', import.meta.url);
const island = new URL('../../../', import.meta.url);
const repo = fileURLToPath(new URL('../../../../../', import.meta.url));
const base = '589b632ee2de36de772a72ce31e38a1010d3abf5';
const version = 'island-v2-20261107-35';
const allGames = [...KIT_GAMES, 'catchCriminal'];
const games = (process.env.GAMES ?? allGames.join(',')).split(',');
const rates = (process.env.RATES ?? '4,6').split(',').map(Number);
const modes = (process.env.MODES ?? 'before,after').split(',');
const seconds = Number(process.env.SECONDS_PER_CASE ?? '12');
const repetitions = Number(process.env.REPETITIONS ?? '1');
const output = path.resolve(process.argv[2] ?? '/tmp/island-low-end-results');
const probe = (await readFile(new URL('probe.js', tools), 'utf8'));
const vendorFiles = ['vendor/three.module.js', 'minigames/boar-island/vendor/three.module.js'];
const executablePath = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium';
const git = (...args) => execFileSync('git', args, {cwd: repo, encoding: 'utf8'}).trim();

assert.equal((await import('../../../release.mjs')).DATA_VERSION, version);
git('merge-base', '--is-ancestor', base, 'HEAD');
const trackedChanges = git('status', '--porcelain', '--untracked-files=no', '--', '.', ':(exclude)workout/island/design/low-end-device-v1');
assert.equal(trackedChanges, '', 'Measured game sources must match the checkout');
assert.equal(git('diff', '--name-only', base, '--', 'workout/island', ':(exclude)workout/island/design/low-end-device-v1'), '');
assert.ok(games.every(game => allGames.includes(game)) && rates.every(rate => [4, 6].includes(rate)));
assert.ok(modes.every(mode => ['before','after','low'].includes(mode)));
assert.ok(Number.isFinite(seconds) && seconds > 0 && Number.isInteger(repetitions) && repetitions > 0);
assert.ok(!process.env.ISLAND_URL, 'This benchmark requires a local checkout and loopback server');

await mkdir(output, {recursive: true});
const chromium = await islandChromium();
const server = await serveIsland('/workout/island/');
const origin = new URL(server.url).origin;
const adapterPath = new URL('design/low-end-device-v1/tools/render-adapter.mjs', server.url).pathname;
const viewport = {width: 844, height: 390};
const args = [
  '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--enable-precise-memory-info', '--disable-background-networking',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1', '--no-first-run',
];

function instrumentation(source, isBoar) {
  const [head, symbols] = [source.slice(0, source.lastIndexOf('export{')), source.slice(source.lastIndexOf('export{'))];
  const adapter = `import {adaptRenderer} from '${adapterPath}';\n`;
  if (isBoar) {
    const match = /, WebGLRenderer, WebGLUtils, /;
    assert.match(source, match);
    const split = source.lastIndexOf('export {');
    assert.ok(split > 0);
    return adapter + source.slice(0, split) +
      'const BenchmarkRenderer = adaptRenderer(WebGLRenderer, globalThis.__lowEnd);\n' +
      source.slice(split).replace(match, ', BenchmarkRenderer as WebGLRenderer, WebGLUtils, ');
  }
  const name = symbols.match(/\b(\w+) as WebGLRenderer\b/)?.[1];
  assert.ok(name);
  return adapter + head + `\nconst BenchmarkRenderer = adaptRenderer(${name}, globalThis.__lowEnd);\n` +
    symbols.replace(`${name} as WebGLRenderer`, 'BenchmarkRenderer as WebGLRenderer');
}
const modules = new Map();
// The shipped basketball venue chain can stop before reaching its uncompressed athletes.
// Measure its already-constructed procedural arena in both lanes after that exact failure.
const hoopsUrl = 'minigames/hoops-view.mjs';
const hoopsView = await readFile(new URL(hoopsUrl, island), 'utf8');
const hoopsAnchor = 'if(!models)models=await replaceArenaAssets(arena,dyn,court,arenaOptions);';
assert.equal(hoopsView.split(hoopsAnchor).length, 2);
modules.set(new URL(hoopsUrl, server.url).pathname,
  "import {ballTexture as benchmarkBallTexture} from './hoops-textures.mjs';\n" +
  hoopsView.replace(hoopsAnchor, `
  if(!models)try {
    models=await replaceArenaAssets(arena,dyn,court,arenaOptions);
  } catch(error) {
    if(typeof WebAssembly !== 'undefined' || !/Draco|WASM|WebAssembly|Failed to fetch/i.test(String(error))) throw error;
    globalThis.__lowEnd.assetFallback='procedural-hoops-arena';
    const map=benchmarkBallTexture(512);
    map.anisotropy=Math.min(4,arenaOptions.anisotropy);
    const ball=new THREE.Mesh(new THREE.SphereGeometry(court.ballR,28,20),
      new THREE.MeshStandardMaterial({map,roughness:.58,metalness:0,envMapIntensity:.7}));
    ball.castShadow=quality>=1;
    models={ball,venue:'procedural',version:0,dispose(){}};
  }
`));
const canvasSites = [
  ['canvas-session.mjs', 'pixelRatio', 'cssWidth,cssHeight'],
  ['alien-session.mjs', 'dpr', 'cssWidth,cssHeight'],
  ['fire-session.mjs', 'dpr', 'width,height'],
];
for (const [file, ratio, size] of canvasSites) {
  const source = await readFile(new URL('minigames/' + file, island), 'utf8');
  const anchor = `paint.setTransform(${ratio},0,0,${ratio},0,0);`;
  assert.equal(source.split(anchor).length, 2, file);
  const patched = `import {canvasRatio} from '${adapterPath}';\n` + source.replace(anchor,
    `const displayRatio = globalThis.__lowEnd.mode === 'before' ? ${ratio} : canvasRatio(paint, globalThis.__lowEnd, ${ratio}, ${size});\n` +
    'paint.setTransform(displayRatio,0,0,displayRatio,0,0);');
  modules.set(new URL('minigames/' + file, server.url).pathname, patched);
}
for (const vendor of vendorFiles) {
  modules.set(new URL(vendor, server.url).pathname,
    instrumentation(await readFile(new URL(vendor, island), 'utf8'), vendor.includes('boar-island')));
}

async function fixture(page, game) {
  await page.waitForFunction(() => window.__island?.engine, null, {polling: 100});
  await page.locator('[data-action=avatar-start]').click();
  await page.evaluate(() => {
    const {engine, data, games} = window.__island;
    games.now = () => 1700000000000;
    engine.skipTutorial();
    data.featureFlags.events = false;
    engine.learningStatus = () => ({locked: false});
    localStorage.setItem('island.sound', 'off');
  });
  if (['soccer','tennis','fireRescue','alienDefense','navalDuel'].includes(game)) await prepareGameBuildings(page);
  if (game === 'streetSlam') {
    await page.evaluate(() => {
      const {engine} = window.__island;
      engine.state.money = 100000;
      for (let z = 0; z < engine.state.world.size; z++) {
        for (let x = 0; x < engine.state.world.size; x++) if (engine.place('basketball', x, z).ok) return;
      }
      throw Error('Could not place synthetic court');
    });
  }
}

async function startGameplay(page, game) {
  if (game === 'islandRacing') {
    await page.evaluate(() => {
      const model = window.__island.games.current.session.debug.model;
      for (let i = 0; i < 16 && model.state.phase === 'countdown'; i++) model.step(.25);
      if (model.state.phase !== 'racing') throw Error('Race countdown did not complete');
    });
  }
  if (game === 'alpineRush') {
    await page.locator('[data-action=alpine-start], .alpine-start-button').first().click();
  }
  if (game === 'boarDefense') {
    const frame = page.frameLocator('iframe.boar-game-frame');
    await frame.locator('#start').click();
    if (await frame.locator('#game[data-mode=levels]').count()) {
      await frame.locator('#game[data-mode=levels] button[data-level], #game[data-mode=levels] .level-node').first().click();
    }
    await frame.locator('#game[data-mode=battle]').waitFor();
    return page.frames().find(candidate => candidate.url().includes('/boar-island/index.html'));
  }
  if (game === 'catchCriminal') {
    const start = page.locator('[data-action=catch-start]');
    if (await start.isVisible()) await start.click();
  }
  return page;
}

async function run(game, rate, mode, iteration) {
  const browser = await chromium.launch({executablePath, headless: true, args});
  const row = {
    game, rate, mode, iteration, errors: [], missing: [], external: [], wasmBlocked: [],
    browser: browser.version(), physicalDevice: false,
  };
  let page;
  const rememberError = error => { if (!row.errors.includes(error) && row.errors.length < 30) row.errors.push(error); };
  try {
    const context = await browser.newContext({
      viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2, serviceWorkers: 'block',
      timezoneId: 'Asia/Jerusalem',
    });
    await context.addInitScript({content: `${probe}\ninstallProbe(${JSON.stringify({mode, game})});`});
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) {
        row.external.push(url.href);
        return route.abort();
      }
      if (/\bwasm\b|\.wasm(?:$|\/)|draco_wasm_wrapper/.test(url.pathname)) {
        row.wasmBlocked.push(url.pathname);
        return route.abort();
      }
      if (/-worker\.(?:m?js)$/.test(url.pathname)) {
        const response = await route.fetch();
        return route.fulfill({response, headers: {
          ...response.headers(),
          'content-security-policy': "default-src 'self'; script-src 'self'; connect-src 'self'",
        }});
      }
      const module = modules.get(url.pathname);
      if (module) return route.fulfill({body: module, contentType: 'text/javascript', headers: {'cache-control': 'no-store'}});
      return route.continue();
    });
    page = await context.newPage();
    page.setDefaultTimeout(45000);
    page.on('pageerror', error => rememberError(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && !/^Failed to load resource:/.test(message.text())) rememberError(message.text());
    });
    page.on('response', response => {
      if (response.status() >= 400) row.missing.push(new URL(response.url()).pathname);
    });
    const cdp = await context.newCDPSession(page);
    const gpu = await browser.newBrowserCDPSession();
    const info = await gpu.send('SystemInfo.getInfo');
    row.gpu = info.gpu.auxAttributes.glRenderer;
    assert.match(row.gpu, /SwiftShader/i);
    await gpu.detach();
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', {cacheDisabled: true});
    await page.goto(server.url + '?dev=1&howTo=0&adapt=1' + (mode === 'after' ? '&autoQuality=1' : ''), {waitUntil: 'domcontentloaded'});
    assert.equal(await page.evaluate(() => typeof WebAssembly), 'undefined');
    await fixture(page, game);
    await cdp.send('Emulation.setCPUThrottlingRate', {rate});
    await page.evaluate(async ({game, policyUrl, mode}) => {
      const {autoQualityEnabled, createAutoQuality} = await import(policyUrl);
      const enabled = autoQualityEnabled(new URLSearchParams(location.search));
      if (enabled !== (mode === 'after')) throw Error('Flag mismatch');
      window.__lowEnd.start(enabled ? createAutoQuality() : null);
      const {games} = window.__island;
      games.launch(game, undefined, 1);
      if (!games.current?.session) throw Error('Launch was blocked: ' + document.querySelector('.toast')?.textContent);
    }, {game, policyUrl: new URL('auto-quality.mjs', origin + adapterPath).href, mode});

    await page.waitForFunction(() => {
      const screen = document.querySelector('.game-screen');
      return screen?.dataset.starting === 'false' || Boolean(window.__island.games.current?.session.loadFailed);
    }, null, {polling: 125});
    row.shellMs = await page.evaluate(() => performance.now() - window.__lowEnd.started);
    row.loadFailed = await page.evaluate(() => window.__island.games.current?.session.loadFailed ?? null);
    assert.equal(row.loadFailed, null);
    await page.waitForFunction(() => {
      const session = window.__island.games.current?.session;
      return session && (session.ready ?? session.snapshot?.ready ?? true) && !session.loadFailed;
    }, null, {polling: 250});
    const target = await startGameplay(page, game);
    assert.ok(target, 'Missing game frame');
    const nowAtReady = await target.evaluate(() => performance.now());
    await target.waitForFunction(ms => __lowEnd.latestDraw >= ms, nowAtReady, {polling: 125});
    row.readyDrawMs = await target.evaluate(() =>
      performance.timeOrigin + __lowEnd.latestDraw - (window.top.performance.timeOrigin + window.top.__lowEnd.started));
    row.firstLoadMs = await target.evaluate(() => {
      const main = window.top.__lowEnd;
      return performance.timeOrigin + __lowEnd.firstDraw - (window.top.performance.timeOrigin + main.started);
    });
    row.gameScreen = await page.locator('.game-screen').getAttribute('data-game');
    row.stage = await page.locator('.game-screen').getAttribute('data-stage');
    row.startedState = await target.evaluate(() => {
      const snapshot = window.top.__island.games.current?.session.snapshot;
      return {phase: snapshot?.phase, mode: document.querySelector('#game')?.dataset.mode ?? snapshot?.mode};
    });
    await target.evaluate(() => __lowEnd.begin());
    await delay(seconds * 1000);
    // On extreme SwiftShader stalls keep the same scenario open long enough for tail samples.
    try {
      await target.waitForFunction(() => __lowEnd.trace.length >= 8 ||
        !window.top.document.querySelector('.game-screen'), null, {polling: 1000, timeout: 30000});
    } catch (error) {
      if (error.name !== 'TimeoutError') throw error;
    }
    const captured = await target.evaluate(() => {
      const p = __lowEnd;
      const screen = window.top.document.querySelector('.game-screen');
      const snapshot = window.top.__island.games.current?.session.snapshot;
      return {
        assetFallback: p.assetFallback ?? null,
        trace: p.trace, changes: p.changes, peakBytes: Math.max(p.peak ?? 0, window.top.__lowEnd.peak ?? 0) || null,
        renderers: [...p.details].map(([canvas, info]) => ({...info, width: canvas.width, height: canvas.height})),
        endedDuringWindow: !screen,
        state: {phase: snapshot?.phase, quality: snapshot?.quality, renderMode: snapshot?.renderMode,
          renderError: snapshot?.error, mode: document.querySelector('#game')?.dataset.mode},
      };
    });
    Object.assign(row, captured, {stats: summarize(captured.trace)});
    assert.equal(row.gameScreen, game, 'Wrong game screen at start of sampling');
    assert.ok(row.renderers.every(renderer => /SwiftShader/i.test(renderer.gpu)), 'Unexpected game GPU');
    return row;
  } catch (error) {
    const diagnostics = page && await page.evaluate(() => {
      const screen = document.querySelector('.game-screen');
      const session = window.__island?.games.current?.session;
      return {game: screen?.dataset.game, starting: screen?.dataset.starting, ready: session?.ready,
        loadFailed: session?.loadFailed, status: document.querySelector('.toast')?.textContent,
        frames: window.__lowEnd?.trace.length, gpuContexts: window.__lowEnd?.details.size};
    }).catch(() => null);
    const detail = {diagnostics, errors: row.errors, missing: row.missing, external: row.external, wasmBlocked: row.wasmBlocked};
    throw Error(error.message + '\n' + JSON.stringify(detail), {cause: error});
  } finally {
    await browser.close();
  }
}

let failures = 0;
try {
  const metadata = {
    base, version, viewport, dpr: 2, args, seconds, repetitions, autoSlowAverageMs: LATE_FRAME_MS, node: process.version,
    os: release(), cpu: cpus()[0]?.model, availableParallelism: availableParallelism(),
  };
  await writeFile(path.join(output, 'environment.json'), JSON.stringify(metadata, null, 2) + '\n');
  for (let i = 0; i < repetitions; i++) {
    for (const game of games) for (const rate of rates) {
      const orderedModes = (i + rates.indexOf(rate)) % 2 ? [...modes].reverse() : modes;
      for (const mode of orderedModes) {
        const key = `${game}-${rate}x-${mode}-${i + 1}`;
        try {
          const row = await run(game, rate, mode, i + 1);
          await writeFile(path.join(output, key + '.json'), JSON.stringify(row) + '\n');
          assert.ok(row.stats.frames > 0 && row.stats.totalMs > 0, 'No rendered frame interval');
          assert.equal(row.external.length, 0, 'External browser request');
          console.log(key, row.stats.frames, 'frames', row.stats.fps?.toFixed(1), 'FPS', row.changes, row.errors.slice(0, 4));
        } catch (error) {
          failures++;
          console.error(key, error.message);
          await writeFile(path.join(output, key + '.error.txt'), String(error.stack ?? error) + '\n');
        }
      }
    }
  }
} finally {
  await server.close();
}
if (failures) process.exitCode = 1;
