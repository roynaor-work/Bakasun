import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';

const profile = await mkdtemp(join(tmpdir(), 'sports-audio-check-'));
const chrome = spawn(process.env.CHROMIUM ?? 'chromium', [
  '--headless=new', '--no-sandbox', '--disable-background-networking', '--disable-extensions',
  '--disable-component-update', '--disable-sync', '--no-first-run',
  '--remote-debugging-pipe', '--autoplay-policy=user-gesture-required', '--mute-audio', '--user-data-dir=' + profile,
  'about:blank',
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const chromeExited = once(chrome, 'exit');
chromeExited.catch(() => {});
let id = 0, remainder = '';
const pending = new Map(), external = [], exceptions = [];
const origin = 'http://127.0.0.1:17869';
const fixturePaths = new Set([
  '/verification/listen.html', '/verification/listen.mjs', '/verification/web-audio-check.mjs',
  '/sports-audio.mjs', '/synthesis.mjs', '/catalog.mjs',
]);
let serveFixture;
chrome.stdio[4].setEncoding('utf8').on('data', text => {
  const packets = (remainder + text).split('\0');
  remainder = packets.pop();
  for (const packet of packets) {
    const message = JSON.parse(packet);
    const task = pending.get(message.id);
    if (task) {
      pending.delete(message.id);
      if (message.error) task.reject(new Error(JSON.stringify(message.error)));
      else task.resolve(message.result);
    }
    if (message.method === 'Fetch.requestPaused') void serveFixture(message.params).catch(error => exceptions.push(error.message));
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text);
  }
});
function call(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    const requestId = ++id;
    const timer = setTimeout(() => {
      pending.delete(requestId);
      reject(new Error('Chromium timed out on ' + method));
    }, 30000);
    pending.set(requestId, {
      resolve: result => { clearTimeout(timer); resolve(result); },
      reject: error => { clearTimeout(timer); reject(error); },
    });
    chrome.stdio[3].write(JSON.stringify({ id: requestId, method, params, sessionId }) + '\0');
  });
}
chrome.on('error', error => {
  for (const task of pending.values()) task.reject(error);
  pending.clear();
});
try {
  const version = await call('Browser.getVersion');
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
  const session = (method, params) => call(method, params, sessionId);
  async function evaluate(expression) {
    const result = await session('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  }
  // Fulfil the fixture from disk over the DevTools pipe. No HTTP listener or remote request is used.
  serveFixture = async ({ requestId, request }) => {
    const url = new URL(request.url);
    if (url.origin === origin && (fixturePaths.has(url.pathname) || url.pathname === '/favicon.ico')) {
      const isIcon = url.pathname === '/favicon.ico';
      const body = isIcon ? '' : (await readFile(fileURLToPath(new URL('..' + url.pathname, import.meta.url)))).toString('base64');
      const mime = url.pathname.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8';
      await session('Fetch.fulfillRequest', { requestId, responseCode: isIcon ? 204 : 200, responseHeaders: [{ name: 'Content-Type', value: mime }], body });
    } else {
      external.push(request.url);
      await session('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
    }
  };
  await session('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await session('Runtime.enable');
  const page = origin + '/verification/listen.html?verify=1';
  const navigation = await session('Page.navigate', { url: page });
  assert(!navigation.errorText, navigation.errorText);
  for (let i = 0; i < 140 && !await evaluate('Boolean(window.liveCheck)'); i++) await wait(50);
  assert(await evaluate('Boolean(window.liveCheck)'), 'Verification page did not load');
  assert.equal(await evaluate('liveCheck.read().context'), 'none');
  assert.equal(await evaluate('liveCheck.play("kick")'), false);
  const { x, y } = await evaluate('(() => {const r = document.querySelector("#unlock").getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
  await session('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await session('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  for (let i = 0; i < 100 && await evaluate('document.querySelector("#status").textContent.includes("הופעל")') === false; i++) await wait(50);
  assert.equal(await evaluate('document.querySelector("#status").textContent'), 'השמע הופעל');
  assert.equal(await evaluate('liveCheck.read().context'), 'running');
  assert.equal(await evaluate('liveCheck.play("kick")'), true);
  assert.equal(await evaluate('liveCheck.play("kick")'), false);
  assert.equal(await evaluate('liveCheck.live(true);liveCheck.read().bed'), true);
  assert.equal(await evaluate('liveCheck.pause(true);liveCheck.read().bed'), false);
  assert.equal(await evaluate('liveCheck.pause(false);liveCheck.read().bed'), true);
  const suites = await evaluate('verifyOffline()');
  assert.equal(await evaluate('liveCheck.dispose();liveCheck.read().disposed'), true);
  for (let i = 0; i < 30 && await evaluate('liveCheck.read().context') !== 'closed'; i++) await wait(25);
  assert.equal(await evaluate('liveCheck.read().context'), 'closed');
  const legacyDecode = {};
  if (process.argv.includes('--measure-baseline')) {
    const manifest = JSON.parse(await readFile(new URL('../verification/measurements.json', import.meta.url), 'utf8'));
    const island = new URL('../../../', import.meta.url);
    const paths = new Set(manifest.results.map(row => row.before).filter(item => item && !item.disabled).map(item => item.file));
    for (const path of paths) {
      const source = new URL(path, island);
      assert(source.href.startsWith(island.href) && source.pathname.endsWith('.ogg'), 'Expected an Island Ogg baseline file');
      const data = (await readFile(source)).toString('base64');
      legacyDecode[path] = await evaluate(`(async () => {
        const context = new OfflineAudioContext(2, 128, 48000);
        const data = Uint8Array.from(atob(${JSON.stringify(data)}), x => x.charCodeAt(0));
        const times = [];
        for (let i = 0; i < 7; i++) {
          const bytes = data.slice().buffer;
          const start = performance.now();
          await context.decodeAudioData(bytes);
          times.push(performance.now() - start);
        }
        const warm = times.slice(1).sort((a, b) => a - b);
        return { firstMs: +times[0].toFixed(2), medianMs: +((warm[2] + warm[3]) / 2).toFixed(2) };
      })()`);
    }
  }
  assert.deepEqual(exceptions, []);
  assert.deepEqual(external, []);
  console.log(JSON.stringify({ chromium: version.product, trustedGesture: true, externalPageRequests: external.length, suites, legacyDecode }, null, 2));
} finally {
  chrome.kill();
  await chromeExited.catch(() => {});
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
}
