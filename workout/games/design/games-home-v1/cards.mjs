// One index per illustration. The order here is the order on screen in Hebrew.
export const catalog = [
  ['soccer', 'כדורגל', 0, {kick:1, speed:0, guard:2}],
  ['islandRacing', 'מרוצים', 1, {engine:5, grip:6, nitro:7}],
  ['streetSlam', 'כדורסל', 2, {touch:3, shoes:0, spring:4}],
  ['alpineRush', 'סנובורד', 3],
  ['tennis', 'טניס', 4, {hit:8, serve:9, speed:0}],
  ['fireRescue', 'כיבוי אש', 5, {pressure:15, range:16, tank:17, hose:18}],
  ['alienDefense', 'חלליות', 6, {shield:10, rate:14, damage:13, weapon:21}],
  ['navalDuel', 'ספינות', 7, {ammo:12, hull:11, shield:10, rate:21, damage:13}],
  ['catchCriminal', 'מרדף', 8, {net:19, scope:20}],
  ['boarDefense', 'אי החזירים', 9]
].map(([id, name, art, items]) => ({id, name, art, items}));

function el(tag, cls, text) {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}
function button(cls, title, action) {
  const node = el('button', cls);
  node.type = 'button';
  node.setAttribute('aria-label', title);
  node.addEventListener('click', action);
  return node;
}
function sprite(index, gear = false) {
  const cols = gear ? 5 : 3;
  const img = el('span', gear ? 'gh-gear' : 'gh-art');
  img.setAttribute('aria-hidden', 'true');
  img.style.backgroundPosition = (100 * (index % cols) / (cols - 1)) + '% ' +
    (100 * Math.floor(index / cols) / (gear ? 4 : 3)) + '%';
  return img;
}
const symbols = {
  play: 'M6 4 Q6 2 8 3 L21 11 Q23 12 21 13 L8 21 Q6 22 6 20Z',
  trophy: 'M5 3H19V5H23V8Q23 13 17 14Q16 16 14 16V19H18V22H6V19H10V16Q8 16 7 14Q1 13 1 8V5H5ZM5 7H3Q3 10 6 11ZM19 7L18 11Q21 10 21 7Z',
  coin: 'M12 0A12 12 0 1 0 12 24A12 12 0 1 0 12 0M12 4L14.3 9L20 9.7L16 13.6L16.9 19L12 16.4L7.1 19L8 13.6L4 9.7L9.7 9Z',
  arrow: 'M2 10L12 3L22 10V16L12 9L2 16ZM2 18L12 11L22 18V23L12 16L2 23Z',
  pad: 'M7 5H17C21 5 22 10 23 17Q23 22 19 20L16 17H8L5 20Q1 22 1 17C2 10 3 5 7 5M6 8V10H4V12H6V14H8V12H10V10H8V8ZM15 10A1.45 1.45 0 1 0 15 13A1.45 1.45 0 1 0 15 10M19 8A1.45 1.45 0 1 0 19 11A1.45 1.45 0 1 0 19 8'
};
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', symbols[name]);
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  return svg;
}
function pill(kind, value) {
  const p = el('span', 'gh-pill gh-' + kind);
  p.append(icon(kind), el('b', '', value));
  return p;
}

export {el,button,sprite,icon,pill};
export function gameTile({id,name,art},select) {
  const card=button('gh-game',name+', לשחק',()=>select(id));
  card.dataset.play=id;
  card.dataset.action='stage-play';
  const play=el('span','gh-play');
  play.append(icon('play'));
  card.append(sprite(art),el('span','gh-label',name),play);
  return card;
}
