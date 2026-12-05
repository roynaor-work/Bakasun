// Browser check of v25.14 (05/12/2026): the flag-off identity and ?simpleCity=1&simpleCityV2=1, in the real island page, 844x390, SwiftShader
// WebGL, no network beyond 127.0.0.1. Copied from tools/v25-13-browser.mjs (same servers and fingerprint): `main` serves every file this tree
// changed from origin/main, `branch` serves this tree.
//
//   node workout/island/tools/v25-14-browser.mjs [--only cityoff,simplenew,simpleexisting] [--out DIR] [--chrome PATH]
//
// cityoff         main vs this tree without a flag: modal-root and body structure in the city, the games menu, an open game and back; the save.
// simplenew       empty storage + ?simpleCity=1&simpleCityV2=1: the v2 map (names on the ten places), a game launched from the card, exit in
//                 the middle, the save before / after, then the same storage without flags.
// simpleexisting  an existing save with the v2 flags: the fields with the map, after the adult gate, one tennis run finished through the
//                 engine's own finish (reward once, the v2 result screen), and the same storage without flags.
import {createServer} from 'node:http';
import {readFile, stat, mkdir, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(island, '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const out = path.resolve(arg('out', path.join(island, 'verification/v25-14')));
const only = arg('only', 'cityoff,simplenew,simpleexisting').split(',');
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
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server', '--mute-audio', '--disable-background-networking']});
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
async function open(server, query, {storage = null, prepare = true, wait = 'booted', seeded = false} = {}) {
  const context = await browser.newContext({viewport: {width: 844, height: 390}, deviceScaleFactor: 1, serviceWorkers: 'block', hasTouch: true});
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
  const run = {errors: [], requests: new Set()};
  page.on('pageerror', e => run.errors.push(String(e).split('\n')[0]));
  page.on('request', r => { const u = new URL(r.url()); if (u.hostname === '127.0.0.1') run.requests.add(u.pathname.replace('/workout/island/', '')); });
  await page.goto(server.url + '?dev=1&bootVideo=0&updateNow=0&progressBoard=0&autoIdleMs=86400000' + query, {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__island && window.__islandBooted, null, {timeout: 120000});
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

// ---- cityoff: the regular city without a flag, main vs this tree ---------------------------------------------------------
if (only.includes('cityoff')) {
  const rows = {};
  for (const label of ['main', 'off']) {
    const t = await open(servers[label === 'main' ? 'main' : 'branch'], '&openStages=1');
    const steps = [];
    steps.push(['city', await t.page.evaluate(FINGERPRINT)]);
    await t.page.evaluate(() => window.__island.games.menu());
    await t.page.waitForTimeout(300);
    steps.push(['menu', await t.page.evaluate(FINGERPRINT)]);
    await t.page.evaluate(() => { const {engine, games, ui} = window.__island; if (!engine.state.instructionsSeen.includes('tennis')) engine.state.instructionsSeen.push('tennis'); ui.closeModal(); games.launch('tennis', undefined, 1, undefined, {attempts: 0, lite: false, howToDone: true}); });
    await t.page.waitForSelector('.game-screen[data-game="tennis"]');
    steps.push(['game-open', (await t.page.evaluate(FINGERPRINT)).replace(/<canvas[^>]*>/g, '<canvas>')]);
    await exitGame(t.page);
    await t.page.waitForTimeout(500);
    steps.push(['back', await t.page.evaluate(FINGERPRINT)]);
    if (label === 'off') await shoot(t.page, 'cityoff-back');
    rows[label] = {steps: steps.map(([n, f]) => [n, f.replaceAll(/127\.0\.0\.1:\d+/g, 'HOST')]), errors: t.run.errors, save: maskSave(JSON.stringify(await t.page.evaluate(SAVE))), simpleRequests: [...t.run.requests].filter(r => /simple-city/.test(r)), kitsRequests: [...t.run.requests].filter(r => /kits-v2/.test(r))};
    await t.context.close();
    console.log('cityoff', label, 'errors', rows[label].errors.length);
  }
  const bag = report.cityoff = {};
  rows.main.steps.forEach(([name, f], i) => check(bag, 'sameStructure:' + name, f === rows.off.steps[i][1], f === rows.off.steps[i][1] ? undefined : (() => { const o = rows.off.steps[i][1]; let k = 0; while (k < f.length && f[k] === o[k]) k++; return {at: k, main: f.slice(Math.max(0, k - 200), k + 300), off: o.slice(Math.max(0, k - 200), k + 300)}; })()));
  check(bag, 'sameSave', rows.main.save === rows.off.save);
  check(bag, 'noSimpleCityRequestsOff', rows.off.simpleRequests.length === 0, rows.off.simpleRequests);
  bag.kitsV2ModulesLoadedOff = rows.off.kitsRequests;
  bag.errors = {main: rows.main.errors, off: rows.off.errors};
}

// ---- simplenew: an empty storage with the flag ----------------------------------------------------------------------------
if (only.includes('simplenew')) {
  const bag = report.simplenew = {};
  for (const extra of ['', '&openStages=0']) {
    const t = await open(servers.branch, '&simpleCity=1&simpleCityV2=1' + extra, {prepare: false});
    const {page} = t;
    const tag = extra ? 'openStages0:' : '';
    const map = await page.evaluate(() => ({visible: !document.querySelector('#simple-city')?.hidden, lots: document.querySelectorAll('#simple-city [data-city-venue]').length,
      disabled: [...document.querySelectorAll('#simple-city [data-city-venue]')].filter(b => b.disabled).map(b => b.dataset.cityVenue), modal: document.querySelector('#modal-root').children.length,
      mode: document.documentElement.dataset.simpleCity, interfaceHidden: getComputedStyle(document.querySelector('#interface')).visibility, avatarCreated: window.__island.engine.state.avatar.created,
      paused: window.__island.view.paused}));
    const labels = await page.evaluate(() => ({v2: document.querySelector('#simple-city')?.hasAttribute('data-city-v2'), names: document.querySelectorAll('#simple-city .scv2-lot-label').length}));
    check(bag, tag + 'v2MapNames', labels.v2 && labels.names === 10, labels);
    check(bag, tag + 'mapShownTenOpenNoWizard', map.visible && map.lots === 10 && !map.disabled.length && map.modal === 0 && map.mode === 'kid' && map.interfaceHidden === 'hidden' && map.paused, map);
    if (!extra) await shoot(page, 'simple-new-map');
    const before = await page.evaluate(SAVE);
    const storageBefore = await storageOf(page);
    // soccer needs a building in the base rule: with ?openStages=0 this proves the map's policy reaches the engine
    const id = extra ? 'soccer' : 'tennis';
    if (id === 'tennis') await page.evaluate(CATCH_CTX);
    await page.click(`#simple-city [data-city-venue="${id}"]`);
    await page.waitForSelector('#simple-city dialog.city-sheet[open] [data-city-play]');
    if (!extra) await shoot(page, 'simple-new-sheet');
    await page.click('#simple-city [data-city-play]');
    await page.waitForSelector(`.game-screen[data-game="${id}"][data-simple-city]`, {timeout: 60000});
    await page.waitForFunction(() => { const g = window.__island.games; return g.shell && g.shell.starting === false && window.__island.engine.isMinigameActive(); }, null, {timeout: 120000});
    const launched = await page.evaluate(() => ({sheetOpen: Boolean(document.querySelector('#simple-city dialog[open]')), stage: document.querySelector('.game-screen').dataset.stage,
      ctx: window.__v2513Ctx ? {simpleCity: window.__v2513Ctx.simpleCity, difficulty: window.__v2513Ctx.difficulty, level: window.__v2513Ctx.level} : null}));
    check(bag, tag + 'launchedFromPlayCard', !launched.sheetOpen && launched.stage === '1' && (id !== 'tennis' || (launched.ctx?.simpleCity === true && launched.ctx.difficulty === 'easy')), launched);
    await exitGame(page);
    await page.waitForTimeout(400);
    if (!extra) await shoot(page, 'simple-new-after-exit');
    const after = await page.evaluate(SAVE);
    const back = await page.evaluate(() => ({visible: !document.querySelector('#simple-city').hidden, paused: window.__island.view.paused, active: window.__island.engine.isMinigameActive()}));
    check(bag, tag + 'exitMidGameBackToMap', back.visible && back.paused && !back.active, back);
    check(bag, tag + 'saveUnchangedByMapAndExit', JSON.stringify(before) === JSON.stringify(after), {before, after});
    bag[tag + 'errors'] = t.run.errors;
    const storageAfter = await storageOf(page);
    await t.context.close();
    if (!extra) {
      // the same storage opened without the flag: the regular city (the avatar wizard of a new save is back), nothing planted
      const r = await open(servers.branch, '', {storage: storageAfter, prepare: false});
      const plain = await r.page.evaluate(() => ({simple: Boolean(document.querySelector('#simple-city')), wizard: document.querySelector('#modal-root').children.length > 0, mode: document.documentElement.dataset.simpleCity ?? null}));
      const reopened = await r.page.evaluate(SAVE);
      check(bag, 'flagRemovedRegularCity', !plain.simple && plain.wizard && plain.mode === null, plain);
      check(bag, 'flagRemovedSameSave', maskSave(JSON.stringify(reopened)) === maskSave(JSON.stringify(after)), fieldDiff(after, reopened));
      await shoot(r.page, 'simple-new-flag-removed');
      bag.flagRemovedErrors = r.run.errors;
      await r.context.close();
      bag.storageKeysBefore = storageBefore.map(([k]) => k); bag.storageKeysAfter = storageAfter.map(([k]) => k);
    }
    console.log('simplenew', extra || 'default', 'done');
  }
}

// ---- simpleexisting: an existing save, the gate, a finished run with its reward ---------------------------------------------
if (only.includes('simpleexisting')) {
  const bag = report.simpleexisting = {};
  // 1. build the existing save in the regular city
  const a = await open(servers.branch, '');
  await a.page.evaluate(() => {
    const {engine: e} = window.__island, s = e.state;
    s.money = 4321; s.tennisDifficulty = 'hard';
    s.minigameProgress.tennis.stage = 2; s.minigameProgress.tennis.stars[0] = 3;
    s.minigameEquipment.tennis = {...s.minigameEquipment.tennis, [Object.keys(s.minigameEquipment.tennis)[0]]: 2};
    s.money += 100000;
    let placed = null;
    for (let x = 0; x < s.world.size && !placed; x++) for (let z = 0; z < s.world.size && !placed; z++) if (e.place('road', x, z)?.ok) placed = [x, z];
    s.money = 4321;
    window.__v2513Placed = placed;
    e.save();
  });
  const fields0 = await a.page.evaluate(SAVE);
  const storage0 = await storageOf(a.page);
  await a.context.close();
  // control: the same storage reopened in the regular city (no flag). Loading a save lets the city plan its own ready roads, so the
  // fields seen with the map are compared to this reload, not to the page that wrote the save.
  const ctl = await open(servers.branch, '', {storage: storage0, prepare: false});
  const fieldsCtl = await ctl.page.evaluate(SAVE);
  bag.reloadAddsReadyRoads = {written: fields0.buildings.length, reloaded: fieldsCtl.buildings.length, otherFieldsSame: Object.keys(fieldDiff(fields0, fieldsCtl)).filter(k => k !== 'buildings')};
  await ctl.context.close();
  // 2. the map on the same save
  const b = await open(servers.branch, '&simpleCity=1&simpleCityV2=1', {storage: storage0, prepare: false});
  const fields1 = await b.page.evaluate(SAVE);
  check(bag, 'mapOpenSameFields', maskSave(JSON.stringify(fields1)) === maskSave(JSON.stringify(fieldsCtl)), fieldDiff(fieldsCtl, fields1));
  const lots = await b.page.evaluate(() => [...document.querySelectorAll('#simple-city [data-city-venue]')].filter(x => !x.disabled).length);
  check(bag, 'tenOpen', lots === 10, lots);
  // the adult gate: a long press on "עזרת מבוגר" opens the regular city; "חזרה למפה" returns
  const box = await b.page.locator('#simple-city [data-city-adult]').boundingBox();
  await b.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await b.page.mouse.down(); await b.page.waitForTimeout(400); await b.page.mouse.up(); await b.page.waitForTimeout(300);
  const short = await b.page.evaluate(() => document.documentElement.dataset.simpleCity);
  await b.page.mouse.down(); await b.page.waitForTimeout(1700); await b.page.mouse.up(); await b.page.waitForTimeout(500);
  const adult = await b.page.evaluate(() => ({mode: document.documentElement.dataset.simpleCity, simpleHidden: document.querySelector('#simple-city').hidden, back: !document.querySelector('.simple-city-back').hidden,
    interface: getComputedStyle(document.querySelector('#interface')).visibility, paused: window.__island.view.paused}));
  check(bag, 'shortPressStaysKid', short === 'kid', short);
  check(bag, 'longPressOpensRegularCity', adult.mode === 'adult' && adult.simpleHidden && adult.back && adult.interface === 'visible' && !adult.paused, adult);
  await shoot(b.page, 'simple-existing-adult');
  await b.page.click('.simple-city-back');
  await b.page.waitForTimeout(300);
  const kidAgain = await b.page.evaluate(() => ({mode: document.documentElement.dataset.simpleCity, visible: !document.querySelector('#simple-city').hidden}));
  check(bag, 'backToMap', kidAgain.mode === 'kid' && kidAgain.visible, kidAgain);
  const fields2 = await b.page.evaluate(SAVE);
  check(bag, 'gateRoundTripSameFields', maskSave(JSON.stringify(fields2)) === maskSave(JSON.stringify(fieldsCtl)), fieldDiff(fieldsCtl, fields2));
  // 3. a tennis run started from the card, finished through the engine's own finish with a valid result
  await b.page.evaluate(CATCH_CTX);
  await b.page.click('#simple-city [data-city-venue="tennis"]');
  await b.page.click('#simple-city [data-city-play]');
  await b.page.waitForSelector('.game-screen[data-game="tennis"][data-simple-city]', {timeout: 60000});
  await b.page.waitForFunction(() => { const g = window.__island.games; return g.shell && g.shell.starting === false && window.__island.engine.isMinigameActive(); }, null, {timeout: 120000});
  const run = await b.page.evaluate(() => {
    const ctx = window.__v2513Ctx, games = window.__island.data.config.minigames.tennis.rules.gamesToWin;
    const raw = {outcome: 'win', score: games, tennis: {won: true, gamesFor: games, gamesAgainst: 0, stage: ctx.level, stars: 3, seed: ctx.seed >>> 0, durationSeconds: 75, difficulty: ctx.difficulty}};
    const moneyBefore = window.__island.engine.state.money;
    const first = ctx.finish(raw), second = ctx.finish(raw);
    return {level: ctx.level, difficulty: ctx.difficulty, simple: ctx.simpleCity, moneyBefore, first: {ok: first.ok, money: first.result?.money, stars: first.result?.stars}, second, moneyAfter: window.__island.engine.state.money,
      stars: window.__island.engine.state.minigameProgress.tennis.stars.slice(0, 3), adultDifficulty: window.__island.engine.state.tennisDifficulty};
  });
  await b.page.waitForSelector('[data-result="tennis"][data-simple-city]');
  const resultScreen = await b.page.evaluate(() => ({actions: [...document.querySelectorAll('[data-result="tennis"] button')].map(x => x.dataset.action).filter(Boolean), offer: Boolean(document.querySelector('[data-result="tennis"] [data-action="equipment-shop"],[data-result="tennis"] [data-action="game-stages"]'))}));
  await shoot(b.page, 'simple-existing-result');
  check(bag, 'runUsesSavedStageAndEasyPreset', run.level === 2 && run.difficulty === 'easy' && run.simple === true && run.adultDifficulty === 'hard', run);
  check(bag, 'rewardOnce', run.first.ok && run.first.money > 0 && run.moneyAfter === run.moneyBefore + run.first.money && run.second.ok === false && run.second.reason === 'reason.duplicate', run);
  const v2 = await b.page.evaluate(() => { const d = document.querySelector('[data-result="tennis"]'), r = e => e?.getBoundingClientRect(), h = d?.querySelector('.scv2-heading'), m = d?.querySelector('.scv2-mute');
    const hr = r(h), mr = r(m); return {v2: d?.classList.contains('scv2-result'), heading: h?.textContent, stars: d?.querySelectorAll('.scv2-star.is-earned').length, again: d?.querySelector('.scv2-again')?.textContent,
      targets: [...(d?.querySelectorAll('button') || [])].map(x => { const b = x.getBoundingClientRect(); return [x.dataset.action || x.className, Math.round(b.width), Math.round(b.height)]; }),
      muteOverlapsHeading: Boolean(hr && mr && !(mr.right <= hr.left || mr.left >= hr.right || mr.bottom <= hr.top || mr.top >= hr.bottom)), ribbon: Boolean(d?.querySelector('.progress-board-ribbon, [class*="progress-board"]'))}; });
  check(bag, 'v2ResultScreen', v2.v2 && v2.heading === 'הצלחת' && v2.again === 'שוב' && !v2.muteOverlapsHeading && v2.targets.every(([, w, h]) => w >= 48 && h >= 48) && !v2.ribbon, v2);
  check(bag, 'shortResultNoOffers', !resultScreen.offer && resultScreen.actions.includes('game-again') && resultScreen.actions.includes('game-exit'), resultScreen);
  await b.page.click('[data-result="tennis"] [data-action="game-exit"]');
  await b.page.waitForTimeout(400);
  const fields3 = await b.page.evaluate(SAVE);
  bag.errors = b.run.errors;
  const storage3 = await storageOf(b.page);
  await b.context.close();
  // 4. the flag removed: the regular city reads the same save, the reward is there once
  const c = await open(servers.branch, '', {storage: storage3, prepare: false});
  const fields4 = await c.page.evaluate(SAVE);
  check(bag, 'flagRemovedSameFields', maskSave(JSON.stringify(fields4)) === maskSave(JSON.stringify(fields3)), fieldDiff(fields3, fields4));
  check(bag, 'flagRemovedRewardOnce', fields4.money === fields0.money + run.first.money && fields4.wins.tennis === (fields0.wins.tennis || 0) + 1, {money0: fields0.money, money4: fields4.money, wins0: fields0.wins.tennis, wins4: fields4.wins.tennis});
  check(bag, 'unrelatedFieldsKept', JSON.stringify([fields4.buildings, fields4.equipment, fields4.tennisDifficulty]) === JSON.stringify([fieldsCtl.buildings, fieldsCtl.equipment, fieldsCtl.tennisDifficulty]), fieldDiff({b: fieldsCtl.buildings, e: fieldsCtl.equipment, d: fieldsCtl.tennisDifficulty}, {b: fields4.buildings, e: fields4.equipment, d: fields4.tennisDifficulty}));
  await shoot(c.page, 'simple-existing-flag-removed');
  bag.flagRemovedErrors = c.run.errors;
  await c.context.close();
  console.log('simpleexisting done');
}

// ---- stops: the four opening stops, with the flag (from the map card) and without (the regular launch) ------------------------
if (only.includes('stops')) {
  const bag = report.stops = {};
  const STATE = `(() => { const q = s => document.querySelector(s), intro = q('.game-screen .racing-intro'), help = q('.game-screen .catch-help'), alpine = q('.game-screen[data-alpine-phase]'),
    frame = q('.game-screen iframe.boar-game-frame'); let boar = null; try { boar = frame?.contentDocument?.querySelector('#game')?.dataset.mode ?? null; } catch {}
    return {racingIntro: intro ? intro.isConnected : null, catchHelp: help ? !help.hidden : null, alpinePhase: alpine?.dataset.alpinePhase ?? null, boarMode: boar, active: window.__island.engine.isMinigameActive()}; })()`;
  for (const id of ['islandRacing', 'alpineRush', 'boarDefense', 'catchCriminal']) {
    for (const flag of ['on', 'off']) {
      const t = await open(servers.branch, flag === 'on' ? '&simpleCity=1' : '&openStages=1', {prepare: flag === 'off'});
      const {page} = t;
      if (flag === 'on') { await page.click(`#simple-city [data-city-venue="${id}"]`); await page.click('#simple-city [data-city-play]'); }
      else await page.evaluate(id => { const {engine, games, ui} = window.__island; if (!engine.state.instructionsSeen.includes(id)) engine.state.instructionsSeen.push(id); ui.closeModal(); games.launch(id, undefined, 1, undefined, {attempts: 0, lite: false, howToDone: true}); }, id);
      await page.waitForSelector(`.game-screen[data-game="${id}"]`, {timeout: 60000});
      // the shell countdown, then the game's own loading: sample the opening state for up to 40 s
      const samples = [];
      for (let i = 0; i < 16; i++) { await page.waitForTimeout(2500); samples.push(await page.evaluate(STATE)); }
      await shoot(page, `stop-${id}-${flag}`);
      bag[`${id}:${flag}`] = {last: samples.at(-1), sawRacingIntro: samples.some(x => x.racingIntro), sawCatchHelp: samples.some(x => x.catchHelp), alpinePhases: [...new Set(samples.map(x => x.alpinePhase))], boarModes: [...new Set(samples.map(x => x.boarMode))], errors: t.run.errors};
      await t.context.close();
      console.log('stops', id, flag, JSON.stringify(bag[`${id}:${flag}`]));
    }
  }
}

// ---- kits: soccer and basketball --------------------------------------------------------------------------------------------
if (only.includes('kits')) {
  report.kits = {};
  for (const game of games) {
    const rows = {};
    for (const [label, server, query] of [['main', 'main', ''], ['main2', 'main', ''], ['off', 'branch', ''], ['v2', 'branch', '&kitsV2=1'], ['v2v1', 'branch', '&kitsV2=1&kitsV1=1&kitsV1Pair=4']]) {
      const t = await open(servers[server], '&quality=2' + query, {seeded: true});
      await t.page.evaluate(id => { const {engine, games} = window.__island; if (!engine.state.instructionsSeen.includes(id)) engine.state.instructionsSeen.push(id); games.launch(id, undefined, 1, undefined, {attempts: 0, lite: false, howToDone: true}); }, game);
      await t.page.waitForFunction(id => document.querySelector('.game-screen')?.dataset.game === id && Boolean(window.__island.games.current), game, {timeout: 120000});
      await t.page.waitForFunction(() => { const p = __v2513Print(); if (!p || p.length < 10) return false; const k = String(p.length);
        if (globalThis.__v2513Last !== k) { globalThis.__v2513Last = k; globalThis.__v2513At = performance.now(); return false; } return performance.now() - globalThis.__v2513At > 8000; }, null, {polling: 500, timeout: 300000});
      await t.page.waitForTimeout(3000);
      const printed = await t.page.evaluate('__v2513Print()');
      await t.page.screenshot({path: path.join(out, `kits-${game}-${label}.jpg`), type: 'jpeg', quality: 85});
      rows[label] = {prints: printed, errors: t.run.errors, kitsV1: [...t.run.requests].filter(r => r.startsWith('assets/kits-v1/')), kitsV2: [...t.run.requests].filter(r => r.includes('kits-v2'))};
      await t.context.close();
      console.log('kits', game, label, printed.length, 'meshes', t.run.errors.length, 'errors');
    }
    const players = rows => rows.filter(r => /athlete|Athlete|body|Body/.test(r));
    const bag = report.kits[game] = {};
    // Mesh rows are not repeatable from load to load (LOD swaps, outline meshes, skin tones drawn while models stream), so the identity
    // check also compares the union of the vertex colours: the kit colours of every team in the scene.
    const palette = rows => [...new Set(rows.flatMap(r => r.split('|')[4].split(' ')))].sort();
    bag.palette = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, palette(v.prints)]));
    const same = (a, b) => JSON.stringify(bag.palette[a]) === JSON.stringify(bag.palette[b]);
    bag.paletteMainRepeatable = same('main', 'main2');
    check(bag, 'paletteMainEqualsOff', same('main', 'off') || same('main2', 'off'), {main: bag.palette.main, off: bag.palette.off});
    check(bag, 'paletteV2OverV1SameAsV2', same('v2', 'v2v1'), {v2: bag.palette.v2, v2v1: bag.palette.v2v1});
    check(bag, 'paletteV2Differs', !same('v2', 'off'));
    bag.mainRepeatable = JSON.stringify(rows.main.prints) === JSON.stringify(rows.main2.prints);
    check(bag, 'mainEqualsOff', JSON.stringify(rows.main.prints) === JSON.stringify(rows.off.prints), {diff: [...new Set(rows.main.prints)].filter(r => !rows.off.prints.includes(r)).slice(0, 6)});
    check(bag, 'v2ChangesKitColours', JSON.stringify(rows.v2.prints) !== JSON.stringify(rows.off.prints));
    check(bag, 'v2OverV1SameAsV2', JSON.stringify(rows.v2v1.prints) === JSON.stringify(rows.v2.prints) && rows.v2v1.kitsV1.length === 0, {kitsV1Requests: rows.v2v1.kitsV1, diff: [...new Set(rows.v2.prints)].filter(r => !rows.v2v1.prints.includes(r)).slice(0, 6), extra: [...new Set(rows.v2v1.prints)].filter(r => !rows.v2.prints.includes(r)).slice(0, 6)});
    bag.offLoadsKitsV2Modules = rows.off.kitsV2;   // imported by the views; with the flag off only kitsV2Enabled() runs
    bag.meshes = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, v.prints.length]));
    bag.playerRows = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, players(v.prints).length]));
    bag.errors = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, v.errors]));
  }
}

await browser.close();
for (const s of Object.values(servers)) await s.close();
// --only runs merge into the file of earlier runs (one scenario per key)
let previous = {}; try { previous = JSON.parse(await readFile(path.join(out, 'browser.json'), 'utf8')); } catch {}
await writeFile(path.join(out, 'browser.json'), JSON.stringify({...previous, ...report}, null, 1) + '\n');
console.log(JSON.stringify(report, (k, v) => (k === 'detail' && typeof v === 'object' ? undefined : v), 1));
