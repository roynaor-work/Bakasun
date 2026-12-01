import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {PREFIX} from './server.mjs';

const TIMEOUT = 25000;
const AVATAR = 'בדיקה';
const DB = 'offline-robustness-v1';
export const panelSelector = '[data-offline-panel]';
export const fullButton = '[data-action="offline-update-now"]';
const boarRow = '.offline-pack[data-game="boar"]';

export async function until(read, label, timeout = TIMEOUT) {
  const deadline = performance.now() + timeout;
  do {
    const value = await read();
    if (value) return value;
    await delay(80);
  } while (performance.now() < deadline);
  throw Error('Timed out: ' + label);
}

export async function device(browser, server) {
  const context = await browser.newContext({viewport: {width: 1024, height: 620},
    serviceWorkers: 'allow', acceptDownloads: false, permissions: []});
  const forbidden = new Set();
  const wasmRequests = new Set();
  context.on('request', request => {
    const url = new URL(request.url());
    if (/\.wasm$/i.test(url.pathname) || url.pathname.includes('/vendor/draco/')) wasmRequests.add(url.pathname);
    if (/^https?:$/.test(url.protocol) && url.origin !== server.origin) forbidden.add(url.origin);
  });
  await context.addInitScript(() => {
    if (!location.pathname.startsWith('/workout/island/')) return;
    localStorage.setItem('island.sound', 'off');
    window.addEventListener('error', event => {
      const element = event.target;
      if (element?.tagName === 'SCRIPT' && element.type === 'module' &&
          new URL(element.src).pathname.endsWith('/app.mjs')) window.__verificationAppScriptFailed = true;
    }, true);
  });
  const probe = await context.newPage();
  await probe.goto(server.origin + '/__verify');
  const appURL = server.origin + PREFIX + '?dev=1&autodownload=0';
  return {context, probe, server, appURL, forbidden, wasmRequests};
}

export async function newOpen(d, timeout = TIMEOUT) {
  const page = await d.context.newPage();
  page.setDefaultTimeout(TIMEOUT);
  const started = performance.now();
  let bootError = null;
  let documentSource = null;
  try {
    const response = await page.goto(d.appURL, {waitUntil: 'commit', timeout});
    documentSource = response?.fromServiceWorker() ? 'worker' : 'network';
    const settled = await page.waitForFunction(() => window.__island?.games ? 'ready' :
      !navigator.onLine && window.__verificationAppScriptFailed ? 'app-module-error' : null,
    null, {timeout, polling: 100});
    const outcome = await settled.jsonValue();
    if (outcome !== 'ready') bootError = outcome;
  } catch (error) {
    bootError = error.message.split('\n')[0].replace(d.server.origin, '');
  }
  return {page, elapsedMs: Math.round(performance.now() - started), booted: bootError === null,
    documentSource, bootError, finalURL: appPath(page.url())};
}

export function appPath(url) {
  return /^https?:/.test(url) ? new URL(url).pathname + new URL(url).search : url;
}

export async function snapshot(d, version) {
  return d.probe.evaluate(async ({root, version, dbName}) => {
    const name = 'island-assets-' + version;
    const names = (await caches.keys()).sort();
    const cache = names.includes(name) ? await caches.open(name) : null;
    const keys = cache ? (await cache.keys()).map(request => new URL(request.url).pathname.slice(root.length)) : [];
    const save = JSON.parse(localStorage.getItem('island.v1') || 'null');
    const idb = await new Promise((resolve, reject) => {
      const opening = indexedDB.open(dbName, 1);
      opening.onupgradeneeded = () => opening.result.createObjectStore('save');
      opening.onerror = () => reject(opening.error);
      opening.onsuccess = () => {
        const database = opening.result;
        const reading = database.transaction('save').objectStore('save').get('sentinel');
        reading.onsuccess = () => { database.close(); resolve(reading.result ?? null); };
        reading.onerror = () => { database.close(); reject(reading.error); };
      };
    });
    return {
      names, entries: keys.length, index: keys.includes(''),
      appModule: keys.includes('app.mjs'), manifest: keys.includes('offline-manifest.json'),
      boarDocument: keys.includes('minigames/boar-island/index.html'),
      boarDirectory: keys.includes('minigames/boar-island/'),
      save: save && {avatar: save.avatar?.name, schema: save.version, money: save.money, stars: save.minigameProgress?.soccer?.stars?.[0]},
      idb, prepared: JSON.parse(localStorage.getItem('island.offline.prepared') || 'null')?.version ?? null,
      rescued: JSON.parse(localStorage.getItem('island.offline.rescue') || 'null')?.version ?? null,
    };
  }, {root: PREFIX, version, dbName: DB});
}

export async function install(d, version, games = ['boar']) {
  const open = await newOpen(d);
  assert.ok(open.booted, open.bootError);
  const page = open.page;
  await page.waitForFunction(version => new URL(navigator.serviceWorker.controller?.scriptURL || location.href)
    .searchParams.get('v') === version, version);
  const result = await page.evaluate(async ({games, name, dbName}) => {
    const {engine, view} = window.__island;
    view.paused = true;
    engine.setAvatar({name});
    engine.skipTutorial();
    engine.state.money = 4321;
    engine.state.minigameProgress.soccer.stars[0] = 2;
    engine.state.minigameProgress.soccer.stage = 2;
    if (!engine.save().ok) throw Error('Fixture save failed');
    await new Promise((resolve, reject) => {
      const opening = indexedDB.open(dbName, 1);
      opening.onupgradeneeded = () => opening.result.createObjectStore('save');
      opening.onerror = () => reject(opening.error);
      opening.onsuccess = () => {
        const database = opening.result;
        const transaction = database.transaction('save', 'readwrite');
        transaction.objectStore('save').put('keep', 'sentinel');
        transaction.oncomplete = () => { database.close(); resolve(); };
        transaction.onerror = () => { database.close(); reject(transaction.error); };
      };
    });
    const offline = await import('./ui/offline.mjs');
    const run = await offline.downloadGames({games});
    return {total: run.total, failed: run.failed.map(failure => failure.reason)};
  }, {games, name: AVATAR, dbName: DB});
  assert.deepEqual(result.failed, [], 'Fixture download must complete');
  // Keep fault timing on the manual path. The release watcher still polls but cannot replace this tab.
  await page.evaluate(() => { window.__island.ui.selected = 'road'; });
  return {page, download: result.total};
}

export async function openPanel(page) {
  await page.evaluate(() => window.__island.games.menu());
  await page.locator(panelSelector).waitFor();
  await page.waitForFunction(selector => {
    const p = document.querySelector(selector);
    return p?.hasAttribute('data-complete') || p?.querySelector('.offline-status').textContent.startsWith('לא ניתן');
  }, panelSelector);
  await page.waitForFunction(() => !document.querySelector('[data-version-compare]')?.textContent.includes('בודק'));
}

export const readPanel = page => page.evaluate(({panelSelector, boarRow}) => {
  const panel = document.querySelector(panelSelector);
  if (!panel) return null;
  const row = panel.querySelector('[data-version-compare]');
  const pack = panel.querySelector(boarRow);
  const progress = panel.querySelector('progress');
  return {
    status: panel.querySelector('.offline-status').textContent,
    live: row?.dataset.latest ?? null, versionText: row?.textContent ?? null,
    differs: row?.dataset.differs ?? null,
    complete: panel.dataset.complete ?? null,
    busy: panel.dataset.busy === 'true', stage: panel.dataset.updateStage ?? null,
    action: panel.dataset.updateState ?? null, boar: pack?.dataset.state ?? null,
    progress: progress.hidden ? null : progress.value,
  };
}, {panelSelector, boarRow});

export async function watchPanel(page) {
  await page.evaluate(selector => {
    const panel = document.querySelector(selector);
    window.__verificationStages = [];
    window.__verificationClicks = 0;
    panel.querySelector('[data-action="offline-update-now"]').addEventListener('click', () => window.__verificationClicks++);
    new MutationObserver(() => {
      const stage = panel.dataset.updateStage;
      if (stage && stage !== window.__verificationStages.at(-1)) window.__verificationStages.push(stage);
    }).observe(panel, {attributes: true, attributeFilter: ['data-update-stage']});
    window.addEventListener('pagehide', () => {
      sessionStorage.setItem('verification.stages', JSON.stringify(window.__verificationStages));
      sessionStorage.setItem('verification.clicks', String(window.__verificationClicks));
    });
  }, panelSelector);
}

export const readStages = page => page.evaluate(() => ({
  stages: window.__verificationStages ?? JSON.parse(sessionStorage.getItem('verification.stages') || '[]'),
  deliveredClicks: window.__verificationClicks ?? Number(sessionStorage.getItem('verification.clicks') || 0),
}));

export const worker = page => page.evaluate(() => {
  const url = navigator.serviceWorker.controller?.scriptURL;
  return url ? new URL(url).searchParams.get('v') : null;
});

export async function waitRelease(page, version) {
  await page.waitForURL(url => url.searchParams.get('release') === version, {waitUntil: 'commit', timeout: 40000});
  await page.waitForFunction(() => Boolean(window.__island?.games), null, {timeout: TIMEOUT, polling: 100});
}

export async function offline(d) {
  d.server.disconnect();
  await d.context.setOffline(true);
}
export async function online(d) {
  d.server.disconnect(false);
  await d.context.setOffline(false);
}

async function runBoar(page) {
  const started = performance.now();
  let onFailure;
  const failedNavigation = new Promise(resolve => {
    onFailure = request => {
      if (request.resourceType() !== 'document' ||
          !new URL(request.url()).pathname.endsWith('/minigames/boar-island/index.html')) return;
      resolve({ready: false, error: request.failure()?.errorText, campaign: null,
        failedDocument: appPath(request.url())});
    };
    page.on('requestfailed', onFailure);
  });
  try {
    await page.evaluate(() => {
      const {engine, games} = window.__island;
      engine.learningStatus = () => ({locked: false});
      games.launch('boarDefense', undefined, 1);
    });
    const session = page.waitForFunction(() => {
      const s = window.__island.games.current?.session?.snapshot;
      return s?.ready || s?.error ? {ready: s.ready, error: s.error, campaign: s.campaign?.mode ?? null} : false;
    }, null, {timeout: 25000, polling: 100}).then(result => result.jsonValue());
    const result = await Promise.race([session, failedNavigation]);
    return {...result, elapsedMs: Math.round(performance.now() - started)};
  } catch (error) {
    if (error.name !== 'TimeoutError') throw error;
    const diagnostic = await page.evaluate(() => {
      const frame = document.querySelector('.boar-game-frame');
      const session = window.__island?.games?.current?.session?.snapshot;
      return {
        session: Boolean(session), frame: Boolean(frame),
        document: frame?.contentDocument?.readyState ?? null,
        warning: document.querySelector('.game-warning:not([hidden])')?.textContent ?? null,
      };
    });
    return {ready: false, error: 'timeout', campaign: null, diagnostic,
      elapsedMs: Math.round(performance.now() - started)};
  } finally {
    page.off('requestfailed', onFailure);
  }
}

export async function cold(d, version) {
  await offline(d);
  const start = d.server.events.length;
  const {page, ...open} = await newOpen(d, 20000);
  try {
    const facts = {open, worker: null, panel: null, liveAvatar: null, game: null,
      storage: await snapshot(d, version)};
    if (open.booted) {
      facts.worker = await worker(page);
      facts.liveAvatar = await page.evaluate(() => window.__island.engine.state.avatar.name);
      await openPanel(page);
      facts.panel = await readPanel(page);
      facts.game = await runBoar(page);
    }
    facts.serverSuccesses = d.server.events.slice(start).filter(event => event.result === 200 || event.result === 206).length;
    assert.equal(facts.serverSuccesses, 0, 'Cold verification must have zero server successes');
    return facts;
  } finally {
    await page.close();
  }
}

export function assertSave(facts) {
  assert.equal(facts.storage.save?.avatar, AVATAR);
  assert.equal(facts.storage.save?.schema, 19);
  assert.equal(facts.storage.save?.stars, 2);
  assert.ok(facts.storage.save?.money >= 4321 && facts.storage.save?.money < 5000);
  assert.equal(facts.storage.idb, 'keep');
  if (facts.open.booted) assert.equal(facts.liveAvatar, AVATAR);
}
