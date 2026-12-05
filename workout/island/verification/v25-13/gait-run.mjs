// v25.13: copy of design/locomotion-gait-v1/tools/browser.mjs that serves this tree's real files (no proposed patch) and adds the wired-* variants (gaitV2 / hoopsFootContact / motionBlend as URL flags). GAIT_CHROME and GAIT_PLAYWRIGHT as in the original.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { basename, extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { instrument, propose } from '../../design/locomotion-gait-v1/tools/patch.mjs';

const ROOT = new URL('../../../../', import.meta.url).pathname.replace(/\/$/, '');
const BUILD = '?v=island-v2-20261107-37';
const ISLAND = '/workout/island';
const PACKAGE = ISLAND + '/design/locomotion-gait-v1';
const arg = (name, fallback) => process.argv.find(value => value.startsWith('--' + name + '='))?.split('=').slice(1).join('=') ?? fallback;
const out = resolve(arg('out', 'raw'));
const variants = arg('variants', 'before,after').split(',');
const games = arg('games', 'hoops,soccer').split(',');
const seeds = Number(arg('seeds', '50'));
const seconds = Number(arg('seconds', '15'));
const incidents = arg('incident', '').split(';').map(item => item.split(',')).filter(item => item.length >= 3);
const receiver = Number(arg('receiver', '0'));
const chrome = process.env.GAIT_CHROME;
const playwright = process.env.GAIT_PLAYWRIGHT;
const { chromium } = await import(playwright ? pathToFileURL(playwright).href : 'playwright');
const mime = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript',
  '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wav': 'audio/wav',
  '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary' };

const origin = 'http://gait.localhost';
function localResponses(patched) {
  const files = new Map();
  return async (route, url) => {
    try {
      if (url.pathname === PACKAGE + '/tools/hoops-probe') {
        return route.fulfill({ status: 200, contentType: 'text/html',
          headers: { 'Content-Security-Policy': "script-src 'self' 'unsafe-inline' blob:; worker-src 'self' blob:" },
          body: '<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>בדיקת תנועה בכדורסל</title><style>body{margin:0;background:#243342}canvas{display:block}</style></html>',
        });
      }
      const path = resolve(ROOT, '.' + decodeURIComponent(url.pathname));
      if (!path.startsWith(ROOT + sep) || extname(path) === '.wasm') {
        return route.fulfill({ status: 403 });
      }
      if (!files.has(path)) {
        let contents = await readFile(path);
        if (extname(path) === '.mjs') {
          let code = contents.toString();
          if (patched) code = propose(basename(path), code);
          contents = Buffer.from(instrument(basename(path), code));
        }
        files.set(path, contents);
      }
      return route.fulfill({
        status: 200, contentType: mime[extname(path)] ?? 'application/octet-stream', body: files.get(path),
        headers: { 'Content-Security-Policy': "script-src 'self' 'unsafe-inline' blob:; worker-src 'self' blob:" },
      });
    } catch (error) {
      return route.fulfill({ status: error.code === 'ENOENT' ? 404 : 500, body: String(error) });
    }
  };
}

const browser = await chromium.launch({ executablePath: chrome,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--no-expose-wasm'] });
await mkdir(out, { recursive: true });
try {
  for (const variant of variants) {
    const respond = localResponses(!variant.startsWith('wired') && variant !== 'before');
      for (const sport of games) {
        const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
        const errors = [], unavailable = new Set(), external = new Set();
        await page.addInitScript(() => { Object.defineProperty(globalThis, 'WebAssembly', { value: undefined }); });
        page.on('pageerror', error => errors.push(String(error)));
        page.on('response', response => { if (response.status() >= 400) unavailable.add(response.url().slice(origin.length)); });
        await page.route('**/*', route => {
          const url = new URL(route.request().url());
          if (url.origin === origin) return respond(route, url);
          if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
          external.add(url.href);
          return route.abort();
        });
        try {
          const q = new URLSearchParams({ dev: '1', gaitQA: '1', seed: '4242', quality: '2', seconds: '36000',
            dur: '36000', auto: '1', hoopsAuto: '1', hoopsQuality: '2', hoopsProfile: 'quick' });
          if (variant === 'after' || variant === 'after-both') q.set('gaitV2', '1');
          if (variant === 'before-feet' || variant === 'after-both') q.set('hoopsFootContact', '1');
          if (variant === 'after-both') q.set('motionBlend', '1');
          if (variant === 'patched-off') q.set('gaitV2', '0');
          if (variant === 'wired-both' || variant === 'wired-gait') q.set('gaitV2', '1');
          if (variant === 'wired-both' || variant === 'wired-feet') q.set('hoopsFootContact', '1');
          if (variant === 'wired-both') q.set('motionBlend', '1');
          if (variant === 'wired-off0') q.set('gaitV2', '0');
          // before-feet uses instrumented source with gaitV2 off.
          const document = sport === 'hoops' ? PACKAGE + '/tools/hoops-probe' : ISLAND + '/tools/perf-soccer.html';
          await page.goto(origin + document + '?' + q, { waitUntil: 'domcontentloaded' });
          if (sport === 'soccer') {
            await page.waitForFunction(() => Boolean(globalThis.__gaitSoccer?.session?.debug?.view || globalThis.__perf?.error), null, { timeout: 45000 });
          }
          const match = await page.evaluate(async ({ sport, modulePath }) => {
            const { start, fixtureMetrics } = await import(modulePath);
            globalThis.__gaitRun = await start(sport);
            globalThis.__gaitFixtures = speed => fixtureMetrics(globalThis.__gaitRun, speed);
            return globalThis.__gaitRun.metadata();
          }, { sport, modulePath: PACKAGE + '/tools/browser-page.mjs' + BUILD });
          console.log(JSON.stringify({ sport, variant, match, unavailable: [...unavailable], errors }));
          const records = [];
          const hash = createHash('sha256');
          for (let index = 0; index < seeds; index++) {
            const seed = 4242 + 7919 * index;
            const result = await page.evaluate(({ seed, seconds }) => globalThis.__gaitRun.sweep(seed, seconds), { seed, seconds });
            hash.update(result.signature);
            delete result.signature;
            records.push({ seed, ...result });
            if ((index + 1) % 10 === 0) console.log(`${variant} ${sport} ${index + 1}/${seeds}`);
          }
          if (seeds) {
            const digest = hash.digest('hex');
            const fixtures = arg('fixtures', '0') === '1' ? await page.evaluate(() => ({
              jog: globalThis.__gaitFixtures(3.2), sprint: globalThis.__gaitFixtures(7),
            })) : null;
            await writeFile(resolve(out, sport + '-' + variant + '.json'), JSON.stringify({ match, digest, errors, unavailable: [...unavailable], external: [...external], records, fixtures }));
            console.log(`${variant} ${sport} ${digest}`);
          }
          if (arg('captures', '0') === '1') {
            for (const speed of [3.2, 7]) {
              for (let frame = 1; frame <= 8; frame++) {
                await page.evaluate(({ speed, frame }) => globalThis.__gaitRun.capture(speed, frame), { speed, frame });
                const name = `${sport}-${variant}-${speed === 7 ? 'sprint' : 'jog'}_${String(frame).padStart(4, '0')}.png`;
                await page.screenshot({ path: resolve(out, name), timeout: 90000, animations: 'disabled' });
              }
            }
          }
          if (sport === 'hoops') {
            const scenes = incidents.map(([seed, actor, first, name = 'incident']) => ({ seed: Number(seed), actor, first: Number(first), name }));
            if (receiver) {
              const reception = await page.evaluate(seed => globalThis.__gaitRun.findCatch(seed), receiver);
              scenes.push({ ...reception, name: 'receiver' });
            }
            for (const scene of scenes) {
              const frames = [];
              for (let frame = 1; frame <= 8; frame++) {
                frames.push(await page.evaluate(({ scene, frame }) => globalThis.__gaitRun.captureIncident(scene.seed, scene.actor, scene.first, frame), { scene, frame }));
                await page.screenshot({ path: resolve(out, `hoops-${variant}-${scene.name}_${String(frame).padStart(4, '0')}.png`), timeout: 90000 });
              }
              await writeFile(resolve(out, `closeup-hoops-${variant}-${scene.name}.json`), JSON.stringify({ scene, frames }));
            }
          }
        } catch (error) {
          const pageStatus = await page.evaluate(() => ({
            hoop: globalThis.__session?.loadFailed, perfError: globalThis.__perf?.error,
            body: document.body?.innerText?.slice(0, 400),
          })).catch(() => null);
          console.error(sport, variant, String(error), [...unavailable], errors, pageStatus);
          throw error;
        } finally {
          await page.close();
        }
      }
  }
} finally {
  await browser.close();
}
