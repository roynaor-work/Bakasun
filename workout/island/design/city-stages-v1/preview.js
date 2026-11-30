'use strict';

const canvas = document.querySelector('.canvas');
const scene = document.querySelector('.scene');
const caption = document.querySelector('#stage-caption');
const title = document.querySelector('#stage-name');
const stars = document.querySelector('#stage-stars');
const replay = document.querySelector('.replay');
const list = document.querySelector('.stage-list');
const errorMessage = document.querySelector('.error');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const layouts = { width: 1440, height: 840 };
const cached = new Map();
let active = 0;
let revision = 0;
let animations = [];

function imageFor(stage, kind, extension = 'webp') {
  const image = new Image();
  image.alt = '';
  image.src = `assets/${stage.id}-${kind}.${extension}`;
  return image;
}

function prepare(index) {
  if (cached.has(index)) return cached.get(index);
  const stage = cityStages[index];
  const sky = imageFor(stage, 'backdrop');
  const island = imageFor(stage, 'island');
  const landmark = imageFor(stage, 'landmark');
  const promise = Promise.all([sky, island, landmark].map(image => image.decode()))
    .then(() => ({ sky, island, landmark }))
    .catch(error => {
      cached.delete(index);
      throw error;
    });
  cached.set(index, promise);
  return promise;
}

function createLot(index) {
  const { x, y, width, height } = cityStages[index].landmark;
  const lot = document.createElement('div');
  lot.className = 'landmark';
  lot.style.left = `${100 * x / layouts.width}%`;
  lot.style.top = `${100 * y / layouts.height}%`;
  lot.style.width = `${100 * width / layouts.width}%`;
  lot.style.height = `${100 * height / layouts.height}%`;
  return lot;
}

function draw(index, images, showBuilding = true) {
  const { sky, island, landmark } = images;
  sky.className = island.className = 'scene-image';
  const lot = createLot(index);
  const glow = document.createElement('div');
  const footprint = document.createElement('div');
  glow.className = 'glow';
  footprint.className = 'footprint';
  landmark.hidden = showBuilding === false;
  lot.append(glow, footprint, landmark);
  scene.replaceChildren(sky, island, lot);
  scene.dataset.stage = cityStages[index].id;
  return { glow, footprint, landmark };
}

const buttons = cityStages.map((stage, index) => {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  button.append(imageFor(stage, 'sign', 'png'), stage.name);
  button.addEventListener('click', () => void select(index));
  item.append(button);
  list.append(item);
  return button;
});

function updateCaption(index) {
  const stage = cityStages[index];
  title.textContent = stage.name;
  caption.textContent = stage.caption;
  stars.textContent = stage.minStars === 0 ? 'שלב פתיחה' : `מ־${stage.minStars} כוכבים`;
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
}

function begin() {
  animations.forEach(animation => animation.cancel());
  animations = [];
  errorMessage.hidden = true;
  canvas.setAttribute('aria-busy', 'true');
  return ++revision;
}

function end() {
  animations = [];
  canvas.setAttribute('aria-busy', 'false');
  replay.disabled = false;
}

async function select(index) {
  active = index;
  const request = begin();
  try {
    const images = await prepare(index);
    if (request !== revision) return;
    draw(index, images);
    updateCaption(index);
    end();
  } catch {
    if (request !== revision) return;
    errorMessage.hidden = false;
    canvas.setAttribute('aria-busy', 'false');
  }
}

function animate(element, keyframes, options) {
  const animation = element.animate(keyframes, options);
  animations.push(animation);
  return animation.finished;
}

async function showTransition() {
  const index = active;
  if (reducedMotion.matches) {
    await select(index);
    return;
  }
  const request = begin();
  try {
    const previousIndex = Math.max(0, index - 1);
    const [before, after] = await Promise.all([prepare(previousIndex), prepare(index)]);
    if (request !== revision) return;
    if (reducedMotion.matches) {
      await select(index);
      return;
    }
    draw(previousIndex, before, index > 0);
    const nextLot = createLot(index);
    const pulse = document.createElement('div');
    pulse.className = 'glow';
    nextLot.append(pulse);
    scene.append(nextLot);
    await animate(pulse, [{ opacity: 0 }, { opacity: .42, offset: .62 }, { opacity: 0 }],
                  { duration: 220, easing: 'ease-out' });
    if (request !== revision) return;
    const { glow, footprint, landmark } = draw(index, after);
    await Promise.all([
      animate(glow, [{ opacity: .18 }, { opacity: 0 }], { duration: 260 }),
      animate(footprint, [{ opacity: .85, transform: 'scale(.80)' },
                          { opacity: .65, offset: .46 }, { opacity: 0, transform: 'scale(1.15)' }],
              { duration: 780, easing: 'ease-out' }),
      animate(landmark, [{ clipPath: 'inset(100% 0 0)' }, { clipPath: 'inset(70% 0 0)', offset: .26 },
                         { clipPath: 'inset(0)' }],
              { duration: 730, easing: 'ease-out' }),
    ]);
    if (request !== revision) return;
    updateCaption(index);
    end();
  } catch {
    if (request !== revision) return;
    errorMessage.hidden = false;
    await select(index);
  }
}

replay.addEventListener('click', () => void showTransition());
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches && animations.length) void select(active);
});
const selected = cityStages.findIndex(stage => stage.id === new URLSearchParams(location.search).get('stage'));
void select(Math.max(0, selected));
