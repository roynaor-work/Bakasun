// Browser check of v25.19 (09/12/2026), real island page, SwiftShader WebGL, no network beyond 127.0.0.1. Infrastructure copied from
// tools/v25-18-browser.mjs (`main` serves every file this tree changed from origin/main, `branch` serves this tree).
//
//   node workout/island/tools/v25-19-browser.mjs [--only structure,targets,first] [--games soccer,hoops] [--out DIR] [--chrome PATH]
//
// structure   without the flag and with ?kids68=1 off (=0): the first-run character window, the city, the training and parent windows,
//             the library, the game homes and stage screens of football / basketball / tennis / snowboard, and an open football and
//             basketball game have the same structure as main; ui/kids68.mjs is never requested.
// targets     landscape 844x390 and portrait 390x844, flag off (= main, "before") and ?kids68=1 ("after"): every visible button, summary
//             and link on the audit's screens, measured (full size and the part visible before any scroll); screenshots of both.
// first       ?kids68=1: the first game's button is whole on the stage screen without scrolling (football "משחק 1", tennis and
//             snowboard stage 1), the four audited games are whole in the library in landscape, a tap on a card's picture enters.
import {createServer} from 'node:http';
import {readFile, stat, mkdir, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(island, '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const out = path.resolve(arg('out', path.join(island, 'verification/v25-19')));
const only = arg('only', 'structure,targets,first').split(',');
const games = arg('games', 'soccer,hoops').split(',');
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
async function open(server, query, {storage = null, prepare = true, wait = 'booted', seeded = false, mute = true, viewport = {width: 844, height: 390}} = {}) {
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
  await page.evaluate(() => { const {engine: e, games} = window.__island; e.tick = () => ({ok: true}); }); if (mute) await page.evaluate(() => window.__island.games.sound.setMuted(true));
  if (prepare) await page.evaluate(() => { const {engine: e, ui, data} = window.__island; e.setAvatar({...e.state.avatar, created: true}); ui.closeModal(); e.skipTutorial?.(); data.featureFlags.events = false; });
  await page.waitForTimeout(400);
  return {context, page, run};
}
const shoot = (page, name) => page.screenshot({path: path.join(out, name + '.jpg'), type: 'jpeg', quality: 80});
const storageOf = page => page.evaluate(() => Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)]));
const report = {};
const FAILS = [];
const check = (bag, name, ok, detail) => { bag[name] = detail === undefined ? Boolean(ok) : {ok: Boolean(ok), detail}; if (!ok) { FAILS.push(name); console.log('  FAIL', name, JSON.stringify(detail ?? '').slice(0, 600)); } };

const GAMES = [['soccer', 'soccer'], ['hoops', 'streetSlam']].filter(([name]) => games.includes(name));
const AUDITED = ['soccer', 'streetSlam', 'tennis', 'alpineRush'];
const waitActive = page => page.waitForFunction(() => { const g = window.__island.games; return g.shell && g.shell.starting === false && window.__island.engine.isMinigameActive(); }, null, {timeout: 120000});
const launch = (page, id) => page.evaluate(id => { const {engine, games, ui} = window.__island; if (!engine.state.instructionsSeen.includes(id)) engine.state.instructionsSeen.push(id); ui.closeModal(); games.launch(id, undefined, 1, undefined, {attempts: 0, lite: false, howToDone: true}); }, id);
const at = (x, y) => { let k = 0; while (k < x.length && x[k] === y[k]) k++; return x === y ? undefined : {at: k, a: x.slice(Math.max(0, k - 120), k + 120), b: y.slice(Math.max(0, k - 120), k + 120)}; };
// The basketball HUD adds its teammate markers (hv250-mate) when the play reaches them, so they come and go between two loads of main.
const SKELETON = () => [...document.querySelectorAll('#modal-root *')].filter(n => !n.classList.contains('hv250-mate')).map(n => n.tagName + '#' + n.id + '.' + (n.classList[0] || '')).join(',');
const host = s => s.replaceAll(/127\.0\.0\.1:\d+/g, 'HOST');
const print = page => page.evaluate(FINGERPRINT).then(host);

// The screens of the audit, opened through the island's own calls (the same functions the buttons call).
const OPEN = {
  city: null,
  library: ['menu'],
  ...Object.fromEntries(['soccer', 'streetSlam', 'tennis', 'alpineRush'].flatMap(id => [['home-' + id, ['gameHome', id]], ['stages-' + id, ['stages', id]], ['help-' + id, ['intro', id]]])),
};
const openScreen = (page, name) => page.evaluate(([method, id]) => { window.__island.ui.closeModal(); window.__island.games[method](id); }, OPEN[name]);
// Every visible button, summary and link of a scope: its full size and the part visible before any scroll (window and every clipping box).
const MEASURE = scope => {
  const root = scope === 'city' ? document.querySelector('.island-ui') : scope === 'game' ? document.querySelector('.game-screen') : document.querySelector('#modal-root');
  if (!root) return null;
  const rows = [];
  for (const n of root.querySelectorAll('button, summary, a[href], [role="button"], input:not([type="hidden"]):not([type="file"]), select')) {
    if (scope === 'city' && n.closest('#modal-root, .modal, .game-screen')) continue;
    const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden' || n.closest('[hidden]')) continue;
    const r = n.getBoundingClientRect(); if (!r.width || !r.height) continue;
    let x0 = Math.max(r.left, 0), y0 = Math.max(r.top, 0), x1 = Math.min(r.right, innerWidth), y1 = Math.min(r.bottom, innerHeight);
    // clipping boxes up to the first fixed box (a fixed box is not clipped by the boxes around it)
    for (let c = n, p = n.parentElement; p && p !== document.documentElement && getComputedStyle(c).position !== 'fixed'; c = p, p = p.parentElement) {
      const ps = getComputedStyle(p); const q = p.getBoundingClientRect();
      if (ps.overflowX !== 'visible') { x0 = Math.max(x0, q.left); x1 = Math.min(x1, q.right); }
      if (ps.overflowY !== 'visible') { y0 = Math.max(y0, q.top); y1 = Math.min(y1, q.bottom); }
    }
    const vw = Math.max(0, x1 - x0), vh = Math.max(0, y1 - y0);
    if (!vw || !vh) continue; // off screen until a scroll: not a size problem
    const label = (n.getAttribute('aria-label') || n.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    rows.push({action: n.dataset.action || n.tagName.toLowerCase(), cls: (typeof n.className === 'string' ? n.className : '').split(' ')[0] || '', label, w: +r.width.toFixed(1), h: +r.height.toFixed(1), vw: +vw.toFixed(1), vh: +vh.toFixed(1)});
  }
  const viewport = document.querySelector('#modal-root .modal'); const scroll = viewport ? viewport.scrollHeight > viewport.clientHeight + 1 : false;
  return {rows, small: rows.filter(r => Math.min(r.w, r.h) < 48), clipped: rows.filter(r => Math.min(r.w, r.h) >= 48 && Math.min(r.vw, r.vh) < 48), pageScrollX: document.documentElement.scrollWidth > innerWidth + 1, modalScrolls: scroll};
};
// Is this element whole on the screen without scrolling (window and clipping boxes)?
const WHOLE = sel => {
  const n = document.querySelector(sel); if (!n) return null;
  const r = n.getBoundingClientRect(); let x0 = Math.max(r.left, 0), y0 = Math.max(r.top, 0), x1 = Math.min(r.right, innerWidth), y1 = Math.min(r.bottom, innerHeight);
  for (let c = n, p = n.parentElement; p && p !== document.documentElement && getComputedStyle(c).position !== 'fixed'; c = p, p = p.parentElement) { const ps = getComputedStyle(p), q = p.getBoundingClientRect();
    if (ps.overflowX !== 'visible') { x0 = Math.max(x0, q.left); x1 = Math.min(x1, q.right); } if (ps.overflowY !== 'visible') { y0 = Math.max(y0, q.top); y1 = Math.min(y1, q.bottom); } }
  return {w: +r.width.toFixed(1), h: +r.height.toFixed(1), vw: +Math.max(0, x1 - x0).toFixed(1), vh: +Math.max(0, y1 - y0).toFixed(1), whole: x1 - x0 >= r.width - .5 && y1 - y0 >= r.height - .5, top: +r.top.toFixed(1)};
};
const FIRST = {soccer: '.modal[data-stage-map=soccer] .soccer-league-matches [data-action="stage-play"][data-stage="1"]', tennis: '.modal[data-stage-map=tennis] .stage-map [data-action="stage-play"][data-stage="1"]',
  alpineRush: '.modal[data-stage-map=alpineRush] .stage-map [data-action="stage-play"][data-stage="1"]', alpineLeague: '.modal[data-stage-map=alpineRush] [data-action="alpine-league-go"]', streetSlam: '.modal[data-stage-map=streetSlam] [data-action="hoops-play-next"]'};
const ORIENTS = [['landscape', {width: 844, height: 390}], ['portrait', {width: 390, height: 844}]];

// ---- structure: no flag and =0 are main ------------------------------------------------------------------------------------------
if (only.includes('structure')) {
  const bag = report.structure = {};
  const rows = {};
  for (const [label, server, query] of [['main', 'main', ''], ['off', 'branch', ''], ['zero', 'branch', '&kids68=0']]) {
    const t = await open(servers[server], query, {seeded: true, prepare: false});
    const r = rows[label] = {avatar: await print(t.page), avatarShown: await t.page.evaluate(() => Boolean(document.querySelector('.avatar-modal')))};
    await t.page.evaluate(() => { const {engine: e, ui, data} = window.__island; e.setAvatar({...e.state.avatar, created: true}); ui.closeModal(); e.skipTutorial?.(); data.featureFlags.events = false; });
    await t.page.waitForTimeout(400);
    r.cityHud = host(await t.page.evaluate(() => { const n = document.querySelector('.island-ui'); return [...n.querySelectorAll('*')].map(x => x.tagName + '.' + (typeof x.className === 'string' ? x.className : '') + '[' + (x.dataset.action || '') + ']').join(','); }));
    r.html = (await t.page.evaluate(() => JSON.stringify({...document.documentElement.dataset}) + [...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.getAttribute('href')).join(','))).replace(/island-v2-[0-9]+-[0-9]+/g, 'TAG').replaceAll(/127\.0\.0\.1:\d+/g, 'HOST');
    for (const name of Object.keys(OPEN).filter(n => n !== 'city')) { await openScreen(t.page, name); await t.page.waitForTimeout(250); r[name] = await print(t.page); }
    await t.page.evaluate(() => window.__island.ui.closeModal());
    r.training = (await t.page.evaluate(() => { window.__island.ui.cityAccess.training(); return 1; }), await print(t.page));
    r.errors = t.run.errors.slice(); r.kids68Module = [...t.run.requests].some(q => q.includes('kids68'));
    console.log('structure', label, JSON.stringify({avatarShown: r.avatarShown, errors: r.errors, kids68: r.kids68Module}));
    await t.context.close();
  }
  for (const label of ['off', 'zero']) for (const part of Object.keys(rows.main).filter(k => !['errors', 'kids68Module', 'avatarShown'].includes(k)))
    check(bag, `${label}:same:${part}`, rows[label][part] === rows.main[part], at(rows.main[part], rows[label][part]));
  check(bag, 'firstRunShown', ['main', 'off', 'zero'].every(k => rows[k].avatarShown));
  check(bag, 'kids68NeverLoaded', ['main', 'off', 'zero'].every(k => !rows[k].kids68Module));
  check(bag, 'noPageErrors', Object.values(rows).every(r => !r.errors.length), Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, r.errors])));
  for (const [name, id] of GAMES) {
    const g = {};
    for (const [label, server, query] of [['main', 'main', ''], ['off', 'branch', ''], ['zero', 'branch', '&kids68=0']]) {
      const t = await open(servers[server], query, {seeded: true});
      await launch(t.page, id);
      await t.page.waitForSelector(`.game-screen[data-game="${id}"]`, {timeout: 60000});
      await waitActive(t.page);
      await t.page.waitForFunction(() => { const s = window.__island.games.current?.session; return !s || s.ready !== false; }, null, {timeout: 300000, polling: 1000}).catch(() => null);
      await t.page.waitForTimeout(8000);
      g[label] = {game: await t.page.evaluate(SKELETON), errors: t.run.errors.slice()};
      console.log('structure', name, label, JSON.stringify({errors: g[label].errors}));
      await t.context.close();
    }
    const b = bag[name] = {};
    for (const label of ['off', 'zero']) check(b, label + ':sameGame', g[label].game === g.main.game, at(g.main.game, g[label].game));
    check(b, 'noPageErrors', Object.values(g).every(r => !r.errors.length), Object.fromEntries(Object.entries(g).map(([k, r]) => [k, r.errors])));
  }
}

// ---- targets: before (no flag) and after (?kids68=1), both orientations --------------------------------------------------------
async function snowboard(page) {
  // the snowboard menu (environments, "גלישה") and the four arrows once the run starts
  await launch(page, 'alpineRush');
  await page.waitForSelector('.game-screen[data-game="alpineRush"] .alpine-runner-themes button', {timeout: 120000});
  await page.waitForFunction(() => !document.querySelector('.alpine-runner-start')?.disabled, null, {timeout: 180000}).catch(() => null);
  await page.waitForTimeout(600);
  const menu = await page.evaluate(MEASURE, 'game');
  const menuShot = page;
  return {menu, start: async () => { await page.click('.alpine-runner-start'); await page.waitForSelector('.alpine-runner-input:not([hidden]) button', {timeout: 60000}); await page.waitForTimeout(800); return page.evaluate(MEASURE, 'game'); }};
}
if (only.includes('targets')) {
  const bag = report.targets = {};
  const SCREENS = ['avatar', 'city', ...Object.keys(OPEN).filter(n => n !== 'city'), 'snowboard-menu', 'snowboard-play'];
  for (const [orient, viewport] of ORIENTS) {
    const o = bag[orient] = {};
    for (const [label, query] of [['before', ''], ['after', '&kids68=1']]) {
      const m = o[label] = {};
      const t = await open(servers.branch, query, {seeded: true, prepare: false, viewport});
      const {page} = t;
      await page.waitForSelector('.avatar-modal');
      m.avatar = await page.evaluate(MEASURE, 'modal'); await shoot(page, `${orient}-avatar-${label}`);
      m.avatarStart = await page.evaluate(() => { const b = document.querySelector('.avatar-start'); const a = getComputedStyle(b, '::after').content, c = getComputedStyle(b, '::before').content; return {text: b.textContent, before: c, after: a}; });
      await page.evaluate(() => { const {engine: e, ui, data} = window.__island; e.setAvatar({...e.state.avatar, created: true}); ui.closeModal(); e.skipTutorial?.(); data.featureFlags.events = false; });
      await page.waitForTimeout(500);
      m.city = await page.evaluate(MEASURE, 'city'); await shoot(page, `${orient}-city-${label}`);
      for (const name of Object.keys(OPEN).filter(n => n !== 'city')) {
        await openScreen(page, name); await page.waitForTimeout(350);
        m[name] = await page.evaluate(MEASURE, 'modal');
        if (name.startsWith('stages-')) m[name].first = await page.evaluate(WHOLE, FIRST[name.slice(7)]);
        if (name === 'library') m[name].cards = Object.fromEntries(await Promise.all(AUDITED.map(async id => [id, await page.evaluate(WHOLE, `.modal[data-game-library] .adventure-game-card[data-game="${id}"]`)])));
        if (/^(library|stages-|help-soccer|home-soccer)/.test(name)) await shoot(page, `${orient}-${name}-${label}`);
      }
      await page.evaluate(() => window.__island.ui.closeModal());
      const s = await snowboard(page);
      m['snowboard-menu'] = s.menu; await shoot(page, `${orient}-snowboard-menu-${label}`);
      m['snowboard-play'] = await s.start(); await shoot(page, `${orient}-snowboard-play-${label}`);
      m.errors = t.run.errors.slice();
      await t.context.close();
      console.log('targets', orient, label, JSON.stringify(Object.fromEntries(SCREENS.map(n => [n, m[n] && {small: m[n].small.length, clipped: m[n].clipped.length}]))));
    }
    const after = o.after;
    for (const name of SCREENS) check(o, `${name}:noSmallTarget`, after[name] && !after[name].small.length, after[name]?.small);
    check(o, 'avatar:noClippedColour', !after.avatar.clipped.some(r => r.cls === 'swatch' || r.action === 'avatar-option'), after.avatar.clipped);
    check(o, 'noPageScrollX', SCREENS.every(n => !after[n]?.pageScrollX), SCREENS.filter(n => after[n]?.pageScrollX));
    check(o, 'avatarStartIcon', /🏙/.test(after.avatarStart.before) && /←/.test(after.avatarStart.after) && after.avatarStart.text === o.before.avatarStart.text, after.avatarStart);
    check(o, 'noPageErrors', !o.before.errors.length && !after.errors.length, {before: o.before.errors, after: after.errors});
  }
}

// ---- first: the first game without scrolling, the library cards ---------------------------------------------------------------
if (only.includes('first')) {
  const bag = report.first = {};
  for (const [orient, viewport] of ORIENTS) {
    const o = bag[orient] = {};
    for (const [label, query] of [['before', ''], ['after', '&kids68=1']]) {
      const t = await open(servers.branch, query, {seeded: true, viewport});
      const {page} = t; const m = o[label] = {};
      for (const id of AUDITED) { await page.evaluate(id => { window.__island.ui.closeModal(); window.__island.games.stages(id); }, id); await page.waitForTimeout(id === 'alpineRush' ? 1500 : 300); m[id] = await page.evaluate(WHOLE, FIRST[id]); if (id === 'alpineRush') m.alpineLeague = await page.evaluate(WHOLE, FIRST.alpineLeague); }
      await page.evaluate(() => { window.__island.ui.closeModal(); window.__island.games.menu(); }); await page.waitForTimeout(300);
      m.library = Object.fromEntries(await Promise.all(AUDITED.map(async id => [id, await page.evaluate(WHOLE, `.modal[data-game-library] .adventure-game-card[data-game="${id}"]`)])));
      if (label === 'after') {
        // a tap on the picture (not on the button) opens the game's home
        const box = await (await page.$('.modal[data-game-library] .adventure-game-card[data-game="tennis"] .adventure-emblem')).boundingBox();
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(300);
        m.cardTap = await page.evaluate(() => document.querySelector('.modal[data-game-home]')?.dataset.gameHome || null);
        // and the button still does the same
        await page.evaluate(() => { window.__island.ui.closeModal(); window.__island.games.menu(); }); await page.waitForTimeout(200);
        await page.click('.modal[data-game-library] .adventure-game-card[data-game="soccer"] [data-action=game-enter]'); await page.waitForTimeout(300);
        m.buttonTap = await page.evaluate(() => document.querySelector('.modal[data-game-home]')?.dataset.gameHome || null);
        // football: "משחק 1" starts the first match from the reordered screen
        await page.evaluate(() => { window.__island.ui.closeModal(); window.__island.games.stages('soccer'); }); await page.waitForTimeout(300);
        m.soccerOrder = await page.evaluate(() => [...document.querySelector('.modal[data-stage-map=soccer]').children].map(n => n.className || n.tagName).slice(0, 6));
      }
      m.errors = t.run.errors.slice();
      await t.context.close();
      console.log('first', orient, label, JSON.stringify(m).slice(0, 900));
    }
    const a = o.after;
    for (const id of ['soccer', 'tennis', 'streetSlam']) check(o, `${id}:firstWhole`, a[id]?.whole && a[id].vh >= 48, a[id]);
    // snowboard: the league card (inserted above the stages after it loads, as on main) carries its own start; either start counts
    check(o, 'alpineRush:firstWhole', (a.alpineRush?.whole && a.alpineRush.vh >= 48) || (a.alpineLeague?.whole && a.alpineLeague.vh >= 48), {stage1: a.alpineRush, league: a.alpineLeague});
    check(o, 'library:fourWhole', AUDITED.every(id => a.library[id]?.whole), a.library);
    check(o, 'cardTapEnters', a.cardTap === 'tennis' && a.buttonTap === 'soccer', {cardTap: a.cardTap, buttonTap: a.buttonTap});
    check(o, 'noPageErrors', !o.before.errors.length && !a.errors.length, {before: o.before.errors, after: a.errors});
  }
}

await browser.close();
for (const s of Object.values(servers)) await s.close();
let previous = {}; try { previous = JSON.parse(await readFile(path.join(out, 'browser.json'), 'utf8')); } catch {}
await writeFile(path.join(out, 'browser.json'), JSON.stringify({...previous, ...report}, null, 1) + '\n');
console.log('checks failing:', FAILS.length ? FAILS.join(', ') : 'none');
