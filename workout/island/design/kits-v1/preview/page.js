/* CC0-1.0. Offline catalog of lossless sprite renders. */
(() => {
  'use strict';
  if (!window.KIT_DATA) {
    document.querySelector('#error').hidden = false;
    return;
  }
  const data = window.KIT_DATA;
  const modes = {
    original: 'רגיל',
    protanopia: 'פרוטנופיה',
    deuteranopia: 'דאוטרנופיה',
    tritanopia: 'טריטנופיה',
    gray: 'גוון אפור',
  };
  const size = document.querySelector('#size');
  const angle = document.querySelector('#angle');
  const gray = document.querySelector('#gray');

  function element(tag, parent, text, className) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  }

  function board(parent, sport, pairId, modeIndex, label, showCaption) {
    const figure = element('figure', parent);
    const court = element('div', figure, null, 'court');
    court.setAttribute('role', 'img');
    court.setAttribute('aria-label', label);
    court.style.setProperty('--scene-color', data.surfaces[sport][modeIndex]);
    const height = Number(size.value);
    const row = data.rows[height];
    const offset = row.y + (data.angles.indexOf(angle.value) * data.modes.length + modeIndex) * height;
    for (let side = 0; side < 2; side += 1) {
      const sprite = element('span', court, null, 'sprite');
      sprite.setAttribute('aria-hidden', 'true');
      sprite.style.backgroundImage = `url("preview/${sport}.png")`;
      sprite.style.backgroundPosition = `${-(pairId * 2 + side) * row.width}px ${-offset}px`;
    }
    if (showCaption) element('figcaption', figure, label);
  }

  function pair(parent, sport, index, comparison) {
    const info = data.sports[sport];
    const [label, light, dark] = info.pairs[index];
    const card = element('article', parent, null, comparison ? 'pair comparison' : 'pair');
    card.dataset.sport = sport;
    card.dataset.pair = index + 1;
    card.style.setProperty('--sprite-w', `${data.rows[size.value].width}px`);
    card.style.setProperty('--sprite-h', `${size.value}px`);
    const header = element('header', card, null, 'pair-head');
    element('h3', header, comparison ? info.label : label);
    if (!comparison) element('p', header, `${data.patterns[light[2]]} מול ${data.patterns[dark[2]]}`);
    const grid = element('div', card, null, 'modes');
    data.modes.slice(0, gray.checked ? 5 : 4).forEach((mode, modeIndex) => {
      const cell = element('div', grid, null, 'mode');
      cell.dataset.mode = mode;
      element('h4', cell, modes[mode]);
      if (comparison) {
        const versions = element('div', cell, null, 'versions');
        board(versions, sport, 0, modeIndex, 'לפני', true);
        board(versions, sport, index + 1, modeIndex, 'אחרי', true);
      } else {
        board(cell, sport, index + 1, modeIndex, `${label}, מספרים ${light[3]} ו־${dark[3]}`, false);
      }
    });
  }

  function render() {
    const catalog = document.querySelector('#catalog');
    const comparisons = document.querySelector('#comparisons');
    catalog.replaceChildren();
    comparisons.replaceChildren();
    document.body.classList.toggle('gray', gray.checked);
    Object.entries(data.sports).forEach(([sport, info]) => {
      pair(comparisons, sport, 0, true);
      const section = element('section', catalog);
      section.id = sport;
      const title = element('div', section, null, 'section-title');
      element('h2', title, info.label);
      info.pairs.forEach((_, index) => pair(section, sport, index, false));
    });
  }

  const params = new URLSearchParams(location.search);
  if (data.heights.includes(Number(params.get('size')))) size.value = params.get('size');
  if (data.angles.includes(params.get('angle'))) angle.value = params.get('angle');
  gray.checked = params.get('gray') === '1';
  for (const control of [size, angle, gray]) control.addEventListener('change', render);
  render();

  const images = Object.keys(data.sports).map(sport => {
    const image = new Image();
    image.src = `preview/${sport}.png`;
    return image.decode();
  });
  Promise.all(images).then(() => {
    document.documentElement.dataset.ready = 'true';
  }).catch(() => {
    document.querySelector('#error').hidden = false;
  });
})();
