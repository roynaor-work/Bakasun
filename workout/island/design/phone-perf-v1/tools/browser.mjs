import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const output = new URL('../verification/', import.meta.url);
await mkdir(output, { recursive: true });
const island = '/workout/island/';
const pack = 'design/phone-perf-v1/';
const mime = {
  '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
};
const query = '?dev=1&quality=2&autoIdleMs=86400000';
const gameIds = ['soccer', 'streetSlam', 'alpineRush', 'tennis', 'islandRacing',
  'navalDuel', 'boarDefense', 'fireRescue', 'alienDefense', 'catchCriminal'];
const selected = new Set(process.argv.slice(3));
const mode = process.argv[2] ?? 'performance';
const report = { viewport: [844, 390], dpr: 1.5, samples: [] };
const asset = /\.(?:avif|gif|jpe?g|png|svg|webp|ktx2?|woff2?|ttf|otf|glb|gltf|fbx|obj|bin|wav|ogg|opus|aac|m4a|mp3|mp4|webm)$/i;
const tempRoot = path.resolve(tmpdir());
const profile = await mkdtemp(path.join(tempRoot, 'island-phone-chrome-'));

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (server.disconnected) return res.destroy();
    const name = decodeURIComponent(url.pathname);
    if (name.endsWith('.wasm')) return res.writeHead(403).end();
    if (name === '/__phone_bench' || name === island + '__phone_bench') {
      return res.writeHead(200, {'Content-Type':'text/html'}).end('<!doctype html><meta charset="utf-8">');
    }
    let file = path.resolve(root, '.' + name);
    const relative = path.relative(root, file);
    if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
      return res.writeHead(403).end();
    }
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    const length = (await stat(file)).size;
    res.writeHead(200, {
      'Content-Type': mime[path.extname(file)] ?? 'application/octet-stream',
      'Content-Length': length, 'Cache-Control': 'public,max-age=3600',
    });
    const stream = createReadStream(file);
    res.on('close', () => stream.destroy());
    stream.on('error', () => res.destroy()).pipe(res);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
const origin = `http://127.0.0.1:${server.address().port}`;
const binary = process.env.ISLAND_CHROME ?? (process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'chromium');
const chrome = spawn(binary, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--disable-background-networking', '--disable-component-update', '--disable-sync',
  '--no-first-run', '--no-default-browser-check', '--no-proxy-server', '--mute-audio',
  '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank',
], { stdio: ['ignore','ignore','pipe'], windowsHide: true });
let spawnError;
let chromeLog = '';
chrome.stderr.on('data', chunk => { chromeLog = (chromeLog + chunk).slice(-4096); });
chrome.on('error', error => { spawnError = error; });

async function until(check, name, limit = 90_000) {
  const end = Date.now() + limit;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await delay(180);
  }
  throw Error(`Timed out: ${name}`);
}

const init = `(() => {
  performance.setResourceTimingBufferSize(6000);
  Object.defineProperty(globalThis, 'WebAssembly', {value:undefined, configurable:true});
  window.addEventListener('error', (event) => {
    (window.__phoneErrors ??= []).push(String(event.message || event.error || event.target?.src || 'error'));
  });
})()`;

let socket;
async function connect() {
  const [port, endpoint] = await until(async () => {
    if (spawnError) throw spawnError;
    if (chrome.exitCode !== null) throw Error(`Chrome exited: ${chrome.exitCode}\n${chromeLog}`);
    try { return (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).trim().split(/\r?\n/); }
    catch { return null; }
  }, 'Chrome start', 20_000);
  socket = new WebSocket(`ws://127.0.0.1:${port}${endpoint}`);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let next = 0;
  const inflight = new Map();
  const handlers = new Map();
  socket.addEventListener('message', event => {
    const msg = JSON.parse(event.data);
    if (!msg.id) {
      handlers.get(msg.sessionId)?.(msg);
      return;
    }
    const pending = inflight.get(msg.id);
    if (!pending) return;
    inflight.delete(msg.id);
    if (msg.error) pending.reject(Error(msg.error.message));
    else pending.resolve(msg.result);
  });
  const cdp = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++next;
    inflight.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
  return { cdp, handlers };
}

async function page(client, { cache = false } = {}) {
  const { cdp, handlers } = client;
  const { browserContextId } = await cdp('Target.createBrowserContext');
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => cdp(method, params, sessionId);
  const network = new Map();
  handlers.set(sessionId, ({ method, params: p }) => {
    if (method === 'Network.requestWillBeSent') network.set(p.requestId, { url: p.request.url, type: p.type });
    const r = network.get(p.requestId);
    if (!r) return;
    if (method === 'Network.responseReceived') {
      Object.assign(r, { status: p.response.status, worker: p.response.fromServiceWorker, diskCache: p.response.fromDiskCache });
    }
    if (method === 'Network.loadingFinished') r.encoded = p.encodedDataLength;
    if (method === 'Network.loadingFailed') r.failed = p.blockedReason ?? p.errorText;
  });
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Network.enable');
  await call('Network.setCacheDisabled', { cacheDisabled: !cache });
  await call('Network.setBlockedURLs', { urls: ['https://*', '*://*/*.wasm*'] });
  await call('Emulation.setDeviceMetricsOverride', {
    width: report.viewport[0], height: report.viewport[1], deviceScaleFactor: report.dpr,
    mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 },
  });
  await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  await call('Page.addScriptToEvaluateOnNewDocument', { source: init });
  const evaluate = async (expression, timeout = 120_000) => {
    const result = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout, userGesture: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  return {
    evaluate, network,
    async disableHttpCache() { await call('Network.setCacheDisabled', {cacheDisabled:true}); },
    async go(url) { await call('Page.navigate', { url }); },
    async screenshot(name) {
      const { data } = await call('Page.captureScreenshot', { format: 'webp', quality: 91, captureBeyondViewport: false });
      await writeFile(new URL(name + '.webp', output), Buffer.from(data, 'base64'));
    },
    async close() {
      handlers.delete(sessionId);
      await cdp('Target.disposeBrowserContext', { browserContextId });
    },
  };
}

async function inventory(p, anchor = 0) {
  const timings = await p.evaluate(`[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
    .filter(x=>x.startTime >= ${anchor}).map(x=>[x.name,x.transferSize,x.encodedBodySize,x.decodedBodySize,x.duration])`);
  const groups = Object.groupBy(timings, row => row[0].startsWith(origin + '/') ? 'local' : 'external');
  const entries = groups.local ?? [];
  const sum = i => entries.reduce((n, row) => n + row[i], 0);
  const observed = Array.from(p.network.values());
  return {
    requests: entries.length, transferBytes: sum(1), encodedBodyBytes: sum(2), decodedBodyBytes: sum(3),
    assetPaths: [...new Set(entries.filter(row => asset.test(new URL(row[0]).pathname))
      .map(row => decodeURIComponent(new URL(row[0]).pathname.slice(1))))].sort(),
    errors: await p.evaluate('window.__phoneErrors ?? []'),
    httpFailures: [...new Set(observed.filter(r => r.status >= 400 || r.failed)
      .map(r => [r.status ?? r.failed, r.url.replace(origin, '')].join(' ')))],
    externalAttempts: [...new Set(observed.filter(r => !r.url.startsWith(origin + '/') && /^https?:/.test(r.url)).map(r => r.url))],
    wasmAttempts: [...new Set(observed.filter(r => /\.wasm(?:[?#]|$)/.test(r.url)).map(r => r.url.replace(origin, '')))],
  };
}

async function boot(p, enabled, flags = '') {
  await p.go(origin + island + query + (enabled ? '&autoQuality=1' : '') + flags);
  const bootMs = await until(() => p.evaluate('window.__island && __islandBooted && document.documentElement.dataset.ready === "true" ? performance.now() : 0'), 'Island boot');
  await p.evaluate(`(() => {
    const {engine,ui,games} = __island;
    engine.setAvatar({name:'בדיקה',created:true});
    engine.skipTutorial();
    games.sound.setMuted(true);
    ui.closeModal();
  })()`);
  return bootMs;
}

async function enter(p, game) {
  const start = await p.evaluate(`(() => {
    const {engine,games} = __island;
    const id = ${JSON.stringify(game)};
    if (!engine.state.instructionsSeen.includes(id)) engine.state.instructionsSeen.push(id);
    const mark = performance.now();
    games.launch(id, undefined, 1);
    return mark;
  })()`);
  const ready = await until(() => p.evaluate(`(() => {
    const session = __island.games.current?.session;
    const screen = document.querySelector('.game-screen');
    return session && screen?.dataset.game && screen.dataset.starting !== 'true'
      && session.ready !== false
      && (session.debug?.view || session.snapshot?.renderMetrics?.calls || !['soccer','streetSlam'].includes(${JSON.stringify(game)}))
      ? performance.now() : 0;
  })()`), game + ' screen', 40_000);
  return { start, screenReadyMs: ready - start };
}

async function measure(p, scene, enabled) {
  return p.evaluate(`(async () => {
    const mode = ${JSON.stringify(scene)};
    const app = __island;
    const holder = mode === 'hub' ? app.view : app.games.current.session.debug.view;
    const renderer = holder.renderer;
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const backend = ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
    const key = mode === 'hub' ? 'renderWorld' : 'render';
    const draw = holder[key];
    const controller = ${enabled} ? (await import('${island + pack}auto-quality.mjs'))
      .attachRendererQuality({ renderer, afterResize() {
        renderer.setViewport(viewport.x, viewport.y, viewport.z, viewport.w);
        renderer.setScissor(scissor.x, scissor.y, scissor.z, scissor.w);
        renderer.setScissorTest(scissorTest);
      } }) : null;
    const vector = () => ({ copy(v) { Object.assign(this, {x:v.x,y:v.y,z:v.z,w:v.w}); return this; } });
    const viewport = vector(), scissor = vector();
    let scissorTest = false, frozen = false, times = [], transitions = [];
    let level = 0, last = 0;
    function buffer() { return [gl.drawingBufferWidth, gl.drawingBufferHeight]; }
    const baseBuffer = buffer();
    holder[key] = function (...args) {
      if (frozen) return;
      const now = performance.now();
      const active = !document.hidden && (mode === 'hub' ? !holder.paused : !app.games.current.session.snapshot?.paused && !holder.replaying);
      if (controller) {
        renderer.getViewport(viewport); renderer.getScissor(scissor);
        scissorTest = renderer.getScissorTest();
        if (active) controller.setBasePixelRatio(mode === 'hub' ? holder.appliedPixelRatio : baseRatio);
        controller.sample(now, active);
      }
      const next = controller?.level ?? 0;
      if (active && last && now - last < 1000) times.push([now, now-last, next]);
      last = active ? now : 0;
      if (next !== level) {
        transitions.push([now, next, buffer()]);
        level = next;
      }
      draw.apply(this, args);
    };
    const baseRatio = renderer.getPixelRatio();
    const start = performance.now();
    await new Promise(resolve => setTimeout(resolve, 14000));
    const end = performance.now(), endBuffer = buffer();
    const snapshot = mode === 'hub' ? holder.metrics() : holder.metrics?.();
    const frames = times.filter(x => x[0] >= start + 10000);
    const full = times.filter(x => x[0] >= start + 1500);
    const stats = values => {
      const spans = values.map(x=>x[1]).sort((a,b)=>a-b), n=spans.length;
      const q = p => +(spans[Math.max(0,Math.ceil(n*p)-1)] ?? 0).toFixed(3);
      return {n, fps:n ? +(1000*n/spans.reduce((a,b)=>a+b,0)).toFixed(2) : null, p50:q(.5), p90:q(.9), p99:q(.99)};
    };
    frozen = true;
    window.__phoneUnfreeze = () => { frozen=false; holder[key]=draw; controller?.dispose(); };
    return { backend, elapsedMs:end-start, baseBuffer, endBuffer, effectiveRatio:renderer.getPixelRatio(),
      finalLevel:level, transitions:transitions.map(([t,...x])=>[Math.round(t-start),...x]), whole:stats(full),
      steady:stats(frames), calls:snapshot?.calls, triangles:snapshot?.triangles,
      phase:mode === 'hub' ? 'hub' : app.games.current.session.snapshot?.phase };
  })()`);
}

async function performanceRuns(client) {
  for (const scene of ['soccer', 'streetSlam', 'hub'].filter(id => !selected.size || selected.has(id))) {
    for (const enabled of scene === 'streetSlam' ? [true, false] : [false, true]) {
      const p = await page(client);
      try {
        const bootMs = await boot(p, enabled, scene === 'hub' ? '&quality=high' : '');
        await delay(1800);
        const hub = await inventory(p);
        const game = scene !== 'hub' ? await enter(p, scene) : null;
        await delay(900);
        const frames = await measure(p, scene, enabled);
        assert.match(frames.backend ?? '', /SwiftShader/i);
        const assets = await inventory(p, game?.start ?? 0);
        const name = scene + (enabled ? '-after' : '-before');
        await p.screenshot(name);
        const sample = { scene, enabled, bootMs, ...(game ?? {}), hub, assets, frames };
        report.samples.push(sample);
        await save();
        console.log(name, bootMs.toFixed(0), frames.steady.fps, frames.finalLevel, frames.endBuffer);
      } finally { await p.close(); }
    }
  }
}

async function routeRuns(client) {
  for (const game of ['hub', ...gameIds].filter(id => !selected.size || selected.has(id))) {
    const p = await page(client);
    try {
      const bootMs = await boot(p, false);
      await delay(1500);
      const hub = await inventory(p);
      const entered = game === 'hub' ? {start:0} : await enter(p, game);
      await delay(game === 'hub' ? 500 : 5000);
      const assets = await inventory(p, entered.start);
      const status = await p.evaluate(`(() => {
        const s=__island.games.current?.session; const canvas=document.querySelector('.game-screen canvas');
        return { game:document.querySelector('.game-screen')?.dataset.game, ready:s?.ready, hasSession:!!s,
          stage:s?.snapshot?.stage, phase:s?.snapshot?.phase, canvas:canvas && [canvas.width,canvas.height] };
      })()`);
      report.samples.push({scene:game, bootMs, ...entered, assets, hub, status});
      console.log(game, status.game ?? '', assets.requests, assets.assetPaths.length);
    } catch (error) {
      report.samples.push({scene:game, error:String(error), assets:await inventory(p).catch(() => null)});
      console.warn(game, error.message);
    } finally { await p.close(); await save(); }
  }
}

async function controlledRuns(client) {
  for (const scene of ['soccer', 'hub'].filter(id => !selected.size || selected.has(id))) {
    const p = await page(client);
    try {
      await boot(p, false, scene === 'hub' ? '&quality=high' : '&soccerTier=0');
      if (scene === 'soccer') await enter(p, scene);
      const backend = await p.evaluate(`(async () => {
        const isGame = ${scene === 'soccer'};
        const session=__island.games.current?.session;
        const owner=isGame?session.debug.view:__island.view;
        const renderer=owner.renderer, gl=renderer.getContext();
        const original=renderer.render;
        let args;
        renderer.render=function (...next) {
          if (renderer.getRenderTarget()===null) args=next;
          return original.apply(this,next);
        };
        await new Promise(resolve=>setTimeout(resolve,1200));
        renderer.render=original;
        if(!args)throw Error('Missing world draw');
        if(isGame){session.setPaused(true);owner.render=()=>{};}
        else owner.paused=true;
        args[1]=args[1].clone();
        args[1].updateMatrixWorld();
        const vector=()=>({copy(v){this.x=v.x;this.y=v.y;this.z=v.z;this.w=v.w;return this;}});
        const viewport=renderer.getViewport(vector());
        const scissor=renderer.getScissor(vector()), scissorTest=renderer.getScissorTest();
        const size=()=>[gl.drawingBufferWidth,gl.drawingBufferHeight];
        const api=await import('${island + pack}auto-quality.mjs');
        let adapt=null;
        window.__measurePhoneDraw=async enabled=>{
          const url=new URL(location.href);
          if(enabled)url.searchParams.set('autoQuality','1');else url.searchParams.delete('autoQuality');
          history.replaceState(null,'',url);
          adapt?.dispose();
          adapt=api.attachRendererQuality({renderer,afterResize(){
            renderer.setViewport(viewport.x,viewport.y,viewport.z,viewport.w);
            renderer.setScissor(scissor.x,scissor.y,scissor.z,scissor.w);
            renderer.setScissorTest(scissorTest);
          }});
          const values=[],changes=[];
          let start=null,previous=null,level=0;
          await new Promise(resolve=>{
            function tick(now){
              start??=now;
              adapt?.sample(now);
              if(now-start>=8000&&previous!==null)values.push(now-previous);
              previous=now;
              if(level!==(adapt?.level??0)){level=adapt.level;changes.push([Math.round(now-start),level,size()]);}
              original.apply(renderer,args);
              if(now-start<12000)requestAnimationFrame(tick);else resolve();
            }
            requestAnimationFrame(tick);
          });
          values.sort((a,b)=>a-b);
          const q=f=>+(values[Math.ceil(values.length*f)-1]??0).toFixed(2);
          return {enabled,level,changes,buffer:size(),n:values.length,p50:q(.5),p90:q(.9),
            fps:+(1000*values.length/values.reduce((a,b)=>a+b,0)).toFixed(2),
            calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
        };
        const ext=gl.getExtension('WEBGL_debug_renderer_info');
        return ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      })()`);
      assert.match(backend ?? '', /SwiftShader/i);
      const passes = [];
      for (const enabled of [false,true,false]) {
        passes.push(await p.evaluate(`__measurePhoneDraw(${enabled})`));
        if (passes.length < 3) await p.screenshot(scene + (enabled ? '-matched-after' : '-matched-before'));
      }
      report.samples.push({scene,backend,passes,network:await inventory(p)});
      console.log(scene, passes.map(x=>[x.fps,x.level,x.buffer]));
    } catch (error) {
      report.samples.push({scene,error:String(error),network:await inventory(p).catch(()=>null)});
      console.warn(scene,error.message);
    } finally { await p.close(); await save(); }
  }
}

async function cacheRuns(client) {
  const p = await page(client, { cache: true });
  try {
    await p.go(origin + '/__phone_bench');
    await until(() => p.evaluate('location.origin === ' + JSON.stringify(origin)), 'root document');
    const rootWorker = await p.evaluate(`(async () => {
      const start=performance.now();
      const r=await navigator.serviceWorker.register('/sw.js');
      const active=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('root worker timeout')),45000))]);
      const ms=performance.now()-start;
      const cache=await caches.open('bakasun-v61');
      const keys=await cache.keys();
      let bytes=0;
      for(const key of keys) bytes += Number((await cache.match(key)).headers.get('content-length') || 0);
      return {scope:active.scope, ms, entries:keys.length, bytes, state:r.active?.state};
    })()`);
    report.samples.push({rootWorker, network:await inventory(p)});
    await save();
    console.log('root worker', rootWorker.entries, rootWorker.ms.toFixed(0));
  } finally { await p.close(); }

  const q = await page(client, { cache: true });
  try {
    await q.go(origin + island + '__phone_bench');
    await until(() => q.evaluate('location.pathname === ' + JSON.stringify(island + '__phone_bench')), 'cache probe document');
    await q.evaluate(`(async () => {
      const version='island-v2-20261107-37';
      const api=await import('/workout/island/ui/offline.mjs?v='+version);
      await api.registerOfflineWorker();
      await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Island worker timeout')),30000))]);
      const manifest=await api.loadManifest();
      const sets=[['shellAndCore', api.pathsFor(manifest,[],{shell:true})],
        ['all', api.pathsFor(manifest,Object.keys(manifest.games),{shell:true})]];
      window.__phoneCacheRun = async name => {
        const paths=sets.find(([label])=>label===name)[1];
        const omitted=paths.filter(x=>x.endsWith('.wasm'));
        const eligible=paths.filter(x=>!omitted.includes(x));
        const urls=eligible.map(x=>api.hrefOf(x));
        const expect=api.expectedHashes(manifest,eligible);
        const cache=await caches.open(api.cacheName(version));
        const before=(await cache.keys()).length, start=performance.now();
        const cold=await api.downloadSet({urls,cache,expect,verify:true,attempts:1});
        const coldMs=performance.now()-start;
        const warmStart=performance.now();
        const warm=await api.downloadSet({urls,cache,expect,verify:true,attempts:1});
        const warmMs=performance.now()-warmStart;
        const after=(await cache.keys()).length;
        return {name,omitted,before,after,coldMs,warmMs,cold,warm};
      };
    })()`);
    const sample = { timing:[] };
    report.samples.push(sample);
    for (const name of ['shellAndCore','all'].filter(name=>!selected.size||selected.has(name))) {
      const timing = await q.evaluate(`__phoneCacheRun(${JSON.stringify(name)})`, 240_000);
      sample.timing.push(timing);
      sample.network = await inventory(q);
      await save();
      console.log(name, timing.cold.fresh, timing.cold.failed.length, timing.coldMs.toFixed(0), timing.warmMs.toFixed(0));
    }
    await q.disableHttpCache();
    server.disconnected = true;
    try {
      const offlineBootMs = await boot(q, false);
      report.samples.push({offlineBootMs, network:await inventory(q)});
    } catch (error) {
      report.samples.push({offlineError:String(error), network:await inventory(q).catch(() => null)});
    }
    await save();
  } finally { server.disconnected = false; await q.close(); }
}

async function save() {
  await writeFile(new URL(mode + '.json', output), JSON.stringify(report, null, 2) + '\n');
}

let client;
try {
  client = await connect();
  report.chrome = await client.cdp('Browser.getVersion');
  if (mode === 'performance') await performanceRuns(client);
  else if (mode === 'controlled') await controlledRuns(client);
  else if (mode === 'routes') await routeRuns(client);
  else if (mode === 'cache') await cacheRuns(client);
  else throw Error('Choose performance, controlled, routes or cache.');
} finally {
  if (client) await Promise.race([client.cdp('Browser.close').catch(() => {}), delay(900)]);
  socket?.close();
  if (chrome.exitCode === null && !spawnError) {
    chrome.kill();
    await Promise.race([once(chrome, 'exit').catch(() => {}), delay(1000)]);
  }
  server.closeAllConnections();
  server.close();
  assert.equal(path.dirname(profile), tempRoot);
  assert.ok(path.basename(profile).startsWith('island-phone-chrome-'));
  await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 })
    .catch(() => console.warn('Chrome still holds its temporary profile'));
}
