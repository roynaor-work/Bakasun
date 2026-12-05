import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

export const island = '/workout/island';
export const overlay = island + '/design/simple-city-v2';

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary',
};

export async function until(check, label, timeout = 25000) {
  const end = Date.now() + timeout;
  do {
    const result = await check();
    if (result) return result;
    await wait(100);
  } while (Date.now() < end);
  throw new Error('Timed out: ' + label);
}

function rpc(socket) {
  const pending = new Map();
  let nextId = 0;
  const listeners = new Set();
  socket.addEventListener('close', () => {
    for (const { reject, timer } of pending.values()) {
      clearTimeout(timer);
      reject(new Error('Chrome DevTools connection closed'));
    }
    pending.clear();
  });
  socket.addEventListener('message', event => {
    const reply = JSON.parse(event.data);
    const call = pending.get(reply.id);
    if (call) {
      pending.delete(reply.id);
      clearTimeout(call.timer);
      if (reply.error) call.reject(new Error(JSON.stringify(reply.error)));
      else call.resolve(reply.result);
    } else if (reply.method) {
      for (const handler of listeners) handler(reply);
    }
  });
  return {
    listeners,
    send(method, params = {}, sessionId) {
      return new Promise((resolve, reject) => {
        const id = ++nextId;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error('CDP timeout: ' + method));
        }, 90000);
        pending.set(id, { resolve, reject, timer });
        socket.send(JSON.stringify({ id, method, params, sessionId }));
      });
    },
  };
}

export async function launchBrowser({ root, design, swift = true }) {
  const profile = await mkdtemp(join(tmpdir(), 'simple-city-v2-chrome-'));
  const requests = { missing: new Set(), blocked: new Set(), wasm: 0 };
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const base = path.startsWith(overlay + '/') ? design : root;
    const relative = base === design ? path.slice(overlay.length + 1) : path.slice(1);
    const filename = resolve(base, relative || '.');
    try {
      if (!filename.startsWith(base + sep)) throw new Error('Outside root');
      if (extname(filename) === '.wasm') {
        requests.wasm += 1;
        response.writeHead(403).end();
        return;
      }
      if (request.headers['service-worker'] === 'script') {
        response.writeHead(403).end();
        return;
      }
      const file = (await stat(filename)).isDirectory() ? join(filename, 'index.html') : filename;
      response.writeHead(200, {
        'Content-Type': mime[extname(file)] || 'application/octet-stream',
        'Content-Security-Policy': "default-src 'self' data: blob: 'unsafe-inline'; script-src 'self' blob: 'unsafe-inline'; worker-src 'self' blob:; connect-src 'self' blob:",
      });
      response.end(await readFile(file));
    } catch {
      requests.missing.add(path);
      if (!response.headersSent) response.writeHead(404);
      response.end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const chrome = process.env.CITY_CHROMIUM || [
    'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium', '/usr/bin/google-chrome',
  ].find(existsSync);
  let child;
  let socket;
  try {
    if (!chrome) throw new Error('Set CITY_CHROMIUM to a local Chrome or Chromium executable');
    child = spawn(chrome, [
      '--headless=new', '--remote-debugging-port=0', '--no-first-run', '--disable-background-networking',
      '--disable-component-update', '--disable-sync', '--disable-default-apps',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--no-proxy-server', '--js-flags=--no-expose-wasm', '--disable-dev-shm-usage',
      ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
      ...(swift ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []),
      '--user-data-dir=' + profile, 'about:blank',
    ], { stdio: 'ignore', windowsHide: true });
    let spawnError;
    child.once('error', error => { spawnError = error; });
    const [port, endpoint] = (await until(async () => {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) throw new Error('Chrome exited: ' + child.exitCode);
      return readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => null);
    }, 'Chrome DevTools connection')).trim().split(/\r?\n/);
    socket = new WebSocket('ws://127.0.0.1:' + port + endpoint);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
  } catch (error) {
    child?.kill();
    server.closeAllConnections();
    server.close();
    throw error;
  }
  const connection = rpc(socket);
  const browserSend = connection.send;
  return {
    origin, requests,
    async page({ width, height }) {
      const { browserContextId } = await browserSend('Target.createBrowserContext');
      const { targetId } = await browserSend('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await browserSend('Target.attachToTarget', { targetId, flatten: true });
      const send = (method, params) => browserSend(method, params, sessionId);
      const errors = [];
      const onEvent = reply => {
        if (reply.sessionId !== sessionId) return;
        if (reply.method === 'Runtime.exceptionThrown') {
          const { text, exception } = reply.params.exceptionDetails;
          errors.push(exception?.description ?? text);
        }
        if (reply.method !== 'Fetch.requestPaused') return;
        const url = new URL(reply.params.request.url);
        const { requestId } = reply.params;
        if (url.origin === origin && !url.pathname.endsWith('.wasm')) {
          void send('Fetch.continueRequest', { requestId }).catch(() => {});
        } else {
          requests.blocked.add(url.href);
          void send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }).catch(() => {});
        }
      };
      connection.listeners.add(onEvent);
      await send('Page.enable');
      await send('Runtime.enable');
      await send('Network.enable');
      await send('Network.setBypassServiceWorker', { bypass: true });
      await send('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await send('Page.addScriptToEvaluateOnNewDocument', {
        source: "Object.defineProperty(globalThis,'WebAssembly',{value:undefined}); Date.now = () => 1796461200000;",
      });
      async function evaluate(fn, arg) {
        const expression = typeof fn === 'string' ? fn : '(' + fn + ')(' + JSON.stringify(arg) + ')';
        const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        return result.result.value;
      }
      async function visible(selector) {
        return evaluate(s => {
          const el = document.querySelector(s);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return r.width && r.height && style.visibility === 'visible' ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
        }, selector);
      }
      async function click(selector) {
        await evaluate(s => document.querySelector(s)?.scrollIntoView({ block: 'nearest' }), selector);
        const { x, y, w, h } = await until(() => visible(selector), selector);
        const point = { x: x + w / 2, y: y + h / 2, button: 'left', clickCount: 1 };
        await send('Input.dispatchMouseEvent', { ...point, type: 'mousePressed' });
        await send('Input.dispatchMouseEvent', { ...point, type: 'mouseReleased' });
      }
      return {
        evaluate, click, visible, send, errors,
        async size({ width, height }) {
          await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
          await until(() => evaluate(`innerWidth === ${width} && innerHeight === ${height}`), 'viewport resize');
          await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
        },
        async goto(path) {
          await send('Page.navigate', { url: origin + path });
          await until(() => evaluate("document.readyState !== 'loading' && location.href !== 'about:blank'").catch(() => false), path, 60000);
        },
        async capture(path) {
          const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
          await writeFile(path, Buffer.from(data, 'base64'));
        },
        async close() {
          connection.listeners.delete(onEvent);
          await browserSend('Target.disposeBrowserContext', { browserContextId });
        },
      };
    },
    version: () => browserSend('Browser.getVersion'),
    gpu: () => browserSend('SystemInfo.getInfo'),
    async close() {
      await Promise.race([browserSend('Browser.close').catch(() => {}), wait(1000)]);
      socket.close();
      child.kill();
      server.closeAllConnections();
      server.close();
      await wait(350);
      await rm(profile, { recursive: true, force: true, maxRetries: 2 }).catch(() => {});
    },
  };
}
