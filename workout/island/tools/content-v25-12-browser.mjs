// Browser check of the v25.12 content wiring (02/12/2026): game transitions, sticker album, wardrobe and logic puzzles, each
// behind its own URL flag (off by default). Real island page, 844x390, SwiftShader WebGL, no network beyond 127.0.0.1.
//
// Three runs per package: `main` (origin/main extracted to --main DIR), `off` (this tree, no flag) and `on` (this tree, flag on).
// `main` and `off` must match exactly: the requested files, a structural fingerprint of the modal root at every step, the
// localStorage keys and values, and page errors. `on` must show the package. Screenshots go next to the JSON.
//
//   git archive -o /tmp/main.tar origin/main workout/island && mkdir /tmp/main && tar -xf /tmp/main.tar -C /tmp/main
//   node workout/island/tools/content-v25-12-browser.mjs --main /tmp/main [--only transitions,stickers] [--out DIR]
import {createServer} from 'node:http';
import {readFile, stat, mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const mainRoot = arg('main') ? path.resolve(arg('main'), 'workout/island') : null;
const out = path.resolve(arg('out', path.join(island, 'verification/content-v25-12')));
const only = arg('only', 'transitions,stickers,wardrobe,puzzles').split(',');
const modes = arg('modes', '') ? arg('modes').split(',') : null;
const chromiumPath = arg('chrome', process.env.CHROMIUM_PATH || '');
const csp = (await readFile(path.join(island, 'index.html'), 'utf8')).match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)[1];

const types = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json'};
async function serve(root) {
  const prefix = '/Bakasun/workout/island/';
  const server = createServer(async (req, res) => {
    try {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (!p.startsWith(prefix)) return res.writeHead(404).end();
      let file = path.resolve(root, p.slice(prefix.length) || '.');
      if (file !== root && !file.startsWith(root + path.sep)) return res.writeHead(404).end();
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      const headers = {'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store'};
      if (file.endsWith('.html')) headers['content-security-policy'] = csp;
      res.writeHead(200, headers).end(await readFile(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return {url: `http://127.0.0.1:${server.address().port}${prefix}`, close: () => { server.closeAllConnections(); return new Promise(r => server.close(r)); }};
}

let chromium;
try { chromium = (await import('playwright')).chromium; }
catch { chromium = (await import(pathToFileURL(path.resolve(path.dirname(process.execPath), '../lib/node_modules/playwright/index.mjs')).href)).chromium; }
const browser = await chromium.launch({headless: true, executablePath: chromiumPath || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server', '--mute-audio', '--disable-background-networking']});

// Structure of the modal root: tags, classes, data-* / aria / role / action attributes and text, no inline style (positions differ by a pixel).
const FINGERPRINT = `(() => {
  const walk = n => {
    if (n.nodeType === 3) { const t = n.textContent.trim(); return t ? '"' + t + '"' : ''; }
    if (n.nodeType !== 1) return '';
    const a = [...n.attributes].filter(x => x.name !== 'style' && !(n.tagName === 'CANVAS' && /^(width|height)$/.test(x.name))).map(x => x.name + '=' + x.value).sort().join(' ');
    return '<' + n.tagName.toLowerCase() + (a ? ' ' + a : '') + '>' + [...n.childNodes].map(walk).join('') + '</>';
  };
  return walk(document.querySelector('#modal-root')) + '|body:' + [...document.body.children].map(n => n.tagName + '.' + n.className).join(',');
})()`;
// island.quality.auto is the frame-rate probe of the device (measured fps, written when the probe ends): left out.
const STORAGE = `JSON.stringify(Object.keys(localStorage).filter(k => k !== 'island.quality.auto').sort().map(k => [k, k === 'island.v1' ? JSON.parse(localStorage[k]) : localStorage[k]]))`;
// island.v1 carries wall-clock stamps; they are masked so two runs can be compared.
const maskSave = s => s.replace(/"(savedAt|lastSeen|lastTick|updatedAt|at|startedAt|createdAt|day|date|seed|nextAt|lastAt|time|now)":\s*("[^"]*"|-?\d+(\.\d+)?)/g, '"$1":0');

async function open(base, query) {
  const context = await browser.newContext({viewport: {width: 844, height: 390}, deviceScaleFactor: 1, serviceWorkers: 'block'});
  await context.route(url => !url.href.startsWith('http://127.0.0.1'), route => route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const run = {requests: new Set(), errors: [], steps: []};
  await context.addInitScript(() => {
    // The same random sequence in every run, so questions and picks can be compared between main and this tree.
    let seed = 20261202; Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.__seedRandom = value => { seed = value; };
    window.__gtSeen = [];
    new MutationObserver(list => { for (const m of list) for (const n of m.addedNodes) if (n.classList?.contains('gt-layer')) window.__gtSeen.push(n.dataset.gt); })
      .observe(document, {childList: true, subtree: true});
  });
  page.on('request', r => { const u = new URL(r.url()); if (u.hostname === '127.0.0.1') run.requests.add(u.pathname.replace('/Bakasun/workout/island/', '')); });
  page.on('pageerror', e => run.errors.push(String(e)));
  await page.goto(base + '?dev=1&bootVideo=0&updateNow=0&progressBoard=0&howTo=0&openStages=1' + query, {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__island && window.__islandBooted, null, {timeout: 90000});
  await page.evaluate(() => {
    const {engine: e, data, games} = window.__island;
    e.setAvatar({...e.state.avatar, created: true}); window.__island.ui.closeModal(); e.skipTutorial?.();
    data.featureFlags.events = false; e.state.money = 5000; e.tick = () => ({ok: true}); games.sound.setMuted(true);
  });
  await page.waitForTimeout(400);
  return {context, page, run};
}
const shoot = (page, name) => page.screenshot({path: path.join(out, name + '.jpg'), type: 'jpeg', quality: 82});
async function step(t, name, shot) {
  t.run.steps.push([name, (await t.page.evaluate(FINGERPRINT)).replaceAll(new URL(t.page.url()).origin, 'ORIGIN')]);
  if (shot) await shoot(t.page, shot);
}
async function finish(t) {
  const storage = maskSave(await t.page.evaluate(STORAGE));
  await t.context.close();
  return {requests: [...t.run.requests].sort(), errors: t.run.errors, steps: t.run.steps, storage};
}

// ---- scenarios -------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async transitions(t, mode) {
    const {page} = t, shots = mode === 'off' || mode === 'on' ? `transitions-${mode}` : null;
    await page.evaluate(() => window.__island.games.menu());
    await step(t, 'menu', shots && shots + '-1-menu');
    await page.click('[data-game="tennis"] [data-action="game-enter"]');
    await page.waitForSelector('[data-game-home="tennis"]');
    await step(t, 'home');
    await page.click('[data-action="game-play"]');
    await page.waitForSelector('[data-action="stage-play"]');
    await step(t, 'stages');
    await page.locator('[data-action="stage-play"]').first().click();
    const understood = page.locator('[data-action="game-understood"]');
    if (await understood.count()) await understood.first().click();
    await page.waitForSelector('.game-screen[data-game="tennis"]');
    const seen = {enter: false, load: false, count: false};
    if (mode === 'on') {
      await page.waitForTimeout(120);
      seen.enter = await page.locator('.gt-layer[data-gt="enter"]').count() > 0;
      await shoot(page, shots + '-2-enter');
      for (let i = 0; i < 40 && !(seen.count && seen.load); i++) {
        seen.load ||= await page.locator('.gt-layer[data-gt="load"]').count() > 0;
        if (!seen.count && await page.locator('.gt-layer[data-gt="count"]').count()) { seen.count = true; await shoot(page, shots + '-3-count'); }
        await page.waitForTimeout(60);
      }
    }
    await page.waitForFunction(() => { const g = window.__island.games; return g.shell && g.shell.starting === false && window.__island.engine.isMinigameActive(); }, null, {timeout: 60000});
    await page.waitForFunction(() => !document.querySelector('.game-screen .gt-layer'), null, {timeout: 60000});
    await page.waitForTimeout(300);
    await step(t, 'game', shots && shots + '-4-game');
    await page.click('.game-screen [data-action="game-pause"]');
    await page.click('[data-action="game-exit"]');
    await page.waitForFunction(() => !window.__island.engine.isMinigameActive() && !document.querySelector('#modal-root').children.length);
    if (mode === 'on') { await page.waitForTimeout(90); seen.back = await page.locator('.gt-layer[data-gt="back"]').count() > 0; await shoot(page, shots + '-5-back'); }
    await page.waitForTimeout(700);
    await step(t, 'city');
    await page.evaluate(() => window.__island.games.showResult('tennis', undefined, {outcome: 'win', stars: 2, money: 30, parts: 0, score: 120, stage: 1}));
    await page.waitForTimeout(800);
    if (mode === 'on') seen.reward = await page.locator('.gt-layer[data-gt="reward"]').count() > 0;
    await step(t, 'result', shots && shots + '-6-result');
    await page.evaluate(() => window.__island.ui.closeModal());
    seen.layers = await page.evaluate(() => [...new Set(window.__gtSeen)]);
    return seen;
  },
  async stickers(t, mode) {
    const {page} = t, on = mode === 'on' || mode === 'guard';
    // The same saved progress in every run: one soccer win with two stages (earns the soccer ball and more).
    await page.evaluate(() => { const e = window.__island.engine; e.state.minigameWins.soccer = 1; e.state.minigameProgress.soccer.stars = [3, 2]; e.save(); });
    await page.waitForTimeout(600);
    if (on) await page.waitForSelector('[data-action="sticker-album"]', {timeout: 30000}).catch(() => {});
    const seen = {button: await page.locator('[data-action="sticker-album"]').count() > 0};
    await step(t, 'city', mode !== 'main' && `stickers-${mode}-1-city`);
    if (!on) return seen;
    await page.click('[data-action="sticker-album"]');
    await page.waitForSelector('.sticker-album');
    seen.tray = await page.locator('.sticker-album-pick').count();
    await shoot(page, `stickers-${mode}-2-album`);
    const pick = page.locator('.sticker-album-pick').first(), id = await pick.getAttribute('data-sticker');
    await pick.click();
    await page.waitForSelector('button.sticker-album-slot[data-state="target"]');
    await shoot(page, `stickers-${mode}-3-target`);
    await page.click('button.sticker-album-slot[data-state="target"]');
    await page.waitForSelector(`.sticker-album-slot[data-state="placed"][data-sticker="${id}"]`);
    await page.waitForTimeout(500);
    await shoot(page, `stickers-${mode}-4-placed`);
    seen.stored = await page.evaluate(() => JSON.parse(localStorage.getItem('island.stickerAlbum.v1')));
    seen.placed = seen.stored?.placedIds?.includes(id);
    for (const tab of ['basketball', 'farm-city']) { await page.click(`.sticker-album-tab[data-page="${tab}"]`); await page.waitForSelector(`[data-sticker-album="${tab}"]`); }
    await shoot(page, `stickers-${mode}-5-page`);
    seen.saveVersion = await page.evaluate(() => JSON.parse(localStorage.getItem('island.v1')).version);
    if (mode === 'guard') seen.guard = await page.evaluate(() => window.__islandSaveGuard?.status?.() ?? null);
    await page.evaluate(() => window.__island.ui.closeModal());
    return seen;
  },
  async wardrobe(t, mode) {
    const {page} = t, on = mode === 'on' || mode === 'guard';
    await page.waitForTimeout(600);
    if (on) await page.waitForSelector('[data-action="wardrobe"]', {timeout: 30000}).catch(() => {});
    const seen = {button: await page.locator('[data-action="wardrobe"]').count() > 0};
    await step(t, 'city', mode !== 'main' && `wardrobe-${mode}-1-city`);
    if (!on) return seen;
    const money0 = await page.evaluate(() => window.__island.engine.state.money);
    await page.click('[data-action="wardrobe"]');
    await page.waitForSelector('.wardrobe');
    await page.waitForTimeout(800);
    await shoot(page, `wardrobe-${mode}-2-open`);
    const buy = async (slot, id) => {
      await page.click(`.wardrobe-tab[data-slot="${slot}"]`); await page.waitForSelector(`[data-wardrobe="${slot}"]`);
      await page.click(`.wardrobe-item[data-item="${id}"]`); await page.waitForSelector(`.wardrobe-item[data-item="${id}"][data-confirm="true"]`);
      if (slot === 'head') await shoot(page, `wardrobe-${mode}-3-confirm`);
      await page.click(`.wardrobe-item[data-item="${id}"]`); await page.waitForSelector(`.wardrobe-item[data-item="${id}"][aria-pressed="true"]`);
    };
    await buy('head', 'sun-cap'); await buy('shoes', 'high-top'); await buy('accessory', 'band-stripe');
    await page.waitForTimeout(1500);
    await shoot(page, `wardrobe-${mode}-4-worn`);
    Object.assign(seen, await page.evaluate(m0 => {
      const {engine, ui} = window.__island; let decals = 0;
      ui.view.avatar.root.traverse(o => { if (o.name === 'wardrobe-v1') decals++; });
      return {spent: Math.round(m0 - engine.state.money), stored: JSON.parse(localStorage.getItem('island.wardrobe.v1')), decals,
        savedMoney: Math.round(JSON.parse(localStorage.getItem('island.v1')).money), saveVersion: JSON.parse(localStorage.getItem('island.v1')).version};
    }, money0));
    if (mode === 'guard') seen.guard = await page.evaluate(() => window.__islandSaveGuard?.status?.() ?? null);
    await page.evaluate(() => window.__island.ui.closeModal());
    // A reload keeps what was bought and worn (own key) and dresses the avatar again.
    await page.reload({waitUntil: 'domcontentloaded'});
    await page.waitForFunction(() => window.__island && window.__islandBooted, null, {timeout: 90000});
    await page.waitForFunction(() => { let n = 0; window.__island.ui.view.avatar?.root?.traverse(o => { if (o.name === 'wardrobe-v1') n++; }); return n > 0; }, null, {timeout: 30000}).catch(() => {});
    seen.afterReload = await page.evaluate(() => { let n = 0; window.__island.ui.view.avatar?.root?.traverse(o => { if (o.name === 'wardrobe-v1') n++; }); return {decals: n, money: Math.round(window.__island.engine.state.money)}; });
    return seen;
  },
};
SCENARIOS.puzzles = async (t, mode) => {
  const {page} = t, on = mode === 'on';
  await page.evaluate(() => { window.__seedRandom(7); window.__island.engine.learningV2.setAge(8); });
  await page.waitForTimeout(300);
  await page.evaluate(async () => { await window.__island.engine.learningV2.prepare(); window.__seedRandom(7); window.__island.learning.start('general'); });
  await page.waitForSelector('.learning-screen, .learning-v3-pick');
  await page.waitForTimeout(1200);
  const seen = {picker: await page.locator('.learning-v3-pick').count() > 0, logicTab: await page.locator('[data-domain="logic"]').count() > 0};
  await step(t, 'learning', mode !== 'main' && `puzzles-${mode}-1-open`);
  if (!on) { await page.evaluate(() => window.__island.ui.closeModal()); return seen; }
  await page.click('[data-domain="logic"]');
  await page.waitForSelector('.logic-board img');
  await page.waitForFunction(() => document.querySelector('.logic-board img')?.complete && document.querySelector('.logic-board img').naturalWidth > 0);
  await shoot(page, `puzzles-${mode}-2-puzzle`);
  seen.first = await page.evaluate(() => { const q = window.__island.engine.learningV2.current().question; return {id: q.id, type: q.topic, age: q.age, answer: q.answer, buttons: document.querySelectorAll('.logic-board .learning-answer').length}; });
  const wrong = (seen.first.answer + 1) % 4;
  await page.click(`.logic-board .learning-answer[data-index="${wrong}"]`);
  await page.waitForTimeout(300);
  seen.retryState = await page.evaluate(() => document.querySelector('.learning-feedback')?.dataset.state);
  await page.click(`.logic-board .learning-answer[data-index="${seen.first.answer}"]`);
  await page.waitForTimeout(400);
  seen.resolved = await page.evaluate(() => document.querySelector('.learning-feedback')?.dataset.state);
  await shoot(page, `puzzles-${mode}-3-answered`);
  await page.click('[data-action="learning-next"]');
  await page.waitForFunction(id => { const q = window.__island.engine.learningV2.current()?.question; return q && q.id !== id && document.querySelector('.logic-board img')?.complete; }, seen.first.id);
  await page.waitForTimeout(400);
  seen.second = await page.evaluate(() => window.__island.engine.learningV2.current().question.id);
  await shoot(page, `puzzles-${mode}-4-next`);
  seen.svgRequests = [...t.run.requests].filter(r => r.includes('logic-puzzles-v1/svg/')).length;
  await page.evaluate(() => window.__island.ui.closeModal());
  return seen;
};
const FLAGS = {transitions: '&gameTransitions=1', stickers: '&stickerAlbum=1', wardrobe: '&wardrobe=1', puzzles: '&logicPuzzles=1&learningV3=1'};
// Extra runs: the package together with the save guard (it must not collide with ?saveGuard=1).
const EXTRA = {stickers: [['guard', '&stickerAlbum=1&saveGuard=1']], wardrobe: [['guard', '&wardrobe=1&saveGuard=1']]};

await mkdir(out, {recursive: true});
const branch = await serve(island), main = mainRoot ? await serve(mainRoot) : null;
const report = {viewport: '844x390 @1', chromium: browser.version(), packages: {}};
try { report.packages = JSON.parse(await readFile(path.join(out, 'report.json'), 'utf8')).packages || {}; } catch {}
for (const pkg of only.filter(p => SCENARIOS[p])) {
  const row = report.packages[pkg] = {};
  for (const [mode, base, query] of [['main', main?.url, ''], ['off', branch.url, ''], ['on', branch.url, FLAGS[pkg]], ...(EXTRA[pkg] || []).map(([m, q]) => [m, branch.url, q])]) {
    if (!base || (modes && !modes.includes(mode))) continue;
    const t = await open(base, query);
    let seen;
    try { seen = await SCENARIOS[pkg](t, mode); } catch (error) { t.run.errors.push('scenario: ' + error.message); await shoot(t.page, `${pkg}-${mode}-error`).catch(() => {}); }
    row[mode] = {...await finish(t), seen};
    console.log(pkg, mode, 'requests', row[mode].requests.length, 'errors', row[mode].errors.length, seen ? JSON.stringify(seen) : '');
  }
  if (row.main && row.off) {
    const same = k => JSON.stringify(row.main[k]) === JSON.stringify(row.off[k]);
    row.mainEqualsOff = {requests: same('requests'), steps: same('steps'), storage: same('storage'), errors: same('errors')};
    if (!row.mainEqualsOff.requests) row.requestDiff = {mainOnly: row.main.requests.filter(r => !row.off.requests.includes(r)), offOnly: row.off.requests.filter(r => !row.main.requests.includes(r))};
    const firstDiff = (a = '', b = '') => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i >= a.length && a.length === b.length ? null : [a.slice(Math.max(0, i - 80), i + 80), b.slice(Math.max(0, i - 80), i + 80)]; };
    if (!row.mainEqualsOff.steps) row.stepDiff = row.main.steps.map(([n, f], i) => [n, firstDiff(f, row.off.steps[i]?.[1])]);
    if (!row.mainEqualsOff.storage) row.storageDiff = firstDiff(row.main.storage, row.off.storage);
    console.log(pkg, 'main = off:', JSON.stringify(row.mainEqualsOff));
  }
  if (row.on && row.off) row.onOnlyRequests = row.on.requests.filter(r => !row.off.requests.includes(r));
  for (const m of Object.keys(row).filter(k => Array.isArray(row[k]?.steps))) if (row[m]) { row[m].requestCount = row[m].requests.length; delete row[m].requests; row[m].steps = row[m].steps.map(([n, f]) => [n, f.length]); }
}
await writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 1) + '\n');
await browser.close(); await branch.close(); await main?.close();
