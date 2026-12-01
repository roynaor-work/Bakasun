import assert from 'node:assert/strict';
import {
  appPath, assertSave, cold, fullButton, install, newOpen, offline, online, openPanel,
  readPanel, readStages, snapshot, until, waitRelease, watchPanel, worker,
} from './browser.mjs';
import {CURRENT, OLDER, PREFIX, sha} from './server.mjs';

const gameButton = '.offline-pack[data-game="boar"] [data-action="offline-pack-download"]';
const manifestPath = 'offline-manifest.json';
const critical = 'app.mjs';
const versioned = (version, flags = 'v25=1') => PREFIX + 'offline-sw.js?v=' + version + '&' + flags;
const fresh = event => new URLSearchParams(event.query).has('v25fresh');
const appTarget = event => event.live === CURRENT && event.path === critical;
const selector = page => page.locator(fullButton);
const waitIdle = page => until(async () => (await readPanel(page))?.busy === false, 'panel unlocked');
const fileList = (d, version) => d.server.manifest(version).games.boar;

async function packageCount(d, version) {
  return d.probe.evaluate(async ({version, paths, root}) => {
    const name = 'island-assets-' + version;
    if (!(await caches.has(name))) return 0;
    const cache = await caches.open(name);
    const stored = new Set((await cache.keys()).map(entry => new URL(entry.url).pathname));
    return paths.filter(path => stored.has(root + path)).length;
  }, {version, paths: fileList(d, version), root: PREFIX});
}

async function fullSetup(d, from, to) {
  const {page} = await install(d, from);
  d.server.deploy(to);
  await openPanel(page);
  const before = await readPanel(page);
  assert.equal(before.boar, 'ready');
  assert.equal(before.live, to);
  assert.equal(before.differs, 'true');
  await watchPanel(page);
  return {page, before};
}

function selectedEvents(events, filter) {
  return events.filter(filter).map(({path, result, query}) => ({
    path, result, fresh: new URLSearchParams(query).has('v25fresh'),
    probe: path === 'index.html' && new URLSearchParams(query).has('t'),
    forced: new URLSearchParams(query).has('forced'), rescued: new URLSearchParams(query).has('rescued'),
  }));
}

async function interruption(d) {
  const {page} = await install(d, CURRENT, []);
  await openPanel(page);
  const assets = fileList(d, CURRENT);
  d.server.fault(({name}) => assets.slice(4).includes(name) ? {hold: true} : null);
  await page.locator(gameButton).click();
  await until(async () => (await packageCount(d, CURRENT)) >= 3 &&
    d.server.events.some(event => event.result === 'held'), 'cached first assets and held subsequent request');
  const during = await readPanel(page);
  const partial = await packageCount(d, CURRENT);
  assert.ok(partial < assets.length && during.busy);
  await offline(d);
  const end = await until(async () => {
    const panel = await readPanel(page);
    return panel?.boar === 'partial' && !panel.busy && panel;
  }, 'interrupted package reaches its final partial state');
  const failures = await page.evaluate(() => JSON.parse(localStorage.getItem('island.offline.status')).failed);
  assert.ok(failures.length && end.boar === 'partial');
  await page.close();
  const after = await cold(d, CURRENT);
  assertSave(after);
  assert.ok(after.open.booted && after.game.ready);
  assert.equal(after.panel.boar, 'partial');

  await online(d);
  d.server.fault(() => null);
  const resumedPage = await newOpen(d);
  assert.ok(resumedPage.booted, resumedPage.bootError);
  await openPanel(resumedPage.page);
  await resumedPage.page.locator(gameButton).click();
  await until(async () => (await readPanel(resumedPage.page))?.boar === 'ready', 'resumed package ready');
  await waitIdle(resumedPage.page);
  await resumedPage.page.close();
  const resumed = await cold(d, CURRENT);
  assertSave(resumed);
  assert.ok(resumed.open.booted && resumed.game.ready);
  assert.equal(resumed.panel.boar, 'ready');
  return {partial, total: assets.length, during, end, failedCount: failures.length, after, resumed};
}

async function quota(d) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  const session = await d.context.newCDPSession(d.probe);
  const estimate = await d.probe.evaluate(async () => (await navigator.storage.estimate()).usage);
  await session.send('Storage.overrideQuotaForOrigin', {origin: d.server.origin, quotaSize: 1});
  const native = await d.probe.evaluate(async () => {
    try {
      const cache = await caches.open('verification-quota');
      await cache.put('/quota-test', new Response(new Uint8Array(65536)));
      return 'write_succeeded';
    } catch (error) {
      return error.name;
    }
  });
  assert.equal(native, 'QuotaExceededError');
  const nativeErrors = [];
  await page.exposeFunction('verificationCacheWriteError', error => nativeErrors.push(error));
  await page.evaluate(() => {
    const put = Cache.prototype.put;
    Cache.prototype.put = function (...args) {
      return put.apply(this, args).catch(error => {
        void window.verificationCacheWriteError(error.name);
        throw error;
      });
    };
  });
  await selector(page).click();
  await until(() => nativeErrors.includes('QuotaExceededError'), 'QuotaExceededError in app Cache.put');
  await page.waitForURL(url => url.searchParams.get('release') === CURRENT, {waitUntil: 'commit', timeout: 40000});
  await page.waitForFunction(() => Boolean(window.__island?.games));
  await openPanel(page);
  const afterSwitch = await readPanel(page);
  const atSwitch = await snapshot(d, CURRENT);
  const action = await readStages(page);
  await page.close();
  const after = await cold(d, CURRENT);
  assertSave(after);
  return {estimate, quota: 1, native, appQuotaErrors: nativeErrors.length, before, action, afterSwitch, atSwitch, after};
}

async function cutDuringSwitch(d) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  d.server.fault(({name, url}) => {
    if (name === 'offline-sw.js' && url.searchParams.get('v') === CURRENT) return {status: 503};
    if (url.searchParams.has('forced')) return {drop: true};
    return null;
  });
  await selector(page).click();
  await until(() => d.server.events.some(event => event.result === 'cut'), 'network cut on the forced navigation', 40000);
  await offline(d);
  const storage = await snapshot(d, OLDER);
  await page.close();
  const after = await cold(d, OLDER);
  assertSave(after);
  const edge = selectedEvents(d.server.events, event => event.result === 'cut' ||
    (event.path === 'index.html' && fresh(event)) || event.result === 503);
  assert.ok(edge.some(event => event.result === 200 && event.fresh && event.probe));
  assert.ok(edge.some(event => event.result === 'cut' && event.forced));
  return {before, edge, storage, after};
}

async function workers(d) {
  const {page} = await install(d, OLDER);
  const stale = await newOpen(d);
  assert.ok(stale.booted, stale.bootError);
  await stale.page.evaluate(() => { window.__island.ui.selected = 'road'; window.__island.view.paused = true; });
  assert.equal(await worker(stale.page), OLDER);
  await page.bringToFront();
  d.server.deploy(CURRENT);
  await openPanel(page);
  const before = await readPanel(page);
  const prepared = await page.evaluate(async version => {
    const {prefetchRelease} = await import('./ui/offline.mjs');
    const result = await prefetchRelease(version);
    return {total: result.total, failed: result.downloaded.failed};
  }, CURRENT);
  assert.deepEqual(prepared.failed, []);
  d.server.fault(({name, url}) => {
    if (url.pathname === '/__hold-install') return {hold: true};
    if (name === 'offline-sw.js' && url.searchParams.get('v') === CURRENT) {
      return {append: "\nself.addEventListener('install', e => e.waitUntil(fetch('/__hold-install').catch(() => {})));\n"};
    }
    return null;
  });
  const switching = page.evaluate(async version => {
    const {switchRelease} = await import('./ui/offline.mjs');
    return switchRelease(version, {timeoutMs: 50000, reload: () => {}});
  }, CURRENT);
  // Attach a handler now so a navigation failure cannot become an unhandled rejection.
  switching.catch(() => {});
  await until(() => d.server.events.some(event => event.path === '/__hold-install'), 'candidate install barrier', 45000);
  const overlap = await stale.page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    const describe = item => item && {version: new URL(item.scriptURL).searchParams.get('v'), state: item.state};
    return {active: describe(registration.active), installing: describe(registration.installing),
      controller: describe(navigator.serviceWorker.controller)};
  });
  assert.deepEqual(overlap, {active: {version: OLDER, state: 'activated'},
    installing: {version: CURRENT, state: 'installing'}, controller: {version: OLDER, state: 'activated'}});
  d.server.releaseHolds();
  assert.equal(await switching, true);
  await until(async () => (await worker(stale.page)) === CURRENT, 'new controller claims the stale tab');
  const staleHTML = await stale.page.locator('script[src*="/app.mjs"]').getAttribute('src');
  assert.ok(staleHTML.includes(OLDER));
  const freshState = await snapshot(d, CURRENT);
  assert.equal(freshState.appModule, true);
  await page.close();

  // A second, still-running old document asks for its own version again.
  await stale.page.bringToFront();
  await stale.page.evaluate(async url => {
    await Promise.race([
      navigator.serviceWorker.register(url, {updateViaCache: 'none'}),
      new Promise((_, reject) => setTimeout(() => reject(Error('Old worker registration timed out')), 15000)),
    ]);
  }, versioned(OLDER));
  await until(async () => (await worker(stale.page)) === OLDER, 'old tab takes control again');
  const staleState = await until(async () => {
    const state = await snapshot(d, CURRENT);
    return !state.names.includes('island-assets-' + CURRENT) && state;
  }, 'the replacement worker removes the verified -30 cache');
  await offline(d);
  await stale.page.close();
  const after = await cold(d, OLDER);
  assertSave(after);
  return {before, prepared, overlap, staleHTML, freshState, staleState, after};
}

async function missing404(d) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  d.server.fault(({name, live}) => name === critical && live === CURRENT ? {status: 404} : null);
  await selector(page).click();
  await page.waitForURL(url => url.searchParams.get('release') === CURRENT, {waitUntil: 'commit', timeout: 40000});
  await page.waitForURL(url => url.searchParams.has('rescued'), {waitUntil: 'commit', timeout: 30000});
  await until(() => d.server.events.some(event => appTarget(event) && !fresh(event) && event.result === 404), 'boot requested missing module');
  const failedURL = appPath(page.url());
  const storage = await snapshot(d, CURRENT);
  await offline(d);
  await page.close();
  const after = await cold(d, CURRENT);
  assertSave(after);
  const evidence = selectedEvents(d.server.events, event =>
    (appTarget(event) && event.result === 404) ||
    (event.path === 'index.html' && new URLSearchParams(event.query).has('rescued')));
  assert.ok(evidence.filter(event => event.fresh && event.result === 404).length >= 3);
  assert.equal(storage.rescued, CURRENT);
  return {before, failedURL, storage, evidence, after};
}

async function mismatch(d, source) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  const bytes = await source.read(CURRENT, critical);
  const listed = d.server.manifest(CURRENT).files[critical][0];
  const altered = Buffer.concat([bytes, Buffer.from('\n// fixture altered response\n')]);
  assert.equal(sha(bytes), listed);
  assert.notEqual(sha(altered), listed);
  d.server.edit(CURRENT, critical, altered);
  await selector(page).click();
  await waitRelease(page, CURRENT);
  await openPanel(page);
  const afterSwitch = await readPanel(page);
  const supplied = await d.probe.evaluate(async ({version, href}) => {
    const cache = await caches.open('island-assets-' + version);
    const response = await cache.match(href);
    if (!response) return null;
    const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
    return [...new Uint8Array(digest).slice(0, 8)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  }, {version: CURRENT, href: PREFIX + critical});
  assert.equal(supplied, sha(altered));
  assert.match(afterSwitch.status, /^האפליקציה שמורה/);
  const evidence = selectedEvents(d.server.events, event => appTarget(event) && event.result === 200);
  assert.ok(evidence.filter(event => event.fresh).length >= 3);
  assert.ok(evidence.some(event => !event.fresh));
  await page.close();
  const after = await cold(d, CURRENT);
  assertSave(after);
  return {before, afterSwitch, listed, supplied, served: sha(altered), evidence, after};
}

async function manifestOmission(d) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  const manifest = d.server.manifest(CURRENT);
  const shellSize = manifest.shell.length;
  manifest.shell = manifest.shell.filter(path => path !== critical);
  delete manifest.files[critical];
  assert.equal(manifest.shell.length, shellSize - 1);
  // The server is available for hand-over and the announced files, then drops the first request
  // for the omitted module from the new document. An empty fallback cache cannot fetch it.
  d.server.fault(({name, live}) => name === critical && live === CURRENT ? {drop: true} : null);
  await selector(page).click();
  await page.waitForURL(url => url.searchParams.get('release') === CURRENT, {waitUntil: 'commit', timeout: 40000});
  await until(() => d.server.events.some(event => event.result === 'cut'), 'omitted module requested on boot');
  const storage = await snapshot(d, CURRENT);
  await offline(d);
  await page.close();
  const after = await cold(d, CURRENT);
  assertSave(after);
  assert.equal(storage.prepared, CURRENT);
  return {before, omitted: critical, storage, after};
}

async function rollback(d) {
  const {page, before} = await fullSetup(d, CURRENT, OLDER);
  await selector(page).click();
  await waitRelease(page, OLDER);
  await openPanel(page);
  const afterSwitch = await readPanel(page);
  const action = await readStages(page);
  await page.close();
  const after = await cold(d, OLDER);
  assertSave(after);
  assert.ok(after.open.booted && after.panel.boar === 'ready');
  assert.equal(after.storage.boarDocument, true);
  assert.equal(after.storage.boarDirectory, false);
  assert.equal(after.game.ready, false);
  // Change only the test profile's Cache Storage to verify the missing alias is causal.
  await d.probe.evaluate(async ({version, base}) => {
    const cache = await caches.open('island-assets-' + version);
    const directory = base + 'minigames/boar-island/';
    const saved = await cache.match(directory + 'index.html');
    if (!saved) throw Error('Canonical nested index was not saved');
    await cache.put(directory, saved);
  }, {version: OLDER, base: PREFIX});
  const withDirectoryAlias = await cold(d, OLDER);
  assertSave(withDirectoryAlias);
  assert.ok(withDirectoryAlias.open.booted && withDirectoryAlias.game.ready,
    JSON.stringify(withDirectoryAlias));
  return {before, action, afterSwitch, after, withDirectoryAlias};
}

async function doublePress(d) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  const button = selector(page);
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  assert.ok(box);
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await waitRelease(page, CURRENT);
  const first = await readStages(page);
  assert.equal(first.deliveredClicks, 1);
  assert.deepEqual(first.stages, ['checking', 'preparing', 'switching']);
  await openPanel(page);
  await selector(page).click();
  await until(async () => (await readPanel(page))?.action === 'current', 'already-current feedback');
  await waitIdle(page);
  const afterSwitch = await readPanel(page);
  await page.close();
  const after = await cold(d, CURRENT);
  assertSave(after);
  return {before, first, afterSwitch, after};
}

async function automatic(d) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  d.server.fault(({name, url, live}) => {
    if (name === manifestPath && url.searchParams.get('v') === CURRENT) return {status: 503};
    if (name === 'index.html' && live === CURRENT && url.searchParams.get('release') === CURRENT) return {drop: true};
    return null;
  });
  await page.bringToFront();
  await page.evaluate(() => {
    window.__island.ui.selected = null;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await until(() => d.server.events.some(event => event.result === 'cut'), 'automatic switch after manifest rejection', 40000);
  await offline(d);
  const evidence = selectedEvents(d.server.events, event =>
    event.result === 503 || event.result === 'cut' ||
    (event.path === 'offline-sw.js' && new URLSearchParams(event.query).get('v') === CURRENT));
  await page.close();
  const after = await cold(d, CURRENT);
  assertSave(after);
  assert.ok(evidence.some(event => event.result === 503));
  assert.ok(evidence.some(event => event.path === 'offline-sw.js' && event.result === 200));
  return {before, evidence, after};
}

export const scenarios = {
  interruption, quota, 'cut-during-switch': cutDuringSwitch, workers,
  'missing-404': missing404, mismatch, 'manifest-omission': manifestOmission,
  rollback, 'double-press': doublePress, automatic,
};
