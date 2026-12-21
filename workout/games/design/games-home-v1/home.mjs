import { catalog, stageFor, nextItem } from './model.mjs?v=island-v2-20261107-43';
import { watchSimpleBoarResult } from '../../ui/simple-city-v2/city-v2.mjs?v=island-v2-20261107-43';

import {el,button,sprite,icon,pill,gameTile} from './cards.mjs?v=island-v2-20261107-43';

export function mountHome({ root, engine, data, games, ui, t, activity, storage, early }) {
  const available = new Set(games.enabledGames().map(game => game.id));
  const list = catalog.filter(game => available.has(game.id));
  const {state} = engine;
  const level = id => {
    if (id === 'boarDefense') {
      try {
        const record = JSON.parse(storage.getItem('boar-island-v1'));
        const wave = Math.max(record?.campaignLevelsV1?.unlocked ?? 1, record?.nextWave ?? 1);
        return Number.isSafeInteger(wave) && wave > 0 ? wave : 1;
      } catch { return 1; }
    }
    return stageFor(state, id, data.config);
  };
  const top = el('header', 'gh-head');
  const tabs = el('nav', 'gh-tabs');
  const grid = early?.grid ?? el('section', 'gh-grid');
  const wallet = pill('coin', state.money);
  const mute = games.soundToggle();
  mute.classList.add('gh-mute');
  const live = el('div', 'gh-live');
  live.setAttribute('role', 'status');
  const tabNodes = new Map();
  let tab = 'games', lockUntil = 0;
  for (const [key, name, symbol] of [['games','משחקים','pad'], ['upgrades','שדרוגים','arrow']]) {
    const node = button('gh-tab', name, () => {
      if (tab === key) return;
      tab = key;
      draw();
      grid.scrollTop = 0;
    });
    node.dataset.tab = key;
    node.append(icon(symbol), el('span', '', name));
    tabs.append(node);
    tabNodes.set(key, node);
  }
  top.append(wallet, tabs, mute);
  root.className = 'gh-home';
  if(early && grid.parentNode===root){
    early.header.replaceWith(top);
    root.append(live);
  }else root.replaceChildren(top, grid, live);

  function start(id) {
    if (engine.isMinigameActive() || !available.has(id)) return;
    ui.cityToggle = grid.querySelector('[data-play="' + id + '"]');
    const stage = id === 'boarDefense' ? 1 : level(id);
    const simpleDifficulty = ['tennis','streetSlam'].includes(id) ? 'easy' : undefined;
    games.launch(id, undefined, stage, undefined, {
      attempts:0, lite:false, howToDone:true, simple:true, simpleDifficulty
    });
  }
  function playCard(game) {
    const stage=level(game.id);
    // Reuse the same node across startup so a tap or focus is never lost
    // between pointerdown and click when the engine finishes loading.
    const card=early?.tiles.get(game.id) ?? gameTile(game,start);
    card.setAttribute('aria-label',game.name+', שלב '+stage+', לשחק');
    const badge=pill('trophy',stage);
    badge.title='שלב '+stage;
    card.querySelector('.gh-trophy')?.remove();
    card.append(badge);
    return card;
  }
  function purchase(game, offer, node) {
    // A rapid second tap must never spend the price of a different item.
    if (!node.isConnected || performance.now() < lockUntil || !offer.ok) return;
    const current = nextItem(state, data, game);
    if (!current?.ok || current.key !== offer.key || current.rank !== offer.rank || current.cost !== offer.cost) {
      draw();
      return;
    }
    const before = state.money;
    const result = activity.upgrade(game.id, offer.key);
    if (!result.ok) return ui.result(result);
    if (!engine.storageStatus.ok) {
      state.money = before;
      state.minigameEquipment[game.id][offer.key] = offer.rank - 1;
      ui.toast('reason.storage');
      return;
    }
    const message = t(offer.title) + ' · שודרג לדרגה ' + offer.rank;
    live.textContent = message;
    games.sound.play('win');
    draw();
    const updated = grid.querySelector('[data-upgrade="' + game.id + '"]');
    updated.classList.add('gh-bought');
    updated.focus({preventScroll:true});
    updated.querySelector('.gh-receipt').textContent = '✓ ' + t(offer.title) + ' ' + offer.rank;
    setTimeout(() => updated.classList.remove('gh-bought'), 1250);
    lockUntil = performance.now() + 1250;
  }
  function upgradeCard(game) {
    const offer = nextItem(state, data, game);
    const stars = offer?.reason === 'equipment.starsReason';
    const name = offer?.key === 'hull' ? 'גוף הספינה' : offer ? t(offer.title) : 'הכול שודרג';
    const price = !offer ? '✓' : stars ? '★ ' + offer.stars : offer.cost;
    const desc = !offer ? '' : stars ? 'נפתח עם ' + offer.stars + ' כוכבים'
      : (offer.ok ? 'לשדרג תמורת ' : 'צריך ') + offer.cost + ' מטבעות';
    const node = button('gh-item', [game.name, name, desc].join(' '), () => purchase(game, offer, node));
    node.dataset.upgrade = game.id;
    node.setAttribute('aria-disabled', String(!offer?.ok));
    node.disabled = !offer?.ok;
    const head = el('div', 'gh-item-head');
    head.append(sprite(game.art), el('strong', '', game.name));
    const cost = el('span', 'gh-cost');
    if (offer && !stars) cost.append(icon('arrow'), icon('coin'));
    cost.append(el('b', '', price));
    node.append(head, sprite(offer?.art ?? 23, true), el('span','gh-name',name), cost, el('span','gh-receipt'));
    return node;
  }
  function updateBalance() {
    const balance = Math.floor(state.money);
    wallet.querySelector('b').textContent = balance.toLocaleString('he-IL');
    wallet.setAttribute('aria-label', balance + ' מטבעות');
  }
  function draw() {
    const upgrades = tab === 'upgrades';
    for (const [key,node] of tabNodes) node.setAttribute('aria-pressed', String(key === tab));
    grid.dataset.view = tab;
    grid.setAttribute('aria-label', upgrades ? 'שדרוג אחד לכל משחק' : 'בחירת משחק');
    updateBalance();
    const cards=upgrades ? list.filter(game => game.items).map(upgradeCard) : list.map(playCard);
    if(!early || grid.children.length!==cards.length || cards.some((card,i)=>card!==grid.children[i]))
      grid.replaceChildren(...cards);
  }
  function resultScreen(_, id, result) {
    const won = result.outcome === 'win';
    const next = level(id);
    const advanced = won && (id === 'boarDefense' || next > result.stage);
    updateBalance();
    ui.modalCleanup = null;
    const dialog = games.modal(won ? 'minigame.win' : 'minigame.lose','minigame.resultHint');
    dialog.classList.add('gh-result');
    dialog.dataset.result = id;
    const heading = dialog.querySelector('h2');
    heading.textContent = advanced ? 'עולים לשלב ' + next : won ? 'כל הכבוד' : 'סיימת';
    const stats = el('div','gh-stats');
    stats.append(pill('trophy',next));
    if (result.money) stats.append(pill('coin','+' + result.money));
    const actions = el('div','gh-actions');
    const againText = advanced ? 'לשלב הבא' : 'שוב';
    const again = button('gh-again', againText, () => { ui.closeModal(); start(id); });
    again.dataset.action = 'game-again';
    again.append(icon('play'), againText);
    const back = button('gh-back','למשחקים',() => ui.closeModal());
    back.dataset.action = 'game-exit';
    back.append(icon('pad'),'למשחקים');
    actions.append(again, back);
    dialog.replaceChildren(sprite(won ? 10 : list.find(game => game.id === id).art), heading, stats, actions);
    games.sound.play(won ? 'win' : 'lose');
    if (!engine.storageStatus.ok) ui.toast('reason.storage');
  }

  games.simpleCityV2 = {showSimpleCityV2Result: resultScreen, watchSimpleBoarResult};
  games.menu = () => { tab = 'games'; draw(); };
  ui.onHome = () => {
    updateBalance();
    const card = ui.cityToggle;
    if (card?.dataset.play) {
      const stage = level(card.dataset.play);
      const badge = card.querySelector('.gh-trophy');
      badge.querySelector('b').textContent = stage;
      badge.title = 'שלב ' + stage;
      card.setAttribute('aria-label', card.querySelector('.gh-label').textContent + ', שלב ' + stage + ', לשחק');
      card.focus({preventScroll:true});
    }
    // A pause screen can change the same audio preference.
    const sound = games.soundToggle();
    sound.classList.add('gh-mute');
    top.querySelector('.gh-mute').replaceWith(sound);
  };
  draw();
  if (early) early.connect(start,available);
}
