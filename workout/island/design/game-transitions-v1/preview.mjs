import { createTransitions, DURATIONS, gameGlyph, transitionsEnabled } from './transitions.mjs';

const games = {
  soccer: ['כדורגל', 49, 46],
  streetSlam: ['כדורסל', 65, 34],
  tennis: ['טניס', 31, 34],
  islandRacing: ['מרוצים', 35, 68],
  alpineRush: ['סקי', 48, 22],
  fireRescue: ['כבאות', 69, 62],
  alienDefense: ['חלל', 82, 45],
  navalDuel: ['שיט', 20, 52],
  boarDefense: ['הגנת החווה', 54, 72],
};
const phases = {
  enter: 'עיר למשחק',
  load: 'טעינה',
  count: 'ספירה לאחור',
  reward: 'סיום ופרס',
  back: 'חזרה לעיר',
};
const stage = document.querySelector('#stage');
const phaseLabel = document.querySelector('#phase-label');
const gameLabel = document.querySelector('#game-label');
const enabled = transitionsEnabled(location.search, true);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const transitions = createTransitions(stage, { enabled });
const pins = new Map();
let game = 'soccer';
let run = new AbortController();

function control(container, label, key, value, className, click, icon) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset[key] = value;
  button.className = className;
  if (icon) button.append(icon);
  if (className === 'pin') button.setAttribute('aria-label', label);
  else button.append(label);
  button.addEventListener('click', click);
  document.querySelector(container).append(button);
  return button;
}

function select(id) {
  game = id;
  gameLabel.textContent = games[id][0];
  document.querySelectorAll('[data-game]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.game === game));
  });
}

function begin() {
  run.abort();
  run = new AbortController();
  stage.removeAttribute('data-capture');
  return run.signal;
}

function show(phase, signal, hold = false) {
  stage.dataset.scene = phase === 'load' ? 'loading' : ['count', 'reward'].includes(phase) ? 'field' : 'city';
  phaseLabel.textContent = phases[phase];
  document.querySelectorAll('[data-phase]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.phase === phase));
  });
  return transitions.show(phase, { game, origin: pins.get(game), signal, hold, progress: 0.12, stars: 2, hasReward: true });
}

function play(phase, signal = begin()) {
  return show(phase, signal, phase === 'reward');
}

function pause(ms, signal) {
  return new Promise(resolve => {
    const timer = setTimeout(finish, ms);
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    }
    signal.addEventListener('abort', finish, { once: true });
  });
}

async function load(signal) {
  const visual = play('load', signal);
  // Preview simulates reports from a loader. The runtime never invents progress.
  for (const value of [.33, .61, .83, 1]) {
    await pause(235, signal);
    if (signal.aborted) return;
    visual.setProgress(value);
  }
  await pause(150, signal);
}

async function sequence() {
  const signal = begin();
  await play('enter', signal).finished;
  if (signal.aborted) return;
  await load(signal);
  if (signal.aborted) return;
  await play('count', signal).finished;
  if (signal.aborted) return;
  await pause(520, signal);
  if (signal.aborted) return;
  await play('reward', signal).finished;
  if (signal.aborted) return;
  await pause(650, signal);
  if (signal.aborted) return;
  await play('back', signal).finished;
  if (!signal.aborted) phaseLabel.textContent = 'העיר';
}

for (const [id, [label, x, y]] of Object.entries(games)) {
  const pin = control('#pins', label, 'game', id, 'pin', () => { select(id); void sequence(); }, gameGlyph(document, id, 'pin-icon'));
  pin.style.setProperty('--pin-x', x + '%');
  pin.style.setProperty('--pin-y', y + '%');
  pins.set(id, pin);
  control('#games', label, 'game', id, 'choice', () => {
    begin();
    stage.dataset.scene = 'city';
    phaseLabel.textContent = 'העיר';
    document.querySelectorAll('[data-phase]').forEach(button => button.setAttribute('aria-pressed', 'false'));
    select(id);
  }, gameGlyph(document, id, 'choice-icon'));
}
for (const [phase, label] of Object.entries(phases)) {
  const dot = document.createElement('span');
  dot.className = 'choice-dot';
  dot.setAttribute('aria-hidden', 'true');
  control('#phases', label, 'phase', phase, 'choice', () => {
    const signal = begin();
    if (phase === 'load') void load(signal);
    else void play(phase, signal).finished.then(completed => {
      if (!signal.aborted && (completed || !enabled || reduced.matches)) {
        stage.dataset.scene = phase === 'back' ? 'city' : 'field';
      }
    });
  }, dot).setAttribute('aria-pressed', 'false');
}
document.querySelector('[data-action="sequence"]').addEventListener('click', sequence);
select(game);

// Local automation uses the same DOM and CSS as the interactive preview.
window.transitionPreview = {
  durations: DURATIONS,
  live(phase) { return play(phase); },
  startCapture(phase) {
    const signal = begin();
    stage.setAttribute('data-capture', '');
    const visual = show(phase, signal, true);
    const animations = stage.getAnimations({ subtree: true });
    for (const animation of animations) animation.pause();
    return (ms, progress) => {
      if (ms >= DURATIONS[phase] && phase === 'enter') {
        show('load', signal, true);
        for (const animation of stage.getAnimations({ subtree: true })) {
          animation.pause();
          animation.currentTime = 0;
        }
        return;
      }
      if (ms >= DURATIONS[phase] && (phase === 'count' || phase === 'back')) {
        transitions.clear();
        return;
      }
      for (const animation of animations) animation.currentTime = ms;
      if (phase === 'load') visual.setProgress(progress);
    };
  },
};
