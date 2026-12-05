import { readCitySave, simpleCityEnabled, venues } from './city-model.mjs';
import { mountSimpleCity } from './city-view.mjs';
import { venueArt } from './art.mjs';

const root = document.querySelector('#city');
const variant = document.body.dataset.variant;
const enabled = simpleCityEnabled(location.search);
let city;

function openCity() {
  city = mountSimpleCity(root, {
    enabled, variant, readSave: () => readCitySave({ getItem: key => window.localStorage.getItem(key) }),
    begin: request => {
      const venue = venues.find(row => row.id === request.id);
      const demo = document.createElement('section');
      demo.className = 'demo';
      demo.dataset.demoGame = venue.id;
      demo.dataset.stage = String(request.stage);
      if (request.difficulty) demo.dataset.difficulty = request.difficulty;
      const title = document.createElement('h1');
      title.textContent = venue.title;
      const status = document.createElement('p');
      status.textContent = 'הדגמת הפעלה';
      const back = document.createElement('button');
      back.className = 'plain';
      back.type = 'button';
      back.textContent = 'חזרה לעיר';
      back.onclick = () => {
        openCity();
        root.querySelector('[data-city-venue="' + venue.id + '"]').focus();
      };
      demo.append(title, status, venueArt(venue.id), back);
      city.destroy();
      root.append(demo);
      back.focus();
      return true;
    },
  });
}
if (enabled) openCity();
else {
  root.className = 'flag-off';
  const heading = document.createElement('h1');
  heading.textContent = 'העיר שלי';
  const link = document.createElement('a');
  link.className = 'plain';
  link.href = '?simpleCity=1';
  link.textContent = 'פתיחת האב־טיפוס';
  root.append(heading, link);
}
