import {splash} from './ui/boot-splash-start.mjs?v=island-v2-20261107-43';
import {watchRelease} from './ui/release-watch.mjs?v=island-v2-20261107-43';
import './view/learning-buildings.mjs?v=island-v2-20261107-43';
import {LearningInterface} from './learning/interface.mjs?v=island-v2-20261107-43';
import {DATA_VERSION,dataURL} from './release.mjs?v=island-v2-20261107-43';
import {createTranslator} from './ui/translate.mjs?v=island-v2-20261107-43';
import {installReadable, withHebrewCopy} from './ui/readable/runtime.mjs?v=island-v2-20261107-43';
import { loadData } from './engine/load-data.mjs?v=island-v2-20261107-43';
import { createEngine } from './engine/engine.mjs?v=island-v2-20261107-43';
import { IslandView } from './view/island-view.mjs?v=island-v2-20261107-43';
import { IslandInterface } from './ui/interface.mjs?v=island-v2-20261107-43';
import {createActivity} from './activity/runtime.mjs?v=island-v2-20261107-43';
import {ActivityInterface} from './ui/activity.mjs?v=island-v2-20261107-43';
import {installPressFeedback} from './ui/press.mjs?v=island-v2-20261107-43';
import {installGameShell} from './ui/game-shell.mjs?v=island-v2-20261107-43';
import {installUiIcons} from './ui/ui-icons.mjs?v=island-v2-20261107-43';
import {CityAccess} from './ui/city-access.mjs?v=island-v2-20261107-43';
import {navigationActive} from './view/city-navigation.mjs?v=island-v2-20261107-43';
import {previewMode,readOnlyStorage,installCityPreview} from './ui/city-preview.mjs?v=island-v2-20261107-43';
import {registerOfflineWorker,startAutoDownload,prefetchRelease,v25On,switchRelease,packsForGames,updateGuardOn} from './ui/offline.mjs?v=island-v2-20261107-43';
import {startFpsProbe,isLowQuality,resetMeasured} from './ui/device-tier.mjs?v=island-v2-20261107-43';
import {updateNowOn,maySwitch,coldSwitch} from './ui/update-now.mjs?v=island-v2-20261107-43';

// Full update (`?updateNow=0` restores the earlier behaviour). Cold open: when the live release was already
// prepared on the device, hand over to it now, before the city is built and before any game can start.
// Nothing is asked from the network unless a prepared release is recorded. If the hand-over does not
// replace the page within 10 seconds the island opens as usual.
const updateNow=updateNowOn();
if(updateNow&&v25On()&&!previewMode()&&await coldSwitch({switchTo:version=>switchRelease(version,{timeoutMs:8000})}))await new Promise(resolve=>setTimeout(resolve,10000));

installUiIcons();/* HUD icons v2; ?uiIcons=0 keeps the earlier symbols */
// v25.16: ?assetDiet=1 = packed copies of 22 sports assets (minigames/asset-diet.mjs). Without the flag nothing is imported.
if(new URLSearchParams(location.search).get('assetDiet')==='1')await import('./minigames/asset-diet.mjs?v=island-v2-20261107-43').then(m=>m.installAssetDiet()).catch(()=>null);
const strings = await fetch(dataURL('./data/strings.he.json')).then(r => {
  if (!r.ok) throw new Error('strings');
  return r.json();
}).catch(error => {
  window.__islandShowBootRecovery?.();
  throw error;
});
// strings-patches-v1 (v24.7): ?strings=v246 puts the previous wording of the catalog back (online only; the overlay holds only the changed keys).
if (new URLSearchParams(location.search).get('strings') === 'v246') {
  try { Object.assign(strings, await fetch(dataURL('./data/strings.he.v246.json')).then(r => r.ok ? r.json() : {})); } catch {}
}
// ?readable=1 (v25.14, design/readable-hebrew-v1): 16 px text, 48 px targets and visible states in the island's screens; ?hebrewCopy=1: shorter
// Hebrew wording for 13 catalog keys. Each flag works alone; without them the strings object is passed through untouched and no stylesheet is added.
const readableFlags = { lang: document.documentElement.lang, search: location.search };
installReadable({ document, search: readableFlags.search });
// ?kids68=1 (v25.19, off by default; design/kids-6-8-audit-v1): 48 px targets, the first game on the stage screen without scrolling, whole
// library cards as targets, larger small labels. Without the flag (or with =0) nothing is imported and the island is as before.
const kids68 = new URLSearchParams(location.search).getAll('kids68').at(-1) === '1'
  ? await import('./ui/kids68.mjs?v=island-v2-20261107-43').catch(error => { console.warn(error); return null; }) : null;
kids68?.installKids68Style(document);
let t = createTranslator(withHebrewCopy(strings, readableFlags));
document.title = t('app.title');
const root = document.querySelector('#interface');
root.textContent = t('app.loading');
splash.text(t('app.loading'));
try {
  const cityPreview = previewMode();
  const query = new URLSearchParams(location.search);
  const offlineResilience = !cityPreview && query.get('offlineResilience') === '1';
  // City packages (v24.7). Each one is optional: a failed load or its URL flag leaves the older city.
  // ?cityMissions=0 brings back the older missions and events; ?cityProgression=1 turns the staged city on (opt-in: it forks the save into its own copy).
  const optional = (on, load) => on ? load().catch(error => { console.warn(error); return undefined; }) : undefined;
  const missions = optional(!cityPreview && query.get('cityMissions') !== '0',
    () => import('./assets/city-missions-v1/runtime.mjs?v=island-v2-20261107-43'));
  const progression = optional(!cityPreview && (query.get('cityProgression') === '1' || query.get('cityProgress') === '1'),
    () => import('./assets/city-progression-v1/island-adapter.mjs?v=island-v2-20261107-43'));
  const [data, missionsModule, cityProgress] = await Promise.all([loadData(), missions, progression]);
  let createCityMissions;
  try { createCityMissions = missionsModule?.loadCityMissions(); } catch (error) { console.warn(error); }
  if (createCityMissions || cityProgress) t = createTranslator(withHebrewCopy({...strings, ...(createCityMissions ? missionsModule.missionStrings : {}), ...cityProgress?.progressStrings}, readableFlags));
  cityProgress?.prepareCityProgressData(data);
  let storage;
  try { storage = window.localStorage; } catch { storage = { getItem() { throw new Error('storage'); }, setItem() { throw new Error('storage'); } }; }
  if (cityPreview) storage = readOnlyStorage(storage);
  const learningV2 = query.get('learningV2') === '0' ? null
    : await import('./assets/learning-v2/src/integration.mjs?v=island-v2-20261107-43').catch(() => null);
  // ?learningV3=1 (off by default): the audited Codex banks plus science and geo; without the flag nothing below changes.
  // ?logicPuzzles=1 (v25.12, off by default) brings learning v3 with it and adds the picture puzzles as its sixth subject (same exports, same lazy banks).
  const logicPuzzles = query.get('logicPuzzles') === '1';
  const learningV3Base = learningV2 && (logicPuzzles || query.get('learningV3') === '1'
    ? await import('./assets/learning-v3/src/integration.mjs?v=island-v2-20261107-43').catch(() => null) : null);
  const learningV3 = learningV3Base && logicPuzzles
    ? await import('./assets/logic-puzzles-v1/src/integration.mjs?v=island-v2-20261107-43').catch(() => learningV3Base) : learningV3Base;
  // ?saveGuard=1 (v25.8, off by default): the save-integrity-v1 guard sits on the physical storage, under the staged-city copy.
  // Without the flag nothing is loaded and the saves behave as before; if the guard cannot load, the island opens without it.
  let saveGuard = null;
  // ?offlineResilience=1 (v25.17, off by default) also turns the guard on unless ?saveGuard=0.
  if (!cityPreview && (query.get('saveGuard') === '1' ||
      (offlineResilience && query.get('saveGuard') !== '0'))) {
    try {
      const guardModule = await import('./engine/save-guard.mjs?v=island-v2-20261107-43');
      const guard = guardModule.createSaveGuard(storage, { owner: await guardModule.claimOwner() });
      const files = guardModule.createSaveFiles({ guard, storage, data });
      window.__islandSaveGuard = Object.freeze({ status: guard.status, backups: guard.backups, backupText: guard.backupText, flush: guard.flush, ...files });
      window.addEventListener('pagehide', () => guard.flush());
      saveGuard = guard; storage = guard.storage;
    } catch (error) { console.warn(error); }
  }
  if (cityProgress) storage = cityProgress.cityProgressStorage(storage);
  const engine = createEngine(data, saveGuard
    ? { storage, saveGuard, createCityMissions, installLearningV2: learningV3?.installLearningV3 ?? learningV2?.installLearningV2, ...(offlineResilience ? { offlineResilience } : {}) }
    : { storage, createCityMissions, installLearningV2: learningV3?.installLearningV3 ?? learningV2?.installLearningV2, ...(offlineResilience ? { offlineResilience } : {}) });
  let ui;
  const view = new IslandView({
    canvas: document.querySelector('#world'), data: { ...data, registry: engine.registry },
    onCell: cell => ui?.onCell(cell),
    onHover: cell => ui?.onHover(cell),
    onSelect: id => ui?.showInfo(id),
    onReady: () => { document.documentElement.dataset.ready = 'true'; },
    onError: id => { if (ui) ui.toast(id); else root.textContent = t(id); }
  });
  ui = new IslandInterface(offlineResilience ? { root, engine, view, data, t, offlineResilience, saveGuard } : { root, engine, view, data, t });
  splash.end();window.__islandBooted=true;/* boot-rescue.js stands down */
  if (cityPreview) window.__cityPreview = installCityPreview({ view, engine, mode: cityPreview });
  let simpleCity=null;/* ?simpleCity=1 (v25.13): events and their automatic launch wait while the child is on the simple map */
  const activity=createActivity(engine,{scheduling:!engine.cityMissions,blocked:()=>Boolean(ui.modalRoot.children.length||navigationActive(view)||ui.cityAccess?.mapPanel?.hidden===false||simpleCity?.kidMode()),onLaunch:choice=>games.autoLaunch(choice)});
  const Learning = learningV3?.LearningV3Interface ?? learningV2?.LearningV2Interface ?? LearningInterface;
  const learning=new Learning({ui,engine});
  const games=new ActivityInterface({ui,engine,activity,data,t});
  if (kids68) kids68.installKids68Games({games, ui});
  // ?gameTransitions=1 (v25.12, off by default): entry, loading, 3-2-1, reward and exit pictures around the games. Without the flag nothing is loaded.
  if (!cityPreview && query.get('gameTransitions') === '1') import('./ui/game-transitions.mjs?v=island-v2-20261107-43').then(m => m.installGameTransitions({games, ui})).catch(error => console.warn(error));
  const cityAccess=new CityAccess({ui,engine,games,learning});
  ui.cityAccess=cityAccess;
  // ?simpleCity=1 (v25.13, off by default): the painted map of the ten game places with one "שחק" card each; the regular city stays behind the adult gate.
  // Without the flag nothing is loaded; a failed load leaves the regular city. The save is only read here (ui/simple-city.mjs).
  if (!cityPreview && query.get('simpleCity') === '1') {
    try { simpleCity = await (await import('./ui/simple-city.mjs?v=island-v2-20261107-43')).installSimpleCity({ui, engine, games, data}); }
    catch (error) { console.warn(error); }
    // ?simpleCityV2=1 (v25.14, design/simple-city-v2, only on top of a working ?simpleCity=1): names on the map, one result screen ("שוב" / "למפה"),
    // a mute button that never covers the heading, 48 px targets and the next league race from the card. A failed load keeps v1.
    if (simpleCity && query.get('simpleCityV2') === '1') {
      try { const v2 = await import('./ui/simple-city-v2/city-v2.mjs?v=island-v2-20261107-43'); await v2.polishSimpleCityMap(document.querySelector('#simple-city')); games.simpleCityV2 = v2; }
      catch (error) { console.warn(error); }
    }
  }
  // ?stickerAlbum=1 (v25.12, off by default): the sticker album; its own key island.stickerAlbum.v1, the saves are only read. Without the flag nothing is loaded.
  if (!cityPreview && query.get('stickerAlbum') === '1') import('./ui/sticker-album.mjs?v=island-v2-20261107-43').then(m => m.installStickerAlbum({ui, engine, cityAccess})).catch(error => console.warn(error));
  // ?wardrobe=1 (v25.12, off by default): items for the city avatar bought with island coins; owned/worn in its own key island.wardrobe.v1. Without the flag nothing is loaded.
  if (!cityPreview && query.get('wardrobe') === '1') import('./ui/wardrobe.mjs?v=island-v2-20261107-43').then(m => m.installWardrobe({ui, engine, cityAccess})).catch(error => console.warn(error));
  const stopCityMissions=engine.cityMissions?.announceRewards(ui);
  if (!cityPreview && query.get('progressBoard') !== '0') {
    const progress = import('./assets/progress-board-v1/src/integration.mjs?v=island-v2-20261107-43')
      .then(({connectIsland}) => connectIsland({ui, cityAccess, games})).catch(() => null);
    games.onProgressResult = (result, target) => {
      void progress.then(board => board?.record(result, target));
    };
  }
  const stopShell=installGameShell({games,ui,t,countdownStepMs:data.config.ui.economyTickMs,orientationOf:id=>data.config.gameShell.games[id]?.orientation||'landscape'});
  const pressSamples=[];
  const stopPress=installPressFeedback({compatibilityClickMs:data.config.ui.compatibilityClickMs,onFrame:(milliseconds,action)=>{pressSamples.push({milliseconds,action});if(pressSamples.length>data.config.ui.pressSampleLimit)pressSamples.shift();}});
  // Offline v25 (`?offlineV25=0` restores v24): a new release is first prepared on the device (only the
  // changed files are downloaded, the rest copied from the current cache), and only then, from an idle
  // island, its worker takes over and the page reloads; the old cache is dropped by the new worker.
  // Full update: the download panel (the games menu a parent opens to update) does not block the switch unless it is
  // in the middle of its own action; a hand-over that did not take is tried again a minute later. Never during a minigame.
  const offlineV25=v25On();let pendingRelease=null,readyRelease=null,switchRetryAt=0;
  // Update guard (`?updateGuard=0` restores the line below it): the release counts as ready only when its preparation
  // ended complete and verified; otherwise the island stays on the running release and prepares again later
  // (1, 2, 4 ... up to 30 minutes), silently.
  const updateGuard=updateGuardOn();let prepareRetry=null,prepareWait=60000;
  const switchClock=offlineResilience?()=>performance.now():Date.now;
  const prepareGuarded=version=>{clearTimeout(prepareRetry);prefetchRelease(version,{gate:async()=>!engine.isMinigameActive()}).then(r=>r,()=>null).then(r=>{
    window.__releasePrefetch=r;if(pendingRelease!==version)return;
    if(r?.ready===true){readyRelease=version;return;}
    prepareRetry=setTimeout(()=>{if(pendingRelease===version)prepareGuarded(version);},prepareWait);prepareWait=Math.min(prepareWait*2,1800000);
  });};
  const releaseWatch=watchRelease({version:DATA_VERSION,onPending:version=>{pendingRelease=version;if(updateGuard){readyRelease=null;prepareWait=60000;prepareGuarded(version);return;}prefetchRelease(version,{gate:async()=>!engine.isMinigameActive()}).then(r=>{window.__releasePrefetch=r;},()=>{}).finally(()=>{readyRelease=version;});},
    check:async()=>{const response=await fetch(new URL('./release.json?check='+Date.now(),import.meta.url),{cache:'no-store'});if(!response.ok)return null;return (await response.json()).version;},
    canRefresh:()=>switchClock()>=switchRetryAt&&maySwitch({hidden:document.hidden,minigame:engine.isMinigameActive(),modals:ui.modalRoot.children.length,updatePanelOpen:Boolean(ui.modalRoot.querySelector('[data-offline-panel][data-update-now]:not([data-busy="true"])')),selected:Boolean(ui.selected),navigating:Boolean(navigationActive(view)),mapOpen:ui.cityAccess?.mapPanel?.hidden===false,prepared:!offlineV25||readyRelease===pendingRelease,updateNow}),
    save:()=>engine.save(),refresh:version=>{const url=new URL(location.href);url.searchParams.set('release',version);if(offlineV25)return switchRelease(version).then(ok=>{window.__releaseSwitch=ok;if(!ok)switchRetryAt=switchClock()+60000;return updateNow?ok:undefined;});location.replace(url.href);},
    listen:check=>{const resume=()=>{if(!document.hidden)check();};document.addEventListener('visibilitychange',resume);return ()=>document.removeEventListener('visibilitychange',resume);}
  });
  // Every open: look for a newer release at once, keep the asset worker registered and
  // fill the device cache in the background (skipped on a data saver, paused during a game).
  releaseWatch.poll();if(!cityPreview)registerOfflineWorker();
  // The frame-rate probe samples the first 10 seconds in the city (not during a game); a weak device downloads only by the button.
  if(new URLSearchParams(location.search).get('quality')==='auto')resetMeasured();
  if(!cityPreview)startFpsProbe({busy:()=>engine.isMinigameActive()||Boolean(ui.modalRoot.children.length)});
  const stopAutoDownload=cityPreview?()=>{}:startAutoDownload({canRun:()=>!engine.isMinigameActive()&&!ui.modalRoot.children.length&&!document.hidden,allowed:()=>!isLowQuality(),idleMs:Number(new URLSearchParams(location.search).get('autoIdleMs'))>=0&&new URLSearchParams(location.search).has('autoIdleMs')?Number(new URLSearchParams(location.search).get('autoIdleMs')):60000,onState:state=>{window.__offlineState=state;},selectPacks:()=>packsForGames([...(engine.state.instructionsSeen||[]),...Object.keys(engine.state.minigameWins||{})])});
  let openedGames=false;
  const requestedGames=new URLSearchParams(location.search).get('games')==='1';
  const openRequestedGames=()=>{
    if(requestedGames&&data.featureFlags.minigames&&!openedGames&&engine.state.avatar.created&&!ui.modalRoot.children.length&&!simpleCity?.kidMode()){openedGames=true;games.menu();}
  };
  const stopGameShortcut=requestedGames?engine.subscribe((_,event)=>{if(event.type==='avatar')queueMicrotask(openRequestedGames);}):()=>{};
  queueMicrotask(openRequestedGames);
  window.islandApi = Object.freeze({
    grantParts: (groupId, count) => engine.grantParts(groupId, count),
    canPlay: () => engine.canPlay(),
    spendPlayTime: minutes => engine.spendPlayTime(minutes),
    onNarrate: null
  });
  const tick = setInterval(() => {
    if (!document.hidden) {activity.tick();games.render();engine.tick(data.config.ui.economyTickMs / 1000);releaseWatch.apply();}
  }, data.config.ui.economyTickMs);
  const persist = () => engine.save();
  document.addEventListener('visibilitychange', persist);
  window.addEventListener('pagehide', persist);
  window.addEventListener('beforeunload', () => { clearInterval(tick);clearTimeout(prepareRetry);stopCityMissions?.();releaseWatch.dispose();stopAutoDownload();stopShell();stopPress();stopGameShortcut();cityAccess.dispose();ui.cityManagement.dispose();learning.dispose();games.dispose();activity.dispose();persist();view.dispose(); }, { once: true });
  if (new URLSearchParams(location.search).get('dev') === '1') {
    window.__island = { engine, view, ui, data, activity, games,learning,pressSamples,simpleCity };
  }
} catch (error) {
  splash.end();
  root.className = 'load-error';
  root.textContent = t('error.load');
  console.error(error);
  window.__islandShowBootRecovery?.();
  window.__islandRescue?.('load-error');/* boot-rescue.js: with a network, reload the live release from the server (saves stay) */
}
