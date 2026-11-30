'use strict';

const catalog = [
  {
    id: 'aliens', name: 'חלליות', scene: 'חללית שחקן מתחת לשתי שורות של צלחות מעופפות',
    looks: [
      ['ice-orbit', 'מסלול קרח', 'כוכב לכת כחול וטבעת קרח בשוליים. ההבזק התכלכל והקליעים הלבנים מובחנים מנתיב האויבים.'],
      ['copper-eclipse', 'ליקוי נחושת', 'סלעים מדורגים משמאל וירח חרוץ מימין. קליעים בגוון שמנת והבזק נחושתי במרכז השדה.'],
      ['polar-aurora', 'זוהר קוטבי', 'רצועות אור ירוקות בעומק השדה. הצורה העגולה מסמנת איסוף, והקליעים נשארים צרים ובהירים.'],
    ],
  },
  {
    id: 'naval-battle', name: 'ספינות', scene: 'ספינת שחקן בקדמת מיצר ושלוש ספינות אויב בקו המים',
    looks: [
      ['reef-channel', 'תעלת שונית', 'מים רדודים בצדדים ונתיב כהה בין האיים. קצף בהיר מסמן את שובל הספינה.'],
      ['moon-watch', 'משמר ירח', 'שכבות ערפל מעל איים כהים. אלומת מגדלור בשוליים ושובל טורקיז קר בקדמת המים.'],
      ['amber-strait', 'מיצר ענבר', 'שקיעה בגוני אפרסק וסגול, מול חוף מרוחק. השתקפות השמש נשארת לצד שורת המטרות.'],
    ],
  },
  {
    id: 'boar-island', name: 'הגנת החווה', scene: 'חזירים רובוטיים עולים מן המים לעבר עמדת ההגנה שעל החוף',
    looks: [
      ['harvest-shore', 'חוף הקציר', 'בית חווה באופק ושורות גידול משני צדי העמדה. אבק זהוב וסימון בהיר ליד האויבים.'],
      ['reed-mist', 'ערפל קנים', 'גדות מרובדות, קנים בקדמת החוף ומים בגוני מרווה. קצף נקודתי שומר על קו המטרות פנוי.'],
      ['lantern-bank', 'סוללת פנסים', 'פנסים לאורך הסוללה מול מים סגולים ושעת דמדומים. סימני פגיעה קטנים וחמים במרכז.'],
    ],
  },
];

const element = id => document.getElementById(id);
const nav = element('games');
const options = element('directions');
const scene = element('scene');
const compare = element('compare');
let current;

function asset(game, look, kind) {
  return `assets/${game.id}/${look[0]}/${kind}.svg`;
}

function link(text, hash, active) {
  const anchor = document.createElement('a');
  anchor.href = `#${hash}`;
  anchor.textContent = text;
  if (active) anchor.setAttribute('aria-current', 'true');
  return anchor;
}

function image(src, className = '') {
  const layer = document.createElement('img');
  layer.className = className;
  layer.alt = '';
  layer.src = src;
  layer.draggable = false;
  return layer;
}

function setOriginal(original) {
  scene.dataset.original = String(original);
  compare.setAttribute('aria-pressed', String(original));
  compare.textContent = original ? 'חזרה לכיוון' : 'צילום המקור';
  scene.setAttribute('aria-label', `${current.game.scene}, ${original ? 'צילום מקורי' : current.look[1]}`);
}

function render() {
  const [gameId, lookId] = location.hash.slice(1).split('/');
  const game = catalog.find(item => item.id === gameId) || catalog[0];
  const look = game.looks.find(item => item[0] === lookId) || game.looks[0];
  current = {game, look};
  nav.replaceChildren(...catalog.map(item => link(item.name, item.id, item === game)));
  options.replaceChildren(...game.looks.map(item => {
    const anchor = link(item[1], `${game.id}/${item[0]}`, item === look);
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.backgroundImage = `url("${asset(game, item, 'background')}")`;
    swatch.setAttribute('aria-hidden', 'true');
    anchor.prepend(swatch);
    return anchor;
  }));

  element('game-name').textContent = game.name;
  element('direction-title').textContent = look[1];
  element('direction-note').textContent = look[2];
  const photo = `verification/${game.id}/baseline.png`;
  const texture = document.createElement('div');
  texture.className = 'texture';
  texture.style.backgroundImage = `url("${asset(game, look, 'texture')}")`;
  scene.dataset.game = game.id;
  scene.replaceChildren(
    image(asset(game, look, 'background')), texture, image(asset(game, look, 'effects')),
    image(`verification/${game.id}/foreground.png`), image(photo, 'source'),
  );
  for (const kind of ['background', 'texture', 'effects']) element(kind).href = asset(game, look, kind);
  const baseline = element('baseline');
  baseline.href = photo;
  baseline.download = `${game.id}-844x390.png`;
  setOriginal(false);
}

function selectFromNavigation(event) {
  const anchor = event.target.closest('a');
  if (!anchor || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const href = anchor.getAttribute('href');
  if (href === location.hash && scene.dataset.original === 'true') setOriginal(false);
}

compare.addEventListener('click', () => setOriginal(scene.dataset.original !== 'true'));
for (const node of [nav, options]) node.addEventListener('click', selectFromNavigation);
window.addEventListener('hashchange', () => {
  const focus = document.activeElement.closest('nav a');
  const destination = focus?.getAttribute('href');
  const owner = focus?.parentElement;
  render();
  if (destination && owner) [...owner.querySelectorAll('a')].find(a => a.getAttribute('href') === destination)?.focus();
});
render();
