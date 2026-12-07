// Browser check of v25.17 (07/12/2026), real island page, SwiftShader WebGL, no network beyond 127.0.0.1. Infrastructure copied from
// tools/v25-16-browser.mjs (`main` serves every file this tree changed from origin/main, `branch` serves this tree).
//
//   node workout/island/tools/v25-17-browser.mjs [--only structure,resilience,audio,readable] [--games soccer,hoops] [--out DIR] [--chrome PATH]
//
// structure   without flags the city and an open soccer / basketball game have the same structure as main; ?offlineResilience=0 too.
// resilience  ?offlineResilience=1 / =0: page errors, the save badge role, the guard on (=1) and off (=0). The ten scenarios of the
//             Codex pack run with its own Python runner (design/offline-resilience-v1/tools/run.py, results in verification/v25-17).
// audio       soccer and basketball with ?sportsAudio=1 against no flag: no audio-kit request without the flag; with it the kit loads,
//             unlocks on a tap, plays cues; island.sound=off mutes it; page errors.
// readable    ?readable=1 on a tennis result: the two upgrade-offer buttons are at least 48px tall.
import {createServer} from 'node:http';
import {readFile, stat, mkdir, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(island, '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const out = path.resolve(arg('out', path.join(island, 'verification/v25-17')));
const only = arg('only', 'structure,resilience,audio,readable').split(',');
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

// ---- structure: no flag = main ---------------------------------------------------------------------------------------------------
if (only.includes('structure')) {
  const bag = report.structure = {};
  for (const [name, id] of GAMES) {
    const rows = {};
    for (const [label, server, query] of [['main', 'main', ''], ['off', 'branch', ''], ['resilience0', 'branch', '&offlineResilience=0'], ['audio0', 'branch', '&sportsAudio=0']]) {
      const t = await open(servers[server], query, {seeded: true});
      const {page} = t;
      const city = (await page.evaluate(FINGERPRINT)).replaceAll(/127\.0\.0\.1:\d+/g, 'HOST');
      await launch(page, id);
      await page.waitForSelector(`.game-screen[data-game="${id}"]`, {timeout: 60000});
      await waitActive(page);
      await page.waitForFunction(() => { const s = window.__island.games.current?.session; return !s || s.ready !== false; }, null, {timeout: 300000, polling: 1000}).catch(() => null);
      await page.waitForTimeout(8000);
      rows[label] = {errors: t.run.errors, city, game: await page.evaluate(SKELETON), kit: [...t.run.requests].filter(r => /sports-audio-(wire|v1)/.test(r))};
      console.log('structure', name, label, JSON.stringify({errors: rows[label].errors, kit: rows[label].kit}));
      await t.context.close();
    }
    const b = bag[name] = {};
    for (const label of ['off', 'resilience0', 'audio0']) {
      check(b, label + ':sameCity', rows[label].city === rows.main.city, at(rows.main.city, rows[label].city));
      check(b, label + ':sameGame', rows[label].game === rows.main.game, at(rows.main.game, rows[label].game));
      check(b, label + ':noKitRequest', !rows[label].kit.length, rows[label].kit);
    }
    check(b, 'noPageErrors', Object.values(rows).every(r => !r.errors.length), Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, r.errors])));
  }
}

// ---- resilience: the flag boots, guards and labels the badge ----------------------------------------------------------------------
if (only.includes('resilience')) {
  const bag = report.resilience = {};
  for (const [label, query] of [['off', ''], ['on', '&offlineResilience=1'], ['zero', '&offlineResilience=0'], ['onNoGuard', '&offlineResilience=1&saveGuard=0']]) {
    const t = await open(servers.branch, query);
    const row = await t.page.evaluate(() => ({badgeRole: document.querySelector('.save-badge')?.getAttribute('role') ?? null, guard: Boolean(window.__islandSaveGuard),
      recovery: typeof window.__islandShowBootRecovery === 'function', save: window.__island.engine.save()}));
    row.errors = t.run.errors;
    bag[label] = row;
    console.log('resilience', label, JSON.stringify(row));
    await t.context.close();
  }
  check(bag, 'offUnchanged', !bag.off.badgeRole && !bag.off.guard && !bag.off.recovery && bag.off.save.ok, bag.off);
  check(bag, 'zeroUnchanged', !bag.zero.badgeRole && !bag.zero.guard && !bag.zero.recovery, bag.zero);
  check(bag, 'onGuardAndBadge', bag.on.badgeRole === 'status' && bag.on.guard && bag.on.recovery && bag.on.save.ok, bag.on);
  check(bag, 'onSaveGuardZero', !bag.onNoGuard.guard && bag.onNoGuard.badgeRole === 'status', bag.onNoGuard);
  check(bag, 'noPageErrors', Object.values(bag).every(r => !r.errors?.length));
}

// ---- audio: ?sportsAudio=1 --------------------------------------------------------------------------------------------------------
if (only.includes('audio')) {
  const bag = report.audio = {};
  const STATUS = () => { const s = window.__island.games.current?.session?.snapshot; return JSON.parse(JSON.stringify(s?.audio?.sportsAudio ?? s?.audioMetrics?.sportsAudio ?? null)); };
  for (const [name, id] of GAMES) {
    const rows = {};
    for (const [label, query, sound] of [['off', '', 'on'], ['on', '&sportsAudio=1', 'on'], ['muted', '&sportsAudio=1', 'off']]) {
      const t = await open(servers.branch, query, {mute: false, storage: [['island.sound', sound]]});
      const {page} = t;
      await launch(page, id);
      await page.waitForSelector(`.game-screen[data-game="${id}"]`, {timeout: 60000});
      await waitActive(page);
      await page.waitForFunction(() => { const s = window.__island.games.current?.session; return !s || s.ready !== false; }, null, {timeout: 300000, polling: 1000}).catch(() => null);
      // a real tap on the canvas unlocks audio; then a short stretch of play so events reach the mixer
      const box = await page.$eval('.game-screen canvas', c => { const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      await page.mouse.click(box[0], box[1]);
      await page.waitForTimeout(12000);
      const status = await page.evaluate(STATUS);
      rows[label] = {errors: t.run.errors, kit: [...t.run.requests].filter(r => /sports-audio-(wire|v1)/.test(r)).sort(), status};
      if (label === 'on') await shoot(page, 'audio-' + name);
      // pause / resume and exit go through the wrapper too
      await exitGame(page).catch(e => rows[label].exitError = String(e).split('\n')[0]);
      rows[label].afterExit = t.run.errors.slice();
      console.log('audio', name, label, JSON.stringify(rows[label]));
      await t.context.close();
    }
    const b = bag[name] = rows;
    check(b, 'offNoKitRequest', !rows.off.kit.length && rows.off.status === null, rows.off.kit);
    check(b, 'onKitLoaded', ['minigames/sports-audio-wire.mjs', 'minigames/sports-audio-v1/sports-audio.mjs', 'minigames/sports-audio-v1/catalog.mjs', 'minigames/sports-audio-v1/synthesis.mjs'].every(f => rows.on.kit.includes(f)), rows.on.kit);
    check(b, 'onUnlockedAndPlaying', rows.on.status && rows.on.status.context === 'running' && !rows.on.status.muted && Object.keys(rows.on.status.counts || {}).length > 0, rows.on.status);
    check(b, 'mutedFollowsShell', rows.muted.status && rows.muted.status.muted === true, rows.muted.status);
    check(b, 'noPageErrors', ['off', 'on', 'muted'].every(k => !rows[k].afterExit.length && !rows[k].exitError), Object.fromEntries(['off', 'on', 'muted'].map(k => [k, [rows[k].afterExit, rows[k].exitError]])));
  }
}

// ---- readable: the result buttons -------------------------------------------------------------------------------------------------
const catchCtx = id => `(() => { const map = window.__island.engine.registry.minigames; window.__v2515Want = ${JSON.stringify(id)}; if (map.__v2515) return true;
  const get = map.get.bind(map);
  const wrapped = key => { const rec = get(key); if (key !== window.__v2515Want || !rec) return rec; return Object.create(rec, {start: {value: ctx => { window.__v2515Ctx = ctx; return rec.start(ctx); }}}); };
  try { map.get = wrapped; map.__v2515 = true; } catch {}
  return map.get === wrapped; })()`;
if (only.includes('readable')) {
  const bag = report.readable = {};
  const MEASURE = `(() => { const root = document.querySelector('#modal-root .modal') || document.querySelector('#modal-root'); const smallList = [], uo = [];
    for (const n of root.querySelectorAll('button, a[href], input, select, [role=button]')) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden') continue; const r = n.getBoundingClientRect(); if (!r.width || !r.height) continue;
      if (n.classList.contains('uo-button')) uo.push(Math.round(r.height * 10) / 10);
      if (r.width < 48 || r.height < 48) smallList.push((n.dataset.action || n.className || n.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); }
    return {smallList, uo, readable: document.documentElement.dataset.islandReadable ?? null}; })()`;
  for (const [label, server, query] of [['main', 'main', ''], ['off', 'branch', ''], ['readable', 'branch', '&readable=1'], ['both', 'branch', '&readable=1&hebrewCopy=1']]) {
    const t = await open(servers[server], '&openStages=1' + query);
    const {page} = t;
    await page.evaluate(catchCtx('tennis'));
    await launch(page, 'tennis');
    await page.waitForSelector('.game-screen[data-game="tennis"]'); await waitActive(page);
    const finish = await page.evaluate(() => { const ctx = window.__v2515Ctx, games = window.__island.data.config.minigames.tennis.rules.gamesToWin;
      const r = ctx.finish({outcome: 'win', score: games, tennis: {won: true, gamesFor: games, gamesAgainst: 0, stage: ctx.level, stars: 3, seed: ctx.seed >>> 0, durationSeconds: 75, difficulty: ctx.difficulty}}); return {ok: r.ok, reason: r.reason}; });
    await page.waitForSelector('[data-result="tennis"]', {timeout: 30000}); await page.waitForTimeout(600);
    const row = {finish, ...await page.evaluate(MEASURE), print: (await page.evaluate(FINGERPRINT)).replaceAll(/127\.0\.0\.1:\d+/g, 'HOST'), errors: t.run.errors};
    if (label === 'readable') await shoot(page, 'readable-result');
    bag[label] = {...row, print: undefined};
    bag['_' + label] = row.print;
    console.log('readable', label, JSON.stringify({...row, print: undefined}));
    await t.context.close();
  }
  check(bag, 'offSameAsMain', bag._off === bag._main, at(bag._main, bag._off));
  for (const label of ['readable', 'both']) check(bag, label + ':uoButtons48', bag[label].uo.length === 2 && bag[label].uo.every(h => h >= 48), bag[label].uo);
  check(bag, 'noPageErrors', ['main', 'off', 'readable', 'both'].every(k => !bag[k].errors.length));
  for (const k of ['_main', '_off', '_readable', '_both']) delete bag[k];
}

await browser.close();
for (const s of Object.values(servers)) await s.close();
let previous = {}; try { previous = JSON.parse(await readFile(path.join(out, 'browser.json'), 'utf8')); } catch {}
await writeFile(path.join(out, 'browser.json'), JSON.stringify({...previous, ...report}, null, 1) + '\n');
console.log('checks failing:', FAILS.length ? FAILS.join(', ') : 'none');
