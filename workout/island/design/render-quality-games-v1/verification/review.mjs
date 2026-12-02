import {createQualityMenu} from '../quality-menu.mjs';

const names = {
  tennis: 'טניס',
  islandRacing: 'מירוצים',
  alpineRush: 'סקי',
  navalDuel: 'ספינות',
  fireRescue: 'כיבוי אש',
  catchCriminal: 'תפוס את הפושע',
  boarDefense: 'אי החזירים',
  alienDefense: 'הגנת חייזרים',
};

document.querySelector('#menu').append(createQualityMenu(document, {level: 'mid', onChange: () => true}).element);
const pairs = document.querySelector('#pairs');
const response = await fetch('./manifest.json');
if (!response.ok) throw Error(response.status);
const manifest = await response.json();
for (const item of manifest.games) {
  if (!item.pairs) continue;
  const label = names[item.id];
  const detail = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = label;
  detail.append(summary);
  detail.addEventListener('toggle', () => {
    if (!detail.open || detail.querySelector('img')) return;
    const picture = document.createElement('img');
    picture.src = item.pairs;
    picture.alt = label;
    detail.append(picture);
  });
  pairs.append(detail);
}
