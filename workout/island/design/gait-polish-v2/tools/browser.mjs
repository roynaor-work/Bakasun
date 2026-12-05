import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { basename, extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { override } from './overrides.mjs';
import { pickScenes } from './scene-selection.mjs';
import { summarizeRuns } from './metrics.mjs';

const ISLAND = '/workout/island';
const PACKAGE = `${ISLAND}/design/gait-polish-v2`;
const HERE = fileURLToPath(new URL('..', import.meta.url));
const RELEASE = 'island-v2-20261107-37';
const BASE = '0a5f30dfc3375d7570a61f2c550cd281435b8bc2';
const ORIGIN = 'http://gait.localhost';
const modes = new Map([
  ['before', { v2: true, wire: false, collect: true }],
  ['after', { v2: true, v3: '1', wire: true, collect: true }],
  ['v2-off-v3', { v2: true, wire: true, collect: false }],
  ['stock', { v2: false, wire: false, collect: false }],
  ['stock-wired', { v2: false, wire: true, collect: false }],
]);
const options = new Map(process.argv.slice(2).map(value => {
  const split = value.indexOf('=');
  if (!value.startsWith('--') || split < 3) throw Error(`Expected --name=value: ${value}`);
  return [value.slice(2, split), value.slice(split + 1)];
}));
const arg = (name, fallback) => options.get(name) ?? fallback;
const root = resolve(arg('root', process.env.GAIT_ROOT || fileURLToPath(new URL('../../../../../', import.meta.url))));
const out = resolve(arg('out', 'gait-v3-raw'));
const layer = await readFile(resolve(arg('layer', resolve(HERE, 'gait-v3.mjs'))));
const layerDigest = createHash('sha256').update(layer).digest('hex');
const seeds = Number(arg('seeds', '50')), seconds = Number(arg('seconds', '18'));
const variants = arg('variants', [...modes.keys()].join(',')).split(',');
const games = arg('games', 'soccer,hoops').split(',');
const captures = arg('captures', '1') === '1';
const playback = new Set(arg('playback', '').split(',').filter(Boolean));
const sceneFilter = new Set(arg('scenes', '').split(',').filter(Boolean));
const viewport = { width: 844, height: 390 };
const mime = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript',
  '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
async function writeJSON(name, data) {
  const pending = resolve(out, `${name}.${process.pid}.tmp`);
  await writeFile(pending, JSON.stringify(data, null, 2) + '\n');
  await rename(pending, resolve(out, name));
}
const readJSON = name => readFile(resolve(out, name), 'utf8').then(JSON.parse);

if (!Number.isInteger(seeds) || seeds < 0 || (!seeds && !captures) || !Number.isFinite(seconds) || seconds <= 0 ||
    variants.some(variant => !modes.has(variant)) || games.some(sport => !['hoops', 'soccer'].includes(sport))) {
  throw Error('Invalid seeds, seconds, variants or games');
}
const release = JSON.parse(await readFile(resolve(root, 'workout/island/release.json'), 'utf8'));
if (release.version !== RELEASE) throw Error(`Expected ${RELEASE}, found ${release.version}`);

const playwright = process.env.GAIT_PLAYWRIGHT;
const { chromium } = await import(playwright ? pathToFileURL(playwright).href : 'playwright');
console.log(`Starting SwiftShader for ${games.join(', ')} (${variants.join(', ')})`);
const browser = await chromium.launch({ executablePath: process.env.GAIT_CHROME,
  headless: arg('review', '0') !== '1', args: ['--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--disable-background-networking', '--disable-component-update',
    '--js-flags=--no-expose-wasm', '--no-proxy-server'] });
const browserCache = new Map();
await mkdir(out, { recursive: true });

function readLocal(path) {
  if (!browserCache.has(path)) browserCache.set(path, readFile(path));
  return browserCache.get(path);
}

const headers = { 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; worker-src blob:" };
async function serve(route, url, wire) {
  const pathname = decodeURIComponent(url.pathname);
  if (pathname === `${PACKAGE}/gait-v3.mjs`) {
    return route.fulfill({ status: 200, contentType: 'text/javascript', headers, body: layer });
  }
  if (pathname === PACKAGE + '/tools/court') {
    return route.fulfill({ status: 200, contentType: 'text/html', headers,
      body: '<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>בדיקת תנועה בכדורסל</title><style>body{margin:0;background:#243342}canvas{display:block}</style></html>' });
  }
  const inPackage = pathname.startsWith(PACKAGE + '/');
  const directory = inPackage ? resolve(HERE) : root;
  const path = resolve(directory, '.' + (inPackage ? pathname.slice(PACKAGE.length) : pathname));
  if (!path.startsWith(directory + sep) || extname(path).toLowerCase() === '.wasm') {
    return route.fulfill({ status: 403 });
  }
  try {
    let body = await readLocal(path);
    if (!inPackage && ['hoops-tall.mjs', 'soccer-view.mjs', 'soccer-design-character.mjs', 'perf-soccer.mjs'].includes(basename(path))) {
      body = Buffer.from(override(basename(path), body.toString('utf8'), wire));
    }
    return route.fulfill({ status: 200, contentType: mime[extname(path)] || 'application/octet-stream', headers, body });
  } catch (error) {
    return route.fulfill({ status: error.code === 'ENOENT' ? 404 : 500, body: String(error) });
  }
}

async function measurements(sport, variant, scenes, manifest) {
  const mode = modes.get(variant);
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const errors = [], unavailable = new Set(), external = new Set();
  await page.addInitScript(() => { Object.defineProperty(globalThis, 'WebAssembly', { value: undefined }); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === ORIGIN) return serve(route, url, mode.wire);
    if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
    external.add(url.href);
    return route.abort();
  });
  page.on('pageerror', error => errors.push(String(error)));
  page.on('response', response => { if (response.status() >= 400) unavailable.add(response.url().slice(ORIGIN.length)); });
  try {
    const q = new URLSearchParams({ dev: '1', gaitQA: '1', seed: '4242', quality: '2', seconds: '36000',
      auto: '1', hoopsAuto: '1', hoopsQuality: '2', hoopsProfile: 'quick' });
    if (mode.v2) q.set('gaitV2', '1');
    if (mode.v3) q.set('gaitV3', mode.v3);
    const document = sport === 'hoops' ? PACKAGE + '/tools/court' : ISLAND + '/tools/perf-soccer.html';
    console.log(`${sport} ${variant}: loading local game files`);
    await page.goto(`${ORIGIN}${document}?${q}`, { waitUntil: 'domcontentloaded' });
    if (sport === 'soccer') {
      await page.waitForFunction(() => globalThis.__gaitSoccer?.session?.debug?.view || globalThis.__perf?.error, null, { timeout: 90000 });
    }
    const metadata = await page.evaluate(async ({ sport, url }) => {
      if (globalThis.__perf?.error) throw Error(globalThis.__perf.error);
      const { start } = await import(url);
      globalThis.__gaitRun = await start(sport);
      return globalThis.__gaitRun.metadata();
    }, { sport, url: PACKAGE + '/tools/browser-page.mjs' });
    if (!/swiftshader/i.test(metadata.gpu || '')) throw Error(`Expected SwiftShader, found ${metadata.gpu}`);
    if (metadata.exposedWasm !== 'undefined') throw Error('WebAssembly is exposed');
    if (!metadata.rigs.some(rig => rig.probe)) throw Error(`No pose-ready ${sport} rigs`);
    if (mode.v3 && !metadata.rigs.some(rig => rig.v3)) throw Error(`Gait V3 did not initialize any ${sport} rigs`);
    console.log(`${sport} ${variant} ${metadata.gpu}, ${metadata.rigs.filter(r => r.probe).length} tracked rigs`);
    const orderedHash = createHash('sha256'), records = [];
    for (let i = 0; i < seeds; i++) {
      const seed = 4242 + 7919 * i;
      const result = await page.evaluate(({ seed, seconds, collect, select }) =>
        globalThis.__gaitRun.sweep(seed, seconds, collect, select),
      { seed, seconds, collect: mode.collect, select: captures && variant === 'before' && scenes.size < 9 });
      if (result.tracks) pickScenes(new Map(result.tracks), seed, scenes);
      delete result.tracks;
      orderedHash.update(`${seed}:${result.digest}\n`);
      records.push(result);
      if ((i + 1) % 10 === 0 || i === 0 || i === seeds - 1) console.log(`${sport} ${variant} ${i + 1}/${seeds}`);
    }
    const summary = seeds ? { release: RELEASE, declaredSource: BASE, layerDigest: mode.wire ? layerDigest : null,
      instrumented: true, sport, variant, flags: q.toString(),
      seeds, seconds, modelTicks: Math.round(seconds * 60), metadata, digest: orderedHash.digest('hex'),
      metrics: mode.collect ? summarizeRuns(records) : null,
      records, errors, unavailable: [...unavailable], external: [...external] } : null;
    if (summary) await writeJSON(`${sport}-${variant}.json`, summary);
    if (errors.length || external.size) throw Error(`Unexpected ${errors.length} page errors or ${external.size} external requests`);
    if (captures && mode.collect) for (const shot of scenes.values()) {
      if (sceneFilter.size && !sceneFilter.has(shot.scene)) continue;
      const rows = [];
      for (let index = 0; index < shot.ticks.length; index++) {
        const frame = shot.ticks[index];
        const evidence = await page.evaluate(({ seed, frame, actor, first, scene }) =>
          globalThis.__gaitRun.capture(seed, frame, actor, first, scene), { ...shot, frame, first: index === 0 });
        const file = `${sport}-${variant}-${shot.scene}_${String(index + 1).padStart(4, '0')}.png`;
        await page.screenshot({ path: resolve(out, file), timeout: 90000 });
        rows.push({ sport, variant, scene: shot.scene, seed: shot.seed, actor: shot.actor,
          frame, anchor: shot.anchor, file, evidence, layerDigest: mode.wire ? layerDigest : null });
      }
      const keep = row => row.sport !== sport || row.variant !== variant || row.scene !== shot.scene;
      manifest.captures = manifest.captures.filter(keep).concat(rows);
      console.log(`${sport} ${variant} ${shot.scene}: ${shot.seed} #${shot.actor} ${shot.ticks.join(',')}`);
      if (arg('review', '0') === '1' || playback.has(shot.scene)) {
        const review = await page.evaluate(scene => globalThis.__gaitRun.review(scene), shot);
        manifest.playbacks = (manifest.playbacks ?? []).filter(keep);
        manifest.playbacks.push({ sport, variant, scene: shot.scene, seed: shot.seed, actor: shot.actor, ...review });
        console.log(`${sport} ${variant} ${shot.scene} real time: ${JSON.stringify(review)}`);
      }
      await writeJSON('captures.json', manifest);
    }
    return summary;
  } catch (error) {
    console.error(sport, variant, String(error), [...unavailable], errors, [...external]);
    throw error;
  } finally {
    await page.close();
  }
}

try {
  const manifest = await readJSON('captures.json').catch(error => {
    if (error.code === 'ENOENT') return { release: RELEASE, captures: [] };
    throw error;
  });
  for (const sport of games) {
    const results = new Map(), chosen = new Map();
    if (captures && (!seeds || (!variants.includes('before') && variants.includes('after')))) {
      for (const row of manifest.captures.filter(row => row.sport === sport && row.variant === 'before')) {
        if (!chosen.has(row.scene)) chosen.set(row.scene, { ...row, anchor: row.anchor ?? row.frame + 4, ticks: [] });
        chosen.get(row.scene).ticks.push(row.frame);
      }
    }
    if (!seeds && !chosen.size) throw Error(`Existing before capture manifest required for ${sport} with --seeds=0`);
    for (const variant of variants) {
      const result = await measurements(sport, variant, chosen, manifest);
      if (result) results.set(variant, result);
    }
    if (!results.size) continue;
    const savedBefore = !results.has('before') ? await readJSON(`${sport}-before.json`).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    }) : null;
    if (savedBefore?.seeds === seeds && savedBefore?.seconds === seconds) results.set('before', savedBefore);
    const digests = Object.fromEntries([...results].map(([variant, run]) => [variant, run.digest]));
    const comparisons = [['before', 'after'], ['before', 'v2-off-v3'], ['stock', 'stock-wired']];
    const equal = Object.fromEntries(comparisons.filter(pair => pair.every(key => key in digests))
      .map(([a, b]) => [`${a} / ${b}`, digests[a] === digests[b]]));
    await writeJSON(`${sport}-hashes.json`, { seeds, seconds, digests, equal });
    if (Object.values(equal).includes(false)) throw Error(`Simulation digest diverged for ${sport}`);
  }
} finally {
  await browser.close();
}
