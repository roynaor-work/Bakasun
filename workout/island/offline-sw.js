/* Island asset cache (soccer, basketball, ski). The download itself runs in the page
 * (ui/offline.mjs fills the Cache API from offline-manifest.json, the one list of
 * files). This worker only serves those files from the device afterwards, so a phone
 * opens a game without re-downloading megabytes. Application code and ?v= tagged
 * data go to the network first (a new release always wins) and fall back to the
 * device copy when the network is gone or slow, so the island also opens offline.
 * A new release registers this worker with a new ?v= and the old cache is dropped. Game saves are never touched.
 * Plain classic worker: the island's script-src 'self' policy covers it; nothing is
 * evaluated from text. On a cache miss the network fetch has a timeout and one retry,
 * so a stalled connection ends in a clear failure the game can fall back from instead
 * of an endless wait.
 * Offline v25 (registered with &v25=1): the app shell is answered from the device first and
 * from the network only when the file is missing (then saved). Fresh code arrives by the
 * release check in the page (release.json is never cached): the next release's cache is
 * filled in the background, the new worker is registered and this one, with its cache, is
 * dropped. The manifest asked with another version's ?v= always goes to the network, so the
 * page can read the next release's file list while this cache still serves the current one. */
const PARAMS=new URL(self.location.href).searchParams;
const VERSION=PARAMS.get('v')||'dev';
const V25=PARAMS.get('v25')==='1';
const CACHE='island-assets-'+VERSION.replace(/[^\w.-]/g,'_');
let MISS_TIMEOUT_MS=45000;
const CODE_TIMEOUT_MS=6000;
const MANAGED=/\/(?:design|assets)\/.+\.(?:glb|webp|jpg|png|svg|ogg|mp3|json|wasm|mp4)$|\/vendor\/draco\/[^/]+\.(?:wasm|js)$/;
const SCOPE_PATH=new URL('./',self.location.href).pathname;
/** App shell: pages, modules, styles and data of the island, answered from the network
 * first (fresh code always wins) and from the device when the network is gone or slow. */
const SHELL=/\.(?:mjs|js|css|html|webmanifest)$|\/(?:data|episodes)\/[^/]+\.json$|\/offline-manifest\.json$/;
const shell=url=>url.origin===self.location.origin&&url.pathname.startsWith(SCOPE_PATH)&&!url.pathname.includes('..')&&url.pathname!==SCOPE_PATH+'offline-sw.js'&&url.pathname!==SCOPE_PATH+'release.json'&&!(url.pathname===SCOPE_PATH+'offline-manifest.json'&&url.searchParams.has('v')&&url.searchParams.get('v')!==VERSION)&&(url.pathname===SCOPE_PATH||url.pathname===SCOPE_PATH+'index.html'||SHELL.test(url.pathname));
const bare=url=>url.origin+url.pathname;
/** A stored answer is usable when it is a complete 200 and is not a page standing in for a code or data file. */
const usable=(response,page)=>response.status===200&&(page||!/text\/html/i.test(response.headers?.get('content-type')||''));
const managed=url=>url.origin===self.location.origin&&!url.pathname.includes('..')&&MANAGED.test(url.pathname);
/** Media elements ask for byte ranges (Safari insists on a 206). Serve a slice of the cached copy. */
async function ranged(request,hit){
  const range=request.headers.get('range'),m=/^bytes=(\d*)-(\d*)$/.exec(range||'');
  if(!m||(m[1]===''&&m[2]===''))return hit;
  const blob=await hit.blob(),size=blob.size;let start=m[1]===''?Math.max(0,size-Number(m[2])):Number(m[1]),end=m[1]===''||m[2]===''?size-1:Math.min(Number(m[2]),size-1);
  if(start>=size||start>end)return new Response('',{status:416,headers:{'Content-Range':'bytes */'+size}});
  return new Response(blob.slice(start,end+1),{status:206,statusText:'Partial Content',headers:{'Content-Type':hit.headers.get('content-type')||'video/mp4','Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+size,'Accept-Ranges':'bytes'}});
}
/* A worker that only replaces its own script (same URL: new worker code published while the device still runs an
 * older release) keeps the other island caches. One of them may be the next release that the page is preparing
 * right now; dropping it leaves the device without its game packages (upgrade proof v25.5). */
let SAME_URL_UPDATE=false;
/* Update guard (v25.9, the page's `?updateGuard=0` registers this worker with &ug=0 and turns all of it off).
 * A worker of another release never takes over from a running one unless its cache already holds the whole app
 * shell: every core and shell file of the manifest stored in that cache, each matching its hash, the release.mjs of
 * this very release, and every file the island page loads at start (its scripts and styles and their static
 * imports). Otherwise the install fails, the running worker and its cache stay, and the page tries again later.
 * The first worker of a device (none active) and a worker that only replaces its own script install as before. */
const GUARD=PARAMS.get('ug')!=='0';
const IMPORTS=/(?:\bfrom\s*|\bimport\s*)(['"])(\.{1,2}\/[^'"]+)\1/g,PAGE_REFS=/<(?:script|link)\b[^>]*?\b(?:src|href)="(\.{0,2}\/?[^"#:]+)"/g;
async function digestHex(response){const subtle=self.crypto&&self.crypto.subtle;if(!subtle)return null;const hash=await subtle.digest('SHA-256',await response.arrayBuffer());return [...new Uint8Array(hash)].slice(0,8).map(b=>b.toString(16).padStart(2,'0')).join('');}
async function shellReady(){
  if(!(await caches.has(CACHE)))return false;
  const cache=await caches.open(CACHE),root=new URL(SCOPE_PATH,self.location.href).href;
  const get=async href=>{const hit=await cache.match(href,{ignoreSearch:true});return hit&&usable(hit,href===root||href.endsWith('.html'))?hit:null;};
  let manifest;try{manifest=await (await get(root+'offline-manifest.json')).json();}catch{return false;}
  const paths=[...(manifest.core||[]),...(manifest.shell||[])].filter(p=>p!=='offline-manifest.json');
  if(!paths.length)return false;
  for(const p of paths)if(!(await get(root+p)))return false;
  const release=await get(root+'release.mjs');if(!release||!(await release.text()).includes("DATA_VERSION='"+VERSION+"'"))return false;
  // The start of the page: the files index.html loads, and the static imports of those scripts, all on the device.
  const seen=new Set(),queue=[];
  for(const m of (await (await get(root)).text()).matchAll(PAGE_REFS))queue.push(new URL(m[1],root).href);
  while(queue.length){
    const href=queue.shift().split(/[?#]/)[0];if(seen.has(href)||!href.startsWith(root))continue;seen.add(href);
    const hit=await get(href);if(!hit)return false;
    if(/\.m?js$/.test(href))for(const m of (await hit.text()).matchAll(IMPORTS))queue.push(new URL(m[2],href).href);
  }
  for(const p of paths){const want=manifest.files?.[p]?.[0];if(!want)continue;const got=await digestHex(await get(root+p));if(got!==null&&got!==want)return false;}
  return true;
}
self.addEventListener('install',event=>{
  try{SAME_URL_UPDATE=self.registration.active?.scriptURL===self.location.href;}catch{}
  if(!(GUARD&&V25)){self.skipWaiting();return;}
  event.waitUntil((async()=>{
    let other=false;try{const active=self.registration.active;other=Boolean(active)&&new URL(active.scriptURL).searchParams.get('v')!==VERSION;}catch{}
    if(other&&!(await shellReady().catch(()=>false)))throw Error('island-shell-incomplete');
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  if(!SAME_URL_UPDATE)for(const name of await caches.keys())if((name.startsWith('island-assets-')||name.startsWith('island-soccer-'))&&name!==CACHE)await caches.delete(name);
  await self.clients.claim();
})()));
async function fetchWithTimeout(request,ms){
  const control=new AbortController(),timer=setTimeout(()=>control.abort(),ms);
  try{return await fetch(request,{signal:control.signal});}finally{clearTimeout(timer);}
}
async function networkFirstTry(request){
  let last;
  for(let attempt=0;attempt<2;attempt++){
    try{
      const response=await fetchWithTimeout(request.clone(),MISS_TIMEOUT_MS);
      if(response.ok||response.status<500)return response;
      last=response;
    }catch(error){last=error;}
  }
  if(last instanceof Response)return last;
  const timedOut=last&&last.name==='AbortError';
  return timedOut?new Response('',{status:504,statusText:'island-asset-timeout'}):Response.error();
}
self.addEventListener('fetch',event=>{
  const request=event.request;if(request.method!=='GET')return;
  let url;try{url=new URL(request.url);}catch{return;}
  // The page's own download for the next release asks with ?v25fresh=1: it must reach the
  // server, not this cache (which holds the current release's copy of the same file).
  if(url.searchParams.has('v25fresh'))return;
  if(managed(url)){
    event.respondWith((async()=>{
      // A cache that cannot be opened or read is a miss, never a failed request: the network answers.
      let cache=null,hit=null;try{cache=await caches.open(CACHE);hit=await cache.match(bare(url),{ignoreSearch:true});}catch{}
      if(hit){try{return await ranged(request,hit);}catch{}}
      const response=await networkFirstTry(request);
      if(cache&&response.status===200&&response.type==='basic'&&!request.headers.has('range'))cache.put(bare(url),response.clone()).catch(()=>{});
      return response;
    })().catch(()=>fetch(request)));
    return;
  }
  if(!shell(url))return;
  event.respondWith((async()=>{
    // The icon must always open: a cache that cannot be opened or read, or a device copy that is not
    // the file (a page stored under a code path), counts as a miss and the network answers.
    const key=bare(url).endsWith('/index.html')?bare(url).slice(0,-10):bare(url),page=key.endsWith('/')||key.endsWith('.html');
    let cache=null,hit=null;try{cache=await caches.open(CACHE);hit=await cache.match(key,{ignoreSearch:true});
      // Guard: a page below the island root (a minigame's index.html) is stored by the download under its own path.
      if(GUARD&&!hit&&key.endsWith('/')&&key!==new URL(SCOPE_PATH,self.location.href).href)hit=await cache.match(key+'index.html',{ignoreSearch:true});}catch{}
    if(hit&&!usable(hit,page))hit=null;
    if(V25&&hit)return hit;
    try{
      const response=await fetchWithTimeout(request,hit?CODE_TIMEOUT_MS:MISS_TIMEOUT_MS);
      if(cache&&response.status===200&&response.type==='basic'&&usable(response,page))cache.put(key,response.clone()).catch(()=>{});
      if(hit&&(response.status>=500||GUARD&&!response.ok))return hit;
      return response;
    }catch(error){
      if(hit)return hit;
      return error&&error.name==='AbortError'?new Response('',{status:504,statusText:'island-asset-timeout'}):Response.error();
    }
  })().catch(()=>fetch(request)));
});
