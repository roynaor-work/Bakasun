(() => {
  'use strict';

  const {items, vision, sizes, columns} = window.wardrobeData;
  const $ = id => document.getElementById(id);
  const ns = 'http://www.w3.org/2000/svg';
  const labels = {
    all:'הכול', head:'שיער וכובעים', shoes:'נעליים', accessory:'צמידים וסרטי ראש', ball:'כדורים',
    hair:'תסרוקת', hat:'כובע', wrist:'צמיד', headband:'סרט ראש', soccer:'כדורגל', basketball:'כדורסל',
  };
  const atlases = new Map();
  const itemIndex = new Map(items.map((item, i) => [item.id, i + 1]));
  let body = 'kid';
  let category = 'all';
  let selected = items[8];
  let compare = false;
  let catalogSize = 65;
  const closeupSize = sizes.at(-1);

  function make(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content) node.textContent = content;
    return node;
  }

  function showError() {
    $('load-error').hidden = false;
  }

  function preload(model, size) {
    const key = model + '-' + size;
    if (!atlases.has(key)) {
      const pic = new Image();
      const ready = new Promise((resolve, reject) => {
        pic.onload = () => resolve(pic);
        pic.onerror = () => reject(new Error(key));
      });
      pic.src = 'sprites/' + key + '.png';
      atlases.set(key, ready);
    }
    return atlases.get(key);
  }

  async function draw(canvas, item, size, exposeLabel) {
    const model = body;
    const request = (Number(canvas.dataset.request) || 0) + 1;
    canvas.dataset.request = request;
    const index = item ? itemIndex.get(item.id) : 0;
    try {
      const img = await preload(model, size);
      if (Number(canvas.dataset.request) !== request) return;
      const tile = img.naturalWidth / columns;
      canvas.width = canvas.height = tile;
      canvas.getContext('2d').drawImage(img,
        (index % columns) * tile, Math.floor(index / columns) * tile, tile, tile,
        0, 0, tile, tile,
      );
      canvas.dataset.ready = model + '-' + size + '-' + index;
      if (exposeLabel) canvas.setAttribute('aria-label', (item?.nameHe ?? 'דמות הבסיס') + ' על ' + $('body').selectedOptions[0].textContent);
    } catch {
      showError();
    }
  }

  const sizeCanvases = sizes.slice(0, -1).map(size => {
    const figure = make('figure', 'surface');
    const canvas = make('canvas', 'visual');
    canvas.width = canvas.height = size + 20;
    canvas.setAttribute('role', 'img');
    figure.append(canvas, make('figcaption', '', size + ' פיקסלים'));
    $('sizes').append(figure);
    return [canvas, size];
  });

  function updateFitting() {
    $('item-type').textContent = labels[selected.kind ?? selected.sport ?? selected.slot];
    $('item-name').textContent = selected.nameHe;
    $('item-cue').textContent = selected.shapeCueHe;
    $('item-price').textContent = selected.priceCoins + ' מטבעות האי';
    $('item-art').src = selected.svg;
    $('closeup').width = $('closeup').height = closeupSize + 54;
    $('compare').setAttribute('aria-pressed', String(compare));
    const item = compare ? null : selected;
    draw($('closeup'), item, closeupSize, true);
    for (const [canvas, size] of sizeCanvases) draw(canvas, item, size, true);
    for (const card of $('catalog').children) card.setAttribute('aria-pressed', String(card.dataset.item === selected.id));
  }

  function setSelection(item, keyboard) {
    selected = item;
    compare = false;
    updateFitting();
    $('fitting').scrollIntoView({block:'start'});
    if (keyboard) $('item-name').focus({preventScroll:true});
  }

  function updateCatalog() {
    const shown = category === 'all' ? items : items.filter(item => item.slot === category);
    const cards = shown.map(item => {
      const button = make('button', 'card');
      button.type = 'button';
      button.dataset.item = item.id;
      button.setAttribute('aria-pressed', String(item.id === selected.id));
      const stage = make('span', 'card-stage surface');
      const canvas = make('canvas', 'visual');
      canvas.width = canvas.height = catalogSize + 20;
      canvas.setAttribute('aria-hidden', 'true');
      stage.append(canvas);
      const label = make('span', 'card-label');
      label.append(make('span', 'card-name', item.nameHe), make('span', 'card-price', item.priceCoins + ' מטבעות'));
      button.append(stage, label);
      button.addEventListener('click', event => setSelection(item, event.detail === 0));
      draw(canvas, item, catalogSize, false);
      return button;
    });
    $('catalog').replaceChildren(...cards);
  }

  for (const key of ['all','head','shoes','accessory','ball']) {
    const number = key === 'all' ? items.length : items.filter(item => item.slot === key).length;
    const button = make('button', 'category', labels[key]);
    button.type = 'button';
    button.dataset.category = key;
    button.setAttribute('aria-pressed', String(key === category));
    button.append(make('span', '', String(number)));
    button.addEventListener('click', () => {
      category = key;
      for (const sibling of $('categories').children) sibling.setAttribute('aria-pressed', String(sibling === button));
      updateCatalog();
    });
    $('categories').append(button);
  }

  for (const [id, mode] of Object.entries(vision)) {
    const option = make('option', '', mode.nameHe);
    option.value = id;
    $('vision').append(option);
    if (id === 'normal') continue;
    const filter = document.createElementNS(ns, 'filter');
    filter.id = 'vision-' + id;
    filter.setAttribute('color-interpolation-filters', 'linearRGB');
    const operation = document.createElementNS(ns, 'feColorMatrix');
    const m = mode.matrix;
    operation.setAttribute('values', [...m.slice(0,3),0,0,...m.slice(3,6),0,0,...m.slice(6,9),0,0,0,0,0,1,0].join(' '));
    filter.append(operation);
    $('vision-filters').firstElementChild.append(filter);
  }

  $('body').addEventListener('change', e => {
    body = e.target.value;
    updateFitting();
    updateCatalog();
  });
  $('vision').addEventListener('change', e => { document.body.dataset.vision = e.target.value; });
  $('background').addEventListener('change', e => { document.body.dataset.background = e.target.value; });
  $('catalog-size').addEventListener('change', e => {
    catalogSize = Number(e.target.value);
    updateCatalog();
  });
  $('compare').addEventListener('click', () => {
    compare = !compare;
    updateFitting();
  });
  updateCatalog();
  updateFitting();
})();
