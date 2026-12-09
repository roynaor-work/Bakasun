// Browser check of v25.18 (09/12/2026), real island page, SwiftShader WebGL, no network beyond 127.0.0.1. Infrastructure copied from
// tools/v25-17-browser.mjs (`main` serves every file this tree changed from origin/main, `branch` serves this tree).
//
//   node workout/island/tools/v25-18-browser.mjs [--only structure,privacy,reset] [--games soccer,hoops] [--out DIR] [--chrome PATH]
//
// structure   without the flag and with ?kidsPrivacy=0: the city, the first-run character window, the training window and the parent
//             window, and an open soccer / basketball game, have the same structure as main.
// privacy     ?kidsPrivacy=1, landscape 844x390 and portrait 390x844: the start level beside the character on first run (easy pressed),
//             the choice is stored and reaches kidsControls / adaptiveEase; no training-app link (football practice stays); the parent
//             window has no clipboard copy, keeps backup / restore, shows the level and the full reset; page errors.
// reset       ?kidsPrivacy=1: the parent gate held for real, the full reset confirmed, the page reloads as a first run; every island key
//             is gone, the other apps' keys on the origin (kidfit.*, bakasun.*) are untouched; cancel keeps everything.
import {createServer} from 'node:http';
import {readFile, stat, mkdir, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(island, '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const out = path.resolve(arg('out', path.join(island, 'verification/v25-18')));
const only = arg('only', 'structure,privacy,reset').split(',');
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

const at = (x, y) => { let k = 0; while (k < x.length && x[k] === y[k]) k++; return x === y ? undefined : {at: k, a: x.slice(Math.max(0, k - 120), k + 120), b: y.slice(Math.max(0, k - 120), k + 120)}; };
const GAMES = [['soccer', 'soccer'], ['hoops', 'streetSlam']].filter(([name]) => arg('games', 'soccer,hoops').split(',').includes(name));
const launch = (page, id) => page.evaluate(id => { const {engine, games, ui} = window.__island; if (!engine.state.instructionsSeen.includes(id)) engine.state.instructionsSeen.push(id); ui.closeModal(); games.launch(id, undefined, 1, undefined, {attempts: 0, lite: false, howToDone: true}); }, id);
// The basketball HUD adds its teammate markers (hv250-mate) when the play reaches them, so they come and go between two loads of main.
const SKELETON = () => [...document.querySelectorAll('#modal-root *')].filter(n => !n.classList.contains('hv250-mate')).map(n => n.tagName + '#' + n.id + '.' + (n.classList[0] || '')).join(',');

// The parts of the page this release can change: the city, the first-run character window, the training window, the parent window.
const WINDOWS = `(async () => { const {ui} = window.__island, cityAccess = ui.cityAccess; const host = s => s.replaceAll(/127\\.0\\.0\\.1:\\d+/g, 'HOST'); const out = {};
  const print = ${FINGERPRINT.replace(/`/g, '\\`')};
  out.city = host(print);
  cityAccess.training(); out.training = host(${FINGERPRINT.replace(/`/g, '\\`')}); ui.closeModal();
  ui.showParent(); out.parent = host(${FINGERPRINT.replace(/`/g, '\\`')}); ui.closeModal();
  return out; })()`;
const firstRunPrint = page => page.evaluate(FINGERPRINT).then(s => s.replaceAll(/127\.0\.0\.1:\d+/g, 'HOST'));

// ---- structure: no flag = main ---------------------------------------------------------------------------------------------------
if (only.includes('structure')) {
  const bag = report.structure = {};
  const rows = {};
  for (const [label, server, query] of [['main', 'main', ''], ['off', 'branch', ''], ['zero', 'branch', '&kidsPrivacy=0']]) {
    const first = await open(servers[server], query, {seeded: true, prepare: false});
    const avatar = await firstRunPrint(first.page);
    const avatarShown = await first.page.evaluate(() => Boolean(document.querySelector('.avatar-modal')));
    await first.page.evaluate(() => { const {engine: e, ui, data} = window.__island; e.setAvatar({...e.state.avatar, created: true}); ui.closeModal(); e.skipTutorial?.(); data.featureFlags.events = false; });
    await first.page.waitForTimeout(400);
    const windows = await first.page.evaluate(WINDOWS);
    rows[label] = {avatar, avatarShown, ...windows, errors: first.run.errors.slice()};
    await first.context.close();
    console.log('structure', label, JSON.stringify({avatarShown, errors: rows[label].errors}));
  }
  for (const label of ['off', 'zero']) for (const part of ['avatar', 'city', 'training', 'parent'])
    check(bag, `${label}:same:${part}`, rows[label][part] === rows.main[part], at(rows.main[part], rows[label][part]));
  check(bag, 'firstRunShown', ['main', 'off', 'zero'].every(k => rows[k].avatarShown));
  check(bag, 'trainingLinksOff', ['main', 'off', 'zero'].every(k => (rows[k].training.match(/city-training-link/g) || []).length === 3));
  check(bag, 'copyButtonOff', ['main', 'off', 'zero'].every(k => rows[k].parent.includes('data-action=copy')));
  check(bag, 'ageQuestionOff', ['main', 'off', 'zero'].every(k => rows[k].parent.includes('data-action=learning-age')));
  check(bag, 'noPageErrors', Object.values(rows).every(r => !r.errors.length), Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, r.errors])));
  for (const [name, id] of GAMES) {
    const g = {};
    for (const [label, server, query] of [['main', 'main', ''], ['off', 'branch', ''], ['zero', 'branch', '&kidsPrivacy=0']]) {
      const t = await open(servers[server], query, {seeded: true});
      await launch(t.page, id);
      await t.page.waitForSelector(`.game-screen[data-game="${id}"]`, {timeout: 60000});
      await waitActive(t.page);
      await t.page.waitForFunction(() => { const s = window.__island.games.current?.session; return !s || s.ready !== false; }, null, {timeout: 300000, polling: 1000}).catch(() => null);
      await t.page.waitForTimeout(8000);
      g[label] = {game: await t.page.evaluate(SKELETON), errors: t.run.errors.slice(), privacyModule: [...t.run.requests].some(r => r.startsWith('kids-privacy.mjs'))};
      console.log('structure', name, label, JSON.stringify({errors: g[label].errors}));
      await t.context.close();
    }
    const b = bag[name] = {};
    for (const label of ['off', 'zero']) check(b, label + ':sameGame', g[label].game === g.main.game, at(g.main.game, g[label].game));
    check(b, 'noPageErrors', Object.values(g).every(r => !r.errors.length), Object.fromEntries(Object.entries(g).map(([k, r]) => [k, r.errors])));
  }
}

const LEVEL_STATE = `(async () => { const v = new URL(document.querySelector('script[src*="app.mjs"]').src).search;
  const kc = await import('./minigames/kids-controls.mjs' + v), ae = await import('./minigames/adaptive-ease.mjs' + v), kp = await import('./kids-privacy.mjs' + v);
  const k = kc.kidsControls(); const e = window.__island.engine; return {learningAge: e.learningV2?.age?.() ?? e.state.learning.age, stored: localStorage.getItem('island.startLevel.v1'), level: kp.readStartLevel(), search: kp.levelSearch(), kidsAge: k ? k.age : null, adaptive: ae.adaptiveEaseOn()}; })()`;
const TARGETS = `(() => { const root = document.querySelector('#modal-root .modal'); if (!root) return null; const small = [];
  for (const n of root.querySelectorAll('button:not([hidden]), input:not([type=file])')) { const r = n.getBoundingClientRect(); if (!r.width || !r.height) continue; if (r.height < 44) small.push((n.dataset.action || n.className) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); }
  return {small, scrollX: document.documentElement.scrollWidth > innerWidth + 1}; })()`;

// ---- privacy: the flag on, both orientations --------------------------------------------------------------------------------------
if (only.includes('privacy')) {
  const bag = report.privacy = {};
  for (const [orient, viewport] of [['landscape', {width: 844, height: 390}], ['portrait', {width: 390, height: 844}]]) {
    const b = bag[orient] = {};
    const t = await open(servers.branch, '&kidsPrivacy=1', {prepare: false, viewport});
    const {page} = t;
    await page.waitForSelector('.avatar-modal [data-kids-level]');
    await page.evaluate(() => document.querySelector('[data-kids-level]').scrollIntoView({block: 'center'}));
    await shoot(page, `first-run-level-${orient}`);
    const firstRun = await page.evaluate(() => ({labels: [...document.querySelectorAll('[data-action=kids-level]')].map(b => [b.dataset.level, b.textContent, b.getAttribute('aria-pressed')]),
      legend: document.querySelector('[data-kids-level] legend')?.textContent, closeHidden: document.querySelector('.avatar-modal [data-action=close-modal]')?.hidden}));
    const before = await page.evaluate(LEVEL_STATE);
    b.firstRun = {...firstRun, before, targets: await page.evaluate(TARGETS)};
    check(b, 'firstRun:threeLevelsEasyPressed', JSON.stringify(firstRun.labels) === JSON.stringify([['easy', 'קלה', 'true'], ['medium', 'בינונית', 'false'], ['challenging', 'מאתגרת', 'false']]), firstRun.labels);
    check(b, 'firstRun:defaultEasyBeforeChoice', before.stored === null && before.kidsAge === 7 && before.adaptive === true, before);
    const pick = orient === 'landscape' ? 'medium' : 'easy';
    await page.click(`[data-action=kids-level][data-level=${pick}]`);
    await page.click('[data-action=avatar-start]');
    await page.waitForFunction(() => !document.querySelector('.avatar-modal'));
    const after = await page.evaluate(LEVEL_STATE);
    b.firstRun.after = after;
    check(b, 'firstRun:stored', after.stored === JSON.stringify({version: 1, level: pick}) && after.level === pick && after.kidsAge === (pick === 'medium' ? 9 : 7) && after.adaptive === true && after.learningAge === (pick === 'medium' ? 8 : 6), after);
    await page.evaluate(() => { const {engine: e, ui, data} = window.__island; ui.closeModal(); e.skipTutorial?.(); data.featureFlags.events = false; });
    await page.waitForTimeout(300);
    // training window
    await page.evaluate(() => window.__island.ui.cityAccess.training()); await page.waitForTimeout(300);
    const training = await page.evaluate(() => ({links: document.querySelectorAll('#modal-root .city-training-link, #modal-root a[href*="#/"]').length,
      soccer: Boolean(document.querySelector('[data-action=access-soccer-training]')), hint: document.querySelector('#modal-root .modal-subtitle')?.textContent}));
    b.training = training;
    check(b, 'training:noAppLinks', training.links === 0 && training.soccer, training);
    await shoot(page, `training-${orient}`);
    await page.evaluate(() => window.__island.ui.closeModal());
    // parent window through the real hold gate
    await page.evaluate(() => window.__island.ui.setMoreOpen(true)); await page.waitForSelector('[data-action=parent]', {state: 'visible'});
    const gate = await page.$('[data-action=parent]');
    const box = await gate.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.waitForTimeout(1700); await page.mouse.up();
    await page.waitForSelector('[data-action=full-reset]', {timeout: 5000});
    const parent = await page.evaluate(() => ({actions: [...document.querySelectorAll('#modal-root .parent-controls button')].map(b => b.dataset.action),
      level: [...document.querySelectorAll('#modal-root [data-action=kids-level]')].map(b => [b.dataset.level, b.getAttribute('aria-pressed')]),
      legend: document.querySelector('#modal-root [data-kids-level] legend')?.textContent, ageButtons: document.querySelectorAll('#modal-root [data-action=learning-age]').length,
      learningAge: window.__island.engine.learningV2?.age?.() ?? window.__island.engine.state.learning.age}));
    parent.targets = await page.evaluate(TARGETS);
    b.parent = parent;
    check(b, 'parent:noClipboardCopy', !parent.actions.includes('copy'), parent.actions);
    check(b, 'parent:backupRestoreStay', parent.actions.includes('export') && parent.actions.includes('import'), parent.actions);
    check(b, 'parent:noAgeQuestion', parent.ageButtons === 0 && parent.learningAge === (pick === 'medium' ? 8 : 6), {ageButtons: parent.ageButtons, learningAge: parent.learningAge});
    check(b, 'parent:fullResetAndLevel', parent.actions.includes('full-reset') && parent.level.find(([l, p]) => p === 'true')?.[0] === pick, parent);
    await shoot(page, `parent-${orient}`);
    await page.evaluate(() => document.querySelector('#modal-root [data-kids-level]').scrollIntoView({block: 'center'}));
    await page.click('#modal-root [data-action=kids-level][data-level=challenging]');
    const changed = {...await page.evaluate(LEVEL_STATE), learningAge: await page.evaluate(() => window.__island.engine.learningV2?.age?.() ?? window.__island.engine.state.learning.age)};
    b.parent.changed = changed;
    check(b, 'parent:levelChange', changed.level === 'challenging' && changed.kidsAge === null && changed.adaptive === true && changed.learningAge === 10, changed);
    check(b, 'targets44', !b.firstRun.targets.small.length && !parent.targets.small.length && !b.firstRun.targets.scrollX && !parent.targets.scrollX, {first: b.firstRun.targets, parent: parent.targets});
    b.errors = t.run.errors.slice();
    check(b, 'noPageErrors', !b.errors.length, b.errors);
    console.log('privacy', orient, JSON.stringify(b).slice(0, 900));
    await t.context.close();
  }
}

// ---- reset: the parent's full reset -------------------------------------------------------------------------------------------------
if (only.includes('reset')) {
  const bag = report.reset = {};
  const FOREIGN = [['kidfit.profile', '{"name":"kid"}'], ['kidfit.cloudVids', '[]'], ['bakasun.ask', '1'], ['bakasun-files', 'f'], ['north.cart', '[]']];
  const OWN = [['island.startLevel.v1', '{"version":1,"level":"medium"}'], ['island.howTo.v1', '["soccer:1"]'], ['island.soccer.handed', 'left'], ['boar-island-quality', 'low'],
    ['bakasun-progress-board-v1', '{"version":1}'], ['island.adaptiveDifficulty.v1', '{"version":1,"games":{}}']];
  const holdGate = async page => { await page.evaluate(() => window.__island.ui.setMoreOpen(true)); await page.waitForSelector('[data-action=parent]', {state: 'visible'}); const box = await (await page.$('[data-action=parent]')).boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.waitForTimeout(1700); await page.mouse.up(); await page.waitForSelector('[data-action=full-reset]', {timeout: 5000}); };
  for (const [orient, viewport] of [['landscape', {width: 844, height: 390}], ['portrait', {width: 390, height: 844}]]) {
    const b = bag[orient] = {};
    const t = await open(servers.branch, '&kidsPrivacy=1', {storage: [...FOREIGN, ...OWN], viewport});
    const {page} = t;
    // a city with something in it, so the reset has a save to remove
    await page.evaluate(() => { const e = window.__island.engine; e.setAvatar({...e.state.avatar, nameId: e.state.avatar.nameId, created: true}); e.state.money += 777; e.save(); });
    const before = await page.evaluate(() => Object.keys(localStorage).sort());
    b.before = before;
    // cancel keeps everything
    await holdGate(page); await page.click('[data-action=full-reset]');
    await page.waitForSelector('[data-full-reset]');
    const dialog = await page.evaluate(() => ({title: document.querySelector('#modal-root h2')?.textContent, text: [...document.querySelectorAll('#modal-root p')].map(p => p.textContent),
      actions: [...document.querySelectorAll('#modal-root [data-full-reset] button')].map(b => b.dataset.action), focus: document.activeElement?.dataset.action}));
    dialog.targets = await page.evaluate(TARGETS);
    b.dialog = dialog;
    await shoot(page, `full-reset-confirm-${orient}`);
    await page.click('[data-action=full-reset-cancel]');
    await page.waitForSelector('[data-action=full-reset]');
    const afterCancel = await page.evaluate(() => Object.keys(localStorage).sort());
    check(b, 'cancelKeepsAll', JSON.stringify(afterCancel) === JSON.stringify(before), {before, afterCancel});
    check(b, 'dialogTextAndFocus', dialog.title === 'איפוס מלא של האי' && dialog.text.some(p => p.includes('הדמות וההעדפות')) && dialog.text.some(p => p.includes('קובץ גיבוי שכבר שמרתם נשאר אצלכם')) && dialog.focus !== 'full-reset-confirm', dialog);
    // confirm
    const nav = page.waitForNavigation({timeout: 60000});
    await page.click('[data-action=full-reset]'); await page.waitForSelector('[data-action=full-reset-confirm]');
    await page.click('[data-action=full-reset-confirm]');
    await nav;
    await page.waitForFunction(() => window.__island && window.__islandBooted, null, {timeout: 180000});
    await page.waitForTimeout(800);
    const after = await page.evaluate(() => ({keys: Object.keys(localStorage).sort(), foreign: Object.fromEntries(Object.keys(localStorage).filter(k => !/^(island\.|boar-island-|bakasun-progress-board-v1)/.test(k)).map(k => [k, localStorage.getItem(k)])),
      created: window.__island.engine.state.avatar.created, money: window.__island.engine.state.money, avatarModal: Boolean(document.querySelector('.avatar-modal')), level: [...document.querySelectorAll('[data-action=kids-level]')].map(b => [b.dataset.level, b.getAttribute('aria-pressed')]),
      mark: sessionStorage.getItem('island.fullReset.pending'), hash: location.hash}));
    b.after = after;
    await shoot(page, `after-reset-first-run-${orient}`);
    check(b, 'firstRunAgain', after.created === false && after.avatarModal && after.level[0]?.[1] === 'true', after);
    check(b, 'islandKeysGone', OWN.every(([k]) => !after.keys.includes(k)) && !after.keys.some(k => /^island\.v1\.corrupt/.test(k)) && !after.mark, after.keys);
    check(b, 'foreignKeysUntouched', JSON.stringify(Object.entries(after.foreign).sort()) === JSON.stringify(FOREIGN.slice().sort()), after.foreign);
    b.errors = t.run.errors.slice();
    check(b, 'noPageErrors', !b.errors.length, b.errors);
    console.log('reset', orient, JSON.stringify(b).slice(0, 1200));
    await t.context.close();
  }
}

await browser.close();
for (const s of Object.values(servers)) await s.close();
let previous = {}; try { previous = JSON.parse(await readFile(path.join(out, 'browser.json'), 'utf8')); } catch {}
await writeFile(path.join(out, 'browser.json'), JSON.stringify({...previous, ...report}, null, 1) + '\n');
console.log('checks failing:', FAILS.length ? FAILS.join(', ') : 'none');
