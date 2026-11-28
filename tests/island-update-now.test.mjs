import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {updateNowOn,maySwitch,fullUpdate,forceUpdate,coldPlan,coldSwitch,compareLine,markPrepared,readPrepared,latestRelease,withStall,isIslandCache,UPDATE_TEXT,PREPARED_KEY,COLD_KEY} from '../workout/island/ui/update-now.mjs';
import {watchRelease} from '../workout/island/ui/release-watch.mjs';
import {STORAGE_KEY} from '../workout/island/engine/persistence.mjs';

/** Full update (28/11/2026): one press in the download panel replaces the running release with the live one,
 * the home-screen icon always opens, and no path here can remove a save. Pure logic; the real browser
 * scenarios are in tests/island-update-now-browser.test.mjs. */
const island=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../workout/island');
const read=file=>readFile(path.join(island,file),'utf8');
const SCOPE='https://x.test/workout/island/';
const OLD='island-v2-test-22',NEW='island-v2-test-26';

function fakeStorage(initial={}){
 const map=new Map(Object.entries(initial)),log=[];
 return {map,log,getItem:k=>map.has(k)?map.get(k):null,setItem(k,v){log.push(['set',k]);map.set(k,String(v));},removeItem(k){log.push(['remove',k]);map.delete(k);},clear(){log.push(['clear']);map.clear();},get length(){return map.size;},key:i=>[...map.keys()][i]};
}
function fakeCaches(names){
 const set=new Set(names),deleted=[];
 return {set,deleted,async keys(){return [...set];},async has(n){return set.has(n);},async delete(n){deleted.push(n);return set.delete(n);},async open(){throw Error('not opened here');}};
}
function fakeWorkers(scopes){
 const gone=[];
 return {gone,async getRegistrations(){return scopes.map(scope=>({scope,async unregister(){gone.push(scope);return true;}}));}};
}
/** What a device holds besides the asset cache: the save, its backup, settings, another app's keys. */
const SAVES=()=>({[STORAGE_KEY]:'{"money":1234,"world":"..."}',[STORAGE_KEY+'.corrupt.1']:'{"backup":true}','island.sound':'on','island.soccer.progress':'{"stage":7}','island.offline.status':'{"version":"x"}','kidfit.profile':'{"name":"k"}'});

test('the flag: on by default, ?updateNow=0 restores the earlier behaviour',()=>{
 assert.equal(updateNowOn(''),true);assert.equal(updateNowOn('?dev=1'),true);assert.equal(updateNowOn('?updateNow=1'),true);
 assert.equal(updateNowOn('?updateNow=0'),false);assert.equal(updateNowOn('?dev=1&updateNow=0&x=2'),false);
});

test('when the release may be replaced: never in a minigame, the download panel does not block, any other modal does',()=>{
 assert.equal(maySwitch({}),true,'idle city');
 assert.equal(maySwitch({minigame:true}),false,'never during a minigame');
 assert.equal(maySwitch({minigame:true,modals:1,updatePanelOpen:true}),false,'never during a minigame, even with the panel open');
 assert.equal(maySwitch({hidden:true}),false);assert.equal(maySwitch({selected:true}),false);assert.equal(maySwitch({navigating:true}),false);assert.equal(maySwitch({mapOpen:true}),false);
 assert.equal(maySwitch({prepared:false}),false,'not before the release is prepared');
 assert.equal(maySwitch({modals:1}),false,'another modal blocks');
 assert.equal(maySwitch({modals:1,updatePanelOpen:true}),true,'the download panel itself does not block');
 assert.equal(maySwitch({modals:1,updatePanelOpen:true,updateNow:false}),false,'with ?updateNow=0 every modal blocks, as before');
 assert.equal(maySwitch({modals:0,updateNow:false}),true);
});

test('the version row: running against live, marked when they differ, honest with no network',()=>{
 assert.deepEqual(compareLine(OLD,NEW),{text:`הגרסה שרצה: ${OLD} · הגרסה העדכנית: ${NEW} · יש גרסה חדשה`,differs:true,known:true});
 assert.deepEqual(compareLine(NEW,NEW),{text:`הגרסה שרצה: ${NEW} · הגרסה העדכנית: ${NEW} · מעודכן`,differs:false,known:true});
 assert.equal(compareLine(OLD,null).differs,false);assert.match(compareLine(OLD,null).text,/אין רשת/);
 assert.match(compareLine(OLD,undefined).text,/בודק/);
 for(const text of [compareLine(OLD,NEW).text,...Object.values(UPDATE_TEXT).map(v=>typeof v==='function'?v(NEW):v)]){assert.ok(!text.includes('!'),text);assert.ok(!/[؀-ۿ]/.test(text),text);}
});

function plan(over={}){
 const calls=[];
 const options={current:OLD,latest:async()=>NEW,prepare:async(v,touch)=>{calls.push('prepare '+v);touch();return {ok:1};},save:()=>{calls.push('save');return {ok:true};},
  switchTo:async v=>{calls.push('switch '+v);return true;},force:async v=>{calls.push('force '+v);return {ok:true};},inGame:()=>false,onStage:s=>calls.push('stage '+s),...over};
 return {calls,run:()=>fullUpdate(options)};
}
test('full update: check, prepare, save, hand over, in that order; the forced path is not used when the hand-over works',async()=>{
 const p=plan(),r=await p.run();
 assert.equal(r.state,'switched');assert.equal(r.latest,NEW);
 assert.deepEqual(p.calls,['stage checking','stage preparing','prepare '+NEW,'save','stage switching','switch '+NEW]);
});
test('full update: the live release already runs, nothing is prepared, saved or replaced',async()=>{
 const p=plan({latest:async()=>OLD}),r=await p.run();
 assert.equal(r.state,'current');assert.deepEqual(p.calls,['stage checking']);
});
test('full update: no network, nothing is touched',async()=>{
 for(const latest of [async()=>null,async()=>{throw new TypeError('offline');},async()=>'BAD VERSION']){
  const p=plan({latest}),r=await p.run();
  assert.equal(r.state,'offline');assert.deepEqual(p.calls,['stage checking'],'no prepare, no save, no switch, no force');
 }
 assert.equal(await latestRelease({fetcher:async()=>{throw new TypeError('offline');},root:new URL(SCOPE)}),null);
 assert.equal(await latestRelease({fetcher:async()=>({ok:false}),root:new URL(SCOPE)}),null);
 let asked;assert.equal(await latestRelease({fetcher:async(url,init)=>{asked={url,init};return {ok:true,json:async()=>({version:NEW})};},root:new URL(SCOPE)}),NEW);
 assert.match(asked.url,/^https:\/\/x\.test\/workout\/island\/release\.json\?check=\d+$/);assert.equal(asked.init.cache,'no-store','release.json is asked past every cache');
});
test('full update: a failed save stops everything, the release is not replaced and the reason is kept',async()=>{
 for(const save of [()=>({ok:false,reason:'reason.storage'}),()=>{throw Error('quota');},()=>undefined]){
  const p=plan({save}),r=await p.run();
  assert.equal(r.state,'save-failed');assert.ok(!p.calls.some(c=>/^switch|^force/.test(c)),'neither path replaces the release: '+p.calls);
 }
 assert.equal((await plan({save:()=>({ok:false,reason:'reason.storage'})}).run()).reason,'reason.storage');
});
test('full update: never during a minigame, also when the game started while the release was prepared',async()=>{
 const a=plan({inGame:()=>true}),ra=await a.run();assert.equal(ra.state,'in-game');assert.deepEqual(a.calls,[]);
 let playing=false;const b=plan({inGame:()=>playing,prepare:async()=>{playing=true;}}),rb=await b.run();
 assert.equal(rb.state,'in-game');assert.ok(!b.calls.some(c=>/^save|^switch|^force/.test(c)),String(b.calls));
});
test('full update: a hand-over that fails, throws or a prepare that stalls ends in the forced path, after the save',async()=>{
 const a=plan({switchTo:async()=>false}),ra=await a.run();
 assert.equal(ra.state,'forced');assert.deepEqual(a.calls.slice(-4),['save','stage switching','stage forcing','force '+NEW]);
 const b=plan({switchTo:async()=>{throw Error('worker');}});assert.equal((await b.run()).state,'forced');
 // Stuck prepare (no progress for stallMs): the update still goes on to the hand-over.
 const c=plan({prepare:()=>new Promise(()=>{}),stallMs:20}),rc=await c.run();
 assert.equal(rc.state,'switched');assert.equal(rc.prepared.stalled,true);
 const d=plan({prepare:async()=>{throw Error('manifest 404');}}),rd=await d.run();assert.equal(rd.state,'switched','a failed prepare does not block: the new worker fills what is missing from the network');
 const e=plan({switchTo:async()=>false,force:async()=>({ok:false,reason:'offline'})});assert.equal((await e.run()).state,'offline');
 const f=plan({switchTo:async()=>false,force:async()=>{throw Error('x');}});assert.equal((await f.run()).state,'failed');
});
test('withStall: progress keeps a slow prepare alive, silence ends it',async()=>{
 const slow=await withStall(async touch=>{for(let i=0;i<5;i++){await new Promise(r=>setTimeout(r,15));touch();}return 'done';},40);
 assert.deepEqual(slow,{value:'done'});
 assert.deepEqual(await withStall(()=>new Promise(()=>{}),15),{stalled:true});
 assert.equal((await withStall(async()=>{throw Error('x');},50)).error.message,'x');
});

test('forced update removes only the island asset caches and the island worker; saves, settings and other apps stay',async()=>{
 const caches=fakeCaches(['island-assets-'+OLD,'island-assets-'+NEW,'north-v3','bakasun-app-v12','workout-cache']);
 const workers=fakeWorkers([SCOPE,'https://x.test/workout/','https://x.test/north/']);
 const storage=fakeStorage(SAVES()),before=JSON.stringify([...storage.map]);
 let dbTouched=0,reloaded=null;
 const savedGlobals={localStorage:globalThis.localStorage,indexedDB:globalThis.indexedDB};
 Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true,writable:true});
 Object.defineProperty(globalThis,'indexedDB',{value:new Proxy({},{get(){dbTouched++;return ()=>{dbTouched++;};}}),configurable:true,writable:true});
 try{
  const r=await forceUpdate(NEW,{cacheStorage:caches,serviceWorker:workers,scope:SCOPE,probe:async()=>true,reload:u=>{reloaded=u;},href:SCOPE+'?games=1'});
  assert.equal(r.ok,true);
  assert.deepEqual(r.removed.sort(),['island-assets-'+NEW,'island-assets-'+OLD].sort());
  assert.deepEqual([...caches.set].sort(),['bakasun-app-v12','north-v3','workout-cache'],'caches of the other apps on the same site stay');
  assert.deepEqual(workers.gone,[SCOPE],'only the worker registered for the island scope');
  assert.equal(JSON.stringify([...storage.map]),before,'localStorage is byte for byte the same: save, backup, settings, other apps');
  assert.deepEqual(storage.log,[],'no write, no remove, no clear on localStorage');
  assert.equal(dbTouched,0,'IndexedDB is never touched');
  const url=new URL(reloaded);assert.equal(url.searchParams.get('release'),NEW);assert.equal(url.searchParams.get('games'),'1');assert.ok(url.searchParams.get('forced'));
 }finally{for(const [k,v] of Object.entries(savedGlobals))Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true});}
});
test('forced update with no network removes nothing, so the device keeps opening from its cache',async()=>{
 for(const probe of [async()=>false,async()=>{throw new TypeError('offline');}]){
  const caches=fakeCaches(['island-assets-'+OLD]),workers=fakeWorkers([SCOPE]);let reloaded=null;
  const r=await forceUpdate(NEW,{cacheStorage:caches,serviceWorker:workers,scope:SCOPE,probe,reload:u=>{reloaded=u;},href:SCOPE});
  assert.deepEqual(r,{ok:false,reason:'offline'});assert.deepEqual(caches.deleted,[]);assert.deepEqual(workers.gone,[]);assert.equal(reloaded,null);
 }
 // An unregister that never settles (queued behind a registration waiting for its script) does not hold the reload.
 {const caches=fakeCaches(['island-assets-'+OLD]);let reloaded=null;
  const r=await forceUpdate(NEW,{cacheStorage:caches,serviceWorker:{getRegistrations:async()=>[{scope:SCOPE,unregister:()=>new Promise(()=>{})}]},scope:SCOPE,probe:async()=>true,reload:u=>{reloaded=u;},href:SCOPE,unregisterMs:20});
  assert.equal(r.ok,true);assert.deepEqual(caches.deleted,['island-assets-'+OLD]);assert.ok(reloaded);}
 assert.equal((await forceUpdate('NOT VALID',{probe:async()=>true})).ok,false);
 assert.equal(isIslandCache('island-assets-x'),true);assert.equal(isIslandCache('island-saves'),false);assert.equal(isIslandCache('north-v1'),false);
});

test('no update path can clear site data: the sources never clear storage, never open IndexedDB, and remove only their own bookkeeping key',async()=>{
 for(const file of ['ui/update-now.mjs','boot-rescue.js','offline-sw.js']){
  const code=(await read(file)).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm,'');
  for(const banned of [/\.clear\s*\(/,/indexedDB/i,/deleteDatabase/,/clear-site-data/i,/document\.cookie/,/storage\.estimate|storageBuckets|\.persist\(/]){assert.ok(!banned.test(code),file+' must not use '+banned);}
  const removed=[...code.matchAll(/removeItem\(([^)]*)\)/g)].map(m=>m[1]);
  assert.deepEqual(removed.filter(k=>k!=='PREPARED_KEY'),[],file+' removes no localStorage key but its own marker');
  const written=[...code.matchAll(/setItem\(([^,)]*)/g)].map(m=>m[1]);
  assert.deepEqual(written.filter(k=>!['key','KEY'].includes(k)),[],file+' writes only its bookkeeping keys');
  for(const m of code.matchAll(/caches\.delete\(([^)]*)\)|cacheStorage\.delete\(([^)]*)\)/g))assert.match(m[1]??m[2],/^(?:n|name)$/,file+': a cache is deleted by a filtered name only');
 }
 assert.ok(PREPARED_KEY.startsWith('island.offline.')&&COLD_KEY.startsWith('island.offline.'),'bookkeeping keys live beside island.offline.status, away from the save');
 assert.notEqual(STORAGE_KEY,PREPARED_KEY);assert.ok(!PREPARED_KEY.startsWith(STORAGE_KEY+'.'));
 // Game data is in localStorage (engine/persistence.mjs); the island runtime does not use IndexedDB at all.
 assert.match(await read('engine/persistence.mjs'),/storage\.setItem\(STORAGE_KEY/);
 for(const file of ['app.mjs','engine/engine.mjs','engine/persistence.mjs','ui/offline.mjs','ui/offline-panel.mjs'])assert.ok(!/indexedDB/.test(await read(file)),file);
});

test('cold open: switch at once only to the live release, only when it was fully prepared, and not in a loop',async()=>{
 const now=1e12;
 assert.equal(coldPlan({current:OLD,latest:NEW,prepared:{version:NEW},lastTry:null,now}),true);
 assert.equal(coldPlan({current:NEW,latest:NEW,prepared:{version:NEW},now}),false,'already live');
 assert.equal(coldPlan({current:OLD,latest:NEW,prepared:null,now}),false,'nothing prepared');
 assert.equal(coldPlan({current:OLD,latest:NEW,prepared:{version:'island-v2-test-25'},now}),false,'another release was prepared, not the live one');
 assert.equal(coldPlan({current:OLD,latest:null,prepared:{version:NEW},now}),false,'no network');
 assert.equal(coldPlan({current:OLD,latest:NEW,prepared:{version:NEW},lastTry:{version:NEW,at:now-60000},now}),false,'tried a minute ago: no loop');
 assert.equal(coldPlan({current:OLD,latest:NEW,prepared:{version:NEW},lastTry:{version:NEW,at:now-3600000},now}),true);
 // coldSwitch: no recorded release = no network request at all.
 let asked=0;const latest=async()=>{asked++;return NEW;};
 const empty=fakeStorage(SAVES());
 assert.equal(await coldSwitch({current:OLD,storage:empty,cacheStorage:fakeCaches([]),latest,switchTo:async()=>true}),false);assert.equal(asked,0);
 const s=fakeStorage(SAVES());markPrepared(NEW,{storage:s,now:()=>now});assert.equal(readPrepared(s).version,NEW);
 const switched=[];
 assert.equal(await coldSwitch({current:OLD,storage:s,cacheStorage:fakeCaches(['island-assets-'+OLD,'island-assets-'+NEW]),latest,switchTo:async v=>{switched.push(v);return true;},now:()=>now}),true);
 assert.deepEqual(switched,[NEW]);
 assert.equal(s.map.get(STORAGE_KEY),SAVES()[STORAGE_KEY],'the save is untouched');
 assert.equal(await coldSwitch({current:OLD,storage:s,cacheStorage:fakeCaches(['island-assets-'+OLD,'island-assets-'+NEW]),latest,switchTo:async v=>{switched.push(v);return true;},now:()=>now+5000}),false,'the second cold open right after does not try again');
 assert.deepEqual(switched,[NEW]);
 // The prepared cache is gone (the browser evicted it): the marker is dropped, nothing is switched.
 const gone=fakeStorage();markPrepared(NEW,{storage:gone});
 assert.equal(await coldSwitch({current:OLD,storage:gone,cacheStorage:fakeCaches(['island-assets-'+OLD]),latest,switchTo:async()=>assert.fail()}),false);assert.equal(gone.map.has(PREPARED_KEY),false);
 // Offline at the cold open, or a hand-over that failed or threw: the island just opens.
 const off=fakeStorage();markPrepared(NEW,{storage:off});
 assert.equal(await coldSwitch({current:OLD,storage:off,cacheStorage:fakeCaches(['island-assets-'+NEW]),latest:async()=>null,switchTo:async()=>assert.fail()}),false);
 assert.equal(await coldSwitch({current:OLD,storage:off,cacheStorage:fakeCaches(['island-assets-'+NEW]),latest:async()=>NEW,switchTo:async()=>{throw Error('x');}}),false);
});

test('release watcher: a hand-over that reports failure may be tried again; one that says nothing keeps the earlier behaviour',async()=>{
 let outcome=false,calls=0;
 const w=watchRelease({version:OLD,check:async()=>NEW,canRefresh:()=>true,save:()=>({ok:true}),refresh:()=>{calls++;return Promise.resolve(outcome);},every:()=>0,cancel:()=>{}});
 await w.poll();assert.equal(calls,1);
 await new Promise(r=>setImmediate(r));assert.equal(w.apply(),true,'the failed hand-over is tried again');assert.equal(calls,2);
 outcome=true;await new Promise(r=>setImmediate(r));assert.equal(w.apply(),true);assert.equal(calls,3);
 await new Promise(r=>setImmediate(r));assert.equal(w.apply(),false,'a hand-over that worked is not repeated');assert.equal(calls,3);
 let legacy=0;const old=watchRelease({version:OLD,check:async()=>NEW,canRefresh:()=>true,save:()=>({ok:true}),refresh:()=>{legacy++;},every:()=>0,cancel:()=>{}});
 await old.poll();await new Promise(r=>setImmediate(r));assert.equal(old.apply(),false);assert.equal(legacy,1);
 let saves=0,never=0;const bad=watchRelease({version:OLD,check:async()=>NEW,canRefresh:()=>true,save:()=>{saves++;return {ok:false};},refresh:()=>{never++;},every:()=>0,cancel:()=>{}});
 await bad.poll();assert.equal(saves,1);assert.equal(never,0,'a failed save never replaces the release');
});

function runWorker(query,{brokenCache=false}={}){
 const listeners={},cacheMap=new Map();
 const cacheApi={async keys(){return [...cacheMap.keys()];},async delete(name){return cacheMap.delete(name);},async open(name){if(brokenCache)throw Error('cache storage unavailable');if(!cacheMap.has(name))cacheMap.set(name,new Map());const m=cacheMap.get(name);return {async match(url){return m.get(String(url).split('?')[0])?.clone();},async put(url,res){m.set(String(url).split('?')[0],res);},m};}};
 const context={URL,Response,AbortController,setTimeout,clearTimeout,Promise,caches:cacheApi,self:{location:{href:SCOPE+'offline-sw.js?'+query,origin:'https://x.test'},addEventListener(type,fn){listeners[type]=fn;},skipWaiting(){},clients:{claim:async()=>{}}},fetch:null};
 context.fetch=(...a)=>context.fetchImpl(...a);vm.createContext(context);
 return read('offline-sw.js').then(code=>{vm.runInContext(code,context);return {context,listeners,cacheApi};});
}
const fakeEvent=href=>{let answered;return {request:{url:href,method:'GET',headers:new Headers(),clone(){return this;}},respondWith(p){answered=p;},get answered(){return answered;}};};
const basic=(body,type='text/javascript')=>{const r=new Response(body,{status:200,headers:{'content-type':type}});Object.defineProperty(r,'type',{value:'basic'});return r;};

test('the icon always opens: a missing file, an unreadable cache or a wrong device copy falls to the network, never to an empty answer',async()=>{
 // 1. Old release on the device with files missing: the page and the code come from the network.
 const w=await runWorker('v=v7&v25=1');let calls=[];w.context.fetchImpl=async request=>{calls.push(request.url);return basic('network');};
 for(const href of [SCOPE,SCOPE+'index.html',SCOPE+'app.mjs?v=v7',SCOPE+'ui/gone.mjs?v=v7',SCOPE+'boot-rescue.js?v=v7']){
  const e=fakeEvent(href);w.listeners.fetch(e);assert.equal(await (await e.answered).text(),'network',href);
 }
 assert.equal(calls.length,4,'index.html is the page already fetched and kept; everything else was a miss answered by the network');
 // 2. The cache cannot be opened at all: every shell and asset request is still answered by the network.
 const broken=await runWorker('v=v7&v25=1',{brokenCache:true});broken.context.fetchImpl=async()=>basic('network');
 for(const href of [SCOPE,SCOPE+'app.mjs?v=v7',SCOPE+'assets/models/house-a-512.glb']){
  const e=fakeEvent(href);broken.listeners.fetch(e);const answer=await e.answered;assert.equal(answer.status,200,href);assert.equal(await answer.text(),'network',href);
 }
 // 3. A page stored under a code path (a captive portal or an error page) is not served as code and not stored again.
 const wrong=await runWorker('v=v7&v25=1'),cache=await wrong.cacheApi.open('island-assets-v7');
 await cache.put(SCOPE+'app.mjs',basic('<html>login</html>','text/html; charset=utf-8'));await cache.put(SCOPE,basic('<html>island</html>','text/html'));
 wrong.context.fetchImpl=async()=>basic('real code');
 const code=fakeEvent(SCOPE+'app.mjs?v=v7');wrong.listeners.fetch(code);assert.equal(await (await code.answered).text(),'real code');
 const page=fakeEvent(SCOPE+'?release=v7');wrong.listeners.fetch(page);assert.equal(await (await page.answered).text(),'<html>island</html>','the page itself is still answered from the device');
 wrong.context.fetchImpl=async()=>basic('<html>portal</html>','text/html');
 const portal=fakeEvent(SCOPE+'ui/new.mjs?v=v7');wrong.listeners.fetch(portal);await (await portal.answered).text();await new Promise(r=>setImmediate(r));
 assert.equal(cache.m.has(SCOPE+'ui/new.mjs'),false,'a page answered for a code path is not kept on the device');
 // 4. The worker never deletes anything but island caches, and has no access to saves.
 await wrong.cacheApi.open('north-v3');await wrong.cacheApi.open('island-assets-old');
 await new Promise(resolve=>wrong.listeners.activate({waitUntil:p=>p.then(resolve)}));
 assert.deepEqual((await wrong.cacheApi.keys()).sort(),['island-assets-v7','north-v3']);
});

function runRescue({search='',fetchImpl,cacheNames=['island-assets-old','north-v3'],scopes=[SCOPE,'https://x.test/north/'],stored={}}){
 const storage=fakeStorage({...SAVES(),...stored}),caches=fakeCaches(cacheNames),workers=fakeWorkers(scopes),listeners={},replaced=[];
 const splashText={textContent:''};
 const window={addEventListener(type,fn){listeners[type]=fn;}},timers=[];
 const context={URL,URLSearchParams,Promise,JSON,Date,Error,String,window,setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;},localStorage:storage,caches,navigator:{serviceWorker:workers},fetch:fetchImpl,
  location:{href:SCOPE+search,search,replace:u=>replaced.push(u)},document:{currentScript:{src:SCOPE+'boot-rescue.js?v=x'},querySelector:()=>splashText}};
 vm.createContext(context);
 return read('boot-rescue.js').then(code=>{vm.runInContext(code,context);return {window,listeners,storage,caches,workers,replaced,splashText,timers};});
}
const moduleError={target:{tagName:'SCRIPT',type:'module',getAttribute:()=>'./app.mjs?v=x'}};
const settle=()=>new Promise(r=>setTimeout(r,20));
test('boot rescue: a module that cannot load reloads the live release from the network; saves stay; offline it does nothing',async()=>{
 const before=JSON.stringify(SAVES());
 const online=await runRescue({fetchImpl:async()=>({ok:true,json:async()=>({version:NEW})})});
 online.listeners.error(moduleError);await settle();
 assert.deepEqual(online.caches.deleted,['island-assets-old']);assert.deepEqual([...online.caches.set],['north-v3']);
 assert.deepEqual(online.workers.gone,[SCOPE]);
 assert.equal(online.replaced.length,1);assert.equal(new URL(online.replaced[0]).searchParams.get('release'),NEW);
 const after={...Object.fromEntries(online.storage.map)};const rescueNote=JSON.parse(after['island.offline.rescue']);delete after['island.offline.rescue'];
 assert.equal(JSON.stringify(after),before,'every save, backup and setting is exactly as before');
 assert.equal(rescueNote.version,NEW);assert.ok(!online.storage.log.some(([op])=>op!=='set'),'nothing is removed or cleared');
 assert.match(online.splashText.textContent,/השמירות נשארות/);
 // An image or a classic script error is not a boot failure.
 const other=await runRescue({fetchImpl:async()=>assert.fail('no request')});other.listeners.error({target:{tagName:'IMG'}});other.listeners.error({});await settle();assert.deepEqual(other.caches.deleted,[]);
 // Offline: nothing removed, nothing reloaded.
 const offline=await runRescue({fetchImpl:async()=>{throw new TypeError('offline');}});
 offline.listeners.error(moduleError);await settle();
 assert.deepEqual(offline.caches.deleted,[]);assert.deepEqual(offline.workers.gone,[]);assert.deepEqual(offline.replaced,[]);assert.deepEqual(offline.storage.log,[]);
 // Already tried for this release today: no reload loop.
 const again=await runRescue({fetchImpl:async()=>({ok:true,json:async()=>({version:NEW})}),stored:{'island.offline.rescue':JSON.stringify({version:NEW,at:Date.now()-60000})}});
 again.listeners.error(moduleError);await settle();assert.deepEqual(again.caches.deleted,[]);assert.deepEqual(again.replaced,[]);
 // The app booted, or the flag is off: stands down.
 const booted=await runRescue({fetchImpl:async()=>assert.fail('no request')});booted.window.__islandBooted=true;assert.equal(await booted.window.__islandRescue('load-error'),false);
 const flagOff=await runRescue({search:'?updateNow=0',fetchImpl:async()=>assert.fail('no request')});flagOff.listeners.error(moduleError);await settle();assert.deepEqual(flagOff.replaced,[]);
 // A file that arrived but cannot run: an uncaught error from the island's own code. The rescue waits 20 seconds for the city to come up.
 const syntax=await runRescue({fetchImpl:async()=>({ok:true,json:async()=>({version:NEW})})});
 syntax.listeners.error({target:syntax.window,filename:'https://elsewhere.test/x.js',message:'not ours'});assert.equal(syntax.timers.length,0,'an error from outside the island is ignored');
 syntax.listeners.error({target:syntax.window,filename:SCOPE+'app.mjs?v=x',message:'Unexpected token'});syntax.listeners.error({target:syntax.window,filename:SCOPE+'app.mjs?v=x',message:'again'});
 assert.equal(syntax.timers.length,1);assert.equal(syntax.timers[0].ms,20000);assert.deepEqual(syntax.replaced,[],'not before the wait');
 syntax.timers[0].fn();await settle();assert.equal(syntax.replaced.length,1);assert.deepEqual(syntax.caches.deleted,['island-assets-old']);
 const recovered=await runRescue({fetchImpl:async()=>assert.fail('no request')});
 recovered.listeners.error({target:recovered.window,filename:SCOPE+'ui/x.mjs',message:'late error'});recovered.window.__islandBooted=true;recovered.timers[0].fn();await settle();
 assert.deepEqual(recovered.replaced,[],'the city came up meanwhile: nothing is removed');assert.deepEqual(recovered.caches.deleted,[]);
 // The app's own "failed to start" report takes the same path.
 const reported=await runRescue({fetchImpl:async()=>({ok:true,json:async()=>({version:NEW})})});assert.equal(await reported.window.__islandRescue('load-error'),true);assert.equal(reported.replaced.length,1);
});

test('wiring: the panel has the main button and the version row, the app keeps the flag, the rescue script loads before the modules, the manifest does not lock a release',async()=>{
 const panel=await read('ui/offline-panel.mjs'),app=await read('app.mjs'),html=await read('index.html'),activity=await read('ui/activity.mjs');
 for(const must of ["'offline-update-now'",'updateNowOn()','fullUpdate(','forceUpdate(version)','switchRelease(version)','versionCompare','panel.dataset.busy'])assert.ok(panel.includes(must),must);
 assert.equal(UPDATE_TEXT.button,'עדכון מלא לגרסה העדכנית');
 assert.ok(activity.includes('offlinePanel({save:()=>this.engine.save(),inGame:()=>this.engine.isMinigameActive()})'),'the panel saves through the engine and knows about a running game');
 for(const must of ['updateNowOn()','maySwitch({','minigame:engine.isMinigameActive()','coldSwitch({','window.__islandBooted=true',"window.__islandRescue?.('load-error')",'[data-offline-panel][data-update-now]:not([data-busy="true"])'])assert.ok(app.includes(must),must);
 assert.ok(html.indexOf('boot-rescue.js')>0&&html.indexOf('boot-rescue.js')<html.indexOf('type="module"'),'the rescue script is a classic script before the modules');
 assert.ok(!/<script[^>]*type="module"[^>]*boot-rescue/.test(html));
 const manifest=JSON.parse(await read('manifest.webmanifest'));
 assert.equal(manifest.start_url,'./');assert.equal(manifest.scope,'./');assert.equal(manifest.id,'./');
 assert.ok(!/release|[?&]v=/.test(manifest.start_url),'the installed app opens the plain address: no release is locked into the icon');
 const offline=JSON.parse(await read('offline-manifest.json'));
 for(const file of ['ui/update-now.mjs','boot-rescue.js'])assert.ok(offline.shell.includes(file),file+' is part of the app shell kept on the device');
});
