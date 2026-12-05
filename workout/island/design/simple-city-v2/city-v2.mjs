import { renderSimpleCityResult } from './result.mjs';

/** Adds names to the v1 illustrations without changing its controls or their accessible names. */
export async function polishSimpleCityMap(host) {
  if (!host || host.hasAttribute('data-city-v2')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./city-v2.css', import.meta.url).href;
  await new Promise((resolve, reject) => {
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', reject, { once: true });
    document.head.append(link);
  });
  for (const lot of host.querySelectorAll('.lot[data-city-venue]')) {
    const label = document.createElement('span');
    label.className = 'scv2-lot-label';
    label.textContent = lot.getAttribute('aria-label');
    label.setAttribute('aria-hidden', 'true');
    lot.append(label);
  }
  host.dataset.cityV2 = '';
}

export function planSimpleRace(games, id, stage, rescue) {
  if (id !== 'islandRacing' || !rescue?.simple || !games.racingLeagueOnly()) {
    return { stage, rescue };
  }
  if (!games.engine.racingLeague.next()) return null;
  return { stage: undefined, rescue: { ...rescue, league: true } };
}

/** The caller has already gated this on the child route and a non-event result. */
export function showSimpleCityV2Result(games, id, result) {
  const { ui, engine } = games;
  const outcomeKey = result.outcome === 'win' ? 'minigame.win' : 'minigame.lose';
  ui.modalCleanup = null;
  const dialog = games.modal(outcomeKey, 'minigame.resultHint');
  dialog.dataset.result = id;
  dialog.dataset.simpleCity = '';
  games.sound.play(result.outcome === 'win' ? 'win' : 'lose');
  const map = () => {
    ui.closeModal();
    document.querySelector(`#simple-city [data-city-venue="${CSS.escape(id)}"]`)
      ?.focus({ preventScroll: true });
  };
  renderSimpleCityResult(dialog, {
    result,
    mute: dialog.querySelector('.sound-toggle'),
    map,
    againAvailable: !result.league || Boolean(engine.racingLeague.next()),
    again: () => {
      map();
      games.simpleAgain?.(id);
    },
  });
  engine.narration.announce(outcomeKey);
  engine.narration.announce('minigame.result', result);
  return dialog;
}
