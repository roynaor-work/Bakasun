import { cityAvailability, planLaunch, venues } from './city-model.mjs?v=island-v2-20261107-41';
import { mapArt, venueArt } from './art.mjs?v=island-v2-20261107-41';

function node(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  element.append(...children);
  return element;
}

function button(label, className, onClick, attrs = {}) {
  const element = node('button', { type: 'button', class: className, ...attrs }, label);
  if (onClick) element.addEventListener('click', onClick);
  return element;
}

function hold(button, callback, signal) {
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    timer = 0;
    delete button.dataset.holding;
  };
  const start = () => {
    if (timer) return;
    button.dataset.holding = '';
    timer = setTimeout(() => {
      stop();
      callback();
    }, 1400);
  };
  const on = (target, type, listener) => target.addEventListener(type, listener, { signal });
  on(button, 'pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    start();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) on(button, event, stop);
  on(button, 'contextmenu', event => event.preventDefault());
  on(button, 'keydown', event => {
    if (!['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    if (!event.repeat) start();
  });
  on(button, 'keyup', stop);
  on(window, 'blur', stop);
  signal.addEventListener('abort', stop, { once: true });
}

export function mountSimpleCity(root, {
  enabled, variant = 'map', begin = () => false, readSave = () => null,
  eligible = () => true, openAdult, bindAdult,
} = {}) {
  if (!enabled) return null;
  const life = new AbortController();
  const header = node('header', { class: 'city-bar' },
    node('div', { class: 'brand' },
      node('span', { class: 'brand-icon', 'aria-hidden': 'true' }, '⌂'),
      node('h1', {}, variant === 'cards' ? 'משחקי העיר' : 'העיר שלי')));
  const adult = button('עזרת מבוגר', 'adult-link', null, {
    'aria-label': 'עזרת מבוגר, לחיצה ממושכת',
    'data-city-adult': '',
  });
  header.append(adult);
  const shell = node('section', { class: 'city-shell' }, header);
  const sheet = node('dialog', { class: 'city-sheet', 'aria-labelledby': 'city-sheet-title' });
  root.replaceChildren(shell, sheet);
  let launchPending = false;
  sheet.addEventListener('cancel', event => {
    if (launchPending) event.preventDefault();
  });

  const head = title => node('div', { class: 'sheet-head' },
    node('h2', { id: 'city-sheet-title' }, title),
    button('×', 'plain sheet-close', () => sheet.close(), { 'aria-label': 'חזרה לעיר' }));
  const show = (kind, content, focus) => {
    sheet.dataset.screen = kind;
    sheet.replaceChildren(...content);
    if (!sheet.open) sheet.showModal();
    focus?.focus();
  };

  function openGame(venue) {
    const heading = head(venue.title);
    const feedback = node('p', { class: 'launch-feedback', role: 'status', hidden: '' });
    const play = button('', 'city-play', async () => {
      if (launchPending) return;
      launchPending = true;
      heading.lastChild.disabled = true;
      play.disabled = true;
      feedback.hidden = true;
      let started = false, reason = null;
      try {
        const response = await begin(planLaunch(venue.id, readSave()));
        started = response === true || response?.ok === true;
        reason = response?.reason ?? null;
      } catch {
        // Render the retry state for either a rejected attempt or a startup error.
      }
      launchPending = false;
      heading.lastChild.disabled = false;
      if (started) {
        sheet.close();
        return;
      }
      play.disabled = false;
      // v25.14: simple-city-v2 refuses a league race after the last one of the season (ui/simple-city.mjs begin)
      feedback.textContent = reason === 'simpleCityV2.seasonEnded' ? 'העונה הסתיימה' : 'אפשר לנסות שוב';
      feedback.hidden = false;
      play.focus();
    }, { 'data-city-play': venue.id });
    play.append(node('span', { 'aria-hidden': 'true' }, '▶'), 'שחק');
    show('play', [heading, venueArt(venue.id), play, feedback], play);
  }

  const isMap = variant === 'map';
  const panel = node('section', { class: isMap ? 'city-map' : 'cards-panel', 'aria-label': 'משחקים' });
  const games = node('div', { class: isMap ? 'lots' : 'ribbon' });
  for (const venue of venues) {
    const action = button('', isMap ? 'lot' : 'game-tile', () => openGame(venue),
      { 'aria-label': venue.title, 'data-city-venue': venue.id });
    action.append(venueArt(venue.id));
    if (!isMap) action.append(node('span', {}, venue.title));
    action.disabled = !cityAvailability(venue.id, { enabled, eligible }).ok;
    games.append(action);
  }
  panel.append(games);
  if (!isMap) {
    const scroll = direction => games.scrollBy({ left: direction * games.clientWidth * .74,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    panel.append(node('nav', { class: 'ribbon-nav', 'aria-label': 'דפדוף במשחקים' },
      button('‹', 'plain', () => scroll(-1), { 'aria-label': 'המשחקים הבאים' }),
      button('›', 'plain', () => scroll(1), { 'aria-label': 'המשחקים הקודמים' })));
  }
  shell.append(panel);
  const stopDrawing = isMap ? mapArt(panel) : () => {};

  function adultArea() {
    if (openAdult) {
      sheet.close();
      openAdult();
      return;
    }
    const options = node('div', { class: 'adult-options' },
      node('p', {}, 'בנייה וניהול העיר'), node('p', {}, 'שדרוגים, ציוד ומועדונים'),
      node('p', {}, 'שלבים והדרכה'), node('p', {}, 'הגדרות, תמונות, צבעים ושמות'));
    show('adult', [head('עזרת מבוגר'), options]);
  }

  function challenge() {
    const digits = crypto.getRandomValues(new Uint8Array(2));
    const a = 6 + digits[0] % 4, b = 3 + digits[1] % 4;
    const answer = node('input', { id: 'city-adult-answer', inputmode: 'numeric', autocomplete: 'off', maxlength: '2' });
    const feedback = node('p', { class: 'launch-feedback', role: 'status', hidden: '' });
    const submit = node('button', { type: 'submit', class: 'plain' }, 'המשך');
    const form = node('form', { class: 'adult-form' },
      node('label', { for: answer.id, dir: 'ltr' }, a + ' + ' + b + ' ='), answer, submit, feedback);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (answer.value.trim() === String(a + b)) adultArea();
      else {
        answer.value = '';
        feedback.textContent = 'נסו שוב';
        feedback.hidden = false;
        answer.focus();
      }
    });
    show('challenge', [head('עזרת מבוגר'), form], answer);
  }
  if (bindAdult) bindAdult(adult, adultArea, life.signal);
  else hold(adult, challenge, life.signal);

  return {
    destroy() {
      life.abort();
      stopDrawing();
      sheet.close();
      root.replaceChildren();
    },
  };
}
