import { renderSimpleCityResult } from './result.mjs?v=island-v2-20261107-43';

/** Adds names to the v1 illustrations without changing its controls or their accessible names. */
export async function polishSimpleCityMap(host) {
  if (!host || host.hasAttribute('data-city-v2')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./city-v2.css?v=island-v2-20261107-43', import.meta.url).href;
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
  const host = document.querySelector('#simple-city');
  const tile = host?.querySelector(`[data-city-venue="${CSS.escape(id)}"]`);
  ui.modalCleanup = null;
  const dialog = games.modal(outcomeKey, 'minigame.resultHint');
  dialog.dataset.result = id;
  dialog.dataset.simpleCity = '';
  if (host) host.inert = true;
  const observeClose = new MutationObserver(() => {
    if (dialog.isConnected) return;
    observeClose.disconnect();
    if (host) host.inert = false;
    if (!ui.modalRoot.children.length) tile?.focus({ preventScroll: true });
  });
  observeClose.observe(ui.modalRoot, { childList: true });
  games.sound.play(result.outcome === 'win' ? 'win' : 'lose');
  const map = () => {
    if (host) host.inert = false;
    ui.closeModal();
    tile?.focus({ preventScroll: true });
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

/** The embedded campaign settles to its own save before revealing either result. */
export function watchSimpleBoarResult(games, frame) {
  frame.addEventListener('load', () => {
    const root = frame.contentDocument?.querySelector('#game');
    const winStats = frame.contentDocument?.querySelector('#wave-stats');
    if (!root || !winStats || !frame.isConnected) return;
    const observer = new MutationObserver(() => {
      const mode = root.dataset.mode;
      const won = mode === 'shop' && !winStats.hidden;
      if (!won && mode !== 'dead') return;
      finishWatching();
      // The island shell owns cancellation. The frame already applied its reward.
      const active = games.current;
      if (!frame.isConnected || !active) return;
      const closed = active.cancel();
      if (closed?.ok) (games.simpleCityV2?.showSimpleCityV2Result ?? showSimpleCityV2Result)(games, 'boarDefense', { outcome: won ? 'win' : 'lose', stars: 0 });
    });
    const removal = new MutationObserver(() => {
      if (!frame.isConnected) finishWatching();
    });
    function finishWatching() {
      observer.disconnect();
      removal.disconnect();
    }
    observer.observe(root, { attributes: true, attributeFilter: ['data-mode'] });
    removal.observe(games.ui.modalRoot, { childList: true, subtree: true });
  }, { once: true });
}
