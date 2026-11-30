import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const require = createRequire(import.meta.url);
const runFile = promisify(execFile);
const origin = 'http://island-engine-bots.invalid';
const islandPath = '/workout/island/';
const navalHelper = '/tests/helpers/naval-kid-bot.mjs';
const dracoBridge = fileURLToPath(new URL('./decode-draco.py', import.meta.url));
const timeout = 90_000;
const viewport = { width: 844, height: 390 };
// These release flags lower presentation cost without changing the soccer model.
const soccerRender = {
  quality: 'low', soccerTier: '2', soccerCrowd3d: '0', soccerPitchAssets: '0', soccerFxV1: '0',
};
const independentSportViews = new Set(['soccer', 'tennis', 'streetSlam']);
const flags = [
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--disable-background-networking', '--disable-dev-shm-usage', '--no-proxy-server',
  '--host-resolver-rules=MAP * ~NOTFOUND', '--js-flags=--no-expose-wasm',
];
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg',
};

function glbJson(bytes) {
  if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'glTF') return null;
  return JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
}

async function localFile(file) {
  const body = await readFile(file);
  if (extname(file) !== '.glb') return { body };
  const gltf = glbJson(body);
  if (!gltf?.extensionsUsed?.includes('KHR_draco_mesh_compression')) return { body };
  // The shipped GLB uses Draco. Decode locally to an in-memory GLB response,
  // so the original production loader and renderer run with browser WASM disabled.
  const { stdout } = await runFile(process.env.PYTHON || 'python3', [dracoBridge, file], {
    encoding: 'buffer', maxBuffer: 64 * 1024 * 1024, timeout: 30_000,
  });
  const decoded = glbJson(stdout);
  if (!decoded || decoded.extensionsUsed?.includes('KHR_draco_mesh_compression')) {
    throw new Error('פענוח Draco מקומי לא החזיר GLB פתוח');
  }
  return { body: stdout, decoded: true };
}

function installTrialClock() {
  Object.defineProperty(globalThis, 'WebAssembly', { value: undefined, configurable: false, writable: false });
  const now = performance.now.bind(performance);
  const nativeRequest = window.requestAnimationFrame.bind(window);
  const nativeCancel = window.cancelAnimationFrame.bind(window);
  const callbacks = new Map();
  const frameMs = 1000 / 60;
  let frozen = false;
  let simulated = 0;
  let offset = 0;
  let nextHandle = 0;
  let randomState = 1;

  window.__engineBotsSeed = seed => {
    randomState = seed >>> 0;
    window.__engineBotsTrialSeed = randomState;
  };
  window.__engineBotsSeed(window.top.__engineBotsTrialSeed ?? 1);
  Math.random = () => {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  };
  performance.now = () => frozen ? simulated : now() + offset;

  function schedule(handle, entry) {
    entry.native = nativeRequest(at => {
      callbacks.delete(handle);
      entry.callback(at + offset);
    });
  }

  window.requestAnimationFrame = callback => {
    const handle = ++nextHandle;
    const entry = { callback, native: null };
    callbacks.set(handle, entry);
    if (!frozen) schedule(handle, entry);
    return handle;
  };
  window.cancelAnimationFrame = handle => {
    const entry = callbacks.get(handle);
    if (entry?.native != null) nativeCancel(entry.native);
    callbacks.delete(handle);
  };

  function descendants(method, delta) {
    for (const frame of document.querySelectorAll('iframe')) {
      frame.contentWindow?.__engineBotsFrames?.[method](delta);
    }
  }

  window.__engineBotsFrames = {
    get frozen() { return frozen; },
    freeze() {
      if (frozen) return;
      simulated = performance.now();
      frozen = true;
      for (const entry of callbacks.values()) {
        if (entry.native != null) nativeCancel(entry.native);
        entry.native = null;
      }
      descendants('freeze');
    },
    resume() {
      if (!frozen) return;
      offset = simulated - now();
      frozen = false;
      for (const [handle, entry] of callbacks) schedule(handle, entry);
      descendants('resume');
    },
    step(milliseconds = frameMs) {
      if (!frozen || !Number.isFinite(milliseconds) || milliseconds < 0) {
        throw new Error('שעון הבדיקה דורש זמן לא שלילי ומצב עצור');
      }
      const frames = Math.max(1, Math.ceil(milliseconds / frameMs - 1e-9));
      const delta = milliseconds / frames;
      for (let index = 0; index < frames; index++) {
        simulated += delta;
        for (const handle of [...callbacks.keys()]) {
          const entry = callbacks.get(handle);
          if (!entry) continue;
          callbacks.delete(handle);
          entry.callback(simulated);
        }
        descendants('step', delta);
      }
      return simulated;
    },
  };

  // Preserve the landscape test viewport and use fresh local game settings.
  HTMLElement.prototype.requestFullscreen = undefined;
  try { localStorage.setItem('island.sound', 'off'); } catch {}
  window.__engineBotsTouchedActions = new Set();
  window.addEventListener('pointerdown', event => {
    const action = event.target.closest?.('[data-action]')?.dataset.action;
    if (action && event.isTrusted && event.pointerType === 'touch') window.__engineBotsTouchedActions.add(action);
  }, true);
  if (window === window.top || window.top.__engineBotsFrames?.frozen) window.__engineBotsFrames.freeze();
}

export async function openBrowser({ root, release, repeatReady = false }) {
  const islandRoot = resolve(root, 'workout/island');
  const releaseVersion = release ?? JSON.parse(await readFile(resolve(islandRoot, 'release.json'), 'utf8')).version;
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: flags,
  });
  const files = new Map();
  const version = browser.version();
  let graphicsInfo;

  async function browserRenderer() {
    if (!graphicsInfo) graphicsInfo = (async () => {
      const session = await browser.newBrowserCDPSession();
      try {
        const { gpu } = await session.send('SystemInfo.getInfo');
        return gpu.auxAttributes?.glRenderer || gpu.devices[0]?.deviceString || null;
      } finally {
        await session.detach();
      }
    })().catch(() => null);
    return graphicsInfo;
  }

  async function newWorker() {
    const context = await browser.newContext({
      viewport, screen: viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 1,
      serviceWorkers: 'block', locale: 'he-IL',
    });
    const external = new Set();
    const blockedWasm = new Set();
    const converted = new Set();
    const missing = new Set();
    const assetErrors = new Set();
    const errors = new Set();
    let fixtures = 0;
    let draws = 0;
    await context.addInitScript(installTrialClock);
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) {
        external.add(url.href);
        return route.abort('blockedbyclient');
      }
      const pathname = decodeURIComponent(url.pathname);
      if (/\.wasm$|(?:^|\/)(?:draco_wasm_wrapper|meshopt_decoder\.module)\.js$/i.test(pathname)) {
        blockedWasm.add(pathname);
        return route.abort('blockedbyclient');
      }
      const file = pathname === navalHelper ? resolve(root, 'tests/helpers/naval-kid-bot.mjs') :
        pathname.startsWith(islandPath) ? resolve(islandRoot, pathname.slice(islandPath.length) || 'index.html') : null;
      if (!file || (pathname !== navalHelper && !file.startsWith(islandRoot + sep))) {
        missing.add(pathname);
        return route.fulfill({ status: 404, body: '' });
      }
      let result;
      try {
        if (!files.has(file)) files.set(file, localFile(file));
        result = await files.get(file);
      } catch (error) {
        missing.add(pathname);
        if (!['ENOENT', 'EISDIR'].includes(error.code)) {
          const message = String(error.stderr ?? error.message).trim().split('\n').at(-1);
          assetErrors.add(`${pathname}: ${message || error.message}`);
        }
        return route.fulfill({ status: 404, body: '' }).catch(() => {});
      }
      if (result.decoded) converted.add(pathname);
      fixtures++;
      return route.fulfill({ status: 200, body: result.body, contentType: mime[extname(file)] || 'application/octet-stream' }).catch(() => {});
    });
    if (context.routeWebSocket) {
      await context.routeWebSocket('**/*', socket => {
        external.add(socket.url());
        socket.close();
      });
    }
    const page = await context.newPage();
    page.setDefaultTimeout(timeout);
    page.on('pageerror', error => errors.add(error.message));
    const cdp = await context.newCDPSession(page);
    const touch = (type, points = []) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: points.map((point, index) => ({ radiusX: 4, radiusY: 4, force: 1, id: index + 1, ...point })),
    });
    await page.exposeBinding('__engineBotsTrustedTouch', (_, { type, points }) => touch(type, points));
    const startedGames = new Set();
    const renderedStages = new Set();
    let booted = false;

    function audit() {
      return {
        localFixtureResponses: fixtures, renderedTrials: draws, externalRequests: [...external].sort(),
        blockedWasm: [...blockedWasm].sort(), decodedDraco: [...converted].sort(),
        missingLocalFiles: [...missing].sort(), assetErrors: [...assetErrors].sort(), pageErrors: [...errors].sort(),
      };
    }

    async function boot() {
      await page.goto(origin + islandPath + '?dev=1', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__island?.games), null, { polling: 75, timeout });
      await page.locator('[data-action=avatar-start]').tap({ force: true });
      await page.evaluate(async release => {
        const { engine, view } = window.__island;
        const { GameShell } = await import(`./ui/game-shell.mjs?v=${release}`);
        const countdown = GameShell.prototype.countdown;
        GameShell.prototype.countdown = function (entry) {
          return countdown.call(this, { ready: entry.ready, countdownStepMs: 0 });
        };
        engine.skipTutorial();
        view.paused = true;
        window.__engineBotsInitialState = structuredClone(engine.state);
        window.__engineBotsInitialStorage = Object.entries(localStorage);
        window.__engineBotsFrames.freeze();
      }, releaseVersion);
      booted = true;
    }

    async function prepare({ game, stage, seed }) {
      if (!booted) await boot();
      const first = !startedGames.has(game);
      const stageKey = `${game}/${stage}`;
      const modelOnlyWait = repeatReady && independentSportViews.has(game) && renderedStages.has(stageKey);
      await page.evaluate(({ game, stage, seed, first, renderOptions }) => {
        const { games, ui, engine } = window.__island;
        ui.closeModal();
        const url = new URL(location.href);
        for (const [key, value] of Object.entries(renderOptions)) {
          if (game === 'soccer') url.searchParams.set(key, value);
          else url.searchParams.delete(key);
        }
        if (url.href !== location.href) history.replaceState(history.state, '', url);
        for (const key of Object.keys(engine.state)) delete engine.state[key];
        Object.assign(engine.state, structuredClone(window.__engineBotsInitialState));
        localStorage.clear();
        for (const [key, value] of window.__engineBotsInitialStorage) localStorage.setItem(key, value);
        window.__engineBotsSeed(seed);
        games.now = () => seed;
        games.lastNavalFleet = undefined;
        if (first) {
          window.__engineBotsTouchedActions.clear();
          games.intro(game, undefined, stage);
        }
        else games.launch(game, undefined, stage);
      }, { game, stage, seed, first, renderOptions: soccerRender });
      if (first) await page.locator('[data-action=game-understood]').tap({ force: true });
      const launched = await page.evaluate(() => ({
        session: Boolean(window.__island.games.current?.session),
        message: document.querySelector('#toast')?.textContent || '',
      }));
      if (!launched.session) throw new Error(`מעטפת המשחק דחתה את ${game}/${stage}: ${launched.message}`);
      const load = await page.waitForFunction(({ game, modelOnlyWait }) => {
        const session = window.__island.games.current?.session;
        if (!session) return false;
        const snapshot = session.snapshot;
        if (session.loadFailed || snapshot?.error) return { error: String(session.loadFailed || snapshot.error) };
        if (modelOnlyWait) {
          // This stage has rendered in the same worker. Wait for the real
          // session's controller and tactic data before stepping its engine.
          if (game === 'soccer') return snapshot.contractsStatus === 'ready' && { ready: true };
          if (game === 'streetSlam') return session.debug?.engine?.tacticsMetrics.loaded && { ready: true };
          return Boolean(session.debug?.model) && { ready: true };
        }
        if (session.ready === false || !session.debug && snapshot?.ready !== true) return false;
        if (session.debug?.view?.ready === false) return false;
        return { ready: true };
      }, { game, modelOnlyWait }, { polling: 50, timeout });
      const result = await load.jsonValue();
      await load.dispose();
      if (result.error) throw new Error(`${game}/${stage}: ${result.error}`);
      await page.waitForFunction(() => !document.querySelector('.game-screen[data-starting=true]'), null, { polling: 50, timeout });
      if (game === 'alpineRush') {
        if (first) await page.locator('[data-action=alpine-start]').tap({ force: true });
        else await page.evaluate(() => window.__island.games.current.session.start());
      }
      const evidence = await page.evaluate(({ game, stage, seed, first, modelOnlyWait }) => {
        const session = window.__island.games.current?.session;
        const shell = document.querySelector('.game-screen');
        if (!session || shell?.dataset.game !== game) throw new Error(`הפעלת המשחק נכשלה: ${game}`);
        const canvas = shell.querySelector('iframe')?.contentDocument?.querySelector('canvas') || shell.querySelector('.minigame-canvas');
        window.__engineBotsFrames.freeze();
        if (!modelOnlyWait) window.__engineBotsFrames.step();
        const snapshot = session.snapshot;
        const render = snapshot.renderMetrics;
        const gl = modelOnlyWait ? null : canvas?.getContext('webgl2');
        const gpuExtension = gl?.getExtension('WEBGL_debug_renderer_info');
        const frame = shell.querySelector('iframe')?.contentWindow;
        return {
          game, stage, seed, shellStage: Number(shell.dataset.stage), mode: snapshot.mode || snapshot.renderMode || render?.mode || null,
          phase: snapshot.phase || snapshot.status || null, debug: Boolean(session.debug || frame?.__boar),
          viewport: { width: innerWidth, height: innerHeight, touchPoints: navigator.maxTouchPoints },
          canvas: canvas ? { width: canvas.width, height: canvas.height, visible: canvas.getBoundingClientRect().width > 0 } : null,
          renderer: gpuExtension ? gl.getParameter(gpuExtension.UNMASKED_RENDERER_WEBGL) : null,
          render: render ? { calls: render.calls ?? render.drawCalls ?? null, frames: render.frames ?? null, mode: render.mode ?? null,
            quality: render.quality ?? null, assetStatus: render.assetStatus ?? null } : null,
          wasmDisabled: typeof WebAssembly === 'undefined' && (!frame || typeof frame.WebAssembly === 'undefined'),
          trustedTouchStart: first && window.__engineBotsTouchedActions.has('game-understood'),
          shellCountdownStepMs: 0,
          renderCheck: modelOnlyWait ? 'engine-ready' : 'rendered',
        };
      }, { game, stage, seed, first, modelOnlyWait });
      if (!evidence.wasmDisabled) throw new Error('WebAssembly לא כובה בדפדפן הבדיקה');
      if (!evidence.debug) throw new Error(`נקודת הבדיקה חסרה במשחק ${game}`);
      evidence.browserRenderer = evidence.renderer || await browserRenderer();
      if (evidence.shellStage !== stage) throw new Error(`Requested ${game}/${stage}, mounted stage ${evidence.shellStage}`);
      if (evidence.viewport.width !== viewport.width || evidence.viewport.height !== viewport.height ||
        evidence.viewport.touchPoints < 1 || !/SwiftShader/.test(evidence.browserRenderer ?? '')) {
        throw new Error('The browser must report the 844×390 touch viewport and SwiftShader');
      }
      startedGames.add(game);
      if (!modelOnlyWait) {
        draws++;
        renderedStages.add(stageKey);
      }
      return evidence;
    }

    return { prepare, evaluate: (fn, arg) => page.evaluate(fn, arg), touch, audit, close: () => context.close() };
  }

  return { newWorker, close: () => browser.close(), version };
}
