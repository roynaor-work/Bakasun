import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, basename} from 'node:path';
import {islandChromium, serveIsland} from '../../../../../tests/helpers/island-browser.mjs';
import {hooks, instrument} from './hooks.mjs';
import {captureSports, sportSource, sports} from './sports-run.mjs';

const args = process.argv.slice(2);
const smoke = args.includes('--smoke');
const timing = !smoke && !args.includes('--visual');
const polarity = args.find(arg => arg.startsWith('--polarity='))?.split('=')[1];
assert(!polarity || ['light', 'dark'].includes(polarity), 'Expected light or dark polarity');
const output = process.env.OUT || '/tmp/bakasun-character-readability';
const games = ['tennis', 'islandRacing', 'alpineRush', 'navalDuel', 'fireRescue', 'catchCriminal', 'boarDefense', 'alienDefense'];
const callerSelection = args.filter(a => !a.startsWith('--'));
const set = callerSelection.length ? callerSelection : [...games, ...sports];
const building = {tennis: 'tennis', navalDuel: 'harbor', fireRescue: 'fireStation', alienDefense: 'airbase'};
const viewport = {width: 844, height: 390};
const reference = JSON.parse(await readFile(new URL('../verification/reference.json', import.meta.url), 'utf8'));
const boarFrames = reference['render-quality-games-v1'].scenes.boarDefense;
const seed = 4242;
assert(!process.env.ISLAND_URL, 'Use the local fixture server only');
assert(set.every(id => games.includes(id) || sports.includes(id)));
await mkdir(output, {recursive: true});
const instruments = new Map();
for (const [name, replacements] of Object.entries(hooks)) {
  const relative = name === 'game.js' ? 'boar-island/game.js' : name;
  const source = await readFile(new URL('../../../minigames/' + relative, import.meta.url), 'utf8');
  instruments.set(name, instrument(source, replacements, relative));
}
const server = await serveIsland('/workout/island/');
const origin = new URL(server.url).origin;
const chromium = await islandChromium();
let browser;
try {
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: [
    '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--js-flags=--no-expose-wasm',
  ]});
  for (const id of set) {
    const context = await browser.newContext({viewport, hasTouch: true, deviceScaleFactor: 1, serviceWorkers: 'block'});
    const report = {id, seed, browser: browser.version(), viewport, blocked: [], errors: [], scenes: []};
    try {
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin || /\.wasm$/i.test(url.pathname)) {
          report.blocked.push(url.pathname);
          await route.abort();
          return;
        }
        const name = basename(url.pathname);
        if (sports.includes(id) && name === 'hoops-view.mjs') {
          await route.fulfill({contentType: 'text/javascript', body: await sportSource()});
          return;
        }
        if (!Object.hasOwn(hooks, name) || name === 'game.js' && !url.pathname.includes('/boar-island/')) {
          await route.continue();
          return;
        }
        await route.fulfill({contentType: 'text/javascript', body: instruments.get(name)});
      });
      await context.addInitScript(initialSeed => {
        let state = initialSeed;
        globalThis.__rqFreezeRandom = fn => {
          const saved = state;
          try { return fn(); } finally { state = saved; }
        };
        globalThis.__rqTime = performance.now.bind(performance);
        Object.defineProperty(globalThis, "WebAssembly", {value: undefined, configurable: false});
        Math.random = () => {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
          return state / 4294967296;
        };
        globalThis.__rqTap = (renderer, scene, camera, focus, layer) => {
          globalThis.__rqCount = (globalThis.__rqCount || 0) + 1;
          const background = globalThis.__rqLast?.layer || (layer ? document.createElement('canvas') : null);
          if (background && layer && globalThis.__rqCopyLayer) {
            if (background.width !== layer.width || background.height !== layer.height) {
              background.width = layer.width;
              background.height = layer.height;
            }
            const ctx = background.getContext('2d');
            ctx.clearRect(0, 0, background.width, background.height);
            ctx.drawImage(layer, 0, 0);
          }
          globalThis.__rqLast = {renderer, scene, camera, focus, layer: background};
          if (globalThis.__rqCount <= 2) renderer.render(scene, camera);
        };
        document.addEventListener('securitypolicyviolation', e => {
          (globalThis.__rqCsp ||= []).push([e.violatedDirective, e.blockedURI]);
        });
      }, seed);
      const page = await context.newPage();
      page.setDefaultTimeout(60000);
      page.on('pageerror', e => report.errors.push(e.message));
      page.on('response', r => { if (r.status() >= 400) (report.httpErrors ||= []).push([r.status(), new URL(r.url()).pathname]); });
      console.log(id, 'loading');
      if (sports.includes(id)) {
        await captureSports({id, page, server, report, output, smoke, timing, polarity});
        report.csp = await page.evaluate(() => window.__rqCsp || []);
        continue;
      }
      const query = id === 'boarDefense' ? 'minigames/boar-island/index.html?island=1&qa=1' : '?dev=1&quality=high&cityMissions=0&learningV2=0&progressBoard=0&howTo=0';
      await page.goto(server.url + query, {waitUntil: 'domcontentloaded'});
      assert.equal(await page.evaluate(() => typeof WebAssembly), 'undefined');
      if (id === 'boarDefense') {
        await page.waitForFunction(() => Boolean(window.__boar));
        await page.evaluate(() => window.__rqBoarStep(2));
        await page.locator('#start').evaluate(el => el.click());
        await page.locator('[data-level="1"]').evaluate(el => el.click());
        await page.evaluate(() => window.__rqBoarStep(1));
      } else {
        await page.waitForFunction(() => window.__island?.games);
        await page.evaluate(typeId => {
          const {engine, games} = window.__island;
          engine.setAvatar({name: 'בדיקה', created: true});
          engine.skipTutorial();
          engine.tick = () => ({ok: true});
          engine.state.money = 100000;
          engine.state.learning.required = false;
          games.requireDaily = () => false;
          if (typeId && !engine.state.buildings.some(b => b.typeId === typeId)) {
            engine.state.buildings.push({id: 'rq-fixture', typeId, x: 0, y: 0, level: 1});
          }
        }, building[id]);
        await page.evaluate(game => { void window.__island.games.start(game, undefined, 1); }, id);
        await page.locator('[data-action=game-understood]').evaluateAll(els => els.forEach(el => el.click()));
      }
      await page.waitForFunction(() => {
        document.querySelector('[data-action=game-understood]')?.click();
        document.querySelector('.catch-help:not([hidden]) :is(.catch-help-ok, .catch-kid-skip)')?.click();
        const snapshot = window.__island?.games.current?.session?.snapshot;
        const ready = document.querySelector('.game-screen')?.dataset.starting !== 'true' && snapshot?.paused !== true;
        return ready && window.__rqLast?.focus?.visible;
      });
      console.log(id, 'render hook', await page.evaluate(() => ({
        frame: window.__rqCount, phase: window.__island?.games.current?.session?.snapshot?.phase,
        mode: window.__island?.games.current?.session?.snapshot?.mode,
      })));
      await page.evaluate(async path => { window.__rqProbe = (await import(path)).capture; },
        '/workout/island/design/character-readability-v1/tools/probe.mjs');
      await page.clock.install();
      await page.clock.pauseAt(await page.evaluate(() => Date.now() + 200));
      await page.evaluate(game => {
        if (game === 'islandRacing') document.querySelector('.racing-intro')?.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true}));
        const session = window.__island?.games.current?.session;
        if (game === 'alpineRush') {
          if (session?.start?.() !== true) throw Error('Ski run did not start');
          const engine = session.debug.engine;
          const advance = engine.step.bind(engine);
          engine.step = dt => {
            const snap = engine.snapshot();
            if (dt > 0 && Math.abs(snap.lane - snap.lanePosition) < .05) {
              const obstacles = snap.nextEvents.filter(e => e.startDistance !== undefined &&
                e.startDistance < snap.distance + 14 && e.endDistance > snap.distance);
              if (obstacles.some(e => e.lane === snap.lane)) {
                const lane = [1, 0, 2].find(l => l !== snap.lane && !obstacles.some(e => e.lane === l));
                if (lane !== undefined) engine.command(lane < snap.lane ? 'left' : 'right');
                else engine.command(obstacles[0].kind === 'slide' ? 'slide' : 'jump');
              }
            }
            return advance(dt);
          };
        }
        if (game === 'catchCriminal') {
          session.setPaused(true);
          const chase = session.chase;
          for (let i = 0; i < 900 && chase.state.phase === 'countdown'; i++) session.debug.stepChase(1 / 60);
          if (chase.state.phase !== 'run') throw Error('Chase did not start');
        }
        if (game === 'alienDefense' && session?.debug?.model) {
          const model = session.debug.model;
          const update = model.update.bind(model);
          model.update = (dt, input) => update(dt, {...input, moveX: .55 * Math.sin(model.time * 1.4)});
        }
        if (game === 'tennis' && session?.debug?.model) {
          const model = session.debug.model;
          const update = model.update.bind(model);
          model.update = (dt, input) => {
            const s = model.getState();
            const serve = s.server === 0 && (s.phase === 'serve' || s.phase === 'toss' && s.phaseTime < .62);
            const move = s.phase === 'rally' ? Math.sin(s.elapsed * 2) * .65 : 0;
            return update(dt, {...input, serve, move, swing: s.contact?.side === 0 && s.contact.eta < .03});
          };
        }
        if (game === 'islandRacing' && session?.debug) {
          const d = session.debug, m = d.model;
          d.input.sample = () => {
            const car = m.state.player, target = m.track.sample(car.s + 15);
            const error = Math.atan2(target.x - car.x, target.z - car.z) - car.heading;
            const angle = Math.atan2(Math.sin(error), Math.cos(error));
            return {steer: Math.max(-1, Math.min(1, angle * 1.7)), throttle: 1, autoAccelerate: true};
          };
        }
      }, id);
      const offsets = smoke ? [300] : ({
        boarDefense: [3200, 4200, 5500, 6800, 8100, 9400],
        alpineRush: [900, 1600, 2600, 3800, 5200, 7000],
        catchCriminal: [400, 1200, 2200, 3400, 4700, 6200],
        alienDefense: [300, 1050, 2000, 3100, 4500, 6100],
        islandRacing: [400, 3500, 4700, 5900, 7500, 9100],
      })[id] || [400, 1200, 2300, 3600, 5200, 7000];
      if (id === 'alienDefense') {
        let active = false;
        for (let i = 0; i < 32 && !active; i++) {
          await page.clock.runFor(250);
          active = await page.evaluate(() => window.__island.games.current.session.debug.model.aliens
            .filter(alien => alien.y + alien.radius > 0).length >= 6);
        }
        assert.ok(active, 'No active fleet reached the viewport');
      }
      let offset = 0;
      for (let i = 0; i < offsets.length; i++) {
        const advance = offsets[i] - offset;
        if (id === 'boarDefense') {
          const target = boarFrames[i].renderCount;
          if (!smoke) assert.equal(offsets[i], boarFrames[i].offsetMs);
          await page.evaluate(count => window.__rqBoarStep(count - window.__rqCount), target);
        } else if (id === 'catchCriminal') {
          await page.evaluate(steps => {
            const debug = window.__island.games.current.session.debug;
            const view = debug.view();
            for (let index = 0; index < steps; index++) {
              debug.stepChase(1 / 60);
              view.update(1 / 60, {noRender: true});
            }
            view.update(0);
          }, Math.ceil(advance * .06));
        } else if (id === 'alienDefense') {
          await page.clock.runFor(advance - 20);
          await page.evaluate(() => { window.__rqCopyLayer = true; });
          await page.clock.runFor(20);
          await page.evaluate(() => { window.__rqCopyLayer = false; });
        } else {
          await page.clock.runFor(advance);
        }
        offset = offsets[i];
        const row = await page.evaluate(({id, timing, compareTiming, polarity}) => window.__rqFreezeRandom(() => {
          const session = window.__island?.games.current?.session;
          const drawsPerBlock = {alienDefense: 4, alpineRush: 4, navalDuel: 6}[id] || 2;
          return {frame: window.__rqCount, phase: session?.chase?.state.phase || session?.snapshot?.phase, mode: session?.snapshot?.mode || window.__boar?.state?.mode,
            report: window.__rqProbe({...window.__rqLast, id}, {timing, compareTiming, polarity, drawsPerBlock})};
        }), {id, timing, compareTiming: i === 0, polarity});
        for (const [mode, result] of Object.entries(row.report.levels)) if (result.png) {
          await writeFile(join(output, `${id}-${i + 1}-${mode}.png`), Buffer.from(result.png, 'base64'));
          delete result.png;
        }
        report.scenes.push({scene: i + 1, offset, ...row});
        await writeFile(join(output, id + '.json'), JSON.stringify(report, null, 2) + '\n');
        console.log(id, i + 1, row.frame, row.phase || row.mode, Object.fromEntries(Object.entries(row.report.levels).map(([name, level]) => [name, level.metrics?.edge ? +level.metrics.edge.p10.toFixed(2) : null])));
      }
      report.csp = await page.evaluate(() => window.__rqCsp || []);
      assert.equal(new Set(report.scenes.map(s => s.frame)).size, offsets.length);
    } catch (error) {
      report.failure = error.stack;
      process.exitCode = 1;
      console.error(id, error.message);
      if (context.pages()[0] && !context.pages()[0].isClosed()) {
        report.lastState = await context.pages()[0].evaluate(() => {
          const snapshot = window.__island?.games.current?.session?.snapshot;
          return {ready: Boolean(window.__island || window.__boar), phase: snapshot?.phase, mode: snapshot?.mode,
            error: snapshot?.error, paused: snapshot?.paused, frames: window.__rqCount, domMode: document.querySelector('#game')?.dataset.mode};
        }).catch(() => null);
      }
    } finally {
      await writeFile(join(output, id + '.json'), JSON.stringify(report, null, 2) + '\n');
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
