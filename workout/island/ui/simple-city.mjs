/** Simple city (Codex design/simple-city-v1, option A "the map"; wired v25.13). Off unless `?simpleCity=1`; without the flag this module is
 * never imported. Removing the flag (or `?simpleCity=0`) and reloading brings back the regular city on the same save.
 *
 * The child sees one painted map with the ten game places, all ready to play; a tap opens one card with a big "שחק" button. The stage is the one
 * reached in the save (planLaunch), tennis and basketball get a session-only easy preset. The four opening stops inside the games (racing grid
 * card, ski theme menu, boar home and stage picker, catch first practice) are skipped through `ctx.simpleCity` (ui/activity.mjs launch).
 * "עזרת מבוגר" is the island's own long-press parent gate (IslandInterface.setupParentGate); it opens the regular city with all its building,
 * upgrades, equipment, leagues, stages, help and settings, plus a button back to the map. Closing that returns to the map; reopening goes
 * through the gate again. Nothing is written to the save on entering: no buildings, coins, stars or items are planted (engine.state is only read).
 * Results are recorded by the engine's usual finish (once per run), so the regular city reads the same results. */
import {simpleCityEnabled, planLaunch, cityAvailability, venues} from './simple-city/city-model.mjs?v=island-v2-20261107-40';
import {mountSimpleCity} from './simple-city/city-view.mjs?v=island-v2-20261107-40';
import {setAvailabilityPolicy} from '../activity/availability.mjs?v=island-v2-20261107-40';

export {simpleCityEnabled};

function loadCss(href) {
  return new Promise(resolve => {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = href; link.dataset.simpleCityCss = '';
    link.onload = link.onerror = () => resolve();
    document.head.append(link);
  });
}

export async function installSimpleCity({ui, engine, games, data}) {
  await loadCss(new URL('./simple-city/city.css?v=island-v2-20261107-40', import.meta.url).href);
  const html = document.documentElement;
  const host = document.createElement('div');
  host.id = 'simple-city'; host.setAttribute('dir', 'rtl');
  document.body.insertBefore(host, document.querySelector('#modal-root'));
  const back = document.createElement('button');
  back.type = 'button'; back.className = 'simple-city-back'; back.dataset.action = 'simple-city-back'; back.hidden = true;
  back.textContent = 'חזרה למפה';
  document.body.append(back);
  let mode = 'kid';
  const eligible = id => games.enabledGames().some(game => game.id === id);
  // The child's path: the ten registered places are open whatever is built and whatever `?openStages=` says; other games keep the base rule.
  setAvailabilityPolicy((id, legacy) => mode === 'kid' ? cityAvailability(id, {enabled: true, legacy, eligible}) : legacy());
  const kidMode = () => mode === 'kid';
  const begin = request => {
    if (!venues.some(venue => venue.id === request.id)) return {ok: false};
    games.lastLaunch = null;
    let stage = request.stage, rescue = {attempts: 0, lite: false, howToDone: true, simple: true, ...(request.difficulty ? {simpleDifficulty: request.difficulty} : {})};
    // ?simpleCityV2=1 (app.mjs sets games.simpleCityV2): with an active racing league the card starts the league's next race; none left = the season ended
    const v2 = kidMode() ? games.simpleCityV2 : null;
    if (v2) {
      const plan = v2.planSimpleRace(games, request.id, stage, rescue);
      if (!plan) return {ok: false, reason: 'simpleCityV2.seasonEnded'};
      ({stage, rescue} = plan);
    }
    const response = games.launch(request.id, undefined, stage, undefined, rescue) || games.lastLaunch;
    // A refusal that opened another island screen (today's learning task, for one) closes the card so that screen is seen.
    if (response?.redirected && ui.modalRoot.children.length) return {ok: true};
    return response?.ok ? {ok: true} : {ok: false, reason: response?.reason};
  };
  games.simpleAgain = id => { if (kidMode()) begin(planLaunch(id, engine.state)); };
  const pauseWorld = () => { if (kidMode() && !ui.modalRoot.children.length) ui.view.paused = true; };
  // The 3D city is hidden behind the map in the child's view: keep it paused whenever no game screen is open.
  const watch = new MutationObserver(pauseWorld);
  watch.observe(ui.modalRoot, {childList: true});
  function showKid() {
    mode = 'kid'; html.dataset.simpleCity = 'kid';
    if (ui.modalRoot.children.length) ui.closeModal();
    host.hidden = false; back.hidden = true;
    ui.view.paused = true;
    host.querySelector('[data-city-adult]')?.focus({preventScroll: true});
  }
  function openAdult() {
    mode = 'adult'; html.dataset.simpleCity = 'adult';
    host.hidden = true; back.hidden = false;
    ui.view.paused = false;
    ui.refresh?.();
  }
  back.addEventListener('click', showKid);
  const city = mountSimpleCity(host, {
    enabled: true, variant: 'map', begin, readSave: () => engine.state, eligible,
    openAdult,
    bindAdult: (button, open) => ui.setupParentGate(button, open),
  });
  showKid();
  return {
    kidMode,
    get mode() { return mode; },
    showKid, openAdult,
    dispose() { watch.disconnect(); setAvailabilityPolicy(null); city?.destroy(); host.remove(); back.remove(); delete html.dataset.simpleCity; },
  };
}
