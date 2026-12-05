const SVG = 'http://www.w3.org/2000/svg';

function make(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  if (text) element.textContent = text;
  return element;
}

function star(earned) {
  const icon = document.createElementNS(SVG, 'svg');
  icon.setAttribute('viewBox', '0 0 32 32');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('class', earned ? 'scv2-star is-earned' : 'scv2-star');
  const shape = document.createElementNS(SVG, 'path');
  shape.setAttribute('d', 'M16 2.2 20.1 11 29.7 12.3 22.8 19.2 24.4 28.9 16 24.3 7.6 28.9 9.2 19.2 2.3 12.3 11.9 11Z');
  icon.append(shape);
  return icon;
}

/** Renders the outcome already accepted by the engine into the existing result modal. */
export function renderSimpleCityResult(dialog, { result, mute, again, map, againAvailable = true }) {
  const stars = Number.isInteger(result.stars) ? Math.max(0, Math.min(3, result.stars)) : 0;
  dialog.classList.add('scv2-result');
  const header = make('header', 'scv2-header');
  const heading = dialog.querySelector('h2') ?? make('h2', '');
  heading.id ||= 'scv2-heading';
  heading.classList.add('scv2-heading');
  heading.textContent = result.outcome === 'win' ? 'הצלחת' : 'סיימת';
  heading.tabIndex = -1;
  header.append(heading);
  if (mute) {
    mute.classList.add('scv2-mute');
    header.append(mute);
  }
  dialog.setAttribute('aria-labelledby', heading.id);
  dialog.removeAttribute('aria-describedby');

  const rating = make('div', 'scv2-stars');
  rating.setAttribute('role', 'img');
  const league = result.league;
  const leagueCoins = league ? league.coins + (league.seasonPrize || 0) : 0;
  rating.setAttribute('aria-label', league ? 'הליגה מעניקה מטבעות במקום כוכבים' : `${stars} מתוך 3 כוכבים`);
  for (let index = 0; index < 3; index += 1) rating.append(star(index < stars));

  const actions = make('div', 'scv2-actions');
  const againButton = make('button', 'scv2-action scv2-again', 'שוב');
  const mapButton = make('button', 'scv2-action', 'למפה');
  againButton.type = mapButton.type = 'button';
  againButton.dataset.action = 'game-again';
  mapButton.dataset.action = 'game-exit';
  againButton.disabled = !againAvailable;

  function leave(action) {
    if (actions.inert) return;
    actions.inert = true;
    try {
      action();
    } finally {
      queueMicrotask(() => { actions.inert = false; });
    }
  }

  againButton.addEventListener('click', () => leave(again));
  mapButton.addEventListener('click', () => leave(map));
  actions.append(againButton, mapButton);
  const content = [header, rating];
  if (leagueCoins > 0) content.push(make('p', 'scv2-note', `${leagueCoins} מטבעות ליגה`));
  if (!againAvailable) content.push(make('p', 'scv2-note', 'העונה הסתיימה'));
  dialog.replaceChildren(...content, actions);
  queueMicrotask(() => heading.focus({ preventScroll: true }));
}
