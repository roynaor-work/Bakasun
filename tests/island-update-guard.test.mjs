import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {updateGuardOn,verifyShell,bootFiles,shellPresent,pathsFor} from '../workout/island/ui/offline.mjs';
import {fullUpdate} from '../workout/island/ui/update-now.mjs';

/** Update guard (v25.9, `?updateGuard=0` turns it off). Never replace a running release by one whose app shell is
 * not complete on the device: the page checks the prepared cache (verifyShell), the new worker checks it again
 * before it installs, the full update has no destructive forced path, and the boot rescue leaves the device copy
 * when the server lacks the start files. The failure scenarios come from Codex's offline-robustness-v1 report;
 * the browser measurements are in workout/island/verification/update-guard-v25-9/. */
const island=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../workout/island');
const read=file=>readFile(path.join(island,file),'utf8');
const ROOT='https://x.test/workout/island/';
const sha=text=>createHash('sha256').update(text).digest('hex').slice(0,16);
const digest=async blob=>sha(Buffer.from(await blob.arrayBuffer()));

/** A tiny release: the page, its scripts and style, a static import, release.mjs. */
function release(version,{omit=[]}={}){
 const html='<!doctype html><link rel="stylesheet" href="./styles.css?v='+version+'"><script src="./boot-rescue.js?v='+version+'"></script><script type="module" src="./app.mjs?v='+version+'"></script>';
 const files={'':html,'index.html':html,'app.mjs':"import {a} from './ui/a.mjs?v="+version+"';\nimport './ui/b.mjs';\nconst later=()=>import('./ui/lazy.mjs');",'ui/a.mjs':"export const a=1;",'ui/b.mjs':"export {};",
  'boot-rescue.js':'(function(){})();','styles.css':'body{}','release.mjs':"export const DATA_VERSION='"+version+"';"};
 const shell=Object.keys(files).filter(p=>!omit.includes(p));shell.push('offline-manifest.json');
 const manifest={schema:2,core:[],shell,games:{},files:Object.fromEntries(shell.filter(p=>p!=='offline-manifest.json').map(p=>[p,[sha(files[p]),files[p].length]]))};
 return {files,manifest};
}
const type=p=>p===''||p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':p.endsWith('.json')?'application/json':'text/javascript';
function fakeCaches(){
 const stores=new Map();
 const open=name=>{if(!stores.has(name))stores.set(name,new Map());const m=stores.get(name);const key=u=>String(u).split('?')[0];
  return {m,async match(u){return m.get(key(u))?.clone()??undefined;},async put(u,r){m.set(key(u),r);},async delete(u){return m.delete(key(u));},async keys(){return [...m.keys()].map(url=>({url}));}};};
 return {stores,async has(n){return stores.has(n);},async open(n){return open(n);},async keys(){return [...stores.keys()];},async delete(n){return stores.delete(n);}};
}
async function fill(cacheStorage,version,{files,manifest},{skip=[],alter={}}={}){
 const cache=await cacheStorage.open('island-assets-'+version);
 for(const [p,body] of Object.entries(files))if(!skip.includes(p))await cache.put(ROOT+p,new Response(alter[p]??body,{headers:{'content-type':type(p)}}));
 await cache.put(ROOT+'offline-manifest.json',new Response(JSON.stringify(manifest),{headers:{'content-type':'application/json'}}));
 return cache;
}
function runWorker(query,cacheStorage,active){
 const listeners={};let skipped=0;
 const context={URL,URLSearchParams,Response,Headers,AbortController,setTimeout,clearTimeout,Promise,crypto:globalThis.crypto,caches:cacheStorage,
  self:{location:{href:ROOT+'offline-sw.js?'+query,origin:'https://x.test'},crypto:globalThis.crypto,registration:{active:active?{scriptURL:ROOT+'offline-sw.js?'+active}:null},addEventListener(type,fn){listeners[type]=fn;},skipWaiting(){skipped++;},clients:{claim:async()=>{}}},fetch:null};
 context.fetch=(...a)=>context.fetchImpl(...a);vm.createContext(context);
 return read('offline-sw.js').then(code=>{vm.runInContext(code,context);return {context,listeners,get skipped(){return skipped;}};});
}
/** Runs the worker's install; resolves 'installed' or 'refused'. */
async function install(w){let work=null;w.listeners.install({waitUntil:p=>{work=p;}});if(!work)return w.skipped?'installed':'idle';try{await work;return w.skipped?'installed':'idle';}catch{return 'refused';}}

test('the flag: on by default, ?updateGuard=0 or ?offlineV25=0 restores the earlier behaviour',()=>{
 assert.equal(updateGuardOn(''),true);assert.equal(updateGuardOn('?dev=1&updateGuard=1'),true);
 assert.equal(updateGuardOn('?updateGuard=0'),false);assert.equal(updateGuardOn('?offlineV25=0'),false);
});

test('verify before activate: page check and worker install agree on a complete, a missing, an omitted, a corrupt and a foreign release',async()=>{
 const next=release('v8');
 const cases=[
  ['complete',next,{},true],
  ['a shell file missing (server 404, F1)',next,{skip:['ui/a.mjs']},false],
  ['the entry file left out of the manifest (F4)',release('v8',{omit:['app.mjs']}),{skip:['app.mjs']},false],
  ['the entry file with another hash (F1/F4)',next,{alter:{'app.mjs':"import {a} from './ui/a.mjs';\n// altered"}},false],
  ['release.mjs of another release',next,{alter:{'release.mjs':"export const DATA_VERSION='v9';"}},false],
  ['the page answered for a code file',next,{alter:{'ui/b.mjs':'<!doctype html>'}},false],
 ];
 for(const [label,rel,how,ready] of cases){
  const cs=fakeCaches(),cache=await fill(cs,'v8',rel,how);
  if(how.alter?.['ui/b.mjs'])await cache.put(ROOT+'ui/b.mjs',new Response('<!doctype html>',{headers:{'content-type':'text/html'}}));
  const w=await runWorker('v=v8&v25=1',cs,'v=v7&v25=1');
  assert.equal(await install(w),ready?'installed':'refused',label+': worker');
  // The cheap check before a switch (no hashing) sees a missing start file and a foreign release.mjs.
  assert.equal(await shellPresent('v8',{cacheStorage:cs,root:ROOT}),!how.skip?.length&&!how.alter?.['release.mjs'],label+': cheap check');
  const page=await verifyShell('v8',rel.manifest,await cs.open('island-assets-v8'),{digest,root:ROOT});
  assert.equal(page.ready,ready,label+': page '+JSON.stringify(page));
 }
 // A wrong copy is deleted by the page check, so the next preparation downloads it again.
 const cs=fakeCaches();await fill(cs,'v8',next,{alter:{'ui/a.mjs':'export const a=2;'}});
 const check=await verifyShell('v8',next.manifest,await cs.open('island-assets-v8'),{digest,root:ROOT});
 assert.deepEqual(check.bad,['ui/a.mjs']);assert.equal(await (await cs.open('island-assets-v8')).match(ROOT+'ui/a.mjs'),undefined);
 // Files the preparation already proved are not hashed again.
 const cs2=fakeCaches();await fill(cs2,'v8',next);let hashed=0;
 await verifyShell('v8',next.manifest,await cs2.open('island-assets-v8'),{digest:async b=>{hashed++;return digest(b);},root:ROOT,verified:new Set(pathsFor(next.manifest,[],{shell:true}).map(p=>ROOT+p))});
 assert.equal(hashed,0);
});

test('worker install: only a hand-over between releases is checked; the first worker, a same-release update and ?updateGuard=0 install as before',async()=>{
 const empty=fakeCaches();
 assert.equal(await install(await runWorker('v=v8&v25=1',empty,null)),'installed','first worker of the device');
 assert.equal(await install(await runWorker('v=v8&v25=1',empty,'v=v8&v25=1')),'installed','same release, new worker code');
 assert.equal(await install(await runWorker('v=v8&v25=1&ug=0',empty,'v=v8&v25=1')),'installed','same release, flag toggled');
 assert.equal(await install(await runWorker('v=v8&v25=1',empty,'v=v7&v25=1')),'refused','another release with an empty cache (F2, F3, F6)');
 const off=await runWorker('v=v8&v25=1&ug=0',empty,'v=v7&v25=1');let asked=false;off.listeners.install({waitUntil:()=>{asked=true;}});
 assert.equal(off.skipped,1);assert.equal(asked,false,'flag off: skipWaiting at once, exactly as before');
 const v24=await runWorker('v=v8',empty,'v=v7');v24.listeners.install({waitUntil:()=>assert.fail('v24 registration is not checked')});assert.equal(v24.skipped,1);
});

test('worker fetch: a minigame page stored under its own path opens offline (F7); a cached copy beats a failed answer; the flag restores both',async()=>{
 const cs=fakeCaches(),cache=await cs.open('island-assets-v8');
 await cache.put(ROOT+'minigames/boar-island/index.html',new Response('<html>boar',{headers:{'content-type':'text/html'}}));
 await cache.put(ROOT+'app.mjs',new Response('device',{headers:{'content-type':'text/javascript'}}));
 const event=href=>{let answered;return {request:{url:href,method:'GET',headers:new Headers(),clone(){return this;}},respondWith(p){answered=p;},get answered(){return answered;}};};
 for(const [query,boar] of [['v=v8&v25=1','<html>boar'],['v=v8&v25=1&ug=0','offline']]){
  const w=await runWorker(query,cs,null);w.context.fetchImpl=async()=>{throw new TypeError('offline');};
  const e=event(ROOT+'minigames/boar-island/index.html?v=v8');w.listeners.fetch(e);
  const r=await e.answered.catch?.(()=>null)??await e.answered;
  assert.equal(r?.ok?await r.text():'offline',boar,query);
 }
 for(const [query,want] of [['v=v8','device'],['v=v8&ug=0','gone']]){
  const w=await runWorker(query,cs,null);w.context.fetchImpl=async()=>new Response('gone',{status:404});
  const e=event(ROOT+'app.mjs?v=v8');w.listeners.fetch(e);assert.equal(await (await e.answered).text(),want,'network-first, server 404: '+query);
 }
});

test('full update with the guard: an unprepared release is not switched to, a failed hand-over removes nothing; without the guard the old order stays',async()=>{
 const calls=[];const base={current:'v7',latest:async()=>'v8',save:()=>{calls.push('save');return {ok:true};},switchTo:async()=>{calls.push('switch');return false;},force:async()=>{calls.push('force');return {ok:true};}};
 let r=await fullUpdate({...base,guard:true,prepare:async()=>({ready:false,downloaded:{failed:[{href:'x'}]}})});
 assert.equal(r.state,'failed');assert.deepEqual(calls,[],'nothing saved, switched or forced (F1, F2)');
 r=await fullUpdate({...base,guard:true,prepare:async()=>({ready:true})});
 assert.equal(r.state,'failed');assert.deepEqual(calls,['save','switch'],'a hand-over that did not take ends here (F3)');
 calls.length=0;r=await fullUpdate({...base,guard:true,prepare:async()=>({ready:true}),switchTo:async()=>{calls.push('switch');return true;}});
 assert.equal(r.state,'switched');assert.deepEqual(calls,['save','switch']);
 calls.length=0;r=await fullUpdate({...base,prepare:async()=>({ready:false})});
 assert.equal(r.state,'forced');assert.deepEqual(calls,['save','switch','force'],'guard off: the earlier behaviour');
 const stages=[];await fullUpdate({...base,guard:true,prepare:async()=>({ready:true}),onStage:s=>stages.push(s)});assert.ok(!stages.includes('forcing'));
});

function runRescue({search='',fetchImpl}){
 const deleted=[],gone=[],replaced=[],listeners={},store=new Map();
 const context={URL,URLSearchParams,Promise,JSON,Date,Error,String,Boolean,window:{addEventListener(type,fn){listeners[type]=fn;}},setTimeout,
  localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))},
  caches:{async keys(){return ['island-assets-v7','other'];},async delete(n){deleted.push(n);return true;}},
  navigator:{serviceWorker:{async getRegistrations(){return [{scope:ROOT,async unregister(){gone.push(ROOT);return true;}}];}}},fetch:fetchImpl,
  location:{href:ROOT+search,search,replace:u=>replaced.push(u)},document:{currentScript:{src:ROOT+'boot-rescue.js?v=x'},querySelector:()=>null}};
 vm.createContext(context);
 return read('boot-rescue.js').then(code=>{vm.runInContext(code,context);return {window:context.window,deleted,gone,replaced,store};});
}
test('boot rescue with the guard: the device copy goes only when the server holds the start of the live release (F1, F3)',async()=>{
 const server=missing=>async url=>{const u=new URL(url);const name=u.pathname.slice('/workout/island/'.length);
  if(name==='release.json')return {ok:true,json:async()=>({version:'v8'})};
  if(missing.includes(name))return {ok:false,status:404,headers:new Headers()};
  return {ok:true,status:200,headers:new Headers({'content-type':name.endsWith('.html')?'text/html':'text/javascript'})};};
 const broken=await runRescue({fetchImpl:server(['app.mjs'])});
 assert.equal(await broken.window.__islandRescue('script ./app.mjs'),false);
 assert.deepEqual([broken.deleted,broken.gone,broken.replaced],[[],[],[]],'the entry file is missing on the server: the device copy stays');
 assert.equal(broken.store.size,0,'not counted as the daily try');
 const html=await runRescue({fetchImpl:async url=>{const r=await server([])(url);if(url.includes('app.mjs'))r.headers=new Headers({'content-type':'text/html'});return r;}});
 assert.equal(await html.window.__islandRescue('x'),false,'a page standing in for app.mjs is not the file');
 const fine=await runRescue({fetchImpl:server([])});
 assert.equal(await fine.window.__islandRescue('x'),true);assert.deepEqual(fine.deleted,['island-assets-v7']);assert.equal(fine.replaced.length,1);
 const off=await runRescue({search:'?updateGuard=0',fetchImpl:server(['app.mjs'])});
 assert.equal(await off.window.__islandRescue('x'),true,'flag off: the earlier rescue');assert.deepEqual(off.deleted,['island-assets-v7']);
});

test('the real island: its start files (page, scripts, styles, static imports) all exist and are in the shell; page and worker use the same rules',async()=>{
 const manifest=JSON.parse(await read('offline-manifest.json'));const listed=new Set(pathsFor(manifest,[],{shell:true}));
 const boot=await bootFiles(async href=>{const rel=href.slice(ROOT.length);try{return await read(rel===''?'index.html':rel);}catch{return null;}},ROOT);
 assert.deepEqual(boot.missing,[],'a start file named in the code does not exist');
 const notListed=boot.seen.map(href=>href.slice(ROOT.length)).filter(p=>!listed.has(p));
 assert.deepEqual(notListed,[],'a start file is not in the shell: the guard would refuse every release');
 assert.ok(boot.seen.length>40,'the static import graph was followed: '+boot.seen.length);
 for(const must of ['app.mjs','release.mjs','boot-rescue.js','ui/boot-splash-start.mjs','engine/load-data.mjs'])assert.ok(boot.seen.includes(ROOT+must),must);
 const sw=await read('offline-sw.js'),page=await read('ui/offline.mjs');
 const pick=(text,name)=>text.match(new RegExp(name+'=(/.+?/g)[,;]'))?.[1];
 assert.equal(pick(sw,'IMPORTS'),pick(page,'STATIC_IMPORTS'));assert.equal(pick(sw,'PAGE_REFS'),pick(page,'PAGE_REFS'));assert.ok(pick(sw,'IMPORTS'));
 for(const banned of ['importScripts(','localStorage','indexedDB','eval(','new Function'])assert.ok(!sw.includes(banned),banned);
});
