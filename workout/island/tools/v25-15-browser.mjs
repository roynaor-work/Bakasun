// Browser check of v25.15 (06/12/2026): what v25.14 left unchecked, in the real island page, 844x390, SwiftShader WebGL, no network beyond
// 127.0.0.1. Copied from tools/v25-14-browser.mjs (same servers and fingerprint): `main` serves every file this tree changed from origin/main,
// `branch` serves this tree.
//
//   node workout/island/tools/v25-15-browser.mjs [--only cityoff,league,boar,readable,fire,autoq,framing] [--out DIR] [--chrome PATH]
//
// cityoff   main vs this tree without a flag: modal-root and body structure in the city, the games menu, an open game and back; the save.
// league    ?simpleCity=1&simpleCityV2=1 with the racing league on: the race card starts the league's next race, a finished league race
//           shows the v2 result, "שוב" starts the following race, and after the last race of the season the card says the season ended.
// boar      ?simpleCity=1&simpleCityV2=1: boar island from the card, the campaign's own end state, then the v2 result screen.
// readable  ?readable=1 / ?hebrewCopy=1 / both against no flag: page errors, the menu, a game's home, the how-to and a result; text under
//           14 px and targets under 48 px counted on each screen; without a flag the structure equals main.
// fire      the real fire-v24-scene with ?gaitV2=0 and ?gaitV2=1 (tools/fire-ground-v25-15.html): fall, hover and penetration of the friend.
// autoq     ?autoQuality=1 against no flag in the city: the renderer's pixel ratio and the frame times over time.
// framing   ?soccerFraming=2 against no flag in a soccer match: player and ball size on screen, goal posts near the goal, the cues.
import {createServer} from 'node:http';
import {readFile, stat, mkdir, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(island, '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const out = path.resolve(arg('out', path.join(island, 'verification/v25-15')));
const only = arg('only', 'cityoff,league,boar,readable,fire').split(',');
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
      if (rel.endsWith('minigames/fire-v24-scene.mjs')) { const text = body.toString(), at = 'friend={root,mixer,play,mode:null,state,groundFix:data.groundFix||null};'; body = text.includes(at) ? text.replace(at, at + 'globalThis.__v2515Friend=friend;') : text; }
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

// A run's context, caught at the registry record for one game (the engine's own ctx with finish / cancel).
const catchCtx = id => `(() => { const map = window.__island.engine.registry.minigames; window.__v2515Want = ${JSON.stringify(id)}; if (map.__v2515) return true;
  const get = map.get.bind(map);
  const wrapped = key => { const rec = get(key); if (key !== window.__v2515Want || !rec) return rec; return Object.create(rec, {start: {value: ctx => { window.__v2515Ctx = ctx; return rec.start(ctx); }}}); };
  try { map.get = wrapped; map.__v2515 = true; } catch {}
  return map.get === wrapped; })()`;
const waitActive = page => page.waitForFunction(() => { const g = window.__island.games; return g.shell && g.shell.starting === false && window.__island.engine.isMinigameActive(); }, null, {timeout: 120000});
// A finished league race through the engine's own contract (racing-league-result.mjs), the player at `place`.
const LEAGUE_FINISH = `(async place => {
  const ctx = window.__v2515Ctx;
  const v = [...document.querySelectorAll('script[type=module][src]')].map(s => new URL(s.src).searchParams.get('v')).find(Boolean);
  const {getRacingStage} = await import('./minigames/racing-tracks.mjs?v=' + v), {leagueIds} = await import('./minigames/racing-league-result.mjs?v=' + v);
  const stage = {...getRacingStage(ctx.level), ...ctx.league.stageOverride}, ids = leagueIds(stage.opponents), required = stage.laps * 16, won = place <= stage.targetRank;
  const order = ids.filter(x => x !== 'player'); order.splice(place - 1, 0, 'player');
  const max = window.__island.data.config.minigames.islandRacing.maximumSeconds, duration = Math.round(Math.min(max, stage.timeLimit) * .8);
  const raw = {outcome: won ? 'win' : 'lose', score: stage.opponents + 2 - place, racing: {won, stars: won ? Math.max(1, 4 - place) : 0, rank: place, stage: ctx.level, seed: ctx.seed >>> 0,
    durationSeconds: duration, laps: stage.laps, checkpoints: required, requiredCheckpoints: required, finished: true}, league: {order, fastestLapId: 'player'}};
  const before = structuredClone(window.__island.engine.state.islandRacingLeague), money = window.__island.engine.state.money;
  const done = ctx.finish(raw);
  return {ok: done.ok, reason: done.reason, league: done.result?.league ?? null, raceBefore: before.race, raceAfter: window.__island.engine.state.islandRacingLeague.race, moneySame: money === window.__island.engine.state.money};
})`;
const RESULT_V2 = id => `(() => { const d = document.querySelector('[data-result="${id}"][data-simple-city]'); if (!d) return null; const again = d.querySelector('.scv2-again');
  return {v2: d.classList.contains('scv2-result'), heading: d.querySelector('.scv2-heading')?.textContent, notes: [...d.querySelectorAll('.scv2-note')].map(n => n.textContent),
    againDisabled: again?.disabled ?? null, stars: d.querySelectorAll('.scv2-star.is-earned').length, ribbon: Boolean(d.querySelector('[class*="progress-board"]')),
    targets: [...d.querySelectorAll('button')].map(x => { const b = x.getBoundingClientRect(); return [x.dataset.action || x.className, Math.round(b.width), Math.round(b.height)]; })}; })()`;

// ---- league: the race card with an active racing league (v2) ----------------------------------------------------------------
if (only.includes('league')) {
  const bag = report.league = {};
  const t = await open(servers.branch, '&simpleCity=1&simpleCityV2=1', {prepare: false});
  const {page} = t;
  const league0 = await page.evaluate(() => ({enabled: window.__island.engine.racingLeague.enabled(), only: window.__island.games.racingLeagueOnly(), v2: Boolean(window.__island.games.simpleCityV2),
    next: window.__island.engine.racingLeague.next(), state: structuredClone(window.__island.engine.state.islandRacingLeague)}));
  bag.leagueAtStart = {enabled: league0.enabled, only: league0.only, v2: league0.v2, race: league0.state?.race, season: league0.state?.season, total: league0.next?.total};
  check(bag, 'leagueActive', league0.enabled && league0.only && league0.v2 && league0.next, bag.leagueAtStart);
  await page.evaluate(catchCtx('islandRacing'));
  const save0 = await page.evaluate(SAVE);
  for (let round = 0; round < 2; round++) {
    if (round === 0) { await page.click('#simple-city [data-city-venue="islandRacing"]'); await page.click('#simple-city [data-city-play]'); }
    else await page.click('[data-result="islandRacing"] .scv2-again');
    await page.waitForSelector('.game-screen[data-game="islandRacing"][data-simple-city]', {timeout: 60000});
    await waitActive(page);
    const launched = await page.evaluate(() => ({league: document.querySelector('.game-screen').dataset.league ?? null, heading: document.querySelector('.game-screen h2')?.textContent,
      ctxLeague: window.__v2515Ctx?.league ? {stage: window.__v2515Ctx.league.stage, race: window.__v2515Ctx.league.race} : null, simple: window.__v2515Ctx?.simpleCity}));
    check(bag, `round${round}:launchedLeagueRace`, launched.league === 'true' && launched.ctxLeague && launched.simple === true && launched.ctxLeague.race === league0.state.race + round, launched);
    if (round === 0) await shoot(page, 'league-race');
    const fin = await page.evaluate(LEAGUE_FINISH + '(1)');
    check(bag, `round${round}:finishAccepted`, fin.ok && fin.raceAfter === fin.raceBefore + 1 && fin.moneySame && fin.league, fin);
    await page.waitForSelector('[data-result="islandRacing"][data-simple-city]', {timeout: 30000});
    const res = await page.evaluate(RESULT_V2('islandRacing'));
    check(bag, `round${round}:v2Result`, res?.v2 && res.heading === 'הצלחת' && res.againDisabled === false && !res.ribbon && res.targets.every(([, w, h]) => w >= 48 && h >= 48), res);
    if (round === 0) await shoot(page, 'league-result');
  }
  // the last race of the season: the result says the season ended and "שוב" is off; the card then says the same
  await page.click('[data-result="islandRacing"] [data-action="game-exit"]');
  await page.waitForTimeout(300);
  const total = await page.evaluate(() => { const l = window.__island.engine.state.islandRacingLeague, n = window.__island.engine.racingLeague.next(); return n?.total ?? null; });
  await page.evaluate(total => { window.__island.engine.state.islandRacingLeague.race = total - 1; }, total);
  await page.click('#simple-city [data-city-venue="islandRacing"]'); await page.click('#simple-city [data-city-play]');
  await page.waitForSelector('.game-screen[data-game="islandRacing"][data-simple-city]', {timeout: 60000});
  await waitActive(page);
  const last = await page.evaluate(LEAGUE_FINISH + '(1)');
  await page.waitForSelector('[data-result="islandRacing"][data-simple-city]', {timeout: 30000});
  const lastRes = await page.evaluate(RESULT_V2('islandRacing'));
  check(bag, 'lastRace:seasonEndedOnResult', last.ok && lastRes?.againDisabled === true && lastRes.notes.includes('העונה הסתיימה'), {last, lastRes});
  await shoot(page, 'league-season-ended-result');
  await page.click('[data-result="islandRacing"] [data-action="game-exit"]');
  await page.waitForTimeout(300);
  await page.click('#simple-city [data-city-venue="islandRacing"]'); await page.click('#simple-city [data-city-play]');
  await page.waitForTimeout(800);
  const card = await page.evaluate(() => ({feedback: document.querySelector('#simple-city dialog[open]')?.textContent?.replace(/\s+/g, ' ').trim(), active: window.__island.engine.isMinigameActive(), modal: document.querySelector('#modal-root').children.length}));
  check(bag, 'lastRace:cardSaysSeasonEnded', !card.active && card.modal === 0 && /העונה הסתיימה/.test(card.feedback || ''), card);
  await shoot(page, 'league-season-ended-card');
  const save1 = await page.evaluate(SAVE);
  check(bag, 'islandFieldsUntouched', JSON.stringify([save0.money, save0.progress, save0.highScores, save0.wins]) === JSON.stringify([save1.money, save1.progress, save1.highScores, save1.wins]), fieldDiff(save0, save1));
  bag.errors = t.run.errors;
  check(bag, 'noPageErrors', !t.run.errors.length, t.run.errors);
  await t.context.close();
  console.log('league done');
}

// ---- boar: boar island from the card and its own end state (v2) ---------------------------------------------------------------
if (only.includes('boar')) {
  const bag = report.boar = {};
  for (const end of ['dead', 'win']) {
    const t = await open(servers.branch, '&simpleCity=1&simpleCityV2=1', {prepare: false});
    const {page} = t;
    await page.click('#simple-city [data-city-venue="boarDefense"]'); await page.click('#simple-city [data-city-play]');
    await page.waitForSelector('.game-screen[data-game="boarDefense"][data-simple-city]', {timeout: 60000});
    // the frame is read through the page (same origin), so a frame that is replaced (the loading rescue restarts a slow start) is followed
    const FRAME = `(() => { const f = document.querySelector('.game-screen iframe.boar-game-frame'); let mode = null; try { mode = f?.contentDocument?.querySelector('#game')?.dataset.mode ?? null; } catch {}
      return {frames: document.querySelectorAll('iframe.boar-game-frame').length, ready: Boolean(f?.contentWindow?.__boarIsland?.ready), mode}; })()`;
    for (let i = 0; i < 180; i++) { const r = await page.evaluate(FRAME); if (r.ready && r.mode) break; await page.waitForTimeout(1000); }
    await page.waitForTimeout(3000);
    const modes = [await page.evaluate(FRAME)];
    // the campaign's own end: a real defeat (hp to zero) is not reachable from outside the frame's module, so the end state the watcher
    // reads (data-mode and #wave-stats) is set the way the frame sets it.
    await page.evaluate(end => { const d = document.querySelector('.game-screen iframe.boar-game-frame').contentDocument, g = d.querySelector('#game'), s = d.querySelector('#wave-stats');
      if (end === 'win') { s.hidden = false; g.dataset.mode = 'shop'; } else g.dataset.mode = 'dead'; }, end);
    let res = null;
    try { await page.waitForSelector('[data-result="boarDefense"][data-simple-city]', {timeout: 15000}); res = await page.evaluate(RESULT_V2('boarDefense')); } catch {}
    const after = await page.evaluate(() => ({active: window.__island.engine.isMinigameActive(), frame: Boolean(document.querySelector('iframe.boar-game-frame'))}));
    check(bag, `${end}:v2ResultAfterCampaignEnd`, res?.v2 && res.heading === (end === 'win' ? 'הצלחת' : 'סיימת') && !after.active && !after.frame && !res.ribbon, {res, after, modes});
    await shoot(page, `boar-${end}-result`);
    if (res) { await page.click('[data-result="boarDefense"] [data-action="game-exit"]'); await page.waitForTimeout(400); }
    const back = await page.evaluate(() => ({map: !document.querySelector('#simple-city').hidden, modal: document.querySelector('#modal-root').children.length, inert: document.querySelector('#simple-city').inert}));
    check(bag, `${end}:backToMap`, back.map && back.modal === 0 && !back.inert, back);
    bag[end + ':errors'] = t.run.errors;
    check(bag, `${end}:noPageErrors`, !t.run.errors.length, t.run.errors);
    await t.context.close();
  }
  console.log('boar done');
}

// ---- readable / hebrewCopy ------------------------------------------------------------------------------------------------------
if (only.includes('readable')) {
  const bag = report.readable = {};
  const MEASURE = `(() => { const root = document.querySelector('#modal-root .modal') || document.querySelector('#modal-root'); let small = 0, smallTargets = 0, texts = 0, targets = 0; const smallList = [];
    for (const n of root.querySelectorAll('*')) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden') continue; const r = n.getBoundingClientRect(); if (!r.width || !r.height) continue;
      if ([...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())) { texts++; if (parseFloat(cs.fontSize) < 14) small++; }
      if (n.matches('button, a[href], input, select, [role=button]')) { targets++; if (r.width < 48 || r.height < 48) { smallTargets++; smallList.push((n.dataset.action || n.className || n.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); } } }
    return {texts, small, targets, smallTargets, smallList, readable: document.documentElement.dataset.islandReadable ?? null, buttons: [...root.querySelectorAll('button')].map(b => b.textContent.trim()).filter(Boolean).slice(0, 12)}; })()`;
  const rows = {};
  for (const [label, server, query] of [['main', 'main', ''], ['off', 'branch', ''], ['readable', 'branch', '&readable=1'], ['hebrewCopy', 'branch', '&hebrewCopy=1'], ['both', 'branch', '&readable=1&hebrewCopy=1']]) {
    const t = await open(servers[server], '&openStages=1' + query);
    const {page} = t, row = rows[label] = {};
    await page.evaluate(() => window.__island.games.menu()); await page.waitForTimeout(400);
    row.menu = await page.evaluate(MEASURE); row.menuPrint = (await page.evaluate(FINGERPRINT)).replaceAll(/127\.0\.0\.1:\d+/g, 'HOST');
    if (label !== 'main') await shoot(page, `readable-${label}-menu`);
    await page.evaluate(() => window.__island.games.gameHome('tennis')); await page.waitForTimeout(400);
    row.home = await page.evaluate(MEASURE); row.homePrint = (await page.evaluate(FINGERPRINT)).replaceAll(/127\.0\.0\.1:\d+/g, 'HOST');
    if (label !== 'main') await shoot(page, `readable-${label}-home`);
    await page.evaluate(() => window.__island.games.intro('tennis')); await page.waitForTimeout(400);
    row.howto = await page.evaluate(MEASURE); row.howtoPrint = (await page.evaluate(FINGERPRINT)).replaceAll(/127\.0\.0\.1:\d+/g, 'HOST');
    if (label !== 'main') await shoot(page, `readable-${label}-howto`);
    // a result: one tennis run finished through the engine's own finish
    await page.evaluate(catchCtx('tennis'));
    await page.evaluate(() => { const {engine, games, ui} = window.__island; if (!engine.state.instructionsSeen.includes('tennis')) engine.state.instructionsSeen.push('tennis'); ui.closeModal(); games.launch('tennis', undefined, 1, undefined, {attempts: 0, lite: false, howToDone: true}); });
    await page.waitForSelector('.game-screen[data-game="tennis"]'); await waitActive(page);
    row.finish = await page.evaluate(() => { const ctx = window.__v2515Ctx, games = window.__island.data.config.minigames.tennis.rules.gamesToWin;
      const r = ctx.finish({outcome: 'win', score: games, tennis: {won: true, gamesFor: games, gamesAgainst: 0, stage: ctx.level, stars: 3, seed: ctx.seed >>> 0, durationSeconds: 75, difficulty: ctx.difficulty}}); return {ok: r.ok, reason: r.reason}; });
    await page.waitForSelector('[data-result="tennis"]', {timeout: 30000}); await page.waitForTimeout(600);
    row.result = await page.evaluate(MEASURE); row.resultPrint = (await page.evaluate(FINGERPRINT)).replaceAll(/127\.0\.0\.1:\d+/g, 'HOST');
    if (label !== 'main') await shoot(page, `readable-${label}-result`);
    row.errors = t.run.errors;
    await t.context.close();
    console.log('readable', label, JSON.stringify({menu: row.menu, home: row.home, howto: row.howto, result: row.result, errors: row.errors.length}));
  }
  for (const s of ['menu', 'home', 'howto', 'result']) check(bag, 'offEqualsMain:' + s, rows.main[s + 'Print'] === rows.off[s + 'Print'], (() => { const a = rows.main[s + 'Print'], b = rows.off[s + 'Print']; let k = 0; while (k < a.length && a[k] === b[k]) k++; return {at: k, main: a.slice(Math.max(0, k - 150), k + 200), off: b.slice(Math.max(0, k - 150), k + 200)}; })());
  for (const label of Object.keys(rows)) check(bag, label + ':noPageErrors', !rows[label].errors.length, rows[label].errors);
  for (const label of ['readable', 'both']) check(bag, label + ':cssOn', rows[label].menu.readable === '1', rows[label].menu.readable);
  check(bag, 'hebrewCopy:wordsChanged', JSON.stringify(rows.hebrewCopy.home.buttons) !== JSON.stringify(rows.off.home.buttons) || JSON.stringify(rows.hebrewCopy.howto.buttons) !== JSON.stringify(rows.off.howto.buttons), {off: [rows.off.home.buttons, rows.off.howto.buttons], hebrewCopy: [rows.hebrewCopy.home.buttons, rows.hebrewCopy.howto.buttons]});
  bag.counts = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, Object.fromEntries(['menu', 'home', 'howto', 'result'].map(s => [s, {texts: v[s].texts, under14: v[s].small, targets: v[s].targets, under48: v[s].smallTargets, under48List: v[s].smallList}]))]));
  bag.buttons = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, {home: v.home.buttons, howto: v.howto.buttons, result: v.result.buttons}]));
}

// ---- fire: the friend in the real fire-v24-scene, ?gaitV2=0 vs ?gaitV2=1 --------------------------------------------------------
if (only.includes('fire')) {
  const bag = report.fire = {};
  // before = ?gaitV2=0 (this tree); mainGaitV2 = ?gaitV2=1 with origin/main's fire-v24-scene (v25.14 wiring); gaitV2 = ?gaitV2=1 with this tree
  const configs = [['before', 'branch', '0'], ['mainGaitV2', 'main', '1'], ['gaitV2', 'branch', '1']];
  for (const [label, server, flag] of configs) {
    for (const fireLevels of [false, true]) {
      const context = await browser.newContext({viewport: {width: 844, height: 390}, deviceScaleFactor: 1, serviceWorkers: 'block'});
      await context.route(url => !url.href.startsWith('http://127.0.0.1'), route => route.abort());
      const page = await context.newPage(); page.setDefaultTimeout(1200000);
      const errors = []; page.on('pageerror', e => errors.push(String(e).split('\n')[0]));
      await page.goto(servers[server].url + 'tools/fire-ground-v25-15.html?gaitV2=' + flag);
      await page.waitForFunction(() => globalThis.__v2515Ready, null, {timeout: 120000});
      for (const level of fireLevels ? [3, 9] : [3, 9, 21]) {
        const r = await page.evaluate(o => globalThis.__v2515Run(o), {level, fireLevels});
        const key = `${label}:${fireLevels ? 'floors' : 'entry'}:${level}`;
        const peak = r.series.length ? Math.max(...r.series.map(x => x[2])) : null, low = r.series.length ? Math.min(...r.series.map(x => x[2])) : null;
        const pelvis = r.series.length ? [Math.min(...r.series.map(x => x[3])), Math.max(...r.series.map(x => x[3]))] : null;
        bag[key] = {frames: r.frames, finished: r.finished, rooms: r.rooms, probe: r.probe, groundFix: r.groundFix, counts: r.counts, eligible: r.eligible, first: r.first,
          soleMin: low, soleMax: peak, pelvisRange: pelvis, framesAbove10cm: r.series.filter(x => x[2] > .1).length, framesBelow25mm: r.series.filter(x => x[2] < -.025).length, errors: errors.slice()};
        console.log('fire', key, JSON.stringify(bag[key]));
      }
      await context.close();
    }
  }
  const sum = label => Object.entries(bag).filter(([k]) => k.startsWith(label + ':')).reduce((a, [, v]) => { for (const k of Object.keys(v.counts)) a[k] = (a[k] || 0) + v.counts[k];
    a.eligible = (a.eligible || 0) + v.eligible; a.framesAbove10cm = (a.framesAbove10cm || 0) + v.framesAbove10cm; a.framesBelow25mm = (a.framesBelow25mm || 0) + v.framesBelow25mm;
    a.soleMax = Math.max(a.soleMax ?? -1, v.soleMax ?? -1); a.soleMin = Math.min(a.soleMin ?? 1, v.soleMin ?? 1); a.pelvisMin = Math.min(a.pelvisMin ?? 9, v.pelvisRange?.[0] ?? 9); return a; }, {});
  bag.total = Object.fromEntries(configs.map(([label]) => [label, sum(label)]));
  check(bag, 'gaitV2NoWorse', ['fall', 'hover', 'penetration'].every(k => bag.total.gaitV2[k] <= bag.total.before[k]), bag.total);
  check(bag, 'groundFixOnlyWithFlag', Object.entries(bag).filter(([k]) => /:(entry|floors):/.test(k)).every(([k, v]) => !v.probe || v.groundFix === !k.startsWith('before:')));
}

// ---- autoq: ?autoQuality=1 in the city (design/phone-perf-v1 in view/island-view.mjs) ----------------------------------------------
if (only.includes('autoq')) {
  const bag = report.autoq = {};
  const SERIES = `(() => { const v = window.__island.view, m = v.metrics(), gl = v.renderer.getContext(); const s = v.samples || [];
    const spans = s.slice(1).map((t, i) => t - s[i]).sort((a, b) => a - b); const q = f => spans.length ? +spans[Math.min(spans.length - 1, Math.ceil(spans.length * f) - 1)].toFixed(1) : null;
    return {t: Math.round(performance.now()), dpr: m.pixelRatio, level: m.autoQuality ?? null, quality: m.quality, fps: m.fps, median: q(.5), p90: q(.9), buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], css: [v.canvas.clientWidth, v.canvas.clientHeight]}; })()`;
  const runs = [['main', 'main', '', 2], ['off', 'branch', '', 2], ['on', 'branch', '&autoQuality=1', 2], ['on-dsf1', 'branch', '&autoQuality=1', 1], ['renderQ', 'branch', '&autoQuality=1&renderQ=mid', 2]];
  for (const [label, server, query, dsf] of runs) {
    const context = await browser.newContext({viewport: {width: 844, height: 390}, deviceScaleFactor: dsf, serviceWorkers: 'block', hasTouch: true});
    await context.route(url => !url.href.startsWith('http://127.0.0.1'), route => route.abort());
    const page = await context.newPage(); page.setDefaultTimeout(120000);
    const errors = [], requests = []; page.on('pageerror', e => errors.push(String(e).split('\n')[0])); page.on('request', r => { if (r.url().includes('auto-quality')) requests.push(new URL(r.url()).pathname); });
    // ?quality=high keeps the view's own light switch (fps < 27) out of the way, so the series shows the autoQuality steps alone
    await page.goto(servers[server].url + '?dev=1&bootVideo=0&updateNow=0&progressBoard=0&autoIdleMs=86400000&quality=high' + query, {waitUntil: 'domcontentloaded'});
    await page.waitForFunction(() => window.__island && window.__islandBooted, null, {timeout: 120000});
    await page.evaluate(() => { const {engine: e, ui, games} = window.__island; e.tick = () => ({ok: true}); games.sound.setMuted(true); e.setAvatar({...e.state.avatar, created: true}); ui.closeModal(); e.skipTutorial?.(); });
    const series = [];
    for (let i = 0; i < 30; i++) { series.push(await page.evaluate(SERIES)); await page.waitForTimeout(1000); }
    // hidden / paused: the controller stops sampling (no step while the city is not drawn)
    await page.evaluate(() => { window.__island.view.paused = true; });
    const pausedAt = await page.evaluate(SERIES); await page.waitForTimeout(6000); const pausedAfter = await page.evaluate(SERIES);
    await page.evaluate(() => { window.__island.view.paused = false; });
    await shoot(page, 'autoq-' + label);
    bag[label] = {dsf, series, paused: {at: pausedAt, after: pausedAfter}, moduleRequests: requests, errors};
    console.log('autoq', label, JSON.stringify(series.map(x => [x.dpr, x.level, x.median, x.p90])), 'paused', pausedAt.dpr, pausedAfter.dpr, 'requests', requests.length, 'errors', errors.length);
    await context.close();
  }
  const dprs = label => [...new Set(bag[label].series.map(x => x.dpr))];
  check(bag, 'offNeverLoadsModule', bag.off.moduleRequests.length === 0 && bag.main.moduleRequests.length === 0, {off: bag.off.moduleRequests, main: bag.main.moduleRequests});
  check(bag, 'offDprConstantSameAsMain', JSON.stringify(dprs('off')) === JSON.stringify(dprs('main')) && dprs('off').length === 1, {main: dprs('main'), off: dprs('off')});
  check(bag, 'onStepsDownUnderSlowFrames', bag.on.series.at(-1).dpr < bag.on.series[0].dpr && bag.on.series.at(-1).level > 0, dprs('on'));
  check(bag, 'onFloor', bag['on-dsf1'].series.every(x => x.dpr >= .75), dprs('on-dsf1'));
  check(bag, 'renderQWins', bag.renderQ.moduleRequests.length === 0 && bag.renderQ.series.every(x => x.level === null), {requests: bag.renderQ.moduleRequests, dprs: dprs('renderQ')});
  check(bag, 'noPageErrors', Object.values(bag).every(v => !v.errors?.length));
}

// ---- framing: ?soccerFraming=2 (design/soccer-framing-v2, the release-37 delivery) in the soccer view -----------------------------
if (only.includes('framing')) {
  const bag = report.framing = {};
  const MEASURE = `(() => { const g = window.__island.games.current, v = g?.session?.debug?.view, m = g?.session?.debug?.model; if (!v || !m) return null; const s = m.snapshot(), W = innerWidth, H = innerHeight;
    const cfg = window.__island.data.config.minigames.soccer, r = cfg.physics?.ballRadius ?? .11, b = s.ball, p = s.players[s.controlled], hx = cfg.pitch.length / 2, gw = cfg.pitch.goalWidth / 2;
    const ball = root => { const a = v.screenPoint(b.x, (b.y || 0) + r, b.z), c = v.screenPoint(b.x, (b.y || 0) - r, b.z); return Math.abs(a.y - c.y); };
    const ballRoot = v.scene.getObjectByName('soccer-ball-root'), feet = v.screenPoint(p.x, 0, p.z), head = v.screenPoint(p.x, 1.8, p.z), ballAt = v.screenPoint(b.x, b.y || 0, b.z);
    const team = s.ball.owner != null ? s.players[s.ball.owner].team : s.ball.lastTeam ?? 0, end = s.attackDir * (team === 1 ? -1 : 1);
    const posts = [-gw, gw].map(z => v.screenPoint(end * hx, cfg.pitch.goalHeight, z)), inside = q => q.front && q.x >= 0 && q.x <= W && q.y >= 0 && q.y <= H;
    return {t: s.time ?? null, phase: s.phase, ballPx: +(ball() * (ballRoot?.scale.x ?? 1) / (window.__v2515BallScale ??= ballRoot?.scale.x ?? 1)).toFixed(2), ballScale: +(ballRoot?.scale.x ?? 0).toFixed(3),
      playerPx: +Math.abs(feet.y - head.y).toFixed(1), ballOnScreen: inside(ballAt), playerOnScreen: inside(feet) && inside(head), goalPosts: posts.filter(inside).length, ballGoalGap: +Math.abs(end * hx - b.x).toFixed(1),
      cues: Boolean(document.querySelector('canvas.soccer-framing-v2-cues')), replaying: g.session.debug.view.replaying}; })()`;
  for (const [label, server, query] of [['main', 'main', ''], ['off', 'branch', ''], ['framing2', 'branch', '&soccerFraming=2'], ['framing2+director', 'branch', '&soccerFraming=2&cameraDirector=1']]) {
    const t = await open(servers[server], '&soccerTier=2' + query, {seeded: true});
    const {page} = t;
    await page.evaluate(() => { const {engine, games} = window.__island; if (!engine.state.instructionsSeen.includes('soccer')) engine.state.instructionsSeen.push('soccer'); games.launch('soccer', undefined, 1, undefined, {attempts: 0, lite: false, howToDone: true}); });
    await page.waitForSelector('.game-screen[data-game="soccer"]', {timeout: 60000});
    await waitActive(page);
    await page.waitForFunction(() => window.__island.games.current?.session?.ready, null, {timeout: 300000, polling: 1000});
    await page.waitForTimeout(4000);
    const rows = [];
    for (let i = 0; i < 40; i++) { const r = await page.evaluate(MEASURE); if (r) rows.push(r); if (i === 6) await shoot(page, 'framing-' + label); await page.waitForTimeout(1000); }
    const director = await page.evaluate(() => window.__island.games.current?.session?.debug?.view?.director);
    const fps = await page.evaluate(() => window.__island.games.current?.session?.debug?.view?.metrics?.()?.fps ?? null);
    const med = a => { const x = [...a].sort((p, q) => p - q); return x.length ? x[Math.floor(x.length / 2)] : null; };
    bag[label] = {samples: rows.length, playerPxMedian: med(rows.map(r => r.playerPx)), ballPxMedian: med(rows.map(r => r.ballPx)), ballScale: [...new Set(rows.map(r => r.ballScale))].slice(0, 8),
      ballOnScreen: rows.filter(r => r.ballOnScreen).length, playerOnScreen: rows.filter(r => r.playerOnScreen).length, nearGoal: rows.filter(r => r.ballGoalGap <= 23).length,
      bothPostsNearGoal: rows.filter(r => r.ballGoalGap <= 23 && r.goalPosts === 2).length, cues: rows.some(r => r.cues), director: director?.enabled ?? director, errors: t.run.errors};
    console.log('framing', label, JSON.stringify(bag[label]));
    await t.context.close();
  }
  check(bag, 'offNoCues', !bag.off.cues && !bag.main.cues);
  check(bag, 'framingCuesOn', bag.framing2.cues && bag['framing2+director'].cues);
  check(bag, 'framingPreferredOverDirector', bag['framing2+director'].director === false, bag['framing2+director'].director);
  check(bag, 'noPageErrors', Object.values(bag).every(v => !v.errors?.length), Object.fromEntries(Object.entries(bag).map(([k, v]) => [k, v.errors])));
}

await browser.close();
for (const s of Object.values(servers)) await s.close();
// --only runs merge into the file of earlier runs (one scenario per key)
let previous = {}; try { previous = JSON.parse(await readFile(path.join(out, 'browser.json'), 'utf8')); } catch {}
await writeFile(path.join(out, 'browser.json'), JSON.stringify({...previous, ...report}, null, 1) + '\n');
console.log(JSON.stringify(report, (k, v) => (k === 'detail' && typeof v === 'object' ? undefined : v), 1));
