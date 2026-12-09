import { polishSimpleCityMap, planSimpleRace, showSimpleCityV2Result, watchSimpleBoarResult } from '../city-v2.mjs';
import { outcome } from './fixtures.mjs';
import { loadState } from '../../../ui/load-rescue.mjs?v=island-v2-20261107-42';

export async function prepare(withLayer) {
  const { games, engine } = window.__island;
  const start = engine.startMinigame;
  // The recurring base-city income and play clock are independent of a game's award.
  engine.tick = () => {};
  const qa = window.cityV2QA = {
    loadState, input: 0, finish: null,
    snapshot() {
      return { state: structuredClone(engine.state),
        storage: Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])) };
    },
  };
  document.addEventListener('pointerdown', event => {
    if (event.isTrusted && event.target.closest('.game-stage, .game-controls')) qa.input += 1;
  }, { capture: true });
  // Wrap only the registration for the duration of start. Keep the real session, validator and engine.
  engine.startMinigame = function (id, ...args) {
    const registry = engine.registry.minigames;
    const game = registry.get(id);
    qa.finish = null;
    registry.set(id, { ...game, start(ctx) {
      if (id !== 'boarDefense') qa.finish = () => ctx.finish(outcome(id, ctx));
      return game.start(ctx);
    } });
    try {
      return start.call(this, id, ...args);
    } finally {
      registry.set(id, game);
    }
  };
  if (withLayer) await applyLayer();
}

export async function applyLayer() {
  const { games, simpleCity } = window.__island;
  await polishSimpleCityMap(document.querySelector('#simple-city'));
  const launch = games.launch;
  games.launch = function (id, event, stage, drill, rescue) {
    if (!simpleCity.kidMode() || event || !rescue?.simple) return launch.call(this, id, event, stage, drill, rescue);
    const planned = planSimpleRace(this, id, stage, rescue);
    if (!planned) return { ok: false, reason: 'reason.locked' };
    const result = launch.call(this, id, event, planned.stage, drill, planned.rescue);
    const frame = this.current && this.ui.modalRoot.querySelector('iframe.boar-game-frame');
    if (frame) watchSimpleBoarResult(this, frame);
    return result;
  };
  const show = games.showResult;
  games.showResult = function (id, event, result, fire, race, alpine, simple) {
    if (simple && !event && simpleCity.kidMode()) return showSimpleCityV2Result(this, id, result);
    return show.call(this, id, event, result, fire, race, alpine, simple);
  };
  const progress = games.onProgressResult;
  games.onProgressResult = function (data, target) {
    if (!this.ui.modalRoot.querySelector('.scv2-result')) return progress?.call(this, data, target);
  };
}
