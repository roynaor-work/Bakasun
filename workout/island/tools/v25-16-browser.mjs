// Browser check of v25.16 (06/12/2026), real island page, SwiftShader WebGL, no network beyond 127.0.0.1. Infrastructure copied from
// tools/v25-15-browser.mjs (`main` serves every file this tree changed from origin/main, `branch` serves this tree).
//
//   node workout/island/tools/v25-16-browser.mjs [--only diet,credits] [--out DIR] [--chrome PATH] [--nowasm 1]
//
// diet     soccer, hoops (streetSlam) and racing (formula car, so the pit sequence loads) with and without ?assetDiet=1: page errors, bytes
//          and requests per URL, the wrapper's own counters; without the flag no packed file and no decoder is requested, and the city
//          and the open game have the same structure as main.
// credits  ?credits=1 against no flag in the parent window, 844x390 and 390x844, Hebrew and English: the entry only with the flag, the
//          screen, smallest target, horizontal overflow, back returns focus to the entry, closing returns focus to the gate.
import {createServer} from 'node:http';
import {readFile, stat, mkdir, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(island, '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const out = path.resolve(arg('out', path.join(island, 'verification/v25-16')));
const only = arg('only', 'diet,credits').split(',');
const games = arg('games', 'soccer,streetSlam').split(',');
const chromiumPath = arg('chrome', process.env.CHROMIUM_PATH || '/usr/bin/google-chrome');
await mkdir(out, {recursive: true});

const changed = new Set(execFileSync('git', ['diff', '--name-only', '--diff-filter=M', 'origin/main', '--', 'workout/island'], {cwd: repo, encoding: 'utf8'}).trim().split('\n').filter(Boolean));
const RENDER = 'this.render=function(t,e){';
const types = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.ktx2': 'application/octet-stream', '.bin': 'application/octet-stream'};
async function serve(main) {
  const cache = new Map();
  const server = createServer(async (req, res) => {
    try {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\//, '');
      let file = path.resolve(repo, p);
      if (!file.startsWith(repo + path.sep)) return res.writeHead(404).end();
      if ((await stat(file).catch(() => null))?.isDirectory()) file = path.join(file, 'index.html');
      const rel = path.relative(repo, file).split(path.sep).join('/');
      const headers = {'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store'};
      let body;
      if (main && changed.has(rel)) body = cache.get(rel) ?? execFileSync('git', ['show', 'origin/main:' + rel], {cwd: repo, maxBuffer: 1 << 28});
      else body = await readFile(file);
      cache.set(rel, body);
      if (false) { const text = body.toString(), at = 'friend={root,mixer,play,mode:null,state,groundFix:data.groundFix||null};'; body = text.includes(at) ? text.replace(at, at + 'globalThis.__v2515Friend=friend;') : text; }
      if (rel.endsWith('vendor/three.module.js')) { const text = body.toString(); body = text.includes(RENDER) ? text.replace(RENDER, RENDER + 'globalThis.__v2513Probe?.(this,t);') : text; }
      res.writeHead(200, headers).end(body);
    } catch { if (!res.headersSent) res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return {url: `http://127.0.0.1:${server.address().port}/workout/island/`, close: () => { server.closeAllConnections(); return new Promise(r => server.close(r)); }};
}
let chromium;
try { chromium = (await import(process.env.ISLAND_PLAYWRIGHT ? pathToFileURL(process.env.ISLAND_PLAYWRIGHT).href : 'playwright')).chromium; }
catch { chromium = (await import(pathToFileURL(path.resolve(path.dirname(process.execPath), '../lib/node_modules/playwright/index.mjs')).href)).chromium; }
const browser = await chromium.launch({headless: true, executablePath: chromiumPath || undefined,
  args: [...(arg('nowasm', '') ? ['--js-flags=--noexpose_wasm'] : []), '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server', '--mute-audio', '--disable-background-networking']});
const servers = {main: await serve(true), branch: await serve(false)};

const FINGERPRINT = `(() => {
  const norm = v => v.replace(/island-v2-[0-9]+-[0-9]+/g, 'TAG');
  const walk = n => {
    if (n.nodeType === 3) { const t = n.textContent.trim(); return t ? '"' + norm(t) + '"' : ''; }
    if (n.nodeType !== 1) return '';
    const a = [...n.attributes].filter(x => x.name !== 'style' && !(n.tagName === 'CANVAS' && /^(width|height)$/.test(x.name))).map(x => x.name + '=' + norm(x.value)).sort().join(' ');
    return '<' + n.tagName.toLowerCase() + (a ? ' ' + a : '') + '>' + [...n.childNodes].map(walk).join('') + '</>';
  };
  return walk(document.querySelector('#modal-root')) + '|body:' + [...document.body.children].map(n => n.tagName + '#' + n.id + '.' + n.className).join(',') + '|html:' + JSON.stringify({...document.documentElement.dataset});
})()`;
// The save fields the simple city must never change, plus the whole save with clock fields masked.
const SAVE = `(() => { const s = window.__island.engine.state; return JSON.parse(JSON.stringify({money: s.money, buildings: s.buildings, equipment: s.minigameEquipment,
  progress: s.minigameProgress, wins: s.minigameWins, highScores: s.highScores, tennisDifficulty: s.tennisDifficulty, hoops: s.hoops && {difficulty: s.hoops.difficulty, team: s.hoops.team},
  avatarCreated: s.avatar.created, instructionsSeen: s.instructionsSeen, parts: s.parts})); })()`;
const maskSave = s => s.replace(/"(savedAt|lastSeen|lastTick|updatedAt|at|startedAt|createdAt|day|date|seed|nextAt|lastAt|time|now|t)":\s*("[^"]*"|-?\d+(\.\d+)?)/g, '"$1":0');

const fieldDiff = (a, b) => { const out = {}; for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) { const x = maskSave(JSON.stringify(a?.[k] ?? null)), y = maskSave(JSON.stringify(b?.[k] ?? null)); if (x !== y) { let i = 0; while (i < x.length && x[i] === y[i]) i++; out[k] = {at: i, a: x.slice(Math.max(0, i - 120), i + 160), b: y.slice(Math.max(0, i - 120), i + 160)}; } } return out; };
async function open(server, query, {storage = null, prepare = true, wait = 'booted', seeded = false, viewport = {width: 844, height: 390}} = {}) {
  const context = await browser.newContext({viewport, deviceScaleFactor: 1, serviceWorkers: 'block', hasTouch: true});
  await context.route(url => !url.href.startsWith('http://127.0.0.1'), route => route.abort());
  if (storage) await context.addInitScript(entries => { if (!sessionStorage.getItem('__v2513')) { sessionStorage.setItem('__v2513', '1'); for (const [k, v] of entries) localStorage.setItem(k, v); } }, storage);
  // A fixed Math.random so two loads of one page draw the same skin tones, crowds and opponents (only for this check).
  if (seeded) await context.addInitScript(() => { let a = 0x2513; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; });
  await context.addInitScript(() => {
    globalThis.__v2513Scene = null;
    globalThis.__v2513Probe = (renderer, scene) => { if (scene && scene.isScene) { const c = renderer.domElement; if (c && c.closest && !c.closest('.game-screen')) return; globalThis.__v2513Scene = scene; } };
    globalThis.__v2513Print = () => {
      const s = globalThis.__v2513Scene; if (!s) return null;
      const rows = [];
      s.traverse(o => {
        if (!o.isSkinnedMesh || !o.visible) return;
        const g = o.geometry, m = o.material, col = g.attributes.color;
        const pal = new Set(); if (col) for (let i = 0; i < col.count; i += 3) pal.add([col.getX(i), col.getY(i), col.getZ(i)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''));
        rows.push([o.name, g.attributes.position.count, m ? m.type : '-', m ? m.name : '-', [...pal].sort().slice(0, 40).join(' ')].join('|'));
      });
      return rows.sort();
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const run = {errors: [], requests: new Set(), bytes: new Map()};
  page.on('requestfinished', async r => { try { const u = new URL(r.url()); if (u.hostname !== '127.0.0.1') return; const k = u.pathname.replace('/workout/island/', ''); const z = await r.sizes(); run.bytes.set(k, (run.bytes.get(k) || 0) + z.responseBodySize); } catch {} });
  page.on('pageerror', e => run.errors.push(String(e).split('\n')[0]));
  page.on('request', r => { const u = new URL(r.url()); if (u.hostname === '127.0.0.1') run.requests.add(u.pathname.replace('/workout/island/', '')); });
  await page.goto(server.url + '?dev=1&bootVideo=0&updateNow=0&progressBoard=0&autoIdleMs=86400000' + query, {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__island && window.__islandBooted, null, {timeout: 180000});
  // The economy clock is frozen so two snapshots of one save can be compared field by field.
  await page.evaluate(() => { const {engine: e, games} = window.__island; e.tick = () => ({ok: true}); games.sound.setMuted(true); });
  if (prepare) await page.evaluate(() => { const {engine: e, ui, data} = window.__island; e.setAvatar({...e.state.avatar, created: true}); ui.closeModal(); e.skipTutorial?.(); data.featureFlags.events = false; });
  await page.waitForTimeout(400);
  return {context, page, run};
}
const shoot = (page, name) => page.screenshot({path: path.join(out, name + '.jpg'), type: 'jpeg', quality: 80});
const storageOf = page => page.evaluate(() => Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)]));
const report = {};
const check = (bag, name, ok, detail) => { bag[name] = detail === undefined ? Boolean(ok) : {ok: Boolean(ok), detail}; if (!ok) console.log('  FAIL', name, detail ?? ''); };
// The run's context, caught at the tennis registry record (the engine's own ctx with finish / cancel).
const CATCH_CTX = `(() => { const map = window.__island.engine.registry.minigames; if (map.__v2513) return true;
  const get = map.get.bind(map);
  const wrapped = id => { const rec = get(id); if (id !== 'tennis' || !rec) return rec; return Object.create(rec, {start: {value: ctx => { window.__v2513Ctx = ctx; return rec.start(ctx); }}}); };
  try { map.get = wrapped; map.__v2513 = true; } catch {}
  return map.get === wrapped; })()`;
async function exitGame(page) {
  await page.waitForFunction(() => { const g = window.__island.games; return g.shell && g.shell.starting === false && window.__island.engine.isMinigameActive(); }, null, {timeout: 120000});
  await page.click('.game-screen [data-action="game-pause"]');
  await page.click('[data-action="game-exit"]');
  await page.waitForFunction(() => !window.__island.engine.isMinigameActive() && !document.querySelector('#modal-root').children.length, null, {timeout: 30000});
}

const waitActive = page => page.waitForFunction(() => { const g = window.__island.games; return g.shell && g.shell.starting === false && window.__island.engine.isMinigameActive(); }, null, {timeout: 120000});

const sum = m => [...m.values()].reduce((a, b) => a + b, 0);
const DIET_PATHS = JSON.parse(await readFile(path.join(island, 'assets/asset-diet-v1/index.json'), 'utf8'));

// ---- diet: ?assetDiet=1 in three games -----------------------------------------------------------------------------------------
if (only.includes('diet')) {
  const bag = report.diet = {wasm: arg('nowasm', '') ? 'disabled (--noexpose_wasm)' : 'enabled'};
  const GAMES = [['soccer', 'soccer', '&soccerTier=2'], ['hoops', 'streetSlam', ''], ['racing', 'islandRacing', '&racingFormulaCar=1']];
  for (const [name, id, extra] of GAMES) {
    const rows = {};
    for (const [label, server, query] of [['main', 'main', ''], ['off', 'branch', ''], ['diet', 'branch', '&assetDiet=1']]) {
      const t = await open(servers[server], extra + query, {seeded: true});
      const {page} = t;
      const city = (await page.evaluate(FINGERPRINT)).replaceAll(/127\.0\.0\.1:\d+/g, 'HOST');
      const started = Date.now();
      await page.evaluate(id => { const {engine, games, ui} = window.__island; if (!engine.state.instructionsSeen.includes(id)) engine.state.instructionsSeen.push(id); ui.closeModal(); games.launch(id, undefined, 1, undefined, {attempts: 0, lite: false, howToDone: true}); }, id);
      await page.waitForSelector(`.game-screen[data-game="${id}"]`, {timeout: 60000});
      await waitActive(page);
      await page.waitForFunction(() => { const s = window.__island.games.current?.session; return !s || s.ready !== false; }, null, {timeout: 300000, polling: 1000}).catch(() => null);
      const readyMs = Date.now() - started;
      await page.waitForTimeout(name === 'racing' ? 25000 : 12000); // background loads (pit sequence, crowd, referee)
      // The game screen's element skeleton (tag, id, first class): live text and state attributes (phase, toasts, button mode) change
      // from one load to the next even between two loads of main, so they are left out.
      const game = await page.evaluate(() => [...document.querySelectorAll('#modal-root *')].map(n => n.tagName + '#' + n.id + '.' + (n.classList[0] || '')).join(','));
      if (label === 'diet') await shoot(page, 'diet-' + name);
      const stats = await page.evaluate(() => window.__assetDiet ? JSON.parse(JSON.stringify(window.__assetDiet)) : null);
      const listed = Object.keys(DIET_PATHS).filter(p => t.run.bytes.has(p));
      const packed = [...t.run.bytes.keys()].filter(k => k.startsWith('assets/asset-diet-v1/'));
      rows[label] = {errors: t.run.errors, readyMs, totalBytes: sum(t.run.bytes), requests: t.run.bytes.size, listedOriginals: listed, listedOriginalBytes: listed.reduce((a, p) => a + t.run.bytes.get(p), 0),
        packed, packedBytes: packed.reduce((a, p) => a + t.run.bytes.get(p), 0), decoder: t.run.bytes.has('minigames/asset-diet-decode.mjs'), stats, city, game};
      console.log('diet', name, label, JSON.stringify({...rows[label], city: undefined, game: undefined}));
      await t.context.close();
    }
    const b = bag[name] = {};
    for (const [k, v] of Object.entries(rows)) b[k] = {...v, city: undefined, game: undefined};
    b.bytesSaved = rows.off.totalBytes - rows.diet.totalBytes;
    check(b, 'noPageErrors', Object.values(rows).every(r => !r.errors.length), Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, r.errors])));
    check(b, 'offRequestsNoPackedFile', !rows.off.packed.length && !rows.off.decoder, rows.off.packed);
    check(b, 'offSameCityAsMain', rows.off.city === rows.main.city);
    const at = (x, y) => { let k = 0; while (k < x.length && x[k] === y[k]) k++; return x === y ? undefined : {at: k, a: x.slice(Math.max(0, k - 120), k + 120), b: y.slice(Math.max(0, k - 120), k + 120)}; };
    check(b, 'offSameGameAsMain', rows.off.game === rows.main.game, at(rows.main.game, rows.off.game));
    check(b, 'dietUsedPackedFiles', rows.diet.stats?.hits > 0 && !rows.diet.stats?.fallbacks, rows.diet.stats);
    check(b, 'dietNoListedOriginal', !rows.diet.listedOriginals.length, rows.diet.listedOriginals);
    check(b, 'dietSameGameStructure', rows.diet.game === rows.off.game, at(rows.off.game, rows.diet.game));
  }
}

// ---- credits: ?credits=1 in the parent window -------------------------------------------------------------------------------------
if (only.includes('credits')) {
  const bag = report.credits = {};
  const OPEN_PARENT = async page => { await page.evaluate(() => { const g = document.querySelector('[data-action="parent"], .parent-button, #parent-gate'); window.__gate = g; }); await page.evaluate(() => window.__island.ui.showParent()); await page.waitForSelector('.parent-controls'); };

  const HOLD_GATE = async page => {
    const gate = await page.evaluate(() => { const n = document.querySelector('button[data-action="parent"]'); if (!n) return null; n.hidden = false; for (let a = n; a && a !== document.body; a = a.parentElement) { if (a.hidden) a.hidden = false; if (getComputedStyle(a).display === 'none') a.style.display = 'block'; if (getComputedStyle(a).visibility === 'hidden') a.style.visibility = 'visible'; } return 'parent'; });
    if (!gate) return {gate, viaGate: false};
    const tries = [];
    for (let i = 0; i < 3 && !await page.$('.parent-controls'); i++) {
      await page.waitForTimeout(600);
      const r = await page.$eval('button[data-action="parent"]', n => { n.focus(); const b = n.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, top = document.elementFromPoint(x, y); return [x, y, top === n || n.contains(top) ? 'button' : (top?.className || top?.tagName)]; });
      tries.push(r[2]);
      await page.mouse.move(r[0], r[1]); await page.mouse.down(); await page.waitForTimeout(1800); await page.mouse.up(); await page.waitForTimeout(200);
    }
    return {gate, viaGate: Boolean(await page.$('.parent-controls')), gateInfo: await page.evaluate(t => ({tries: t, previousFocus: window.__island.ui.previousFocus?.dataset?.action ?? null}), tries)};
  };
  const MEASURE = `(() => { const box = document.querySelector('.island-credits'); const targets = [...(box || document).querySelectorAll('button, summary')].filter(n => n.getClientRects().length).map(n => { const r = n.getBoundingClientRect(); return [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; });
    const min = targets.reduce((a, t) => [Math.min(a[0], t[0]), Math.min(a[1], t[1])], [1e9, 1e9]);
    return {box: Boolean(box), lang: box?.querySelector('section')?.lang, dir: box?.querySelector('section')?.dir, title: box?.querySelector('h1')?.textContent, cards: box?.querySelectorAll('article').length ?? 0,
      minTarget: min, overflowX: Math.max(0, document.documentElement.scrollWidth - innerWidth, box ? box.scrollWidth - box.clientWidth : 0), focus: document.activeElement?.tagName + ':' + (document.activeElement?.textContent || '').slice(0, 24),
      boxRect: box ? (r => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)])(box.getBoundingClientRect()) : null }; })()`;
  for (const [label, viewport] of [['landscape', {width: 844, height: 390}], ['portrait', {width: 390, height: 844}]]) {
    const off = await open(servers.branch, '', {viewport});
    const offGate = await HOLD_GATE(off.page); if (!offGate.viaGate) await OPEN_PARENT(off.page);
    bag[label + ':off'] = {entry: await off.page.$$eval('[data-action="credits"]', n => n.length), requests: [...off.run.requests].filter(r => /credits/.test(r) && r !== 'ui/credits-entry.mjs'), errors: off.run.errors};
    await off.page.click('.modal-close'); await off.page.waitForTimeout(300);
    bag[label + ':off'].viaGate = offGate.viaGate; bag[label + ':off'].afterClose = await off.page.evaluate(() => document.activeElement?.dataset?.action || document.activeElement?.tagName);
    await off.context.close();
    const t = await open(servers.branch, '&credits=1', {viewport});
    const {page} = t;
    // the real hold gate opens the parent window (focus returns to it on close)
    const {gate, viaGate, gateInfo} = await HOLD_GATE(page);
    const row0 = {gateInfo};
    if (!viaGate) await OPEN_PARENT(page);
    const row = {gate, viaGate, ...row0};
    row.entry = await page.$$eval('[data-action="credits"]', n => n.length);
    await page.click('[data-action="credits"]');
    await page.waitForSelector('.island-credits h1');
    row.he = await page.evaluate(MEASURE);
    await shoot(page, `credits-${label}-he`);
    await page.click('.island-credits nav button:last-child');
    await page.waitForTimeout(200);
    row.en = await page.evaluate(MEASURE);
    await page.evaluate(() => document.querySelector('.island-credits details')?.setAttribute('open', ''));
    row.enOpen = await page.evaluate(MEASURE);
    await shoot(page, `credits-${label}-en`);
    await page.click('.island-credits nav button:first-child');
    await page.waitForTimeout(200);
    row.afterBack = await page.evaluate(() => ({focus: document.activeElement?.dataset?.action, box: Boolean(document.querySelector('.island-credits')), controlsVisible: !document.querySelector('.parent-controls')?.hidden}));
    await page.click('.modal-close');
    await page.waitForTimeout(300);
    row.afterClose = await page.evaluate(() => ({focus: (document.activeElement?.dataset?.action || document.activeElement?.className || document.activeElement?.tagName), modal: document.querySelector('#modal-root').children.length}));
    row.errors = t.run.errors;
    bag[label] = row;
    console.log('credits', label, JSON.stringify(row));
    await t.context.close();
    check(row, 'offNoEntry', bag[label + ':off'].entry === 0 && !bag[label + ':off'].requests.length, bag[label + ':off']);
    check(row, 'entryWithFlag', row.entry === 1);
    check(row, 'hebrewThenEnglish', row.he.lang === 'he' && row.he.dir === 'rtl' && row.en.lang === 'en' && row.en.dir === 'ltr' && row.he.cards === 5 && row.en.cards === 5);
    check(row, 'targets48', [row.he, row.en, row.enOpen].every(m => m.minTarget[1] >= 48 && m.minTarget[0] >= 48), [row.he.minTarget, row.enOpen.minTarget]);
    check(row, 'noOverflowX', [row.he, row.en, row.enOpen].every(m => m.overflowX === 0), [row.he.overflowX, row.enOpen.overflowX]);
    check(row, 'backFocusesEntry', row.afterBack.focus === 'credits' && !row.afterBack.box && row.afterBack.controlsVisible, row.afterBack);
    check(row, 'noPageErrors', !row.errors.length && !bag[label + ':off'].errors.length, row.errors);
  }
}

await browser.close();
for (const s of Object.values(servers)) await s.close();
let previous = {}; try { previous = JSON.parse(await readFile(path.join(out, 'browser.json'), 'utf8')); } catch {}
await writeFile(path.join(out, 'browser.json'), JSON.stringify({...previous, ...report}, null, 1) + '\n');
console.log(JSON.stringify(Object.fromEntries(Object.entries(report).map(([k, v]) => [k, Object.keys(v).length]))));
