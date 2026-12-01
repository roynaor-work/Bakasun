// "Full update now" (28/11/2026, `?updateNow=0` restores the earlier behaviour).
// The download panel's main button brings the island to the live release in one press:
// read release.json (never cached), prepare the new release on the device, save the game,
// hand the page to the new worker and reload. When the worker hand-over fails or stalls,
// the forced path removes ONLY the island's Cache API entries (island-assets-*) and the
// island's own service worker, then reloads from the network with ?release=<version>.
// Game data lives in localStorage; nothing here reads, writes or clears localStorage game
// keys, IndexedDB, cookies or any other site data. The only keys written are the two
// bookkeeping keys below (island.offline.*).
import {DATA_VERSION} from '../release.mjs';

export const UPDATE_NOW_PARAM='updateNow';
/** On unless the page was opened with ?updateNow=0. */
export function updateNowOn(search=globalThis.location?.search||''){return new URLSearchParams(search).get(UPDATE_NOW_PARAM)!=='0';}
export const validVersion=v=>typeof v==='string'&&/^[a-z0-9-]{1,80}$/.test(v);
export const PREPARED_KEY='island.offline.prepared';
export const COLD_KEY='island.offline.coldSwitch';
export const isIslandCache=name=>typeof name==='string'&&name.startsWith('island-assets-');
const islandRoot=new URL('../',import.meta.url);
const cacheNameOf=version=>'island-assets-'+String(version||'dev').replace(/[^\w.-]/g,'_');
function storageOf(){try{return globalThis.localStorage||null;}catch{return null;}}
const readJson=(storage,key)=>{try{return JSON.parse(storage?.getItem(key)||'null');}catch{return null;}};
const writeJson=(storage,key,value)=>{try{storage?.setItem(key,JSON.stringify(value));}catch{}};

/** The live release from release.json, asked past every cache. Null: no network, bad answer or timeout. */
export async function latestRelease({fetcher=globalThis.fetch,root=islandRoot,timeoutMs=8000}={}){
  const control=typeof AbortController==='function'?new AbortController():null,timer=control?setTimeout(()=>control.abort(),timeoutMs):null;
  try{
    const response=await fetcher(new URL('release.json?check='+Date.now(),root).href,{cache:'no-store',signal:control?.signal});
    if(!response?.ok)return null;
    const version=(await response.json())?.version;
    return validVersion(version)?version:null;
  }catch{return null;}finally{if(timer)clearTimeout(timer);}
}

/** Pure: may the island be replaced by the next release at this moment?
 * Never during a minigame, never while hidden, during a selection, a walk or with the map open,
 * and only once the release is prepared. A modal blocks, except the download panel itself
 * (the place a parent opens to update) when it is not in the middle of its own action. */
export function maySwitch({hidden=false,minigame=false,modals=0,updatePanelOpen=false,selected=false,navigating=false,mapOpen=false,prepared=true,updateNow=true}={}){
  if(hidden||minigame||selected||navigating||mapOpen||!prepared)return false;
  if(modals&&!(updateNow&&updatePanelOpen))return false;
  return true;
}

/** The second line of the panel: the running release against the live one. */
export function compareLine(running,latest){
  if(latest===undefined)return {text:`הגרסה שרצה: ${running} · הגרסה העדכנית: בודק...`,differs:false,known:false};
  if(!latest)return {text:`הגרסה שרצה: ${running} · הגרסה העדכנית: אין רשת, לא ניתן לבדוק`,differs:false,known:false};
  const differs=latest!==running;
  return {text:`הגרסה שרצה: ${running} · הגרסה העדכנית: ${latest}${differs?' · יש גרסה חדשה':' · מעודכן'}`,differs,known:true};
}

/** A release whose files are all on the device (written when a prefetch ends with no failed file). */
export function markPrepared(version,{storage=storageOf(),now=Date.now}={}){if(validVersion(version))writeJson(storage,PREPARED_KEY,{version,at:now()});}
export const readPrepared=(storage=storageOf())=>{const p=readJson(storage,PREPARED_KEY);return p&&validVersion(p.version)?p:null;};

/** Pure: on a cold open, switch at once only to the live release, only when it was fully prepared,
 * and not twice in a row for the same release (a switch that did not take must not loop). */
export function coldPlan({current,latest,prepared,lastTry,now,cooldownMs=600000}){
  if(!validVersion(latest)||latest===current)return false;
  if(prepared?.version!==latest)return false;
  if(lastTry?.version===latest&&now-lastTry.at<cooldownMs)return false;
  return true;
}
/** Cold open, before the city is built and long before a game can start: when the live release
 * is already prepared in the cache, hand over to it now. No network is touched unless a prepared
 * release is recorded. Resolves true when the page is being replaced. */
export async function coldSwitch({current=DATA_VERSION,storage=storageOf(),cacheStorage=globalThis.caches,latest=()=>latestRelease({timeoutMs:2500}),switchTo,now=Date.now}={}){
  try{
    const prepared=readPrepared(storage);
    if(!prepared||!cacheStorage||typeof switchTo!=='function')return false;
    if(prepared.version===current||!(await cacheStorage.has(cacheNameOf(prepared.version)))){try{storage.removeItem(PREPARED_KEY);}catch{}return false;}
    const next=await latest();
    if(!coldPlan({current,latest:next,prepared,lastTry:readJson(storage,COLD_KEY),now:now()}))return false;
    writeJson(storage,COLD_KEY,{version:next,at:now()});
    return (await switchTo(next))===true;
  }catch{return false;}
}

/** Forced update, the fallback when the worker hand-over failed: the network must answer first
 * (otherwise nothing is removed, so an offline device keeps opening from its cache); then only
 * Cache API entries named island-assets-* and service workers registered for the island's own
 * scope are removed, and the page is reloaded from the network on ?release=<version>.
 * localStorage (saves, progress, settings), IndexedDB and cookies are not touched. */
export async function forceUpdate(version,{cacheStorage=globalThis.caches,serviceWorker=globalThis.navigator?.serviceWorker,scope=islandRoot.href,probe=networkAnswers,reload=url=>globalThis.location.replace(url),href=globalThis.location?.href,unregisterMs=4000}={}){
  if(!validVersion(version))return {ok:false,reason:'version'};
  let online=false;try{online=await probe();}catch{}
  if(!online)return {ok:false,reason:'offline'};
  const removed=[];let unregistered=0;
  try{for(const name of await cacheStorage.keys())if(isIslandCache(name)&&await cacheStorage.delete(name))removed.push(name);}catch{}
  // Unregistering queues behind a registration that is still waiting for its script (the very thing that hangs),
  // so it gets a few seconds and the reload goes on regardless: with the caches gone, a worker that is still
  // there answers every request from the network.
  const unregister=(async()=>{for(const registration of await serviceWorker.getRegistrations())if(registration.scope===scope&&await registration.unregister())unregistered++;})().catch(()=>{});
  await Promise.race([unregister,new Promise(resolve=>setTimeout(resolve,unregisterMs))]);
  const url=new URL(href);url.searchParams.set('release',version);url.searchParams.set('forced',Date.now().toString(36));
  reload(url.href);
  return {ok:true,removed,unregistered,url:url.href};
}
/** The island page itself answers from the server (?v25fresh=1 passes the worker untouched). */
export async function networkAnswers({fetcher=globalThis.fetch,root=islandRoot,timeoutMs=10000}={}){
  const control=typeof AbortController==='function'?new AbortController():null,timer=control?setTimeout(()=>control.abort(),timeoutMs):null;
  try{const response=await fetcher(new URL('index.html?v25fresh=1&t='+Date.now(),root).href,{cache:'no-store',signal:control?.signal});return Boolean(response?.ok);}
  catch{return false;}finally{if(timer)clearTimeout(timer);}
}

/** Resolves {value} | {error} | {stalled:true}. `run(touch)` calls touch() on every sign of progress. */
export function withStall(run,stallMs,{setTimer=setTimeout,clearTimer=clearTimeout}={}){
  return new Promise(resolve=>{
    let timer=null,done=false;const finish=value=>{if(done)return;done=true;clearTimer(timer);resolve(value);};
    const touch=()=>{if(done)return;clearTimer(timer);timer=setTimer(()=>finish({stalled:true}),stallMs);};
    touch();
    Promise.resolve().then(()=>run(touch)).then(value=>finish({value}),error=>finish({error}));
  });
}

/** The whole "full update" press. Every outside effect is injected, so the order is testable:
 * check -> (same release: stop) -> prepare -> save (failed: stop, nothing replaced) -> worker
 * hand-over -> forced path only when the hand-over failed. Never during a minigame.
 * States: in-game, offline, current, save-failed, switched, forced, failed. */
export async function fullUpdate({current=DATA_VERSION,latest=latestRelease,prepare=async()=>null,save=()=>({ok:true}),switchTo=async()=>false,force=async()=>({ok:false}),inGame=()=>false,onStage=()=>{},stallMs=120000,switchMs=40000,timers,guard=false}={}){
  if(inGame())return {state:'in-game',current};
  onStage('checking');
  let next=null;try{next=await latest();}catch{}
  if(!validVersion(next))return {state:'offline',current};
  if(next===current)return {state:'current',current,latest:next};
  onStage('preparing',next);
  const prepared=await withStall(touch=>prepare(next,touch),stallMs,timers);
  if(inGame())return {state:'in-game',current,latest:next};
  // Update guard (ui/offline.mjs, `?updateGuard=0` turns it off): a release that is not complete and verified on the
  // device is never switched to, and nothing is removed. The running release stays; the press can be repeated.
  if(guard&&prepared.value?.ready!==true)return {state:'failed',current,latest:next,prepared,reason:'not prepared'};
  let saved=null;try{saved=save();}catch(error){saved={ok:false,reason:String(error?.message||error)};}
  if(!saved?.ok)return {state:'save-failed',current,latest:next,reason:saved?.reason};
  onStage('switching',next);
  // A hand-over that neither works nor reports within switchMs counts as failed (withStall with no progress calls).
  const handed=await withStall(()=>switchTo(next),switchMs,timers),switched=handed.value===true;
  if(switched)return {state:'switched',current,latest:next,prepared};
  // Guard: no forced path. It removes the running release before the new one is in place, and a network that drops
  // during its reload leaves the icon with nothing to open (offline-robustness-v1, F3).
  if(guard)return {state:'failed',current,latest:next,prepared,reason:'hand-over'};
  onStage('forcing',next);
  let forced=null;try{forced=await force(next);}catch{}
  if(forced?.ok)return {state:'forced',current,latest:next,prepared,forced};
  return {state:forced?.reason==='offline'?'offline':'failed',current,latest:next,prepared};
}

export const UPDATE_TEXT=Object.freeze({
  button:'עדכון מלא לגרסה העדכנית',
  checking:'בודק מה הגרסה העדכנית...',
  preparing:version=>`מכין את הגרסה ${version}: מעתיק מה שלא השתנה ומוריד רק את השינויים...`,
  switching:version=>`שומר את המשחק ועובר לגרסה ${version}...`,
  forcing:version=>`המעבר הרגיל לא הצליח. טוען את הגרסה ${version} מהרשת. השמירות נשארות במכשיר.`,
  current:'הגרסה העדכנית כבר רצה כאן. אין מה לעדכן.',
  offline:'אין רשת כרגע, אי אפשר לבדוק או להוריד עדכון. שום דבר לא השתנה.',
  'save-failed':'שמירת המשחק לא הצליחה, לכן הגרסה לא הוחלפה. אפשר לנסות שוב.',
  'in-game':'לא מעדכנים באמצע משחק. אחרי המשחק אפשר ללחוץ שוב.',
  failed:'העדכון לא הצליח. שום דבר לא נמחק. אפשר לנסות שוב.',
  switched:'עובר לגרסה החדשה...',
  forced:'טוען את הגרסה החדשה מהרשת...'
});
