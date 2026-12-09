/** Ages 6-8 (v25.19, 09/12/2026; Codex design/kids-6-8-audit-v1). One address flag, `?kids68=1`, OFF by default: `=0`, any other value
 * or no flag = the island exactly as before (this module is not even loaded). Roy cannot test on a phone, so everything a child sees
 * changes only with the flag on. The audit's P1 items that are safe and local:
 *  1  touch targets: every target the audit measured under 48 px is 48 px or more (ui/kids68.css): city HUD (home, more, zoom, map,
 *     tour, build, tasks, coins), character colours (the landscape window is tighter so the skin row is whole above the footer),
 *     instruction cards (play, listen, step arrows, more instructions, sound), game homes (all games), the snowboard environments,
 *     start and the four arrows, the alpine league themes.
 *  2  fewer taps and scrolls to the first game: the stage map (football: the league and "משחק 1") comes first on the stage screen,
 *     above the player card, difficulty and star notes, so the first match is on the screen without scrolling; in the library the
 *     whole picture card enters the game (the "כניסה" button stays, the same action), and in landscape the ten cards fit one screen.
 *     No screen is removed.
 *  3  text: the smallest labels (9-11 px) grow to 13-14 px; the character's start button gets an arrow and a city symbol. No copy
 *     is rewritten.
 * Pure DOM helpers; no storage, no save field, no game rule. */
export const KIDS68_FLAG = 'kids68';
/** On only with `?kids68=1` (the last value wins). */
export function kids68On(search = globalThis.location?.search ?? '') {
  try { return new URLSearchParams(search || '').getAll(KIDS68_FLAG).at(-1) === '1'; } catch { return false; }
}

/** The stylesheet and the root marker, before the interface is built (the first-run character window is part of it). */
export function installKids68Style(doc = globalThis.document) {
  const root = doc?.documentElement;
  if (!root || root.dataset.kids68 === '1') return false;
  const link = doc.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./kids68.css?v=island-v2-20261107-43', import.meta.url).href;
  link.dataset.kids68 = '1';
  root.dataset.kids68 = '1';
  doc.head.append(link);
  return true;
}

/** The part of a stage screen that starts a game: football's league (with "משחק 1"), or the stage map of the other games.
 * Basketball (one start card that already leads) and the racing league card have none. */
export function firstPlayBlock(dialog) {
  if (!dialog) return null;
  return dialog.querySelector(':scope > .soccer-league') || dialog.querySelector(':scope > .stage-map');
}
/** Moves the first-play block right under the title and hint. Returns true when it moved. */
export function leadWithFirstPlay(dialog) {
  const block = firstPlayBlock(dialog);
  if (!block) return false;
  const anchor = dialog.querySelector(':scope > .modal-subtitle') || dialog.querySelector(':scope > h2');
  if (!anchor || anchor.nextElementSibling === block) return false;
  anchor.after(block);
  dialog.dataset.kids68First = 'true';
  return true;
}
/** In the library a tap anywhere on a game's picture card does what its "כניסה" button does. */
export function cardsEnter(dialog) {
  let n = 0;
  for (const card of dialog?.querySelectorAll('.adventure-game-card') || []) {
    const enter = card.querySelector('[data-action="game-enter"]');
    if (!enter || card.dataset.kids68Card) continue;
    card.dataset.kids68Card = 'true';
    card.addEventListener('click', event => { if (!event.target.closest?.('button, a, summary')) enter.click(); });
    n++;
  }
  return n;
}

/** Wraps the game menus (as ui/game-transitions.mjs does): the library and the stage screens. Returns a function that undoes it. */
export function installKids68Games({games, ui}) {
  const menu = games.menu, stages = games.stages;
  const root = () => ui?.modalRoot || globalThis.document?.querySelector('#modal-root');
  games.menu = function (...args) { const out = menu.apply(this, args); cardsEnter(root()?.querySelector('.modal[data-game-library]')); return out; };
  games.stages = function (id, ...args) {
    const out = stages.call(this, id, ...args);
    const dialog = root()?.querySelector(`.modal[data-stage-map="${String(id)}"]`);
    if (dialog) leadWithFirstPlay(dialog);
    return out;
  };
  return () => { games.menu = menu; games.stages = stages; };
}
