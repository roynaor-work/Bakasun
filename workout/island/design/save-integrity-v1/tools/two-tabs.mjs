import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openBase} from './base-source.mjs';

const {root} = await openBase(process.argv[2]);
const temp = await mkdtemp(join(tmpdir(), 'island-save-tabs-'));
const origin = 'https://island-save.invalid';
const page = origin + '/probe.html';
const localPackage = new URL('../', import.meta.url);
const passthroughErrors = [];
const chromium = process.env.CHROMIUM_BIN ?? 'chromium';
const child = spawn(chromium, [
  '--headless', '--no-sandbox', '--disable-gpu', '--disable-background-networking', '--no-first-run',
  '--disable-component-update', '--disable-sync', '--host-resolver-rules=MAP * ~NOTFOUND',
  '--remote-debugging-pipe', `--user-data-dir=${temp}/profile`, 'about:blank',
], {stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe']});
const stopped = once(child, 'close');
const calls = new Map();
let sequence = 0, data = '';
child.stdio[4].setEncoding('utf8');
child.stdio[4].on('data', chunk => {
  data += chunk;
  let end;
  while ((end = data.indexOf('\0')) >= 0) {
    const packet = JSON.parse(data.slice(0, end));
    data = data.slice(end + 1);
    if (packet.method === 'Fetch.requestPaused') {
      void serveLocal(packet.params, packet.sessionId).catch(error => passthroughErrors.push(String(error)));
      continue;
    }
    const call = calls.get(packet.id);
    if (!call) continue;
    calls.delete(packet.id);
    clearTimeout(call.timer);
    if (packet.error) call.reject(new Error(packet.error.message));
    else call.resolve(packet.result);
  }
});

function cdp(method, params = {}, sessionId) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { calls.delete(id); reject(new Error(`Timed out: ${method}`)); }, 15000);
    calls.set(id, {resolve, reject, timer});
    child.stdio[3].write(JSON.stringify({id, method, params, sessionId}) + '\0');
  });
}

// Fulfill an in-memory origin before any request reaches the network stack.
async function serveLocal({request, requestId}, sessionId) {
  const url = new URL(request.url);
  if (url.origin !== origin) {
    await cdp('Fetch.failRequest', {requestId, errorReason: 'BlockedByClient'}, sessionId);
    return;
  }
  let body, type;
  if (url.pathname === '/probe.html') {
    body = Buffer.from('<!doctype html><meta charset="utf-8"><title>Save storage probe</title>');
    type = 'text/html';
  } else {
    const [, section, ...pieces] = url.pathname.split('/');
    const base = section === 'source' ? root : section === 'module' ? localPackage : null;
    if (base && pieces.length && pieces.every(piece => /^[\w.-]+$/.test(piece) && piece !== '.' && piece !== '..')) {
      try { body = await readFile(new URL(pieces.join('/'), base)); } catch { /* Return 404. */ }
    }
    type = url.pathname.endsWith('.json') ? 'application/json' : 'text/javascript';
  }
  await cdp('Fetch.fulfillRequest', {requestId, responseCode: body ? 200 : 404,
    responseHeaders: [{name: 'Content-Type', value: type}], body: body?.toString('base64')}, sessionId);
}

async function evaluate(tab, expression) {
  const reply = await cdp('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true}, tab);
  if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
  return reply.result.value;
}

async function waitFor(tab, expression) {
  for (let n = 0; n < 100; n++) {
    if (await evaluate(tab, expression)) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error('Timed out waiting for shared storage');
}

async function createTab(browserContextId) {
  const {targetId} = await cdp('Target.createTarget', {url: 'about:blank', browserContextId});
  const {sessionId} = await cdp('Target.attachToTarget', {targetId, flatten: true});
  await cdp('Fetch.enable', {}, sessionId);
  const navigation = await cdp('Page.navigate', {url: page}, sessionId);
  if (navigation.errorText) throw new Error(navigation.errorText);
  for (let n = 0; n < 50; n++) {
    if (await evaluate(sessionId, `document.readyState === 'complete' && location.href === ${JSON.stringify(page)}`)) return {id: targetId, session: sessionId};
    await new Promise(resolve => setTimeout(resolve, 30));
  }
  throw new Error('Local page did not finish loading: ' + await evaluate(sessionId, 'location.href'));
}

try {
  const tabA = await createTab(), tabB = await createTab();
  const a = tabA.session, b = tabB.session;
  const boot = `(async () => {
    const src = location.origin + '/source/';
    const loader = await import(src + 'engine/load-data.mjs');
    const {createEngine} = await import(src + 'engine/engine.mjs');
    const save = await import('/module/save-integrity.mjs');
    Object.assign(window, {createEngine, gameData: await loader.loadData(src), save});
    return {locks: !!navigator.locks, secure: isSecureContext};
  })()`;
  const [features] = await Promise.all([evaluate(a, boot), evaluate(b, boot)]);
  assert.equal(features.locks, true);
  assert.equal((await evaluate(a, "localStorage.clear(); createEngine(gameData).save()")).ok, true);
  await waitFor(b, 'localStorage.getItem("island.v1") !== null');
  await Promise.all([evaluate(a, 'void (window.world = createEngine(gameData))'), evaluate(b, 'void (window.world = createEngine(gameData))')]);
  const first = await evaluate(a, "world.state.completedMissions.push('tab-a'); world.save()");
  await waitFor(b, 'localStorage.getItem("island.v1").includes("tab-a")');
  const second = await evaluate(b, "world.state.completedMissions.push('tab-b'); world.save()");
  assert.equal(first.ok && second.ok, true);
  await waitFor(a, 'localStorage.getItem("island.v1").includes("tab-b")');
  const baseline = await evaluate(a, 'JSON.parse(localStorage.getItem("island.v1")).completedMissions');
  assert.deepEqual(baseline, ['tab-b']);

  const setup = `(async () => {
    const source = path => import('/source/' + path);
    const [profile, persistence, registry, missions, alpineLeague, alpineRecords, alpineGhosts, boars] = await Promise.all([
      import('/module/island-profile.mjs'), source('engine/persistence.mjs'), source('engine/registry.mjs'),
      source('assets/city-missions-v1/logic.mjs'), source('minigames/alpine-league-core.mjs'),
      source('minigames/alpine-records.mjs'), source('minigames/alpine-league-ghost.mjs'),
      source('minigames/boar-island/chain.mjs'),
    ]);
    const world = {data: gameData, registry: registry.createRegistry(gameData), persistence, ...missions};
    const select = profile.createIslandProfile({world, alpineLeague, alpineRecords, alpineGhosts, boars});
    window.saves = save.createSaveIntegrity({storage: localStorage, select});
    window.importStars = stars => saves.importText(save.encodeSave({
      'island.openStages.v1': JSON.stringify({version: 1, stars}),
    }));
  })()`;
  await Promise.all([evaluate(a, setup), evaluate(b, setup)]);
  const firstImport = 'importStars({soccer:{1:3}})';
  const secondImport = 'importStars({soccer:{1:1},tennis:{1:2}})';
  const withStatus = input => `(async () => {
    try { await ${input}; return 'saved'; } catch (error) { return error.code ?? String(error); }
  })()`;
  const statuses = await Promise.all([evaluate(a, withStatus(firstImport)), evaluate(b, withStatus(secondImport))]);
  assert.deepEqual([...statuses].sort(), ['saved', 'writer-busy']);
  const winningTab = statuses[0] === 'saved' ? tabA : tabB;
  const loserInput = statuses[0] === 'saved' ? secondImport : firstImport;
  const firstSaved = await evaluate(winningTab.session, 'localStorage.getItem("island.openStages.v1")');
  assert.ok(firstSaved);
  await cdp('Target.closeTarget', {targetId: winningTab.id});
  const next = (await createTab()).session;
  await evaluate(next, boot);
  await evaluate(next, setup);
  await waitFor(next, `localStorage.getItem("island.openStages.v1") === ${JSON.stringify(firstSaved)}`);
  await waitFor(next, `${withStatus(loserInput)}.then(status => status === 'saved')`);
  const merged = await evaluate(next, 'JSON.parse(localStorage.getItem("island.openStages.v1")).stars');
  assert.deepEqual(merged, {soccer: {1: 3}, tennis: {1: 2}});

  // Find Chromium's actual capacity for a padding key in this disposable profile.
  // After reserving room for the journal and first write, the second write exceeds it.
  const {browserContextId} = await cdp('Target.createBrowserContext');
  const quotaTab = (await createTab(browserContextId)).session;
  const quota = await evaluate(quotaTab, `(async () => {
    const save = await import('/module/save-integrity.mjs');
    localStorage.setItem('world', 'x'.repeat(50_000));
    localStorage.setItem('stars', '1');
    let low = 0, high = 12_000_000;
    while (low + 1 < high) {
      const mid = Math.floor((low + high) / 2);
      try { localStorage.setItem('padding', 'p'.repeat(mid)); low = mid; }
      catch (error) { if (error.name !== 'QuotaExceededError') throw error; high = mid; }
    }
    const pendingBytes = JSON.stringify({version: 1, copies: [{at: Date.now(), kind: 'migration',
      save: save.encodeSave({world: 'x'.repeat(50_000), stars: '1'})}], pending: {world: 'y'.repeat(200_000), stars: '2'}}).length;
    const headroom = pendingBytes + save.BACKUP_KEY.length + 75_000;
    localStorage.setItem('padding', 'p'.repeat(low - headroom));
    const select = key => ['world', 'stars'].includes(key) ? {
      normalize: raw => ({raw}), merge: (a, b) => b,
    } : null;
    const attempts = [];
    const storage = {
      get length() { return localStorage.length; },
      key: index => localStorage.key(index),
      getItem: key => localStorage.getItem(key),
      removeItem: key => localStorage.removeItem(key),
      setItem(key, raw) { attempts.push(key); localStorage.setItem(key, raw); },
    };
    const integrity = save.createSaveIntegrity({storage, select});
    let code;
    try { await integrity.migrate(() => ({world: 'y'.repeat(200_000), stars: '2'})); }
    catch (error) { code = error.code; }
    return {code, attempts, paddingLimit: low, stars: localStorage.getItem('stars'),
      worldUnchanged: localStorage.getItem('world') === 'x'.repeat(50_000), copies: (await integrity.backups()).length};
  })()`);
  assert.equal(quota.code, 'quota', JSON.stringify(quota));
  assert.deepEqual(quota.attempts, ['island.saveIntegrity.v1', 'stars', 'world', 'stars', 'island.saveIntegrity.v1']);
  assert.equal(quota.stars, '1');
  assert.equal(quota.worldUnchanged, true);
  assert.equal(quota.copies, 1);
  assert.deepEqual(passthroughErrors, []);
  console.log(JSON.stringify({browser: (await cdp('Browser.getVersion')).product, features, baseline, concurrent: [...statuses].sort(), merged, quota}, null, 2));
} finally {
  child.kill();
  await stopped;
  await rm(temp, {recursive: true, force: true});
}
