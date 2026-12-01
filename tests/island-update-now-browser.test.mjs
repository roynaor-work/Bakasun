import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {islandChromium} from './helpers/island-browser.mjs';
import {serveTwoReleases} from './helpers/island-two-releases.mjs';
import {compareLine} from '../workout/island/ui/update-now.mjs';

/** Full update in a real browser (ISLAND_UPDATE_BROWSER=1 or ISLAND_OFFLINE_BROWSER=1), phone viewport 844x390 with touch.
 * One tree is served as two releases (tests/helpers/island-two-releases.mjs): the device first installs the old one and
 * opens from its own cache, like the home-screen icon; then the server "deploys" the new one.
 *  1. the panel shows running against live, one press on "full update" lands on the new release, the save is intact;
 *  2. a worker hand-over that hangs ends in the forced path: only island caches and the island worker go, the save stays;
 *  3. the automatic switch is not blocked by the download panel, and a prepared release is switched to on a cold open;
 *  4. a device copy that cannot run is rescued from the network instead of a stuck splash.
 * Screenshots go to ISLAND_UPDATE_SHOTS when set. */
const enabled=process.env.ISLAND_UPDATE_BROWSER==='1'||process.env.ISLAND_OFFLINE_BROWSER==='1';
const gpuArgs=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const shots=process.env.ISLAND_UPDATE_SHOTS||'';
const shot=async(page,name)=>{if(!shots)return;await mkdir(shots,{recursive:true});await page.screenshot({path:path.join(shots,name+'.png')});};
const MONEY=4321,DEFAULT_QUERY='?dev=1&autodownload=0',QUERY=DEFAULT_QUERY;
/** The city earns a little every tick, so the saved money only grows: the save is the same save when it is MONEY plus some income. */
const sameSave=(money,label)=>assert.ok(money>=MONEY&&money<MONEY+1500,label+': the saved money is '+money);

const up=page=>page.waitForFunction(()=>window.__island?.view?.metrics().avatarLoaded,null,{timeout:300000});
const running=page=>page.evaluate(async()=>(await import(new URL('./release.mjs',location.href).href)).DATA_VERSION);
/** Everything a save consists of, without the offline bookkeeping keys. */
const saveState=page=>page.evaluate(()=>({keys:Object.keys(localStorage).filter(k=>!k.startsWith('island.offline')).sort(),marker:localStorage.getItem('island.test.marker'),
 money:JSON.parse(localStorage.getItem('island.v1')||'{}').money,avatar:JSON.parse(localStorage.getItem('island.v1')||'{}').avatar?.created,live:window.__island?.engine.state.money}));
const cacheNames=page=>page.evaluate(()=>caches.keys());
const openPanel=async page=>{await page.evaluate(()=>window.__island.games.menu());await page.waitForSelector('[data-offline-panel][data-update-now]');};
const row=page=>page.evaluate(()=>{const r=document.querySelector('[data-version-compare]');return {text:r.textContent,differs:r.dataset.differs};});

/** A phone that installed the old release, played (a save exists) and now opens from its own cache. */
async function device(browser,server,QUERY=DEFAULT_QUERY){
 const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 const errors=[];const watch=page=>{page.setDefaultTimeout(300000);page.on('pageerror',e=>errors.push(e.message));return page;};
 let page=watch(await context.newPage());
 await page.goto(server.url+QUERY,{waitUntil:'domcontentloaded'});await up(page);
 if(await page.locator('[data-action=avatar-start]').count())await page.locator('[data-action=avatar-start]').click();
 await page.evaluate(money=>{const e=window.__island.engine;e.skipTutorial();e.state.money=money;localStorage.setItem('island.test.marker','keep');if(!e.save().ok)throw Error('save');},MONEY);
 const downloaded=await page.evaluate(async()=>{const m=await import(new URL('./ui/offline.mjs',location.href).href);const r=await m.downloadGames({games:[]});return {total:r.total,failed:r.failed};});
 assert.deepEqual(downloaded.failed,[],'the old release downloads and verifies against its own manifest');
 await page.waitForFunction(()=>navigator.serviceWorker.controller);
 await page.close();
 // The icon: a cold open, answered by the old worker from the device.
 page=watch(await context.newPage());const fromNetwork=[];page.on('response',r=>{if(!r.fromServiceWorker()&&/\.(?:mjs|js|html)(?:\?|$)|\/$/.test(new URL(r.url()).pathname))fromNetwork.push(r.url());});
 await page.goto(server.url+QUERY,{waitUntil:'domcontentloaded'});await up(page);
 assert.equal(await running(page),server.oldVersion);
 assert.deepEqual(fromNetwork,[],'the old release opens from the device');
 const before=await saveState(page);sameSave(before.money,'before');assert.equal(before.marker,'keep');
 return {context,page,errors,before,watch};
}
/** After an update: the new release runs, the row says so, and the save is the same save. */
async function assertUpdated(page,server,before,label,{oldCacheGone=true,panel=true}={}){
 await up(page);
 assert.equal(await running(page),server.newVersion,label+': the new release runs');
 assert.equal(await page.locator('[data-action=avatar-start]').count(),0,label+': the avatar was not asked for again');
 const after=await saveState(page);
 sameSave(after.money,label);sameSave(after.live,label+' (the running game loaded the save)');assert.ok(after.money>=before.money,label+': money did not go back');assert.equal(after.avatar,true,label);
 assert.equal(after.marker,'keep',label);assert.deepEqual(after.keys,before.keys,label+': no save key was removed or added');
 if(panel){await openPanel(page);await page.waitForFunction(()=>document.querySelector('[data-version-compare]')?.dataset.latest);}
 if(panel)assert.deepEqual(await row(page),{text:compareLine(server.newVersion,server.newVersion).text,differs:'false'},label+': the panel shows the new release as running and live');
 if(oldCacheGone)assert.ok(!(await cacheNames(page)).includes('island-assets-'+server.oldVersion),label+': the old cache is gone');
 // Whatever island cache exists holds the new release's page, never the old one.
 const pages=await page.evaluate(async()=>{const out=[];for(const name of await caches.keys()){if(!name.startsWith('island-assets-'))continue;const hit=await (await caches.open(name)).match(new URL('./',location.href).href,{ignoreSearch:true});if(hit)out.push(await hit.text());}return out;});
 for(const html of pages){assert.ok(html.includes(server.newVersion),label+': a cached page is the new release');assert.ok(!html.includes(server.oldVersion),label+': no cached page of the old release is left');}
}
const launch=async()=>(await islandChromium()).launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:gpuArgs});

test('full update: the panel shows old against live, one press lands on the live release, the save stays',{skip:!enabled,timeout:1200000},async()=>{
 const server=await serveTwoReleases(),browser=await launch();
 try{
  const d=await device(browser,server);
  server.deploy();
  await openPanel(d.page);await d.page.waitForFunction(()=>document.querySelector('[data-version-compare]')?.dataset.differs==='true');
  assert.deepEqual(await row(d.page),{text:compareLine(server.oldVersion,server.newVersion).text,differs:'true'});
  assert.equal(await d.page.locator('[data-action=offline-update-now]').textContent(),'עדכון מלא לגרסה העדכנית');
  await d.page.locator('[data-action=offline-update-now]').scrollIntoViewIfNeeded();await shot(d.page,'1-before-old-against-live');
  const t0=Date.now();
  await d.page.locator('[data-action=offline-update-now]').tap();
  await d.page.waitForURL(u=>u.searchParams.get('release')===server.newVersion,{timeout:180000});
  assert.equal(new URL(d.page.url()).searchParams.has('forced'),false,'the worker hand-over worked, the forced path was not needed');
  await assertUpdated(d.page,server,d.before,'full update');
  console.log('update-now: press to the new release up',Date.now()-t0,'ms');
  assert.match(await d.page.evaluate(()=>navigator.serviceWorker.controller?.scriptURL||''),new RegExp('v='+server.newVersion+'&v25=1'));
  assert.deepEqual(await cacheNames(d.page),['island-assets-'+server.newVersion]);
  await d.page.locator('[data-version-compare]').scrollIntoViewIfNeeded();await shot(d.page,'2-after-live-runs');
  // The icon again: a cold open stays on the new release, from the device.
  await d.page.close();const again=d.watch(await d.context.newPage());await again.goto(server.url+QUERY,{waitUntil:'domcontentloaded'});await up(again);
  assert.equal(await running(again),server.newVersion,'the next open from the icon is the new release');
  // Already live: the button says so and replaces nothing.
  await openPanel(again);await again.locator('[data-action=offline-update-now]').tap();
  await again.waitForFunction(()=>document.querySelector('[data-offline-panel]').dataset.updateState==='current'&&/הגרסה העדכנית כבר רצה כאן/.test(document.querySelector('.offline-status').textContent));
  assert.deepEqual(d.errors,[]);
  await d.context.close();
 }finally{await browser.close();await server.close();}
});

test('full update with a worker that cannot be installed: with the update guard (default) nothing is removed and the old release keeps running; with no network nothing is removed',{skip:!enabled,timeout:1200000},async()=>{
 const server=await serveTwoReleases(),browser=await launch();
 try{
  const d=await device(browser,server);
  server.deploy();
  // No network: the press changes nothing.
  await openPanel(d.page);await d.context.setOffline(true);
  await d.page.locator('[data-action=offline-update-now]').tap();
  await d.page.waitForFunction(()=>document.querySelector('[data-offline-panel]').dataset.updateState==='offline'&&/אין רשת כרגע/.test(document.querySelector('.offline-status').textContent)&&!document.querySelector('[data-action=offline-update-now]').disabled);
  assert.deepEqual(await cacheNames(d.page),['island-assets-'+server.oldVersion],'offline: the device cache is untouched');
  assert.equal(await running(d.page),server.oldVersion);
  await d.context.setOffline(false);
  // The new worker script answers 500: the hand-over cannot happen.
  server.failWorker(server.newVersion);
  await d.page.evaluate(()=>{caches.open('other-app-cache').then(c=>c.put('/x',new Response('other')));});
  const t0=Date.now();
  await d.page.locator('[data-action=offline-update-now]').tap();
  // Update guard (v25.9): the hand-over did not take, so the press ends there. No forced path: the running release,
  // its cache and its worker stay (the forced path is covered with ?updateGuard=0 in the hung-worker test below).
  await d.page.waitForFunction(()=>document.querySelector('[data-offline-panel]').dataset.updateState==='failed'&&!document.querySelector('[data-action=offline-update-now]').disabled,null,{timeout:180000});
  console.log('update-now: worker refused, press to the end of the guarded attempt',Date.now()-t0,'ms');
  assert.equal(await running(d.page),server.oldVersion,'the old release keeps running');
  assert.equal(new URL(d.page.url()).searchParams.has('forced'),false);
  const names=await cacheNames(d.page);
  assert.ok(names.includes('island-assets-'+server.oldVersion),'the running release keeps its cache: '+names);
  assert.ok(names.includes('other-app-cache'),'a cache that is not the island\'s stays: '+names);
  assert.equal(await d.page.evaluate(()=>new URL(navigator.serviceWorker.controller.scriptURL).searchParams.get('v')),server.oldVersion,'the old worker still controls the page');
  const kept=await saveState(d.page);sameSave(kept.money,'guarded');assert.deepEqual(kept.keys,d.before.keys);assert.equal(kept.marker,'keep');
  await shot(d.page,'3-after-guarded-update');
  assert.deepEqual(d.errors,[]);
  await d.context.close();
 }finally{await browser.close();await server.close();}
});

test('automatic switch: the open download panel does not block it; a prepared release is switched to on a cold open; never during a minigame',{skip:!enabled,timeout:1200000},async()=>{
 const server=await serveTwoReleases(),browser=await launch();
 try{
  // a) The panel is open (the parent came to update): the watcher prepares and switches by itself.
  const a=await device(browser,server);
  server.deploy();
  await openPanel(a.page);
  // A minigame is running: the watcher prepares the release but must not replace the page.
  await a.page.evaluate(()=>{const e=window.__island.engine;window.__realActive=e.isMinigameActive;e.isMinigameActive=()=>true;document.dispatchEvent(new Event('visibilitychange'));});
  await a.page.waitForTimeout(15000);
  assert.equal(await running(a.page),server.oldVersion,'during a minigame the release is not replaced');assert.equal(new URL(a.page.url()).searchParams.has('release'),false);
  await a.page.evaluate(()=>{window.__island.engine.isMinigameActive=window.__realActive;});
  await a.page.waitForURL(u=>u.searchParams.get('release')===server.newVersion,{timeout:180000});
  await assertUpdated(a.page,server,a.before,'automatic switch with the panel open');
  await a.context.close();
  // b) Cold open with the live release already prepared: the hand-over happens before the city is built.
  server.rollback();
  const b=await device(browser,server);
  server.deploy();
  const prepared=await b.page.evaluate(async version=>{const m=await import(new URL('./ui/offline.mjs',location.href).href);const r=await m.prefetchRelease(version);return {failed:r.downloaded.failed,marker:JSON.parse(localStorage.getItem('island.offline.prepared')||'null')?.version};},server.newVersion);
  assert.deepEqual(prepared.failed,[]);assert.equal(prepared.marker,server.newVersion,'a complete prefetch is recorded');
  await b.page.close();
  const cold=b.watch(await b.context.newPage());
  const t0=Date.now();
  await cold.goto(server.url+QUERY,{waitUntil:'domcontentloaded'});
  await cold.waitForURL(u=>u.searchParams.get('release')===server.newVersion,{timeout:120000});
  console.log('update-now: cold open to the hand-over',Date.now()-t0,'ms');
  assert.equal(await cold.evaluate(()=>JSON.parse(localStorage.getItem('island.offline.coldSwitch')||'null')?.version),server.newVersion,'the switch was the cold-open one');
  await assertUpdated(cold,server,b.before,'cold open');
  assert.deepEqual([...a.errors,...b.errors],[]);
  await b.context.close();
 }finally{await browser.close();await server.close();}
});

test('the icon always opens: a device copy that cannot run is replaced from the network, the save stays',{skip:!enabled,timeout:1200000},async()=>{
 const server=await serveTwoReleases(),browser=await launch();
 try{
  const d=await device(browser,server);
  // The device copy of the main module is broken (a half-written file).
  await d.page.evaluate(async()=>{const cache=await caches.open((await caches.keys()).find(n=>n.startsWith('island-assets-')));await cache.put(new URL('./app.mjs',location.href).href,new Response('export const broken=((( ;',{status:200,headers:{'content-type':'text/javascript'}}));});
  server.deploy();
  await d.page.close();
  const page=await d.context.newPage();page.setDefaultTimeout(300000);
  const t0=Date.now();
  await page.goto(server.url+QUERY,{waitUntil:'domcontentloaded'});
  await page.waitForURL(u=>u.searchParams.has('rescued'),{timeout:120000});
  console.log('update-now: broken device copy, open to the rescue reload',Date.now()-t0,'ms');
  assert.equal(new URL(page.url()).searchParams.get('release'),server.newVersion);
  await assertUpdated(page,server,d.before,'boot rescue');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('island.offline.rescue')).version),server.newVersion);
  await shot(page,'4-after-boot-rescue');
  await d.context.close();
 }finally{await browser.close();await server.close();}
});

test('?updateGuard=0, full update with a worker that hangs (its script is never answered): the forced path still ends on the live release, the save stays',{skip:!enabled,timeout:1200000},async()=>{
 const server=await serveTwoReleases(),browser=await launch();
 try{
  const d=await device(browser,server,'?dev=1&autodownload=0&updateGuard=0');
  server.deploy();server.holdWorker(server.newVersion);
  await openPanel(d.page);
  const t0=Date.now();
  await d.page.locator('[data-action=offline-update-now]').tap();
  await d.page.waitForURL(u=>u.searchParams.get('release')===server.newVersion&&u.searchParams.has('forced'),{timeout:240000});
  console.log('update-now: hung worker, press to forced reload',Date.now()-t0,'ms');
  // The old worker may still be registered (its removal queues behind the hung registration): it then answers from the
  // network, so the cache it refills holds the new release only.
  await assertUpdated(d.page,server,d.before,'hung worker',{oldCacheGone:false});
  assert.deepEqual(d.errors,[]);
  await d.context.close();
 }finally{await browser.close();await server.close();}
});

test('?updateNow=0 restores the earlier behaviour: no update button, the old version line, and the release is replaced only from an idle city after the menu is closed',{skip:!enabled,timeout:1200000},async()=>{
 const server=await serveTwoReleases(),browser=await launch();
 try{
  const d=await device(browser,server,'?dev=1&autodownload=0&updateNow=0');
  server.deploy();
  await d.page.evaluate(()=>window.__island.games.menu());await d.page.waitForSelector('[data-offline-panel][data-v25]');
  assert.equal(await d.page.locator('[data-action=offline-update-now]').count(),0,'no update button with the flag off');
  assert.equal(await d.page.locator('[data-version-compare]').count(),0);
  assert.equal(await d.page.locator('[data-app-version]').textContent(),'גרסה: '+server.oldVersion);
  // The earlier way: "check for update and download" prepares the release; nothing is replaced while the menu is open.
  await d.page.locator('[data-action=offline-check-update]').tap();
  await d.page.waitForFunction(()=>/גרסה חדשה תיפתח בחזרה לעיר/.test(document.querySelector('.offline-status').textContent),null,{timeout:240000});
  await d.page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));/* the watcher's own check, which otherwise runs once a minute */
  await d.page.waitForTimeout(12000);
  assert.equal(await running(d.page),server.oldVersion,'with the menu open the release is not replaced');assert.equal(new URL(d.page.url()).searchParams.has('release'),false);
  assert.equal(await d.page.locator('[data-app-version]').textContent(),'גרסה: '+server.oldVersion,'the panel keeps showing the old release (what the phone showed)');
  // Closing the menu and leaving the city alone lets the watcher replace the release.
  const t0=Date.now();
  await d.page.evaluate(()=>window.__island.ui.closeModal());
  await d.page.waitForURL(u=>u.searchParams.get('release')===server.newVersion,{timeout:180000});
  console.log('update-now off: menu closed to the new release',Date.now()-t0,'ms');
  await assertUpdated(d.page,server,d.before,'earlier behaviour',{panel:false});
  assert.deepEqual(d.errors,[]);
  await d.context.close();
 }finally{await browser.close();await server.close();}
});
