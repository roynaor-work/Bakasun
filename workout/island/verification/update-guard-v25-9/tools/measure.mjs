// Tolerant versions of Codex's scenarios (offline-robustness-v1/tools/scenarios.mjs): the same faults, but the
// outcome is measured instead of asserted, so the same run describes the code before and after the update guard.
import {
  appPath, assertSave, cold, fullButton, install, newOpen, offline, online, openPanel,
  readPanel, readStages, snapshot, until, watchPanel, worker,
} from './browser.mjs';
import {CURRENT, OLDER, PREFIX, sha} from './server.mjs';
import {setTimeout as delay} from 'node:timers/promises';

const critical = 'app.mjs';
const manifestPath = 'offline-manifest.json';
const selector = page => page.locator(fullButton);
const safe = async fn => { try { return await fn(); } catch (error) { return {error: String(error.message || error).split('\n')[0]}; } };

/** Cache keys (path below the island) and a hash of every body, for one release cache. */
export async function fingerprint(d, version) {
  return d.probe.evaluate(async ({version, root}) => {
    const name = 'island-assets-' + version;
    if (!(await caches.has(name))) return null;
    const cache = await caches.open(name), out = {};
    for (const request of await cache.keys()) {
      const response = await cache.match(request);
      const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
      out[new URL(request.url).pathname.slice(root.length) + new URL(request.url).search] =
        [...new Uint8Array(digest).slice(0, 8)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return out;
  }, {version, root: PREFIX});
}

async function fullSetup(d, from, to) {
  const {page} = await install(d, from);
  d.server.deploy(to);
  await openPanel(page);
  const before = await readPanel(page);
  await watchPanel(page);
  return {page, before};
}

/** After the press: the page either navigates to ?release=<to> (a switch, forced or rescued) or the panel
 * ends with an update state. Returns what happened, never throws. */
async function outcome(page, to, timeout = 90000) {
  const deadline = performance.now() + timeout;
  let last = null;
  while (performance.now() < deadline) {
    const url = safe(() => page.url());
    const href = (await url)?.error ? null : await url;
    if (href && /[?&](release|forced|rescued)=/.test(href)) {
      await delay(4000);
      return {navigated: appPath(page.url()), booted: await safe(() => page.evaluate(() => Boolean(window.__island?.games)))};
    }
    last = await safe(() => readPanel(page));
    if (last && !last.error && last.action && last.busy === false) return {panel: last};
    await delay(200);
  }
  return {timeout: true, panel: last};
}

async function finish(d, page, extra = {}) {
  const storageCurrent = await snapshot(d, CURRENT), storageOlder = await snapshot(d, OLDER);
  await offline(d);
  await page.close().catch(() => {});
  const after = await cold(d, CURRENT);
  assertSave(after);
  return {...extra, storageCurrent, storageOlder, after: summarize(after), raw: after};
}
const summarize = after => ({
  islandOpens: after.open.booted, bootError: after.open.bootError, worker: after.worker,
  gameOpens: after.game?.ready ?? null, gameError: after.game?.error ?? after.game?.failedDocument ?? null,
  panelBoar: after.panel?.boar ?? null, panelStatus: after.panel?.status ?? null, panelComplete: after.panel?.complete ?? null,
  save: after.storage.save, idb: after.storage.idb, cacheNames: after.storage.names,
});

async function quota(d) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  const session = await d.context.newCDPSession(d.probe);
  await session.send('Storage.overrideQuotaForOrigin', {origin: d.server.origin, quotaSize: 1});
  await selector(page).click();
  const result = await outcome(page, CURRENT);
  return finish(d, page, {before, result, stages: await safe(() => readStages(page))});
}

async function cutDuringSwitch(d) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  d.server.fault(({name, url}) => {
    if (name === 'offline-sw.js' && url.searchParams.get('v') === CURRENT) return {status: 503};
    if (url.searchParams.has('forced')) return {drop: true};
    return null;
  });
  await selector(page).click();
  const result = await outcome(page, CURRENT);
  const cut = d.server.events.some(event => event.result === 'cut');
  return finish(d, page, {before, result, cut});
}

async function missing404(d) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  d.server.fault(({name, live}) => name === critical && live === CURRENT ? {status: 404} : null);
  await selector(page).click();
  let result = await outcome(page, CURRENT);
  // A switch to the broken release may be followed by the boot rescue.
  if (result.navigated) { await delay(15000); result = {...result, later: appPath(page.url())}; }
  return finish(d, page, {before, result, rescued: d.server.events.some(e => new URLSearchParams(e.query).has('rescued'))});
}

async function mismatch(d, source) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  const bytes = await source.read(CURRENT, critical);
  const altered = Buffer.concat([bytes, Buffer.from('\n// fixture altered response\n')]);
  d.server.edit(CURRENT, critical, altered);
  await selector(page).click();
  const result = await outcome(page, CURRENT);
  const supplied = await d.probe.evaluate(async ({version, href}) => {
    if (!(await caches.has('island-assets-' + version))) return null;
    const response = await (await caches.open('island-assets-' + version)).match(href);
    if (!response) return null;
    const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
    return [...new Uint8Array(digest).slice(0, 8)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  }, {version: CURRENT, href: PREFIX + critical});
  return finish(d, page, {before, result, listed: sha(bytes), served: sha(altered), cachedAppHash: supplied});
}

async function manifestOmission(d) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  const manifest = d.server.manifest(CURRENT);
  manifest.shell = manifest.shell.filter(path => path !== critical);
  delete manifest.files[critical];
  d.server.fault(({name, live}) => name === critical && live === CURRENT ? {drop: true} : null);
  await selector(page).click();
  const result = await outcome(page, CURRENT);
  return finish(d, page, {before, result});
}

async function automatic(d) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  d.server.fault(({name, url, live}) => {
    if (name === manifestPath && url.searchParams.get('v') === CURRENT) return {status: 503};
    if (name === 'index.html' && live === CURRENT && url.searchParams.get('release') === CURRENT) return {drop: true};
    return null;
  });
  await page.bringToFront();
  // Close the panel so nothing but the watcher acts, then let the watcher see the new release.
  await page.evaluate(() => { window.__island.ui.modalRoot.replaceChildren(); window.__island.ui.selected = null; document.dispatchEvent(new Event('visibilitychange')); });
  await until(() => d.server.events.some(event => event.result === 503), 'manifest rejected', 40000).catch(() => null);
  let result;
  try { await until(() => d.server.events.some(event => event.result === 'cut'), 'automatic switch', 30000); result = {switched: true}; }
  catch { result = {switched: false}; }
  const workerRequests = d.server.events.filter(e => e.path === 'offline-sw.js' && new URLSearchParams(e.query).get('v') === CURRENT).length;
  return finish(d, page, {before, result, workerRequests});
}

/** The normal path: one press, a clean switch. Records the new release's cache for the fingerprint. */
async function doublePress(d) {
  const {page, before} = await fullSetup(d, OLDER, CURRENT);
  await selector(page).click();
  const result = await outcome(page, CURRENT);
  await until(() => page.evaluate(() => Boolean(window.__island?.games)), 'new release up', 40000).catch(() => null);
  const print = await fingerprint(d, CURRENT);
  return finish(d, page, {before, result, fingerprint: print, stages: await safe(() => readStages(page))});
}

async function rollback(d) {
  const {page, before} = await fullSetup(d, CURRENT, OLDER);
  await selector(page).click();
  const result = await outcome(page, OLDER);
  await until(() => page.evaluate(() => Boolean(window.__island?.games)), 'older release up', 40000).catch(() => null);
  const storageOlder = await snapshot(d, OLDER);
  await offline(d);
  await page.close().catch(() => {});
  const after = await cold(d, OLDER);
  assertSave(after);
  return {before, result, storageOlder, after: summarize(after)};
}

/** Offline open on the installed release, with nothing changed: the plain path. */
async function plainOffline(d) {
  const {page} = await install(d, OLDER);
  const print = await fingerprint(d, OLDER);
  await page.close();
  const after = await cold(d, OLDER);
  assertSave(after);
  return {fingerprint: print, after: summarize(after)};
}

export const scenarios = {
  plain: plainOffline, quota, 'cut-during-switch': cutDuringSwitch, 'missing-404': missing404, mismatch,
  'manifest-omission': manifestOmission, automatic, 'double-press': doublePress, rollback,
};
