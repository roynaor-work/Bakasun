import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {browserCleanup,serveIsland,islandChromium} from './helpers/island-browser.mjs';
import {loadData} from '../workout/island/engine/load-data.mjs';
import {createEngine} from '../workout/island/engine/engine.mjs';

/** Real Chromium, phone landscape (844x390, touch), one browser profile: two tabs of the island and a read that
 * fails on purpose. With `?saveGuard=1` the coins in the save are never overwritten; without it the finding shows.
 * Opt in with ISLAND_SAVE_GUARD_BROWSER=1 (or ISLAND_CSP_BROWSER=1), like the other browser suites. */
const enabled = process.env.ISLAND_SAVE_GUARD_BROWSER === '1' || process.env.ISLAND_CSP_BROWSER === '1';
const gpuArgs = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

const data = await loadData(new URL('../workout/island/', import.meta.url), async url => ({ok: true, json: async () => JSON.parse(await readFile(url, 'utf8'))}));
function synthetic() {
  const map = new Map(), storage = {getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v))};
  const engine = createEngine(data, {storage});
  engine.skipTutorial(); engine.state.money = 4871; engine.save();
  return map.get('island.v1');
}
/** Makes the first localStorage.getItem('island.v1') of this tab throw, as a flaky storage would. */
const failFirstRead = () => {
  const real = Storage.prototype.getItem; let once = true;
  Storage.prototype.getItem = function (key) { if (key === 'island.v1' && once) { once = false; throw new DOMException('injected read failure', 'UnknownError'); } return real.call(this, key); };
};
const coins = page => page.evaluate(() => JSON.parse(localStorage.getItem('island.v1')).money);
const booted = page => page.waitForFunction(() => window.__islandBooted && window.__island?.engine, null, {timeout: 120000});

test('two tabs and a failed read in a real browser: the guard keeps the 4,871 coins', {skip: !enabled}, async t => {
  const defer = browserCleanup(t);
  const chromium = await islandChromium(), server = await serveIsland('/workout/island/');
  defer(() => server.close());
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: gpuArgs});
  defer(() => browser.close());
  const saved = synthetic();
  const open = async () => {
    const context = await browser.newContext({viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true, deviceScaleFactor: 1});
    defer(() => context.close());
    const seed = await context.newPage();
    await seed.goto(server.url + 'release.json');
    await seed.evaluate(raw => { localStorage.clear(); localStorage.setItem('island.v1', raw); }, saved);
    await seed.close();
    return context;
  };
  const tab = async (context, query, {failRead = false} = {}) => {
    const page = await context.newPage(); page.setDefaultTimeout(120000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    if (failRead) await page.addInitScript(failFirstRead);
    await page.goto(server.url + '?dev=1' + query, {waitUntil: 'domcontentloaded'});
    await booted(page);
    return {page, errors};
  };

  // Without the flag (the finding): the failed read opens the default city and its save replaces the coins.
  const before = await open();
  const plain = await tab(before, '', {failRead: true});
  await plain.page.evaluate(() => window.__island.engine.save());
  const overwritten = await coins(plain.page);
  assert.ok(overwritten >= 1200 && overwritten < 1300, 'ordinary path: the starting city replaced the 4,871 coins: ' + overwritten);
  await before.close();

  // With the flag: tab A reads with a failure, tab B opens beside it in the same profile.
  const context = await open();
  const a = await tab(context, '&saveGuard=1', {failRead: true});
  const statusA = await a.page.evaluate(() => ({storage: window.__island.engine.storageStatus, guard: window.__islandSaveGuard.status(), save: window.__island.engine.save(), money: window.__island.engine.state.money}));
  assert.equal(statusA.storage.reason, 'reason.storage'); assert.equal(statusA.guard.owner, true);
  assert.equal(statusA.save.ok, false); assert.ok(statusA.money < 1300);
  await a.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.equal(await coins(a.page), 4871, 'tab A never wrote its default city');

  const b = await tab(context, '&saveGuard=1');
  const statusB = await b.page.evaluate(() => { const e = window.__island.engine; e.state.money += 100; return {money: e.state.money, save: e.save(), guard: window.__islandSaveGuard.status()}; });
  assert.ok(statusB.money >= 4971 && statusB.money < 5100, 'tab B read the real save'); assert.equal(statusB.guard.owner, false);
  assert.equal(statusB.guard.readOnly, 'writer-busy'); assert.equal(statusB.save.ok, false);
  assert.equal(await coins(b.page), 4871, 'the tab without the lock does not write');

  // Touch on the page (a tap on the city) must not change anything either.
  await b.page.touchscreen.tap(422, 195); await a.page.touchscreen.tap(422, 195);
  await b.page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  assert.equal(await coins(b.page), 4871);

  // Tab A closes: a new tab takes the lock, reads the save and writes its progress.
  await a.page.close(); await b.page.close();
  const c = await tab(context, '&saveGuard=1');
  const statusC = await c.page.evaluate(() => { const e = window.__island.engine; e.state.money += 10; return {save: e.save(), guard: window.__islandSaveGuard.status()}; });
  assert.equal(statusC.guard.owner, true); assert.equal(statusC.save.ok, true);
  const finalCoins = await coins(c.page);
  assert.ok(finalCoins >= 4881 && finalCoins < 5000, 'the owner tab saved: ' + finalCoins);
  const copies = await c.page.evaluate(() => window.__islandSaveGuard.backups());
  assert.equal(copies[0].key, 'island.v1');

  // Export and import of the checksummed file (functions only): the round trip changes nothing.
  const file = await c.page.evaluate(async () => {
    const text = await window.__islandSaveGuard.exportText();
    const result = await window.__islandSaveGuard.importText(text);
    return {head: text.slice(0, 15), changed: result.changed, guard: window.__islandSaveGuard.status().readOnly};
  });
  assert.equal(file.head, 'island-save-v1.'); assert.deepEqual(file.changed, []); assert.equal(file.guard, null);
  for (const run of [plain, a, b, c]) assert.deepEqual(run.errors, []);
});
