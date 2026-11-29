/** Upgrade proof: a phone that runs the REAL historic island release (the code of that commit, read
 * straight from git, nothing rewritten) meets the live release, and then a mocked next one.
 *
 *   node tools/upgrade-proof.mjs                 all scenarios
 *   node tools/upgrade-proof.mjs manual auto     only the named ones (manual, auto, modal)
 *
 * One static server answers /Bakasun/workout/island/ and is switched between three trees, the way
 * GitHub Pages changes under an installed app:
 *   old   the island of UPGRADE_OLD_COMMIT (default 5a838974d = island-v2-20261107-22), from git objects
 *   new   the working tree as it is (the live release)
 *   next  the working tree with its release tag rewritten to a mocked following release
 * The port is fixed (UPGRADE_PORT, default 47822): the origin must stay the same or the device's storage is another site's.
 * Answers carry cache-control max-age=600 and an etag (304 on a match), like GitHub Pages.
 *
 * The device is one persistent Chromium profile (844x390, touch, mobile), so storage survives between
 * opens like an installed app. It is built once on the old release and copied for every scenario:
 *   build   first open (avatar, a save with known money and a marker key), then a plain open of the
 *           start URL: the worker registers and the background download runs as on a phone; then the
 *           "download" button of the panel, so every package is on the device.
 *   manual  open, games menu, download panel, "check for update and download", close, wait in the city.
 *           Then, on the new release, the server moves to "next" and the "full update" button is pressed.
 *   auto    open and touch nothing.
 *   modal   press the check and leave the panel open for 90 s, then kill the app and open it again.
 *   race    auto, with the worker script of the old tag answered late (not run by default).
 * Switches: UPGRADE_REUSE=1 and UPGRADE_KEEP=1 keep the built device between runs; UPGRADE_SW_FILE=<file> answers a candidate
 * offline-sw.js for the new releases (the race scenario is then stored as raceFixed); UPGRADE_SW_DELAY_MS, UPGRADE_TMP, UPGRADE_OUT.
 * Needs Playwright (ISLAND_PLAYWRIGHT=<path to playwright/index.mjs> when it is not installed in the repository).
 * The numbers of 29/11/2026 are in workout/island/verification/upgrade-proof-v25-5/report.json.
 * Every step records the running release, the worker, the island caches and the whole localStorage.
 * Results: report.json, console logs and small JPEG pictures in UPGRADE_OUT. */
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFile,stat,mkdir,writeFile,rm,cp} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {islandChromium} from '../tests/helpers/island-browser.mjs';

const repo=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const islandRoot=path.join(repo,'workout/island');
const OLD_COMMIT=process.env.UPGRADE_OLD_COMMIT||'5a838974d';
const OUT=path.resolve(process.env.UPGRADE_OUT||path.join(islandRoot,'verification/upgrade-proof-v25-5'));
const TMP=path.resolve(process.env.UPGRADE_TMP||path.join(os.tmpdir(),'upgrade-proof'));
const PREFIX='/Bakasun/workout/island/';
const MONEY=4321,WAIT_CITY_MS=90000;
const TEXT=/\.(?:mjs|js|html|css|json|webmanifest)$/;
const TYPES={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.glb':'model/gltf-binary','.webp':'image/webp','.jpg':'image/jpeg','.mp4':'video/mp4','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wasm':'application/wasm'};
const sha=buffer=>createHash('sha256').update(buffer).digest('hex').slice(0,16);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a);

/** Files of one commit, read through a single `git cat-file --batch` process (nothing is checked out). */
function gitTree(commit,dir){
  const child=spawn('git',['cat-file','--batch'],{cwd:repo,stdio:['pipe','pipe','ignore']});
  let buffer=Buffer.alloc(0);const queue=[];
  child.stdout.on('data',chunk=>{
    buffer=buffer.length?Buffer.concat([buffer,chunk]):chunk;
    while(queue.length){
      const nl=buffer.indexOf(10);if(nl<0)return;
      const head=buffer.subarray(0,nl).toString('utf8');
      if(head.endsWith(' missing')){buffer=buffer.subarray(nl+1);queue.shift()(null);continue;}
      const parts=head.split(' '),size=Number(parts[2]);
      if(buffer.length<nl+1+size+1)return;
      const body=Buffer.from(buffer.subarray(nl+1,nl+1+size));buffer=buffer.subarray(nl+2+size);
      queue.shift()(parts[1]==='blob'?body:null);
    }
  });
  return {read:rel=>new Promise(resolve=>{queue.push(resolve);child.stdin.write(`${commit}:${dir}/${rel}\n`);}),close(){child.stdin.end();}};
}

async function serve(){
  const old=gitTree(OLD_COMMIT,'workout/island');
  const oldVersion=JSON.parse((await old.read('release.json')).toString('utf8')).version;
  const newVersion=JSON.parse(await readFile(path.join(islandRoot,'release.json'),'utf8')).version;
  const nextVersion=newVersion.replace(/(\d+)$/,n=>String(Number(n)+1));
  const rewrite=body=>Buffer.from(body.toString('utf8').replaceAll(newVersion,nextVersion),'utf8');
  // The mocked next release: every text file that names the live tag names the next one, and the manifest carries the hashes of those files.
  const manifest=JSON.parse(await readFile(path.join(islandRoot,'offline-manifest.json'),'utf8'));
  for(const p of Object.keys(manifest.files)){
    const file=p===''?'index.html':p;if(!TEXT.test(file))continue;
    const body=await readFile(path.join(islandRoot,file)).catch(()=>null);if(!body||!body.includes(newVersion))continue;
    const next=rewrite(body);manifest.files[p]=[sha(next),next.length];
  }
  const nextManifest=rewrite(Buffer.from(JSON.stringify(manifest)));
  let live='old',swDelayMs=0;const requests=[];
  // UPGRADE_SW_FILE: a candidate offline-sw.js answered in place of the tree's own for the new and next releases (to try a fix without touching the tree).
  const swFile=process.env.UPGRADE_SW_FILE?await readFile(path.resolve(process.env.UPGRADE_SW_FILE)):null;
  async function body(rel){
    if(live==='old')return old.read(rel);
    const file=path.resolve(islandRoot,rel);
    if(file!==islandRoot&&!file.startsWith(islandRoot+path.sep))return null;
    let data;try{if((await stat(file)).isDirectory())return null;data=await readFile(file);}catch{return null;}
    if(live!=='next')return data;
    if(rel==='offline-manifest.json')return nextManifest;
    return TEXT.test(rel)&&data.includes(newVersion)?rewrite(data):data;
  }
  const server=createServer(async(request,response)=>{
    try{
      const url=new URL(request.url,'http://localhost'),pathname=decodeURIComponent(url.pathname);
      if(!pathname.startsWith(PREFIX)||pathname.includes('..')){response.writeHead(404).end();return;}
      let rel=pathname.slice(PREFIX.length);if(rel===''||rel.endsWith('/'))rel+='index.html';
      requests.push({at:Date.now(),live,rel,search:url.search});
      // The race scenario: the worker script asked under the OLD release's tag arrives late, after the page began to prepare the next release.
      if(swDelayMs&&live!=='old'&&rel==='offline-sw.js'&&url.searchParams.get('v')===oldVersion)await sleep(swDelayMs);
      let data=await body(rel);
      if(data&&swFile&&live!=='old'&&rel==='offline-sw.js')data=live==='next'?rewrite(swFile):swFile;
      if(!data){response.writeHead(404,{'cache-control':'max-age=600'}).end();return;}
      const etag='"'+sha(data)+'"',headers={'content-type':TYPES[path.extname(rel).toLowerCase()]||'application/octet-stream','cache-control':'max-age=600',etag};
      if(request.headers['if-none-match']===etag){response.writeHead(304,headers).end();return;}
      response.writeHead(200,{...headers,'content-length':data.length});response.end(data);
    }catch{response.writeHead(500).end();}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(Number(process.env.UPGRADE_PORT)||47822,'127.0.0.1',resolve);});
  return {url:`http://127.0.0.1:${server.address().port}${PREFIX}`,port:server.address().port,oldVersion,newVersion,nextVersion,requests,
    get live(){return live;},set swDelayMs(ms){swDelayMs=ms;},swFile:Boolean(swFile),set(stage){live=stage;log('server now answers:',stage);},
    async close(){old.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}};
}

// ---- the device ----
const gpuArgs=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
/** Every change in the island caches (name and file count) and every worker the browser starts, with the time. */
function timeline(context,page,started){
  const events=[];let last='',stopped=false;
  const onWorker=w=>events.push({at:Date.now()-started,worker:new URL(w.url()).search});
  context.on('serviceworker',onWorker);
  (async()=>{while(!stopped){
    const now=await page.evaluate(async()=>{const o={};for(const n of await caches.keys())if(n.startsWith('island-'))o[n.slice(-2)]=(await (await caches.open(n)).keys()).length;const r=await navigator.serviceWorker.getRegistration();return JSON.stringify({caches:o,active:r?.active?new URL(r.active.scriptURL).searchParams.get('v').slice(-2):null,waiting:Boolean(r?.waiting),installing:Boolean(r?.installing)});}).catch(()=>null);
    if(now){const key=now.replace(/"28":\d+/,m=>'"28":'+(Number(m.slice(5))>0?'filling':'0'));if(key!==last){last=key;events.push({at:Date.now()-started,...JSON.parse(now)});}}
    await sleep(1500);}})();
  return {events,stop(){stopped=true;context.off('serviceworker',onWorker);}};
}
async function openDevice(profile){
  const chromium=await islandChromium();
  const context=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:gpuArgs,viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  for(const page of context.pages())await page.close().catch(()=>{});
  return context;
}
/** A page with its console kept. */
async function newPage(context,consoleLog,label){
  const page=await context.newPage();page.setDefaultTimeout(300000);
  page.on('console',m=>{if(['error','warning'].includes(m.type()))consoleLog.push({at:Date.now(),label,type:m.type(),text:m.text().slice(0,400)});});
  page.on('pageerror',e=>consoleLog.push({at:Date.now(),label,type:'pageerror',text:String(e.message).slice(0,400)}));
  page.on('framenavigated',f=>{if(f===page.mainFrame())consoleLog.push({at:Date.now(),label,type:'navigated',text:f.url()});});
  return page;
}
/** What runs: the tag in the page's own links, the worker, the caches, flags the release watcher leaves. */
const probe=page=>page.evaluate(async()=>{
  const tag=(document.querySelector('link[href*="styles.css?v="]')?.getAttribute('href')||'').split('?v=')[1]||null;
  const controller=navigator.serviceWorker?.controller?.scriptURL||null;
  const files={};for(const name of await caches.keys())if(name.startsWith('island-'))files[name]=(await (await caches.open(name)).keys()).length;
  return {running:tag,search:location.search,worker:controller?new URL(controller).search:null,caches:(await caches.keys()).sort(),cachedFiles:files,
    prefetch:window.__releasePrefetch?{version:window.__releasePrefetch.version,copied:window.__releasePrefetch.copied,total:window.__releasePrefetch.total,downloaded:window.__releasePrefetch.downloaded&&{fresh:window.__releasePrefetch.downloaded.fresh,bytes:window.__releasePrefetch.downloaded.bytes,failed:window.__releasePrefetch.downloaded.failed?.length}}:null,
    switched:window.__releaseSwitch??null,avatarAsked:Boolean(document.querySelector('[data-action=avatar-start]')),modals:document.querySelector('.modal-overlay')?1:0,hasUpdateNow:Boolean(document.querySelector('[data-action=offline-update-now]'))};
}).catch(error=>({error:String(error.message||error).slice(0,200)}));
/** The whole localStorage. `save` is the island save, parsed. */
const storageOf=page=>page.evaluate(()=>{const all={};for(const k of Object.keys(localStorage))all[k]=localStorage.getItem(k);return all;});
function describeSave(all){
  let save={};try{save=JSON.parse(all['island.v1']||'{}');}catch{}
  return {keys:Object.keys(all).sort(),money:save.money,avatarCreated:save.avatar?.created,avatar:JSON.stringify(save.avatar||null),buildings:Array.isArray(save.buildings)?save.buildings.length:(save.buildings&&Object.keys(save.buildings).length),marker:all['island.test.marker']??null,saveBytes:(all['island.v1']||'').length,saveTopKeys:Object.keys(save).sort()};
}
/** Compare two snapshots: what a kid would lose. Money only grows (the city earns every tick). */
function sameSave(before,after){
  const b=describeSave(before),a=describeSave(after),problems=[];
  const lost=b.keys.filter(k=>!a.keys.includes(k)&&!k.startsWith('island.offline'));if(lost.length)problems.push('keys lost: '+lost.join(', '));
  if(!(a.money>=b.money))problems.push(`money went from ${b.money} to ${a.money}`);
  if(a.avatar!==b.avatar)problems.push('avatar changed');
  if(a.marker!==b.marker)problems.push('marker changed');
  if(JSON.stringify(a.buildings)!==JSON.stringify(b.buildings))problems.push(`buildings ${b.buildings} to ${a.buildings}`);
  const missingTop=b.saveTopKeys.filter(k=>!a.saveTopKeys.includes(k));if(missingTop.length)problems.push('save fields lost: '+missingTop.join(', '));
  let changedFields=[];try{const x=JSON.parse(before['island.v1']),y=JSON.parse(after['island.v1']);changedFields=Object.keys(y).filter(k=>JSON.stringify(x[k])!==JSON.stringify(y[k]));}catch{}
  const otherChanged=a.keys.filter(k=>k!=='island.v1'&&before[k]!==after[k]);
  return {ok:!problems.length,problems,moneyBefore:b.money,moneyAfter:a.money,changedSaveFields:changedFields,otherKeysChangedOrAdded:otherChanged};
}
const cityReady=page=>page.waitForFunction(()=>{const b=document.querySelector('[data-action=quick-games]');return Boolean(b&&b.offsetParent!==null&&!document.querySelector('#boot-splash:not([hidden])'));},null,{timeout:300000});
const shot=async(page,name)=>{await mkdir(OUT,{recursive:true});await page.screenshot({path:path.join(OUT,name+'.jpg'),type:'jpeg',quality:55}).catch(()=>{});};
const tap=async(page,selector)=>{const l=page.locator(selector).first();await l.scrollIntoViewIfNeeded();await l.tap();};
async function openPanel(page){
  await tap(page,'[data-action=quick-games]');
  await page.waitForSelector('[data-offline-panel]');
  await page.locator('[data-offline-panel]').scrollIntoViewIfNeeded();
}
/** Wait until the running tag is `version`; returns ms, or null after `limit`. Polls through reloads. */
async function waitRunning(page,version,limit){
  const started=Date.now();
  while(Date.now()-started<limit){
    const tag=await page.evaluate(()=>(document.querySelector('link[href*="styles.css?v="]')?.getAttribute('href')||'').split('?v=')[1]||null).catch(()=>null);
    if(tag===version)return Date.now()-started;
    await sleep(250);
  }
  return null;
}

async function buildDevice(server,profile,consoleLog){
  await rm(profile,{recursive:true,force:true});
  server.set('old');
  let context=await openDevice(profile),page=await newPage(context,consoleLog,'build-first-open');
  // The first open: an avatar and a save a kid would have. dev=1 only gives the test a handle on the engine.
  await page.goto(server.url+'?dev=1&autodownload=0',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__island?.view?.metrics().avatarLoaded,null,{timeout:300000});
  if(await page.locator('[data-action=avatar-start]').count())await page.locator('[data-action=avatar-start]').click();
  await page.evaluate(money=>{const e=window.__island.engine;e.skipTutorial();e.state.money=money;localStorage.setItem('island.test.marker','keep');if(!e.save().ok)throw Error('save');},MONEY);
  await page.close();
  // The icon: the plain start URL, with the background download as shipped (60 s idle, one file at a time).
  page=await newPage(context,consoleLog,'build-icon-open');
  const t0=Date.now();await page.goto(server.url,{waitUntil:'domcontentloaded'});await cityReady(page);
  const first=await probe(page);
  log('old release open, running',first.running,'city ready after',Date.now()-t0,'ms; waiting for the background download');
  const autoLimit=Number(process.env.UPGRADE_AUTO_MS||600000);let auto=null;
  while(Date.now()-t0<autoLimit){
    auto=await page.evaluate(()=>{const s=window.__offlineState;return s?{state:s.state,phase:s.phase,done:s.progress?.done,total:s.progress?.total,wanted:s.wanted}:null;});
    if(auto&&['ready','partial','error','weak-device','save-data','slow-connection'].includes(auto.state))break;
    await sleep(5000);
  }
  const autoMs=Date.now()-t0;log('background download:',JSON.stringify(auto),'after',autoMs,'ms');
  // Then the panel's own download button: every package on the device, like a phone that played every game.
  await openPanel(page);
  const before=await page.evaluate(()=>document.querySelector('[data-offline-panel] .offline-status')?.textContent);
  await tap(page,'[data-action=offline-download-all]');
  await page.waitForFunction(()=>document.querySelector('[data-offline-panel]')?.dataset.complete==='true',null,{timeout:1200000});
  await page.waitForFunction(()=>!document.querySelector('[data-action=offline-download-all]')?.disabled);
  const statusText=await page.evaluate(()=>document.querySelector('[data-offline-panel] .offline-status')?.textContent);
  const versionText=await page.evaluate(()=>document.querySelector('[data-app-version]')?.textContent);
  await shot(page,'0-old-release-panel-all-downloaded');
  await tap(page,'[data-action=close-modal]');
  await sleep(1500);
  const state=await probe(page),storage=await storageOf(page);
  await page.close();await context.close();
  return {running:first.running,autoDownload:auto,autoMs,panelBefore:before,panelAfter:statusText,versionLine:versionText,state,storage,save:describeSave(storage)};
}

/** A cold open of the start URL, like the icon. Counts code answered by the network instead of the worker. */
async function iconOpen(context,server,consoleLog,label){
  const page=await newPage(context,consoleLog,label),fromNetwork=[];
  page.on('response',r=>{try{if(!r.fromServiceWorker()&&/\.(?:mjs|js|html)$|\/$/.test(new URL(r.url()).pathname))fromNetwork.push(new URL(r.url()).pathname.slice(PREFIX.length)+new URL(r.url()).search);}catch{}});
  const t0=Date.now();await page.goto(server.url,{waitUntil:'domcontentloaded'});
  return {page,fromNetwork,t0};
}

async function pressCheck(page,step,name){
  await openPanel(page);
  step.panelVersionLine=await page.evaluate(()=>document.querySelector('[data-app-version]')?.textContent);
  step.hasFullUpdateButton=await page.locator('[data-action=offline-update-now]').count()>0;
  const t=Date.now();await tap(page,'[data-action=offline-check-update]');
  await shot(page,name+'-check-pressed');
  // The button is disabled while the check, the download and the preparation of the next release run.
  await page.waitForFunction(()=>{const b=document.querySelector('[data-action=offline-check-update]');return !b||!b.disabled;},null,{timeout:900000}).catch(()=>{});
  step.checkMs=Date.now()-t;
  step.panelText=await page.evaluate(()=>document.querySelector('[data-offline-panel] .offline-status')?.textContent).catch(()=>null);
  step.afterCheck=await probe(page);
  await shot(page,name+'-check-done');
}

async function scenarioManual(server,profile,consoleLog,baseline){
  const out={name:'manual'};server.set('new');
  const context=await openDevice(profile);
  try{
    const {page,fromNetwork,t0}=await iconOpen(context,server,consoleLog,'manual');
    const line=timeline(context,page,t0);out.timeline=line.events;
    await cityReady(page);out.cityReadyMs=Date.now()-t0;out.atOpen=await probe(page);out.codeFromNetworkAtOpen=fromNetwork.length;
    out.saveAtOpen=sameSave(baseline,await storageOf(page));
    await pressCheck(page,out,'A1-manual');
    if(out.afterCheck.running===server.newVersion||(await waitRunning(page,server.newVersion,1))!==null)out.switchedDuringCheck=true;
    else{
      await tap(page,'[data-action=close-modal]').catch(()=>{});const closed=Date.now();
      const ms=await waitRunning(page,server.newVersion,WAIT_CITY_MS);out.switchAfterCloseMs=ms;out.switchAfterOpenMs=ms===null?null:Date.now()-t0;
      if(ms===null){out.stuck=await probe(page);await shot(page,'A2-manual-not-switched-after-90s');
        const more=await waitRunning(page,server.newVersion,210000);out.switchAfterCloseLateMs=more===null?null:Date.now()-closed;}
    }
    line.stop();await cityReady(page);out.afterSwitch=await probe(page);out.avatarAskedAgain=await page.locator('[data-action=avatar-start]').count()>0;
    const afterNew=await storageOf(page);out.saveAfterSwitch=sameSave(baseline,afterNew);
    await shot(page,'A3-manual-on-new-release');
    if(out.afterSwitch.running===server.newVersion){await openPanel(page);await sleep(4000);out.panelOnNew=await page.evaluate(()=>document.querySelector('[data-offline-panel] .offline-status')?.textContent).catch(()=>null);await shot(page,'A3b-manual-panel-on-new-release');await tap(page,'[data-action=close-modal]');await sleep(1000);}
    if(out.afterSwitch.running!==server.newVersion)return out;
    // Full update on the new release, against a mocked next one.
    server.set('next');
    await openPanel(page);
    await page.waitForFunction(()=>document.querySelector('[data-version-compare]')?.dataset.differs==='true',null,{timeout:120000}).catch(()=>{});
    out.fullUpdate={row:await page.evaluate(()=>document.querySelector('[data-version-compare]')?.textContent).catch(()=>null),button:await page.locator('[data-action=offline-update-now]').textContent().catch(()=>null)};
    await page.locator('[data-action=offline-update-now]').scrollIntoViewIfNeeded();await shot(page,'A4-full-update-before');
    const t1=Date.now();await tap(page,'[data-action=offline-update-now]');
    const ms=await waitRunning(page,server.nextVersion,300000);out.fullUpdate.ms=ms;
    if(ms===null){out.fullUpdate.stuck=await probe(page);out.fullUpdate.text=await page.evaluate(()=>document.querySelector('[data-offline-panel] .offline-status')?.textContent).catch(()=>null);await shot(page,'A5-full-update-stuck');return out;}
    await cityReady(page);out.fullUpdate.totalMs=Date.now()-t1;out.fullUpdate.after=await probe(page);
    out.fullUpdate.save=sameSave(afterNew,await storageOf(page));out.fullUpdate.saveAgainstBaseline=sameSave(baseline,await storageOf(page));
    await openPanel(page);await page.waitForFunction(()=>document.querySelector('[data-version-compare]')?.dataset.latest,null,{timeout:60000}).catch(()=>{});
    out.fullUpdate.rowAfter=await page.evaluate(()=>document.querySelector('[data-version-compare]')?.textContent).catch(()=>null);
    await page.locator('[data-version-compare]').scrollIntoViewIfNeeded().catch(()=>{});await shot(page,'A6-full-update-after');
    return out;
  }finally{await context.close();}
}

async function scenarioAuto(server,profile,consoleLog,baseline,{name='auto',pic='B1-auto'}={}){
  const out={name};server.set('new');
  const context=await openDevice(profile);
  try{
    const {page,fromNetwork,t0}=await iconOpen(context,server,consoleLog,name);
    await cityReady(page);out.cityReadyMs=Date.now()-t0;out.atOpen=await probe(page);out.codeFromNetworkAtOpen=fromNetwork.length;
    const ms=await waitRunning(page,server.newVersion,Number(process.env.UPGRADE_AUTO_SWITCH_MS||1500000));out.switchAfterCityReadyMs=ms;out.switchAfterOpenMs=ms===null?null:Date.now()-t0;
    if(ms===null){out.stuck=await probe(page);await shot(page,pic+'-not-switched');return out;}
    await cityReady(page);out.afterSwitch=await probe(page);out.saveAfterSwitch=sameSave(baseline,await storageOf(page));
    out.offlineStatus=JSON.parse((await storageOf(page))['island.offline.status']||'null');
    await openPanel(page);await sleep(5000);out.panelOnNew=await page.evaluate(()=>document.querySelector('[data-offline-panel] .offline-status')?.textContent).catch(()=>null);
    await shot(page,pic+'-on-new-release');await tap(page,'[data-action=close-modal]');
    // The next icon open: the new release from the device.
    await page.close();
    const again=await iconOpen(context,server,consoleLog,name+'-reopen');await cityReady(again.page);
    out.reopen={...(await probe(again.page)),codeFromNetwork:again.fromNetwork.length,cityReadyMs:Date.now()-again.t0,save:sameSave(baseline,await storageOf(again.page))};
    return out;
  }finally{await context.close();}
}

async function scenarioModal(server,profile,consoleLog,baseline){
  const out={name:'modal'};server.set('new');
  const context=await openDevice(profile);
  try{
    let {page,t0}=await iconOpen(context,server,consoleLog,'modal');
    await cityReady(page);out.atOpen=await probe(page);
    await pressCheck(page,out,'C1-modal');
    // The panel stays open: does the old release switch behind it?
    const ms=await waitRunning(page,server.newVersion,WAIT_CITY_MS);out.switchWithPanelOpenMs=ms;
    out.afterWaitWithPanelOpen=await probe(page);await shot(page,'C2-modal-panel-left-open-90s');
    if(ms===null){
      out.saveBeforeKill=sameSave(baseline,await storageOf(page));
      await page.close();                                   // the app is swiped away
      const again=await iconOpen(context,server,consoleLog,'modal-reopen');page=again.page;t0=again.t0;
      await page.waitForFunction(()=>document.querySelector('link[href*="styles.css?v="]'),null,{timeout:60000});
      out.reopenFirstRunning=(await probe(page)).running;
      const sw=await waitRunning(page,server.newVersion,300000);out.reopenSwitchMs=sw;
      if(sw===null){out.stuck=await probe(page);await shot(page,'C3-modal-reopen-not-switched');return out;}
    }
    await cityReady(page);out.afterSwitch=await probe(page);out.saveAfterSwitch=sameSave(baseline,await storageOf(page));
    await shot(page,'C3-modal-on-new-release');
    return out;
  }finally{await context.close();}
}

/** The same as auto, but the new worker code asked under the old release's tag is answered UPGRADE_SW_DELAY_MS late (default 45 s):
 * it activates after the old page opened the cache of the release it prepares. */
async function scenarioRace(server,profile,consoleLog,baseline){
  server.swDelayMs=Number(process.env.UPGRADE_SW_DELAY_MS||45000);
  try{const out=await scenarioAuto(server,profile,consoleLog,baseline,{name:server.swFile?'raceFixed':'race',pic:server.swFile?'D2-race-fixed-worker':'D1-race'});out.swDelayMs=Number(process.env.UPGRADE_SW_DELAY_MS||45000);out.candidateWorker=server.swFile;return out;}
  finally{server.swDelayMs=0;}
}
const SCENARIOS={manual:scenarioManual,auto:scenarioAuto,modal:scenarioModal,race:scenarioRace};
async function main(){
  const wanted=process.argv.slice(2).filter(a=>SCENARIOS[a]);const names=process.argv.includes('build')?wanted:wanted.length?wanted:['manual','auto','modal'];
  await mkdir(OUT,{recursive:true});await mkdir(TMP,{recursive:true});
  const server=await serve(),consoleLog=[];
  const reportFile=path.join(OUT,'report.json');
  let report={};try{report=JSON.parse(await readFile(reportFile,'utf8'));}catch{}
  Object.assign(report,{oldCommit:OLD_COMMIT,oldVersion:server.oldVersion,newVersion:server.newVersion,nextVersion:server.nextVersion+' (mock)',viewport:'844x390 touch mobile, headless Chromium, SwiftShader',when:new Date().toISOString()});
  report.scenarios??={};
  const pristine=path.join(TMP,'pristine'),work=path.join(TMP,'work'),stored=path.join(TMP,'baseline.json');
  log('old',server.oldVersion,'new',server.newVersion,'next',server.nextVersion,'at',server.url);
  try{
    let baseline;
    if(process.env.UPGRADE_REUSE==='1'&&await stat(pristine).then(()=>true,()=>false)){baseline=JSON.parse(await readFile(stored,'utf8'));log('reusing the built device');}
    else{
      const built=await buildDevice(server,pristine,consoleLog);baseline=built.storage;
      await writeFile(stored,JSON.stringify(baseline));
      report.build={running:built.running,backgroundDownload:built.autoDownload,backgroundDownloadMs:built.autoMs,panelBefore:built.panelBefore,panelAfter:built.panelAfter,versionLine:built.versionLine,worker:built.state.worker,caches:built.state.caches,save:built.save};
      log('device built:',JSON.stringify(report.build.save));
    }
    for(const name of names){
      await rm(work,{recursive:true,force:true});await cp(pristine,work,{recursive:true});
      const from=consoleLog.length,started=Date.now();log('scenario',name);
      let result;try{result=await SCENARIOS[name](server,work,consoleLog,baseline);}catch(error){result={name,failed:String(error.stack||error).slice(0,1500)};}
      result.tookMs=Date.now()-started;
      // What the device asked the server about releases and workers (ms from the scenario start), and how many files it downloaded.
      const asked=server.requests.filter(q=>q.at>=started);
      result.serverLog={files:asked.length,key:asked.filter(q=>['offline-sw.js','release.json','offline-manifest.json'].includes(q.rel)).map(q=>`${q.at-started} ${q.live} ${q.rel}${q.search.replace(/check=\d+/,'check')}`).slice(0,80)};report.scenarios[result.name||name]=result;
      await writeFile(path.join(OUT,`console-${result.name||name}.json`),JSON.stringify(consoleLog.slice(from).map(e=>({...e,at:e.at-started})),null,1));
      await writeFile(reportFile,JSON.stringify(report,null,1));
      log('scenario',name,'done:',JSON.stringify(result).slice(0,1800));
    }
  }finally{
    await writeFile(reportFile,JSON.stringify(report,null,1));
    await rm(work,{recursive:true,force:true});
    if(process.env.UPGRADE_KEEP!=='1')await rm(TMP,{recursive:true,force:true});
    await server.close();
  }
}
main().catch(error=>{console.error(error);process.exit(1);});
