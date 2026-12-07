import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { basename, extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { editResponse } from './instrument.mjs';

const island = '/workout/island';
const legacy = island + '/design/locomotion-gait-v1';
const pack = island + '/design/ball-sports-grounding-v1';
const build = '?v=island-v2-20261107-37';
const args = new Map(process.argv.slice(2).map(arg => [arg.slice(2).split('=')[0], arg.slice(arg.indexOf('=')+1)]));
const root = resolve(args.get('root') ?? fileURLToPath(new URL('../../../../../', import.meta.url)));
const own = fileURLToPath(new URL('.', import.meta.url));
const out = resolve(args.get('out') ?? 'grounding-raw');
const game = args.get('game') ?? 'tennis';
const variants = (args.get('variants') ?? 'before,after').split(',');
const seeds = Number(args.get('seeds') ?? 50);
const seconds = Number(args.get('seconds') ?? (game === 'hoops' ? 18 : game === 'tennis' ? 45 : 12));
const capture = args.get('capture')?.split(',');
const captureMode = args.get('capture-mode') ?? 'incident';
if(!Number.isInteger(seeds) || seeds < 0 || seeds > 50 || (!(seconds > 0) || seconds > 120)) throw Error('Invalid sweep window');
const origin = 'http://grounding.localhost';
const pw = process.env.GAIT_PLAYWRIGHT;
const { chromium } = await import(pw ? pathToFileURL(pw).href : 'playwright');
const mime = {'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json',
  '.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg',
  '.webp':'image/webp','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.glb':'model/gltf-binary'};
const document = '<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>בדיקת מגע קרקע</title><style>html,body{margin:0;background:#243342}canvas{display:block;width:100vw;height:100vh}</style></html>';
const source = await import(pathToFileURL(resolve(root, '.'+legacy, 'tools/patch.mjs')).href);
const verifiedRelease = JSON.parse(await readFile(resolve(root, '.'+island, 'release.json'), 'utf8')).version;
if (!build.endsWith('='+verifiedRelease)) throw Error('Use the pinned game release');

await mkdir(out, {recursive:true});
const browser = await chromium.launch({executablePath: process.env.GAIT_CHROME, args:[
  '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--js-flags=--no-expose-wasm',
  '--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
try {
  for (const variant of variants) {
    const page = await browser.newPage({viewport:{width:844,height:390},deviceScaleFactor:1,serviceWorkers:'block'});
    const errors=[], blocked=new Set(), missing=new Set(), cached=new Map();
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() => {Object.defineProperty(globalThis,'WebAssembly',{value:undefined});});
    await page.route('**/*', async route => {
      const u = new URL(route.request().url());
      const send = (status, body, contentType='text/plain') => route.fulfill({status,body,contentType,
        headers:{'Content-Security-Policy':"script-src 'self' 'unsafe-inline' blob:; worker-src 'none'; connect-src 'self'"}});
      if (u.protocol === 'blob:' || u.protocol === 'data:') return route.continue();
      if (u.origin !== origin || /\.wasm$/i.test(u.pathname)) {
        blocked.add(u.pathname);
        return route.abort();
      }
      const path = decodeURIComponent(u.pathname);
      if (path === pack+'/tools/probe') return send(200,document,'text/html');
      const ownFile = path.startsWith(pack+'/tools/');
      const folder = ownFile ? resolve(own) : root;
      const full = resolve(folder, ownFile ? './'+path.slice((pack+'/tools/').length) : '.'+path);
      if (!full.startsWith(folder+sep)) return send(403,'Path outside the local fixture');
      try {
        if (!cached.has(full)) {
          let bytes = await readFile(full);
          if (extname(full) === '.mjs') bytes = Buffer.from(editResponse(
            basename(full), bytes.toString().replaceAll('\r\n','\n'), source.instrument, variant==='after'));
          cached.set(full, bytes);
        }
        return send(200,cached.get(full),mime[extname(full)] ?? 'application/octet-stream');
      } catch (e) {
        if (e.code === 'ENOENT') missing.add(path); else errors.push(String(e));
        return send(e.code === 'ENOENT' ? 404 : 500, String(e));
      }
    });
    try {
      const q = new URLSearchParams({...(process.env.GAIT_V3==='1'&&variant!=='before'?{gaitV3:'1'}:{}),dev:'1',gaitQA:'1',gaitV2:variant==='before'?'0':'1',
        quality:'2',seconds:'36000',dur:'36000',auto:'1',hoopsAuto:'1',hoopsQuality:'2',hoopsProfile:'quick'});
      const entry = game === 'soccer' ? island+'/tools/perf-soccer.html' : pack+'/tools/probe';
      await page.goto(origin+entry+'?'+q,{waitUntil:'domcontentloaded'});
      if (game === 'soccer') await page.waitForFunction(() => globalThis.__gaitSoccer || globalThis.__perf?.error, null,{timeout:90000});
      const metadata = await page.evaluate(async ({entry, game}) => {
        const {start} = await import(entry);
        globalThis.__groundingRun = await start(game);
        return globalThis.__groundingRun.metadata();
      },{entry:pack+'/tools/run-page.mjs'+build, game});
      if (!metadata.gpu?.includes('SwiftShader') || metadata.exposedWasm !== 'undefined') {
        throw Error('Expected SwiftShader with WebAssembly unavailable: '+JSON.stringify(metadata));
      }
      const hash=createHash('sha256'), records=[];
      for (let index=0; index<seeds; index++) {
        const seed=4242+7919*index;
        const data=await page.evaluate(([seed,seconds]) => globalThis.__groundingRun.sweep(seed,seconds),[seed,seconds]);
        hash.update(data.signature);
        const {grounding, incidents=[], live, cycles} = data;
        records.push({seed,live,grounding,incidents:incidents.map(({frames,...event})=>event),
          cycles:cycles && Object.fromEntries(Object.entries(cycles).map(([key,value])=>[key,value.length]))});
        if ((index+1)%10===0 || index+1===seeds) console.log(game,variant,index+1,seeds);
      }
      metadata.layers=await page.evaluate(()=>({gait3:globalThis.__gait3||0,gait3Apply:globalThis.__gait3Apply||0,ground:globalThis.__ground||0}));
      if (records.length) {
        await writeFile(resolve(out,game+'-'+variant+'.json'), JSON.stringify({
          metadata,digest:hash.digest('hex'),records,errors,missing:[...missing],blocked:[...blocked]}));
      }
      if (capture) {
        const [seed, actor, from] = capture;
        const captureRows = [];
        for(let i=1;i<=8;i++){
          const result=await page.evaluate(([seed,actor,from,i,mode]) =>
            mode==='fixture' ? globalThis.__groundingRun.capture(from,i) :
              globalThis.__groundingRun.captureIncident(seed,actor,from,i),
          [Number(seed),actor,Number(from),i,captureMode]);
          captureRows.push(result);
          await page.screenshot({path:resolve(out,game+'-'+variant+'-'+i+'.png'),timeout:90000});
        }
        await writeFile(resolve(out,game+'-'+variant+'-capture.json'),JSON.stringify({metadata,capture,captureRows,errors,missing:[...missing],blocked:[...blocked]}));
      }
    } catch(error) {
      console.error({game,variant,errors,missing:[...missing],blocked:[...blocked]});
      throw error;
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
