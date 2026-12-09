/** Browser-test instrumentation only. The served Island source remains unchanged. */
import { createTransitions, GAME_COLORS, transitionsEnabled } from '../transitions.mjs';
import { loadState } from '../../../ui/load-rescue.mjs?v=island-v2-20261107-43';

export async function install() {
  const { engine, games } = window.__island;
  const enabled = transitionsEnabled(location.search);
  if (enabled) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('../transitions.css', import.meta.url).href;
    const ready = new Promise((resolve, reject) => {
      css.onload = resolve;
      css.onerror = reject;
    });
    document.head.append(css);
    await ready;
  }
  const host = document.createElement('div');
  Object.assign(host.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '12' });
  document.body.append(host);
  const fx = createTransitions(host, { enabled });
  const startMinigame = engine.startMinigame;
  const closeModal = games.ui.closeModal.bind(games.ui);
  let anchor;
  let run;
  let observation;

  function frameLoop(start) {
    let previous;
    const gaps = [];
    function frame(now) {
      if (previous != null) gaps.push(+(now - previous).toFixed(2));
      previous = now;
      if (!gaps.length || now - start < 600) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return gaps;
  }

  engine.startMinigame = function (id, ...args) {
    run?.abort();
    run = new AbortController();
    const { signal } = run;
    const useFx = enabled && Object.hasOwn(GAME_COLORS, id);
    const start = performance.now();
    const row = observation = { id, phases: [], gaps: frameLoop(start) };
    const response = startMinigame.call(this, id, ...args);
    row.accepted = response.ok;
    if (!response.ok) return response;
    const session = response.session;
    function show(phase, options) {
      if (!useFx) return { finished: Promise.resolve(false) };
      row.phases.push(phase);
      return fx.show(phase, { game: id, origin: anchor, signal, ...options });
    }

    const entered = show('enter');
    let loader;
    void entered.finished.then(() => {
      if (!signal.aborted && loadState(session) === 'loading') loader = show('load');
    });
    const deadline = start + 90000;
    const poll = setInterval(() => {
      const state = loadState(session);
      if (state === 'failed') row.failureSeen = true;
      if (state === 'ready' && row.readyMs == null) {
        row.readyMs = Math.round(performance.now() - start);
        if (loader) fx.clear();
      }
      if (state === 'ready' && games.shell?.starting === false) {
        clearInterval(poll);
        void entered.finished.then(() => {
          if (signal.aborted) return;
          row.shellReadyMs = Math.round(performance.now() - start);
          void show('count').finished.then(() => { row.presented = !signal.aborted; });
        });
      }
      if (performance.now() > deadline) clearInterval(poll);
    }, 34);
    signal.addEventListener('abort', () => clearInterval(poll), { once: true });
    return response;
  };

  games.ui.closeModal = function () {
    const leaving = games.current && observation;
    run?.abort();
    closeModal();
    if (leaving && enabled && Object.hasOwn(GAME_COLORS, leaving.id)) {
      leaving.phases.push('back');
      fx.show('back', { game: leaving.id });
    }
  };

  return {
    row: () => observation,
    start(id) {
      fx.clear();
      games.menu();
      const card = games.ui.modalRoot.querySelector(`[data-game="${id}"] .adventure-emblem`);
      anchor = card?.getBoundingClientRect();
      games.start(id, undefined, 1);
    },
  };
}
