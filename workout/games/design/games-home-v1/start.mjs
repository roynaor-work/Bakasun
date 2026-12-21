import { createEngine } from '../../engine/engine.mjs?v=island-v2-20261107-43';
import { loadData } from '../../engine/load-data.mjs?v=island-v2-20261107-43';
import { createActivity } from '../../activity/runtime.mjs?v=island-v2-20261107-43';
import { setAvailabilityPolicy } from '../../activity/availability.mjs?v=island-v2-20261107-43';
import { ActivityInterface } from '../../ui/activity.mjs?v=island-v2-20261107-43';
import { IslandInterface } from '../../ui/interface.mjs?v=island-v2-20261107-43';
import { installGameShell } from '../../ui/game-shell.mjs?v=island-v2-20261107-43';
import { installPressFeedback } from '../../ui/press.mjs?v=island-v2-20261107-43';
import { gameStorage, catalog } from './model.mjs?v=island-v2-20261107-43';
import { mountHome } from './home.mjs?v=island-v2-20261107-43';

function stylesheet(name) {
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./' + name + '.css?v=island-v2-20261107-43', import.meta.url).href;
    link.onload = resolve;
    link.onerror = reject;
    document.head.append(link);
  });
}

export async function startGamesHome({root, t, query, early, prepared}) {
  const phone = query.getAll('portraitPlay').at(-1) !== '0';
  const sports = query.getAll('ballPlay').at(-1) !== '0';
  const [data, play] = await Promise.all([
    prepared ?? loadData(), sports && import('./ball-play.mjs?v=island-v2-20261107-43'),
    !early && stylesheet('home'), phone && stylesheet('portrait'), sports && stylesheet('ball-play')
  ]);
  if(sports) document.documentElement.dataset.ballPlay='1';
  if (phone) {
    document.documentElement.dataset.portraitPlay = '1';
    // Both the fullscreen request and pause overlay consult this session's copy.
    for (const {id} of catalog) data.config.gameShell.games[id].orientation = 'any';
  }
  document.title = 'המשחקים שלי';
  document.documentElement.dataset.gamesHome = '1';
  document.querySelector('meta[name=theme-color]').content = '#10254b';
  Object.assign(data.featureFlags, {events:false, economy:false, readyPlots:false, tutorial:false});
  data.config.minigames.cityBonuses = {};
  let physical;
  try { physical = window.localStorage; } catch { /* The engine reports unavailable storage. */ }
  const storage = gameStorage(physical);
  const engine = createEngine(data, {storage, gamesHome:true});
  const ui = new IslandInterface({ root, engine, view:{paused:false}, data, t, gamesHome:true });
  const activity = createActivity(engine, {scheduling:false});
  const games = new ActivityInterface({ui, engine, activity, data, t});
  if(sports) games.ballModes=play.ballModes(storage);
  const enabled = new Set(games.enabledGames().map(game => game.id));
  setAvailabilityPolicy(id => catalog.some(game => game.id === id) && enabled.has(id)
    ? {ok:true} : {ok:false, reason:'reason.locked'});
  const stopShell = installGameShell({games, ui, t, countdownStepMs:early ? 0 : 450,
    orientationOf:id => data.config.gameShell.games[id]?.orientation || 'landscape'});
  const stopPress = installPressFeedback({compatibilityClickMs:data.config.ui.compatibilityClickMs});
  mountHome({root, engine, ui, games, t, data, activity, storage, early});
  if (!engine.storageStatus.ok) ui.toast(engine.storageStatus.reason);
  document.documentElement.dataset.ready = 'true';
  if (query.get('dev') === '1') window.__island = {engine, games, data, ui, activity};
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    stopPress();
    stopShell();
    games.dispose();
    activity.dispose();
    setAvailabilityPolicy(null);
  }, {once:false});
}
