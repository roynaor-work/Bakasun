import { createServer } from 'node:http';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createReadStream } from 'node:fs';
import { mkdtemp, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { measure } from './measure.mjs';
import { previewApp, previewActivity, previewKit } from './preview-hooks.mjs';

const design = dirname(dirname(fileURLToPath(import.meta.url)));
const repo = resolve(process.argv[3] || join(design, '../../../..'));
const browser = process.argv[2];
if (!browser) throw new Error('Provide the path to a locally installed Edge or Chromium browser');
const out = join(design, 'verification');
await mkdir(out, { recursive: true });
const diagnostics = { externalAttempts: [], wasmAttempts: [], missing: [], pageErrors: [] };
const pathPrefix = '/workout/island/';
const designPrefix = pathPrefix + 'design/readable-hebrew-v1/';
const git = promisify(execFile);
const cachedBlobs = new Map();
function baseBlob(relative) {
  if (!cachedBlobs.has(relative)) {
    cachedBlobs.set(relative, git('git', ['-C', repo, 'show', '0a5f30dfc3375d7570a61f2c550cd281435b8bc2:' + relative],
      { encoding:'buffer', maxBuffer:50_000_000, env:{...process.env,GIT_NO_LAZY_FETCH:'1'}, windowsHide:true })
      .then(result => result.stdout, () => null));
  }
  return cachedBlobs.get(relative);
}
let preview = false;
const transforms = { 'app.mjs': previewApp, 'ui/activity.mjs': previewActivity, 'ui/ui-kit.mjs': previewKit };
const mime = {
  '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.html': 'text/html', '.png': 'image/png',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
};
const server = createServer(async (request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  if (/\.wasm$/i.test(pathname)) {
    diagnostics.wasmAttempts.push(pathname);
    response.writeHead(403).end();
    return;
  }
  const isDesign = pathname.startsWith(designPrefix);
  const base = isDesign ? design : repo;
  const path = resolve(base, (isDesign ? pathname.slice(designPrefix.length) : pathname.slice(1)) || 'index.html');
  if (!path.startsWith(base + sep)) { response.writeHead(403).end(); return; }
  let file;
  try {
    if ((await stat(path)).isDirectory()) file = join(path, 'index.html');
    else file = path;
    await stat(file);
    const transform = preview ? transforms[pathname.slice(pathPrefix.length)] : null;
    const body = request.method === 'HEAD' || !transform ? null : transform(await readFile(file, 'utf8'));
    response.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
    response.setHeader('Cache-Control', 'no-store');
    if (request.method === 'HEAD') response.end();
    else if (body !== null) response.end(body);
    else createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch (error) {
    if (error.code === 'ENOENT' && !isDesign && pathname.startsWith(pathPrefix)) {
      const data = await baseBlob(pathname.slice(1));
      if (data) {
        response.setHeader('Content-Type',mime[extname(pathname)] ?? 'application/octet-stream');
        response.setHeader('Cache-Control','no-store');
        response.end(request.method === 'HEAD' ? undefined : data);
        return;
      }
    }
    if (error.code === 'ENOENT') diagnostics.missing.push(pathname);
    else diagnostics.pageErrors.push(String(error));
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;
const profile = await mkdtemp(join(tmpdir(), 'island-readable-'));
const edge = spawn(browser, [
  '--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
  '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=127.0.0.1', '--disable-background-networking', '--disable-sync', '--disable-extensions',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--mute-audio',
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--user-data-dir=' + profile, 'about:blank',
], { stdio: 'ignore', windowsHide: true });
edge.on('error', error => diagnostics.pageErrors.push(String(error)));

async function until(fn, label, timeout = 30_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const result = await fn().catch(() => null);
    if (result) return result;
    await sleep(120);
  }
  throw new Error('Timed out: ' + label);
}

function connect(url) {
  return new Promise((ready, fail) => {
    const socket = new WebSocket(url);
    const pending = new Map();
    const events = new Map();
    let id = 0;
    socket.addEventListener('open', () => ready({
      close: () => socket.close(),
      on: (name, fn) => events.set(name, fn),
      send(method, params = {}) {
        return new Promise((resolve, reject) => {
          pending.set(++id, { resolve, reject });
          socket.send(JSON.stringify({ id, method, params }));
        });
      },
    }));
    socket.addEventListener('error', fail);
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      if (message.id) {
        const call = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) call.reject(new Error(message.error.message));
        else call.resolve(message.result);
      } else events.get(message.method)?.(message.params);
    });
    socket.addEventListener('close', () => {
      for (const call of pending.values()) call.reject(new Error('Browser connection closed'));
      pending.clear();
    });
  });
}

function seed() {
  const {engine, ui} = __island;
  ui.closeModal();
  engine.setAvatar({...engine.state.avatar, name: 'בדיקה', created: true});
  engine.skipTutorial();
  engine.setLearningAge(7);
  engine.state.learning.roundsToday = 2;
  engine.state.events.nextAt = Date.now() + 86400000;
  engine.state.events.active = null;
  engine.state.money = 50000;
  for (const id of ['airbase','fireStation','harbor','soccer','tennis','basketball','library','mathLab','zoo','puzzleRoom']) {
    if (engine.state.buildings.some(b => b.typeId === id)) continue;
    const cell = engine.readyPlots().find(p => p.typeId === id) ?? ui.findCell(id);
    if (cell) engine.state.buildings.push({id:'audit-'+id, typeId:id, x:cell.x, z:cell.z, level:1});
  }
  ui.refresh();
}

const screenshotNames = new Set(['library','soccer-home','tennis-intro','tennis-win','modal-message','tennis-stages']);
const evidence = {};
const runErrors = [];
let cdp;
try {
  const [port] = (await until(() => readFile(join(profile, 'DevToolsActivePort'), 'utf8'), 'local browser')).split(/\r?\n/);
  const target = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  cdp = await connect(target.find(t => t.type === 'page').webSocketDebuggerUrl);
  const evaluate = async expression => {
    const result = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  cdp.on('Runtime.exceptionThrown', event => diagnostics.pageErrors.push(event.exceptionDetails.exception?.description?.split('\n')[0] ?? event.exceptionDetails.text));
  cdp.on('Runtime.consoleAPICalled', event => {
    if (['error','warning'].includes(event.type))
      diagnostics.pageErrors.push(event.args.map(arg => arg.value ?? arg.description).join(' '));
  });
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Network.enable');
  await cdp.send('Network.setBypassServiceWorker', { bypass: true });
  cdp.on('Network.requestWillBeSent', ({ request }) => {
    if (/^https?:/.test(request.url) && !request.url.startsWith(origin + '/')) diagnostics.externalAttempts.push(request.url);
  });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width:844, height:390, mobile:true, deviceScaleFactor:1,
    screenWidth:844, screenHeight:390, screenOrientation:{type:'landscapePrimary',angle:90} });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled:true, maxTouchPoints:5 });
  await cdp.send('Emulation.setLocaleOverride', { locale:'he-IL' });
  await cdp.send('Emulation.setTimezoneOverride', { timezoneId:'Asia/Jerusalem' });
  for (const [mode, params] of [['before',''],['after','&readable=1&hebrewCopy=1']]) {
    preview = mode !== 'before';
    await cdp.send('Storage.clearDataForOrigin', { origin, storageTypes:'all' });
    await cdp.send('Page.navigate', { url: origin + pathPrefix + '?dev=1&quality=2&openStages=0&autoIdleMs=86400000' + params });
    try {
      await until(() => evaluate('Boolean(window.__island)'), 'island boot ' + mode, 180_000);
    } catch (error) {
      diagnostics.boot = await evaluate('({url:location.href,ready:document.readyState,body:document.body.innerText.slice(0,400),files:performance.getEntriesByType("resource").slice(-16).map(x=>x.name),boot:window.__islandBooted})');
      throw error;
    }
    if (mode === 'after') await until(() => evaluate('[...document.styleSheets].some(s=>s.href?.endsWith("/readable.css"))'), 'readable stylesheet');
    const rows = evidence[mode] = {};
    const capture = async (name, action) => {
      try {
        if (action) await evaluate(action);
        await sleep(screenshotNames.has(name) || name === 'first-use' ? 280 : 130);
        rows[name] = await evaluate('(' + measure + ')()');
        if (screenshotNames.has(name)) {
          if (name === 'tennis-stages') {
            await evaluate('document.querySelector("[data-action=stage-play]:disabled")?.scrollIntoView({block:"center"})');
          }
          const { data } = await cdp.send('Page.captureScreenshot', {format:'png',captureBeyondViewport:false});
          await writeFile(join(out, mode + '-' + name + '.png'), Buffer.from(data, 'base64'));
        }
      } catch(error) { runErrors.push({ mode, name, error: String(error).split('\n')[0] }); }
    };
    await capture('first-use');
    await evaluate('(' + seed + ')()');
    await capture('city');
    await capture('map','__island.ui.cityAccess.toggleMap(true)');
    await evaluate('__island.ui.cityAccess.toggleMap(false)');
    await capture('world-message','__island.ui.toast("help.world")');
    await capture('library','__island.games.menu()');
    const ids = await evaluate('__island.games.enabledGames().map(game=>game.id)');
    for (const id of ids) {
      const game = JSON.stringify(id);
      const embedded = await evaluate('Boolean(__island.data.config.minigames[' + game + '].embeddedCampaign)');
      for (const [name, action] of [['home','gameHome'],['stages','stages'],['intro','intro'],['upgrades','gameUpgrades'],['equipment','equipment']]) {
        if (embedded && name === 'home') continue;
        await capture(id + '-' + name, '__island.ui.closeModal();__island.games.' + action + '(' + game + ');void 0');
        if (name === 'intro') await capture(id + '-intro-details', 'document.querySelector(".kid-ux-intro-details")?.setAttribute("open","")');
      }
      for (const [outcome, stars] of [['win',3],['lose',0]]) {
        await capture(id + '-' + outcome, '__island.ui.closeModal();__island.games.showResult(' + game + ',undefined,' +
          JSON.stringify({outcome,stage:1,stars,score:120,money:30,parts:1}) + ');void 0');
      }
    }
    await capture('modal-message', '__island.games.menu();__island.ui.toast("reason.gameBusy");void 0');
  }
  cdp.close();
} catch (error) {
  runErrors.push({ error:String(error), stage:'runner' });
} finally {
  await writeFile(join(out, 'measurements.json'), JSON.stringify({ evidence, diagnostics, runErrors }));
  cdp?.close();
  edge.kill();
  server.closeAllConnections();
  server.close();
}
if (runErrors.length) {
  console.error(runErrors);
  process.exitCode = 1;
}

process.exit(runErrors.length ? 1 : 0);
