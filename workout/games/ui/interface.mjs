import { levelFactor, levelValue } from '../engine/metrics.mjs?v=island-v2-20261107-43';
import { placementAvailability, upgradeAvailability } from '../engine/rules.mjs?v=island-v2-20261107-43';
import {nearestPlacement} from '../engine/placement-help.mjs?v=island-v2-20261107-43';
import {CityDepthInterface} from './city-depth.mjs?v=island-v2-20261107-43';
import {CityManagementInterface} from './city-management.mjs?v=island-v2-20261107-43';
import {nearestCityZone} from '../engine/city-management.mjs?v=island-v2-20261107-43';
import {citySites,citySitesSignature} from '../engine/city-sites.mjs?v=island-v2-20261107-43';
import {ReadyPlotsInterface} from './ready-plots.mjs?v=island-v2-20261107-43';
import {airportSpaceReason} from '../engine/ready-plots.mjs?v=island-v2-20261107-43';
import { kidUx, kidUxStyle, kidSpeak, localHebrewVoices } from '../kid-ux.mjs?v=island-v2-20261107-43';
import {uiIconsEnabled,uiIconOr} from './ui-icons.mjs?v=island-v2-20261107-43';
import {kidsPrivacyOn,START_LEVELS,LEARNING_AGE,readStartLevel,saveStartLevel,fullReset} from '../kids-privacy.mjs?v=island-v2-20261107-43';

kidUxStyle('012', `
  .kid-city-hall-instruction{display:flex;align-items:stretch;gap:8px;margin-block:8px;color:#183c33}
  .kid-city-hall-instruction .kid-city-hall-demo{position:relative;min-height:86px;min-width:44px;flex:1;display:grid;place-items:center;gap:3px;padding:9px;background:#e8f4da;color:#183c33;font-size:14px;line-height:1.3}
  .kid-city-hall-picture{isolation:isolate;position:relative;display:grid;place-items:center;width:58px;height:50px;border-radius:12px;background:#f5dd96;font-size:31px}
  .kid-city-hall-finger{position:absolute;inset-inline-end:0;bottom:-5px;font-size:24px;animation:kid-city-hall-tap 1.65s ease-in-out infinite}
  .kid-city-hall-instruction button[data-action=tutorial-city-hall-hear]{min-width:48px;min-height:48px;align-self:center;font-size:21px}
  .kid-city-hall-confirmed{padding:5px 8px;border-radius:8px;background:#e4f1df;color:#183c33;font-size:14px;font-weight:700}
  .island-ui.clean-hud .hud-tasks-toggle:has(.kid-city-hall-tasks-icon){font-size:14px}
  @keyframes kid-city-hall-tap{0%,100%{transform:translate(-6px,5px)}40%,60%{transform:translate(6px,-6px)}}
  @media(prefers-reduced-motion:reduce){.kid-city-hall-finger{animation:none}}
`);


kidUxStyle('009', `
  .island-ui.clean-hud :is(.hud-summary,.camera-primary,.hud-more-controls,.city-map-controls,.city-zoom,.city-quick-access){gap:8px}
  .island-ui.clean-hud .hud-more-controls{top:53px}
  .island-ui.clean-hud .hud-tasks-toggle,.island-ui.clean-hud .city-quick-button strong,.island-ui.clean-hud .city-map-controls>.city-map-button{font-size:14px}
  .island-ui.clean-hud .city-quick-button strong{white-space:normal}
`);

kidUxStyle('010', `
  .island-ui.clean-hud .city-map-heading{position:sticky;top:0;z-index:1;background:#f7f4e9}
  .island-ui.clean-hud .city-map-close{min-width:48px;min-height:48px}
  .island-ui.clean-hud .city-map-destinations{gap:8px}
  .island-ui.clean-hud .city-map-destinations button,.island-ui.clean-hud [data-action=city-overview]{min-width:48px;min-height:48px;font-size:14px;color:#203b36}
  .island-ui.clean-hud .city-map-hint{font-size:14px;color:#203b36}
`);

kidUxStyle('011', `
  .avatar-modal .avatar-field legend,.avatar-modal .avatar-field .choice,.avatar-modal .modal-subtitle,.avatar-modal .avatar-start{font-size:14px}
  .avatar-modal .avatar-field .choice,.avatar-modal .avatar-start{min-height:48px}
  .avatar-modal .avatar-field legend,.avatar-modal .modal-subtitle{color:#233e37}
  .avatar-modal .kid-avatar-scroll-hint{margin:0;color:#233e37;font-size:14px;font-weight:700}
  @media(orientation:landscape) and (min-width:580px) and (max-height:600px){
    .avatar-modal .avatar-scroll{display:grid;grid-template-columns:minmax(0,1fr) minmax(144px,.46fr);align-items:start;align-content:start;column-gap:14px;padding:14px 16px}
    .avatar-modal .avatar-scroll>h2,.avatar-modal .avatar-scroll>.modal-subtitle{grid-column:1/-1}
    .avatar-modal .avatar-scroll>.modal-subtitle{margin:4px 0 9px}
    .avatar-modal .avatar-preview{grid-column:2;grid-row:3/span 2;height:100px;margin:0}
    .avatar-modal .avatar-field{margin:0 0 6px}
    .avatar-modal .avatar-field:nth-of-type(-n+2){grid-column:1}
    .avatar-modal .avatar-field:nth-of-type(n+3){grid-column:1/-1}
    .avatar-modal .avatar-field legend{margin-bottom:4px}
    .avatar-modal .avatar-footer{display:flex;align-items:center;gap:12px;padding-block:8px}
    .avatar-modal .avatar-start{flex:1;width:auto;background:#285f54;color:#fff}
  }
`);

kidUxStyle('013', `
  .island-ui.clean-hud .city-details{background:#f8f5ea;color:#213b35}
  .island-ui.clean-hud .city-details .brand p,.island-ui.clean-hud .city-details .wallet,.island-ui.clean-hud .city-details .metric-label,.island-ui.clean-hud .city-details .resources{font-size:14px;color:#213b35}
  .kid-city-stats-primary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
  .kid-city-stats-primary .metric{background:#e9f0e2;padding:8px;border-radius:9px}
  .kid-city-stats-primary .metric-label{flex-direction:column;gap:4px}
  .kid-city-stats-more>summary{display:flex;align-items:center;min-height:48px;padding-inline:8px;cursor:pointer;font-size:14px;color:#213b35;font-weight:700}
  .kid-city-stats-more>summary::before{content:'＋';margin-inline-end:7px}
  .kid-city-stats-more[open]>summary::before{content:'−'}
  .kid-city-stats-more .metrics{gap:6px}
`);

import {appendLoadReports} from './load-report.mjs?v=island-v2-20261107-43';
import {LEAK_FIX} from '../minigames/leak-fix.mjs';
import {creditsEnabled,addCreditsEntry} from './credits-entry.mjs?v=island-v2-20261107-43';

const el = (tag, className = '', text = '') => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== '') node.textContent = text;
  return node;
};
const button = (label, action, className = '') => {
  const node = el('button', className, label);
  node.type = 'button';
  node.dataset.action = action;
  return node;
};
const compactStat = (icon, value, label) => {
  const node = el('span', 'status-value');
  node.append(typeof icon === 'string' ? el('span', '', icon) : icon, el('b', '', value));
  node.setAttribute('aria-label', `${label} ${value}`);
  return node;
};
// HUD icons v2 (?uiIcons=0 off): the coin as the package icon on its dark plate; the earlier character when switched off or when the file fails.
const coinFace = () => { const face = el('span', 'coin', uiIconsEnabled() ? '' : '●'); if (uiIconsEnabled()) face.append(uiIconOr('coin', () => '●', 18)); return face; };
const list = value => Array.isArray(value) ? value : Object.values(value ?? {});

export class IslandInterface {
  constructor({ root, engine, view, data, t, offlineResilience = false, saveGuard = null, gamesHome = false }) {
    Object.assign(this, { root, engine, view, data, t, offlineResilience, saveGuard });
    if (gamesHome) {
      this.gamesHome = true;
      this.modalRoot = document.querySelector('#modal-root');
      return; // Only the dialog, focus and feedback services are needed.
    }
    if(data.featureFlags?.readyPlots!==false)engine.enableReadyBuilding?.();
    this.category = 'basic';
    this.selected = null;
    this.currentGhost = null;
    this.infoId = null;
    this.movingId = null;
    this.cityHallIntro=true;
    try{this.placementHints=new Set(JSON.parse(localStorage.getItem(data.config.ui.placementHintsKey)||'[]'));}catch{this.placementHints=new Set();}
    this.dev = new URLSearchParams(location.search).get('dev') === '1';
    this.modalRoot = document.querySelector('#modal-root');
    root.replaceChildren();
    root.className = 'island-ui clean-hud';
    this.readyPlots=new ReadyPlotsInterface(this);
    this.buildShell();
    this.cityInterface = engine.city ? new CityDepthInterface(this) : null;
    this.cityManagement=new CityManagementInterface(this);
    this.cityManagement.addEntry(this.cityDetails);
    this.unsubscribe = engine.subscribe((state,event) => {
      if(event.type==='tutorial'&&state.tutorial.step===0&&!state.tutorial.skipped)this.cityHallIntro=true;
      this.refresh();
      if(event.developed?.length)this.cityManagement.onGrowth(event.developed);
      const completed = event.progressEvents?.filter(result => result.stage === 'complete').map(result => result.id);
      if (completed?.length) this.view.highlightCityBuildings?.(completed);
    });
    this.refresh();
    // simple city (`?simpleCity=1`): the child opens on the map; the avatar wizard stays in the adult area (avatar.created is not changed)
    if (!engine.state.avatar.created && new URLSearchParams(location.search).get('simpleCity') !== '1' && !(offlineResilience && engine.storageStatus.reason === 'reason.invalid')) this.showAvatar();
  }
  label(record, prefix) { return this.t(record?.title ?? record?.nameId ?? record?.labelId ?? `${prefix}.${record?.id}`); }
  getBuilding(id) { return this.engine.registry?.buildings?.get(id) ?? list(this.data.buildings).find(b => b.id === id); }
  steps() { return this.data.tutorial.steps ?? this.data.tutorial; }
  tutorialStep() {
    if (!this.data.featureFlags.tutorial) return null;
    const state = this.engine.state.tutorial;
    if (state.completed || state.skipped) return null;
    return this.steps()[state.step ?? 0];
  }
  toast(id, values) {
    const node = document.querySelector('#toast');
    node.textContent = this.t(id, values);
    node.dataset.airportSpace=String(id==='ready.airportNoSpaceNext'||id==='ready.airportNoSpaceFinal');
    node.classList.add('visible');
    // The HUD is inert behind a modal. Keep modal feedback in its own flow
    // below the subtitle, so errors remain visible and announced there too.
    const modal = this.modalRoot.querySelector('.modal');
    let feedback = modal?.querySelector('.modal-toast');
    if (modal && !feedback) {
      feedback = el('div', 'modal-toast'); feedback.setAttribute('role', 'status'); feedback.setAttribute('aria-live', 'polite');
      const anchor=modal.querySelector('.modal-subtitle')??modal.querySelector('.game-header');
      if(anchor)anchor.after(feedback);else modal.append(feedback);
    }
    if (feedback) { feedback.textContent = node.textContent; feedback.hidden = false; }
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { node.classList.remove('visible'); if (feedback) feedback.hidden = true; }, this.data.config.ui.toastMs);
    this.narrate(id, values);
  }
  narrate(id, values) { window.dispatchEvent(new CustomEvent('island:narrate', { detail: { id, values } })); }
  buildShell() {
    const hud = el('div', 'hud');
    const header = el('header', 'topbar');
    const brand = el('div', 'brand');
    brand.append(el('span', 'brand-mark', '🏝️'));
    const brandText = el('div');
    brandText.append(el('h1', '', this.t('app.title')), el('p', '', this.t('app.subtitle')));
    brand.append(brandText);
    this.wallet = el('div', 'wallet');
    const utilities = el('div', 'utilities');
    const help = button('?', 'help', 'round-button');
    help.title = this.t('app.help'); help.setAttribute('aria-label', this.t('app.help'));
    help.onclick = () => this.toast(this.movingId ? 'help.move' : this.infoId ? 'help.info' : this.selected ? 'help.build' : this.readyPlots?.active ? 'ready.help' : 'help.world');
    const undo = button('↶', 'undo', 'round-button');
    undo.title = this.t('app.undo'); undo.setAttribute('aria-label', this.t('app.undo'));
    undo.onclick = () => this.result(this.engine.undo());
    const parent = button('⚙', 'parent', 'round-button');
    parent.title = this.t('parent.hold'); parent.setAttribute('aria-label', this.t('app.parent'));
    this.setupParentGate(parent);
    parent.hidden = !this.data.featureFlags.parentTransfer;
    utilities.append(help, undo, parent);
    header.append(brand, this.wallet);

    this.city = el('aside', 'city-panel panel');
    const cityTitle = el('div', 'panel-heading');
    cityTitle.append(el('span', '', '✦'), el('strong', '', this.t('app.city')));
    this.metricsNode = el('div', 'metrics');
    this.resourcesNode = el('div', 'resources');
    this.cityToggle = button('', 'toggle-city', 'status-strip');
    this.cityToggle.setAttribute('aria-label', this.t('app.city'));
    this.cityToggle.setAttribute('aria-expanded', 'false');
    this.cityToggle.setAttribute('aria-controls', 'city-details');
    this.cityToggle.onclick = () => this.toggleDetails('city');
    this.cityDetails = el('div', 'city-details'); this.cityDetails.id = 'city-details'; this.cityDetails.hidden = true;
    this.cityDetails.append(header, cityTitle, this.metricsNode);
    if (kidUx('013')) {
      this.metricsNode.className = 'kid-city-stats-primary';
      this.extendedMetrics = el('div', 'metrics');
      const more = el('details', 'kid-city-stats-more');
      more.append(el('summary', '', 'עוד מדדים ומשאבים'), this.extendedMetrics, this.resourcesNode);
      this.cityDetails.append(more);
    } else {
      this.cityDetails.append(this.resourcesNode);
    }
    this.city.append(this.cityToggle, this.cityDetails);

    this.mission = el('aside', 'mission panel');this.mission.hidden=true;
    this.missionToggle = button('', 'toggle-mission', 'mission-strip');
    this.missionToggle.setAttribute('aria-expanded', 'false');
    this.missionToggle.setAttribute('aria-live', 'polite');
    this.missionToggle.setAttribute('aria-controls', 'mission-details');
    this.missionToggle.onclick = () => this.toggleDetails('mission');
    this.missionDetails = el('div', 'mission-details'); this.missionDetails.id = 'mission-details'; this.missionDetails.hidden = true;
    this.tasksContent=el('div','tasks-content');
    this.mission.append(this.missionToggle, this.missionDetails,this.tasksContent);
    this.tasksToggle=button(this.t('hud.tasks'),'toggle-tasks','hud-tasks-toggle');
    this.tasksToggle.setAttribute('aria-expanded','false');this.tasksToggle.setAttribute('aria-controls','mission-details');this.tasksToggle.onclick=()=>this.toggleDetails('mission');
    const summary=el('div','hud-summary');summary.append(this.city,this.tasksToggle);

    const camera = this.cameraControls = el('div', 'camera-controls');
    const home = button('', 'home', 'home-button hud-icon-button');home.append(el('span','hud-control-face','⌂'));home.onclick = () => {this.view.home();this.view.setReadyPlotSelection?.(null);if(this.readyPlots)this.readyPlots.focusedId=null;this.setMoreOpen(false);};
    home.title = this.t('app.home');home.setAttribute('aria-label',this.t('app.home'));
    this.moreToggle=button('','toggle-more','hud-icon-button');this.moreToggle.append(el('span','hud-control-face','⋯'));this.moreToggle.setAttribute('aria-label',this.t('hud.more'));this.moreToggle.setAttribute('aria-expanded','false');this.moreToggle.setAttribute('aria-controls','hud-more-controls');this.moreToggle.onclick=()=>this.setMoreOpen(this.morePanel.hidden);
    const cameraPrimary=el('div','camera-primary');cameraPrimary.append(home,this.moreToggle);
    this.morePanel=el('div','hud-more-controls panel');this.morePanel.id='hud-more-controls';this.morePanel.hidden=true;this.morePanel.setAttribute('role','group');this.morePanel.setAttribute('aria-label',this.t('hud.more'));this.morePanel.append(utilities);
    const edit = button('☺', 'avatar-edit', 'round-button'); edit.setAttribute('aria-label', this.t('avatar.edit'));edit.title=this.t('avatar.edit'); edit.onclick = () => this.showAvatar();
    const cityHall=button('🏛', 'open-city-hall', 'round-button');cityHall.setAttribute('aria-label',this.t('building.cityHall'));cityHall.title=this.t('building.cityHall');
    cityHall.onclick=()=>{this.cancelPlacement();const hall=this.engine.state.buildings.find(b=>b.typeId==='cityHall');if(hall){this.showInfo(hall.id);this.view.focusCell(hall.x,hall.z);}};
    this.morePanel.append(cityHall,edit);camera.append(cameraPrimary,this.morePanel);

    this.placement = el('div', 'placement panel');
    this.placement.hidden = true;
    this.ghostStatus = el('div', 'ghost-status'); this.ghostStatus.id = 'ghost-status';
    this.ghostStatus.setAttribute('role', 'status');
    this.placeButton = button(this.t('app.place'), 'place', 'primary-button');
    this.placeButton.onclick = () => this.commitPlacement();
    const cancel = this.cancelButton = button('×', 'cancel', 'round-button'); cancel.setAttribute('aria-label', this.t('app.cancel')); cancel.onclick = () => {const zoning=Boolean(this.zoneKind);this.cancelPlacement();if(zoning)this.cityManagement.open('zones');};
    this.placeHelp=button('', 'help-placement', 'secondary-button placement-help');
    this.placeHelp.innerHTML='<span aria-hidden="true">☝ ✦</span>';this.placeHelp.append(el('span','',this.t('placement.help')));this.placeHelp.setAttribute('aria-label',this.t('placement.help'));
    this.placeHelp.onclick=()=>{this.refreshSiteSuggestions();const rows=this.siteSuggestions||[],index=rows.findIndex(row=>row.x===this.currentGhost?.x&&row.z===this.currentGhost?.z),cell=rows.length?rows[(index+1)%rows.length]:this.findCell(this.selected,this.movingId);this.updateGhost(cell,false);this.view.focusCell(cell.x,cell.z);this.placeHelp.classList.remove('placement-cue');this.placeButton.classList.add('placement-confirm-cue');};
    this.placement.append(this.ghostStatus,this.placeHelp, this.placeButton, cancel);

    this.info = el('aside', 'info-card panel'); this.info.hidden = true;
    const dock = this.dock = el('section', 'build-dock');
    dock.dataset.open = 'false';
    const dockTop = el('div', 'dock-top');
    this.dockToggle = button(this.t('hud.build'), 'toggle-build', 'dock-handle');
    this.dockToggle.setAttribute('aria-label', this.t('hud.build'));
    this.dockToggle.setAttribute('aria-expanded', 'false');
    this.dockToggle.setAttribute('aria-controls', 'building-catalog');
    this.dockToggle.onclick = () => this.setDockOpen(dock.dataset.open !== 'true');
    this.categories = el('nav', 'categories'); this.categories.setAttribute('aria-label', this.t('app.build'));
    for (const category of list(this.data.categories)) {
      const b = button(`${category.icon} ${this.label(category, 'category')}`, 'category', 'category-button');
      b.dataset.category = category.id;
      b.style.setProperty('--category-color', category.color);
      b.onclick = () => { this.category = category.id; this.drawCatalog(); this.setDockOpen(true); };
      this.categories.append(b);
    }
    this.catalog = el('div', 'catalog');
    this.catalog.id = 'building-catalog'; this.catalog.hidden = true;
    dockTop.append(this.dockToggle, this.categories);
    this.readyPlots?.addEntry(dockTop);
    this.catalogHint = el('div', 'catalog-caption'); this.catalogHint.hidden = true;
    this.catalogHint.append(el('strong', '', this.t('app.choose')), el('span', '', this.t('app.cameraHint')));
    dock.append(dockTop, this.catalogHint, this.catalog, this.placement);
    this.saveBadge = el('div', 'save-badge', `✓ ${this.t('app.saved')}`);
    if(this.offlineResilience)this.saveBadge.setAttribute('role','status');
    hud.append(summary, this.mission, document.querySelector('#toast'), this.saveBadge);
    this.root.append(hud, camera, this.info, dock);
    // A world tap opens a card on pointerup. Chromium can then retarget its
    // compatibility click to a new button under the finger. Only the control
    // where this gesture started may receive that click; keyboard clicks pass.
    document.addEventListener('pointerdown', event => {
      this.pointerOrigin = event.target.closest('button,a,[role="button"]') ?? event.target;
      if (!this.city.contains(event.target) && !this.mission.contains(event.target)&&!this.tasksToggle.contains(event.target)) this.closeDetails();
      if(!this.cameraControls.contains(event.target))this.setMoreOpen(false);
    }, true);
    document.addEventListener('pointercancel', () => { this.pointerOrigin = null; }, true);
    document.addEventListener('click', event => {
      const origin = this.pointerOrigin;
      if (!event.isTrusted || event.detail === 0 || !origin) return;
      this.pointerOrigin = null;
      const target = event.target.closest('button,a,[role="button"]') ?? event.target;
      if (target !== origin) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
    document.addEventListener('keydown', event => { if (event.key === 'Escape'){if(this.zoneKind){this.cancelPlacement();this.cityManagement.open('zones');}else{this.closeDetails();this.setDockOpen(false);this.setMoreOpen(false,true);}} });
    this.hudObserver = new ResizeObserver(() => {
      const height=hud.getBoundingClientRect().height;
      const details=[...hud.querySelectorAll('.city-details,.mission-details,.event-details')].reduce((sum,node)=>sum+node.getBoundingClientRect().height,0);
      this.root.style.setProperty('--hud-height', `${height}px`);
      this.root.style.setProperty('--hud-base-height', `${height-details}px`);
    });
    this.hudObserver.observe(hud);
    this.drawCatalog();
  }
  closeDetails() {
    this.dock.hidden = false;
    for (const name of ['city', 'mission']) {
      this[`${name}Details`].hidden = true;
      this[`${name}Toggle`].setAttribute('aria-expanded', 'false');
    }
    if(this.tasksToggle){this.mission.hidden=true;this.tasksToggle.setAttribute('aria-expanded','false');}
    if(this.root?.dataset)delete this.root.dataset.hudPanel;
  }
  toggleDetails(name) {
    const open = this[`${name}Details`].hidden;
    this.closeDetails(); this.closeInfo();
    this.dock.hidden = open;
    this[`${name}Details`].hidden = !open;
    this[`${name}Toggle`].setAttribute('aria-expanded', String(open));
    if(this.tasksToggle){if(name==='mission'){this.mission.hidden=!open;this.tasksToggle.setAttribute('aria-expanded',String(open));}if(open)this.root.dataset.hudPanel=name;}
    this.setMoreOpen(false);
    if (kidUx('012') && open && name==='mission' && this.missionSignature==='cityHallIntro') {
      const hall = this.engine.state.buildings.find(b=>b.typeId==='cityHall');
      if (hall) {
        this.view.focusCell(hall.x, hall.z);
        this.view.highlightCityBuildings?.([hall.id]);
      }
    }
  }
  setMoreOpen(open,restoreFocus=false){if(!this.morePanel)return;const wasOpen=!this.morePanel.hidden;if(open){this.closeDetails();this.setDockOpen(false);}this.morePanel.hidden=!open;this.moreToggle.setAttribute('aria-expanded',String(open));if(!open&&wasOpen&&restoreFocus)this.moreToggle.focus();}
  setDockOpen(open) {
    this.dock.dataset.open = String(open);
    this.dockToggle.setAttribute('aria-expanded', String(open));
    this.dockToggle.textContent = open ? '×' : this.t('hud.build');
    this.dockToggle.setAttribute('aria-label',this.t(open?'app.close':'hud.build'));
    this.catalog.hidden = !open;
    this.catalogHint.hidden = !open;
    if (open) {this.view.setTour?.(false);this.closeDetails();this.closeInfo();this.setMoreOpen(false);}
  }
  drawCityToggle(money, progression) {
    const amount = Math.floor(money).toLocaleString('he-IL');
    const label = `${this.t('app.city')} · ${amount} ${this.t('app.money')}`;
    this.cityToggle.replaceChildren(compactStat(uiIconsEnabled() ? coinFace() : '●', amount, this.t('app.money')));
    const day = progression ? this.t('progress.currentDay', {day: progression.day}) : '';
    if (progression) this.cityToggle.append(compactStat('☀', String(progression.day), day));
    this.cityToggle.setAttribute('aria-label', day ? `${label} · ${day}` : label);
  }
  syncPlacementLayout() {
    this.dock.dataset.placing = String(Boolean(this.selected));
    if (this.selected) { this.closeDetails(); this.setDockOpen(false); }
  }
  refresh() {
    const s = this.engine.state;
    this.view.setWorld(s);
    this.readyPlots?.refresh();
    this.view.setCityReport?.(this.engine.city?.report(), this.infoId);
    const activeStep = this.guidedObjective();
    if (activeStep && this.activeStepId !== activeStep.id) {
      this.activeStepId = activeStep.id;
      if (activeStep.buildType) this.category = this.getBuilding(activeStep.buildType).category;
      this.drawCatalog();
    }
    this.wallet.replaceChildren();
    const money = el('div', 'money');
    money.append(coinFace(), el('strong', '', Math.floor(s.money).toLocaleString('he-IL')), el('small', '', this.t('app.money')));
    const population = this.engine.population?.() ?? s.buildings.reduce((sum, b) => sum + (this.getBuilding(b.typeId)?.population ?? 0) * b.level, 0);
    const pop = el('div', 'population', `♟ ${Math.round(population)} ${this.t('app.population')}`);
    this.wallet.append(money, pop);
    const progression = this.engine.cityProgress?.();
    if (progression) {
      const status = el('small', 'city-progress-status', this.t('progress.currentDay', {day: progression.day}));
      status.dataset.cityProgress = String(progression.day);
      const satisfaction = this.t('progress.satisfaction', {value: Math.round(progression.satisfaction)});
      status.textContent += ` · ${satisfaction}`;
      this.wallet.append(status);
    }
    this.drawCityToggle(s.money, progression);
    this.metricsNode.replaceChildren();
    this.extendedMetrics?.replaceChildren();
    const values = this.engine.metrics();
    for (const metric of this.engine.registry.metrics.values()) {
      if (!this.data.featureFlags.metrics || (metric.featureFlag && !this.data.featureFlags[metric.featureFlag])) continue;
      const value = Math.round(values[metric.id]?.value ?? values[metric.id] ?? 0);
      const row = el('div', 'metric');
      const label = el('div', 'metric-label');
      label.append(el('span', '', `${metric.icon} ${this.label(metric, 'metric')}`), el('b', '', value));
      const track = el('div', 'metric-track');
      const fill = el('span'); fill.style.width = `${Math.min(100, value)}%`; fill.style.background = metric.color;
      track.append(fill);
      row.append(label, track);
      const destination = this.extendedMetrics && this.metricsNode.childElementCount >= 3 ? this.extendedMetrics : this.metricsNode;
      destination.append(row);
    }
    this.resourcesNode.replaceChildren();
    for (const [key, icon] of [['food', '🌽'], ['materials', '🧱'], ['energy', '⚡']]) {
      const cell = el('span', 'resource', `${icon} ${Math.floor(s.resources[key])}`);
      cell.title = this.t(`app.${key}`); cell.setAttribute('aria-label', `${this.t(`app.${key}`)} ${Math.floor(s.resources[key])}`);
      this.resourcesNode.append(cell);
    }
    const saveFailed = !this.engine.storageStatus.ok;
    const saveReason = this.engine.storageStatus.reason === 'reason.invalid' ? 'error.saveInvalid' : this.engine.storageStatus.reason ?? 'reason.storage';
    let message = this.t(saveFailed ? saveReason : 'app.saved');
    if(this.offlineResilience){
      const guard=this.saveGuard?.status();
      if(saveFailed&&guard?.lastError==='quota')message='אין מקום לשמור עכשיו. כדאי להשאיר את האי פתוח ולבקש עזרה ממבוגר.';
      if(saveFailed&&saveReason==='error.saveInvalid')message=this.t('resilience.damagedHint');
      if(!this.engine.isMinigameActive()){
        if(guard?.readOnly&&!this.saveOwnerNotice)this.showSaveOwnerNotice(guard.readOnly);
        if(saveReason==='error.saveInvalid'&&!this.modalRoot.children.length)this.showDamagedSave();
      }
    }
    if(this.offlineResilience){this.saveBadge.hidden=this.engine.isMinigameActive();if(!this.saveBadge.hidden&&this.saveBadge.textContent!==message)this.saveBadge.textContent=message;}
    else this.saveBadge.textContent = message;
    this.saveBadge.classList.toggle('save-error', saveFailed);
    this.root.dataset.saveStatus = saveFailed ? 'error' : 'saved';
    this.drawMission();
    if(this.selected)this.refreshSiteSuggestions();
    if (this.currentGhost) this.updateGhost(this.currentGhost);
    if (this.infoId && this.infoSignature !== this.currentInfoSignature()) this.drawInfo();
    this.updateCatalogState();
  }
  guidedObjective() {
    return this.tutorialStep() ?? (this.engine.cityMissions?.ready()
      ? this.engine.cityMissions.buildObjective() : this.engine.nextObjective?.());
  }
  drawMission() {
    const step = this.tutorialStep();
    if (!step && this.engine.cityMissions?.ready()) {
      this.engine.cityMissions.render(this);
      return;
    }
    if(step&&this.engine.state.tutorial.step===0&&this.cityHallIntro){
      if(this.missionSignature==='cityHallIntro')return;
      this.missionSignature='cityHallIntro';
      this.missionToggle.replaceChildren(el('span','','🏛️'),el('strong','',this.t('tutorial.cityHall')),el('span','','⌄'));
      this.missionToggle.setAttribute('aria-label',this.t('tutorial.cityHall'));
      this.missionDetails.replaceChildren(el('p','',this.t('tutorial.cityHallHint')));
      const start=button(this.t('tutorial.cityHallContinue'),'tutorial-city-hall','primary-button');
      start.onclick=()=>{this.cityHallIntro=false;this.missionSignature=null;this.drawMission();const hall=this.engine.state.buildings.find(b=>b.typeId==='cityHall');if(hall){this.view.focusCell(hall.x,hall.z);this.showInfo(hall.id);}};
      if (kidUx('012')) {
        const mark = el('span', 'kid-city-hall-tasks-icon', '🏛️ ');
        mark.setAttribute('aria-hidden', 'true');
        this.tasksToggle.replaceChildren(mark, document.createTextNode(this.t('hud.tasks')));
        const instruction = el('div', 'kid-city-hall-instruction');
        const picture = el('span', 'kid-city-hall-picture', '🏛️');
        picture.setAttribute('aria-hidden', 'true');
        picture.append(el('span', 'kid-city-hall-finger', '👆'));
        start.classList.add('kid-city-hall-demo');
        start.replaceChildren(picture, el('span', '', 'נוגעים בעירייה'));
        start.onclick = () => {
          const hall = this.engine.state.buildings.find(b=>b.typeId==='cityHall');
          if (hall) this.showInfo(hall.id);
        };
        const hear = button('🔊', 'tutorial-city-hall-hear', 'secondary-button');
        hear.setAttribute('aria-label', 'שמיעת ההוראה');
        hear.onclick = () => kidSpeak('נִגְּעוּ בָּעִירִיָּה.');
        instruction.append(start, hear);
        this.missionDetails.replaceChildren(instruction);
      } else {
        this.missionDetails.append(start);
      }
      return;
    }
    if (this.tasksToggle.querySelector('.kid-city-hall-tasks-icon')) this.tasksToggle.textContent = this.t('hud.tasks');
    const objective = step ?? this.engine.nextObjective?.();
    const signature = JSON.stringify([objective, this.selected === step?.buildType, this.engine.state.tutorial.step]);
    if (signature === this.missionSignature) return;
    this.missionSignature = signature;
    const objectiveId = objective?.id ?? 'free-play';
    if (this.missionObjectiveId !== undefined && this.missionObjectiveId !== objectiveId) {
      this.mission.classList.remove('mission-complete');
      void this.mission.offsetWidth;
      this.mission.classList.add('mission-complete');
      clearTimeout(this.missionTimer);
      this.missionTimer = setTimeout(() => this.mission.classList.remove('mission-complete'), 900);
    }
    this.missionObjectiveId = objectiveId;
    this.missionToggle.replaceChildren(el('span', '', '🧑‍✈️'), el('strong', '', this.t(objective?.title ?? 'app.freePlay')), el('span', '', '⌄'));
    this.missionToggle.setAttribute('aria-label', `${this.t('app.next')}: ${this.t(objective?.title ?? 'app.freePlay')}`);
    this.missionDetails.replaceChildren();
    const eyebrow = el('div', 'mission-eyebrow', `↙ ${this.t('app.next')}`);
    const row = el('div', 'mission-main');
    row.append(el('div', 'guide-avatar', '🧑‍✈️'));
    const text = el('div');
    text.append(el('small', '', this.t('tutorial.guide')), el('strong', '', this.t(objective?.title ?? 'app.freePlay')));
    row.append(text);
    this.missionDetails.append(eyebrow, row);
    if (step) {
      const count = el('div', 'tutorial-count');
      count.append(el('span', '', this.t('tutorial.step', { current: this.engine.state.tutorial.step + 1, total: this.steps().length })), el('b', 'reward', `● +${step.reward?.money ?? 0}`));
      const dots = el('div', 'tutorial-dots');
      for (let i = 0; i < this.steps().length; i++) dots.append(el('span', i < this.engine.state.tutorial.step ? 'done' : i === this.engine.state.tutorial.step ? 'current' : ''));
      const skip = button(this.t('tutorial.skip'), 'skip-tutorial', 'text-button');
      skip.onclick = event => { event.stopPropagation(); this.engine.skipTutorial(); };
      this.missionDetails.append(count, dots, el('p', 'mission-hint', this.t(this.readyPlots?.active?'ready.tutorialHint':this.selected === step.buildType ? 'tutorial.place' : 'tutorial.select')), skip);
    } else {
      this.missionDetails.append(el('p', 'mission-hint', this.t('app.explore')));
      if (objective?.reward?.money) this.missionDetails.append(el('b', 'reward', `${this.t('app.reward')} ● +${objective.reward.money}`));
    }
    if(this.readyPlots?.active&&objective?.buildType&&objective.buildType!=='road')this.missionDetails.append(Object.assign(button(this.t('ready.objective'),'ready-objective','primary-button'),{onclick:()=>this.selectBuilding(objective.buildType)}));
  }
  drawCatalog() {
    this.catalog.replaceChildren();
    for (const building of [...this.engine.registry.buildings.values()].filter(b => b.category === this.category)) {
      if ((building.category === 'sports' && !this.data.featureFlags.sportFacilities) || (building.featureFlag && !this.data.featureFlags[building.featureFlag])) continue;
      const b = button('', 'select-building', 'building-card');
      b.dataset.building = building.id;
      b.append(el('span', 'building-icon', building.icon), el('strong', '', this.label(building, 'building')), el('span', 'building-cost', building.locked ? `🔒 ${this.t('app.locked')}` : `● ${building.cost}`));
      const goods = this.data.cityProgress?.costText(building.id, this.t);
      if (goods) b.append(el('small', 'building-cost', goods));
      b.append(el('span', 'building-hint'));
      b.onclick = () => this.selectBuilding(building.id);
      this.catalog.append(b);
    }
    this.updateCatalogState();
  }
  updateCatalogState() {
    const step = this.guidedObjective();
    for (const b of this.categories.children) {
      b.setAttribute('aria-current', String(b.dataset.category === this.category));
      const required = step && this.getBuilding(step.buildType)?.category === b.dataset.category;
      b.classList.toggle('required-category', !!required);
    }
    for (const b of this.catalog.children) {
      const record = this.getBuilding(b.dataset.building);
      b.classList.toggle('selected', b.dataset.building === this.selected);
      b.classList.toggle('guided', b.dataset.building === step?.buildType);
      b.classList.toggle('locked', !!record.locked);
      b.setAttribute('aria-pressed', String(b.dataset.building === this.selected));
      const availability = placementAvailability(this.engine.state, this.engine.registry, record.id);
      const noSpace=record.id==='airport'?airportSpaceReason(this.engine.state,this.engine.registry,this.data.featureFlags):null;
      const progressionLocked = !availability.ok && (availability.reason?.startsWith('progress.') || (record.cityProgressAsset && availability.reason === 'reason.money'));
      if(progressionLocked || ['reason.learningOrder','reason.futureDistrict'].includes(availability.reason))b.classList.add('locked');
      const hint = b.querySelector('.building-hint');
      const label = noSpace || (record.locked ? null : !availability.ok ? progressionLocked || availability.reason==='reason.futureDistrict' ? availability.reason : record.limit?.kind === 'capacity' && availability.reason === record.limit.reason ? 'app.noNeed' : 'app.atLimit' : availability.recommended ? 'app.recommended' : null);
      hint.textContent = availability.reason==='reason.learningOrder'?`${this.t('reason.learningOrder')}: ${this.label(this.getBuilding(record.unlockAfter),'building')}`:label?(progressionLocked ? this.data.cityProgress.gateText(availability, this.t) : this.t(label)):'';
      if (!record.locked && !availability.ok && availability.reason!=='reason.learningOrder' && record.limit.kind === 'unique' && record.levels.length>1) hint.textContent += ` · ${this.t('app.upgradeExisting')}`;
      hint.hidden = !label;
      b.dataset.limit = record.limit?.kind ?? 'free';
      b.dataset.availability = noSpace?'no-space':!availability.ok ? 'limited' : availability.recommended ? 'recommended' : 'available';
      b.title = noSpace?this.t(noSpace):!record.locked && !availability.ok ? progressionLocked ? hint.textContent : this.t(availability.reason) : '';
    }
  }
  selectBuilding(id,{manual=false}={}) {
    this.zoneKind=null;
    const building = this.getBuilding(id);
    if (!building) return;
    const noSpace=id==='airport'?airportSpaceReason(this.engine.state,this.engine.registry,this.data.featureFlags):null;
    if(noSpace){this.toast(noSpace);return;}
    const availability=placementAvailability(this.engine.state,this.engine.registry,id);
    if(availability.reason==='reason.futureDistrict'||(!availability.ok&&availability.reason?.startsWith('progress.'))){this.toast(availability.reason);return;}
    if(this.readyPlots?.active&&!manual){this.category=building.category;if(this.readyPlots.chooseType(id))return;}
    if (building.locked) { this.toast('reason.locked'); return; }
    if(availability.reason==='reason.learningOrder'){this.toast('reason.learningOrder');return;}
    this.closeInfo();
    this.movingId = null;
    this.selected = id;
    this.category = building.category;
    this.drawCatalog();
    this.placement.hidden = false;
    this.syncPlacementLayout();
    this.siteSignature=null;this.refreshSiteSuggestions();
    let cell = this.currentGhost;
    if (!cell || !this.engine.validatePlacement(id, cell.x, cell.z).ok) cell = this.findCell(id);
    this.updateGhost(cell);
    this.drawMission();
    this.narrate(building.title ?? building.nameId ?? `building.${id}`);
    this.placeHelp.classList.add('placement-cue');this.placeButton.classList.remove('placement-confirm-cue');
    if(!this.placementHints.has(id)){
      this.placementHints.add(id);try{localStorage.setItem(this.data.config.ui.placementHintsKey,JSON.stringify([...this.placementHints]));}catch{}
      const voice=localHebrewVoices()[0];
      if(voice&&!this.activityInterface?.sound.muted&&globalThis.SpeechSynthesisUtterance){const utterance=new SpeechSynthesisUtterance(this.t('placement.voiceHint'));utterance.lang='he-IL';utterance.voice=voice;speechSynthesis.speak(utterance);}
    }
  }
  openBuildingCatalog(id){
    const building=this.getBuilding(id);if(!building)return;
    if(this.readyPlots?.active){this.selectBuilding(id);return;}
    this.cancelPlacement();this.closeDetails();this.category=building.category;this.drawCatalog();this.setDockOpen(true);
    const card=[...this.catalog.children].find(node=>node.dataset.building===id);
    if(card){card.classList.add('required-building');card.scrollIntoView({block:'nearest',inline:'center'});card.focus();}
  }
  findCell(id, ignoreId) {
    const state=this.engine.state;
    if(this.zoneKind){
      return nearestCityZone(state,this.engine.registry,this.zoneKind,this.currentGhost??undefined)??{x:0,z:0};
    }
    const suggestion=citySites(state,this.engine.registry,id,{limit:1,ignoreId,flags:this.data.featureFlags})[0];
    return suggestion?{x:suggestion.x,z:suggestion.z}:nearestPlacement(state,this.engine.registry,id,{x:state.world.size/2,z:state.world.size/2},ignoreId,this.data.featureFlags)??{x:1,z:1};
  }
  refreshSiteSuggestions(){
    const state=this.engine.state,signature=JSON.stringify([this.selected,this.zoneKind,this.movingId,citySitesSignature(state)]);
    if(this.siteSignature===signature)return;this.siteSignature=signature;
    this.siteSuggestions=this.zoneKind?[]:citySites(state,this.engine.registry,this.selected,{ignoreId:this.movingId,flags:this.data.featureFlags});
    this.view.setCitySites?.(this.siteSuggestions);
  }
  onHover(cell) { if (this.selected) this.updateGhost(cell); }
  onCell(cell) { if (this.selected) this.updateGhost(cell); else if(!this.readyPlots?.selectCell(cell)&&!this.cityManagement?.selectSiteAt(cell))this.closeInfo(); }
  updateGhost(cell,snap=true) {
    if (!this.selected) return;
    this.currentGhost = { x: Math.floor(cell.x), z: Math.floor(cell.z) };
    if(snap&&!this.zoneKind)this.currentGhost=nearestPlacement(this.engine.state,this.engine.registry,this.selected,this.currentGhost,this.movingId,this.data.featureFlags)||this.currentGhost;
    const result = this.zoneKind?this.engine.validateZone(this.zoneKind,this.currentGhost.x,this.currentGhost.z):this.engine.validatePlacement(this.selected, this.currentGhost.x, this.currentGhost.z, this.movingId);
    const building = this.getBuilding(this.selected);
    const moving = this.engine.state.buildings.find(row => row.id === this.movingId);
    this.view.setGhost({ ...building, previewLevel: moving?.level ?? 1 }, this.currentGhost.x, this.currentGhost.z, result.ok);
    this.ghostStatus.dataset.valid = String(result.ok);
    this.ghostStatus.dataset.reason = result.reason ?? 'reason.ok';
    this.ghostStatus.textContent = `${this.movingId ? this.t('app.moveHint', { building: this.label(building, 'building') }) + ' ' : ''}${result.ok ? '✓' : result.reason === 'reason.money' ? '●' : result.reason === 'reason.road' ? '🛣️' : '✕'} ${this.t(result.ok ? this.movingId ? 'app.moveAllowed' : 'reason.ok' : result.reason)}`;
    if(this.zoneKind&&result.ok)this.ghostStatus.textContent=this.t('city.zonePlacement',{kind:this.t(`city.${this.zoneKind}`),cost:building.cost});
    if(this.zoneKind&&this.zoneSessionCount)this.ghostStatus.textContent+=` · ${this.t('city.plannedCount',{count:this.zoneSessionCount})}`;
    const site=this.siteSuggestions?.find(row=>row.x===this.currentGhost.x&&row.z===this.currentGhost.z);
    if(site&&result.ok&&!this.zoneKind)this.ghostStatus.textContent+=` · ${this.t('city.site.choice',{number:site.number})} · ${this.t(site.reason)}`;
    this.placeButton.disabled = !result.ok;
    this.placeButton.textContent = `✓ ${this.t(this.movingId ? 'app.moveHere' : 'app.place')}`;
    if(this.zoneKind)this.placeButton.textContent=`✓ ${this.t('city.plan')}`;
    this.cancelButton.textContent = this.movingId ? this.t('app.cancelMove') : '×';
    this.cancelButton.setAttribute('aria-label', this.t(this.movingId ? 'app.cancelMove' : 'app.cancel'));
    if(this.zoneKind){this.cancelButton.textContent=this.t('city.finishPlanning');this.cancelButton.setAttribute('aria-label',this.t('city.finishPlanning'));}
  }
  commitPlacement() {
    if (!this.currentGhost || !this.selected) return;
    const { x, z } = this.currentGhost;
    const before = this.engine.state.tutorial.step;
    const zoning=Boolean(this.zoneKind);
    if (!zoning && !this.movingId && this.learningInterface?.beforeBuild?.(
      { typeId: this.selected, x, z }, result => this.finishPlacement(result, before, false),
    )) return;
    const result = zoning?this.engine.zone(this.zoneKind,x,z):this.movingId ? this.engine.move(this.movingId, x, z) : this.engine.place(this.selected, x, z);
    this.finishPlacement(result, before, zoning);
  }
  finishPlacement(result, before, zoning) {
    if (result.ok) {
      if(zoning){this.zoneSessionCount++;this.updateGhost(this.findCell(this.selected),false);this.placeButton.focus();return;}
      this.cancelPlacement();
      if (this.engine.state.tutorial.step > before && result.reward?.paid) this.toast('tutorial.reward', { money: this.steps()[before].reward.money });
      if (this.engine.state.tutorial.completed && before < this.steps().length) this.toast('tutorial.complete');
    } else this.result(result);
  }
  cancelPlacement() {
    this.selected = null; this.movingId = null; this.currentGhost = null;this.zoneKind=null;
    this.siteSuggestions=[];this.siteSignature=null;this.view.setCitySites?.([]);
    delete this.root.dataset.cityZoning;
    this.placement.hidden = true; this.syncPlacementLayout(); this.view.clearGhost(); this.updateCatalogState(); this.drawMission();
  }
  result(result) { if (result && !result.ok) this.toast(result.reason); return result; }
  startZone(kind){
    this.cancelPlacement();this.cityManagement.hideOverlay();
    const typeId=this.data.config.cityManagement.zones[kind].typeId;
    this.selectBuilding(typeId,{manual:true});this.zoneKind=kind;this.zoneSessionCount=0;this.root.dataset.cityZoning=kind;this.refreshSiteSuggestions();this.updateGhost(this.findCell(typeId),false);
  }
  showInfo(id, {manage=false}={}) {
    this.cityAccess?.toggleMap(false);
    if(this.cityManagement?.panel)this.closeModal();
    const instance=this.engine.state.buildings.find(b=>b.id===id),station=this.getBuilding(instance?.typeId)?.learningStation;
    if(!this.selected&&station&&!manage&&this.learningInterface){this.learningInterface.start(station);return;}
    if (this.selected) {
      const b = this.engine.state.buildings.find(b => b.id === id);
      if (b) this.updateGhost({ x: b.x, z: b.z });
      return;
    }
    this.closeDetails(); this.setDockOpen(false);
    if (kidUx('012') && instance?.typeId==='cityHall' && this.missionSignature==='cityHallIntro') {
      this.cityHallIntro = false;
      this.cityHallTutorialConfirmed = true;
      this.missionSignature = null;
      this.drawMission();
      this.view.highlightCityBuildings?.([instance.id]);
    }
    this.infoId = id;
    this.drawInfo();
  }
  closeInfo() { if (this.cityHallTutorialConfirmed) this.cityHallTutorialConfirmed = false; this.infoId = null; this.infoSignature = null; this.info.hidden = true; this.view.showRadius(null); this.view.setCityReport?.(this.engine.city?.report(), null); }
  currentInfoSignature() {
    const state = this.engine.state;
    const instance=state.buildings.find(row=>row.id===this.infoId);
    const project = this.engine.cityProgress?.()?.projects.find(row => row.id === this.infoId);
    return JSON.stringify([instance, project?.stage, project?.remainingSeconds, this.engine.city?.report(), state.events?.repairs?.[this.infoId], state.world.stage, this.engine.population(), upgradeAvailability(state, this.engine.registry, this.infoId).reason,instance?.typeId==='cityHall'?[state.team,this.engine.metrics()]:null,this.engine.learningStatus().locked]);
  }
  drawInfo() {
    const instance = this.engine.state.buildings.find(b => b.id === this.infoId);
    if (!instance) { this.closeInfo(); return; }
    this.infoSignature = this.currentInfoSignature();
    const record = this.getBuilding(instance.typeId);
    const cityReport = this.engine.city?.report(), cityBuilding = cityReport?.buildings.find(row=>row.id===instance.id), summary = cityBuilding?.summary;
    this.info.dataset.type=record.id;
    const factor = levelFactor(instance, this.data.config);
    const amount = value => Number((value * factor).toFixed(1)).toLocaleString('he-IL');
    this.info.hidden = false; this.info.replaceChildren();
    const close = button('×', 'close-info', 'round-button'); close.onclick = () => this.closeInfo(); close.setAttribute('aria-label', this.t('app.close'));
    const title = el('div', 'info-title');
    title.append(el('span', 'building-icon', record.icon), el('h2', '', this.label(record, 'building')), close);
    const currentLevel = record.levels[instance.level - 1];
    this.info.append(title, el('span', 'level-badge', `${currentLevel.title ? this.t(currentLevel.title) + ' · ' : ''}${this.t('app.level')} ${instance.level}`));
    if (record.id==='cityHall' && this.cityHallTutorialConfirmed) {
      const confirmed = el('p', 'kid-city-hall-confirmed', '✓ הגעתם לעירייה');
      confirmed.setAttribute('role', 'status');
      this.info.append(confirmed);
    }
    const effects = el('div', 'info-effects');
    const project = this.engine.cityProgress?.()?.projects.find(row => row.id === instance.id);
    if (project) {
      const remaining = this.t('progress.remaining', {seconds: Math.ceil(project.remainingSeconds)});
      const construction = el('span', 'city-progress-construction', `${this.t(`progress.${project.stage}`)} · ${remaining}`);
      construction.dataset.constructionStage = project.stage;
      effects.append(construction);
    }
    for (const [id, value] of Object.entries(summary?.effects ?? record.effects ?? record.metrics ?? {})) effects.append(el('span', '', `${this.t(`metric.${id}`)} +${summary ? value.toLocaleString('he-IL') : amount(value)}`));
    const residents = summary?.population ?? levelValue(instance, record, 'population', this.data.config);
    if (residents) effects.append(el('span', '', `♟ ${residents.toLocaleString('he-IL')} ${this.t('app.population')}`));
    if (record.supply) {
      const supply = summary?.supply ?? levelValue(instance, record, 'supply', this.data.config), population = this.engine.population();
      effects.append(el('span', 'service-supply', this.t('app.serves', { supply: cityBuilding?.service?.used ?? Math.min(supply, population), population })), el('span', '', this.t('app.supply', { supply })));
    }
    if (record.income) effects.append(el('span', '', `● +${summary ? summary.income.toLocaleString('he-IL') : amount(record.income)} ${this.t('app.income')}`));
    for (const [key, value] of Object.entries(summary?.resources ?? record.resources ?? {})) effects.append(el('span', '', `${this.t(`app.${key}`)} +${summary ? value.toLocaleString('he-IL') : amount(value)}`));
    if (record.capacity) effects.append(el('span', '', `${this.t('app.capacity')} ${summary ? summary.capacity.toLocaleString('he-IL') : amount(record.capacity)}`));
    if (!effects.children.length) effects.append(el('span', '', this.t('app.explore')));
    const actions = el('div', 'info-actions');
    if (record.id === 'cityHall') this.learningInterface?.addCityHallActivity?.(actions);
    const upgradeStatus = cityBuilding?.upgrade ?? upgradeAvailability(this.engine.state, this.engine.registry, instance.id);
    const nextLevel = upgradeStatus.nextLevel;
    const upgrade = button('', 'upgrade', 'primary-button');
    upgrade.append(el('span', '', `✦ ${this.t('app.upgrade')}`), el('small', '', nextLevel ? `● ${nextLevel.cost}` : this.t('app.maxLevel')));
    const goods = this.data.cityProgress?.costText(instance.typeId, this.t, instance.level + 1);
    if (nextLevel && goods) upgrade.append(el('small', '', goods));
    if (!upgradeStatus.ok && nextLevel) upgrade.append(el('small', 'upgrade-reason', this.data.cityProgress?.gateText(upgradeStatus, this.t) ?? this.t(upgradeStatus.reason)));
    upgrade.disabled = !upgradeStatus.ok;
    upgrade.onclick = () => this.result(this.engine.upgrade(instance.id));
    const move = button(`↔ ${this.t('app.move')}`, 'move', 'secondary-button');
    move.onclick = () => {
      this.closeInfo(); this.selected = record.id; this.movingId = instance.id; this.placement.hidden = false;
      this.syncPlacementLayout();
      this.updateGhost({ x: instance.x, z: instance.z }); this.updateCatalogState();
    };
    const [width,depth]=record.footprint;
    if(record.id==='soccer'&&!this.findMoveCell(record.id,instance))this.info.append(el('p','move-space-reason',this.t('app.noMoveSpace',{width,depth})));
    const remove = button(`↩ ${this.t('app.remove')}`, 'remove', 'secondary-button');
    if(this.engine.state.readyPlan&&record.isRoad){move.disabled=true;remove.disabled=true;move.title=remove.title=this.t('ready.fixedRoad');this.info.append(el('p','',this.t('ready.fixedRoad')));}
    remove.onclick = () => {
      remove.textContent = this.t('app.removeYes');
      remove.dataset.action = 'remove-yes';
      this.info.append(el('p', '', this.t('app.removeConfirm')));
      remove.onclick = () => { this.closeInfo(); this.result(this.engine.remove(instance.id)); };
    };
    actions.append(move);if(record.id!=='cityHall')actions.append(upgrade);if(record.removable!==false)actions.append(remove);this.info.append(actions);
    this.activityInterface?.decorateInfo(instance,actions);
    this.cityInterface?.decorate(instance,actions);
    if(record.learningStation){const learn=button(`${record.icon} לומדים`,'building-learn','primary-button');learn.onclick=()=>this.learningInterface.start(record.learningStation);actions.append(learn);}
    if(record.id==='cityHall'){
      this.cityManagement.addEntry(this.info);this.view.showRadius(null);
      const objective=this.guidedObjective();
      if(this.readyPlots?.active&&objective?.buildType&&objective.buildType!=='road')this.info.append(Object.assign(button(this.t('ready.objective'),'ready-next-building','primary-button'),{onclick:()=>this.selectBuilding(objective.buildType)}));
      return;
    }
    if (nextLevel) {
      const nextInstance = { ...instance, level: instance.level + 1 };
      const details = el('p', 'upgrade-details');
      if (nextLevel.title) details.append(el('strong', '', this.t(nextLevel.title)));
      for (const [field, label] of [['population', 'app.upgradePopulation'], ['supply', 'app.upgradeSupply']]) {
        const delta = summary?.next?.[field] ?? levelValue(nextInstance, record, field, this.data.config) - levelValue(instance, record, field, this.data.config);
        if (delta) details.append(el('span', '', this.t(label, { amount: delta })));
      }
      if (record.income) details.append(el('span', '', this.t('app.upgradeReward', { before: summary?.income ?? amount(record.income), after: summary?.next?.income ?? Number((record.income * levelFactor(nextInstance, this.data.config)).toFixed(1)) })));
      if (record.radius) details.append(el('span', '', this.t('app.upgradeEffects')));
      this.info.append(details);
    }
    this.info.append(el('h3', '', this.t('app.gives')), effects, el('p', 'radius-label', `◯ ${summary?.radius ?? amount(record.radius ?? 0)} ${this.t('app.radius')}`));
    if (record.id !== 'waterTower' || !this.engine.city) this.view.showRadius({ ...record, radius: summary?.radius ?? (record.radius ?? 0) * factor }, instance);
  }
  setupParentGate(node, open = () => this.showParent()) {
    let timer;
    const cancel = () => { clearTimeout(timer); timer = null; node.classList.remove('holding'); };
    const start = event => {
      if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
      if (timer) return;
      event.preventDefault(); node.classList.add('holding');
      timer = setTimeout(() => { cancel(); open(); }, this.data.config.ui.parentHoldMs);
    };
    node.addEventListener('pointerdown', event => { node.setPointerCapture(event.pointerId); start(event); });
    node.addEventListener('keydown', start);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur']) node.addEventListener(name, cancel);
    node.onclick = () => this.toast('parent.hold');
  }
  findMoveCell(typeId,instance){
    const size=this.engine.state.world.size;
    for(let z=0;z<size;z++)for(let x=0;x<size;x++)if((x!==instance.x||z!==instance.z)&&this.engine.validatePlacement(typeId,x,z,instance.id).ok)return {x,z};
    return null;
  }
  openModal(titleId, subtitleId,{blocking=true}={}) {
    this.cityAccess?.toggleMap(false);
    this.setMoreOpen(false);
    this.modalCleanup?.(); this.modalCleanup = null;
    this.modalRoot.replaceChildren();
    const overlay = el('div', 'modal-overlay');
    const modal = el('section', 'modal panel'); modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', String(blocking));
    const heading = el('h2', '', this.t(titleId)); heading.id = 'modal-title'; modal.setAttribute('aria-labelledby', heading.id);
    const close = button('×', 'close-modal', 'round-button modal-close'); close.setAttribute('aria-label', this.t('app.close'));
    close.onclick = () => this.closeModal();
    modal.append(close, heading, el('p', 'modal-subtitle', this.t(subtitleId)));
    overlay.append(modal); this.modalRoot.append(overlay);
    this.previousFocus = document.activeElement;
    this.root.inert = blocking;
    const modalKeyHandler = event => {
      if (event.key === 'Escape' && (this.gamesHome || this.engine.state.avatar.created)) {
        if(modal.classList.contains('game-screen')){event.preventDefault();this.activityInterface?.shell?.pause('exit');}
        else this.closeModal();
      }
      if (event.key !== 'Tab'||!blocking) return;
      const focusable = [...modal.querySelectorAll('button,input')].filter(n => !n.disabled && !n.hidden && !n.closest('[inert]') && n.getClientRects().length);
      if (!focusable.length) return;
      if (event.shiftKey && document.activeElement === focusable[0]) { focusable.at(-1).focus(); event.preventDefault(); }
      else if (!event.shiftKey && document.activeElement === focusable.at(-1)) { focusable[0].focus(); event.preventDefault(); }
    };
    // v25.10: the handler belongs to its dialog only; kept on `this` it pinned the last closed game screen (and its canvas). `?leakFix=0` = as before.
    if (!LEAK_FIX) this.modalKeyHandler = modalKeyHandler;
    modal.addEventListener('keydown', modalKeyHandler);
    queueMicrotask(() => modal.querySelector('button')?.focus());
    return modal;
  }
  closeModal() {
    const cleanup=this.modalCleanup;this.modalCleanup=null;cleanup?.();
    this.view.detachAvatarPreview?.();
    this.modalRoot.replaceChildren(); this.root.inert = false;
    if (this.gamesHome) { this.onHome?.(); return; }
    this.previousFocus?.focus();
    // Landscape info cards hide the HUD, so its city toggle cannot receive focus.
    if(document.activeElement!==this.previousFocus)(this.info.hidden?this.cityToggle:this.info.querySelector('button:not(:disabled)'))?.focus();
    this.view.setAvatar(this.engine.state.avatar);
  }
  showSaveOwnerNotice(reason) {
    const modal=el('dialog','panel resilience-owner');
    const title=el('h2','','האי פתוח בלשונית נוספת');
    title.id='island-save-owner-title';
    modal.setAttribute('aria-labelledby',title.id);
    const body=el('p','',reason==='writer-busy'
      ? 'אפשר להמשיך שם. אם סגרתם אותה, פתחו את האי שוב כאן.'
      : 'יש שמירה חדשה יותר. פתחו את האי שוב כדי להמשיך ממנה.');
    const reload=button('לפתוח שוב','resilience-reload','primary-button');
    reload.onclick=()=>location.reload();
    modal.addEventListener('cancel',event=>event.preventDefault());
    modal.append(title,body,reload);document.body.append(modal);
    modal.showModal();this.saveOwnerNotice=modal;
  }
  showDamagedSave() {
    const modal=this.openModal('resilience.damagedTitle','resilience.damagedHint');
    modal.querySelector('[data-action=close-modal]').hidden=true;
    if(this.data.featureFlags.parentTransfer){
      const help=button('לחיצה ארוכה לעזרה ממבוגר','resilience-parent','primary-button');
      this.setupParentGate(help);modal.append(help);
    }
  }
  showAvatar() {
    const modal = this.openModal('avatar.title', 'avatar.subtitle');
    modal.classList.add('avatar-modal');
    if (!this.engine.state.avatar.created) modal.querySelector('[data-action=close-modal]').hidden = true;
    const content = el('div', 'avatar-scroll');
    const close = modal.querySelector('[data-action=close-modal]');
    content.append(...[...modal.children].filter(node => node !== close));
    modal.append(content);
    const draft = { ...this.engine.state.avatar };
    const preview = el('div', 'avatar-preview');
    content.append(preview);
    const previewCanvas = el('canvas', 'avatar-preview-canvas');
    previewCanvas.setAttribute('aria-label', this.t('avatar.preview'));
    preview.append(previewCanvas);
    this.view.attachAvatarPreview?.(previewCanvas);
    const fields = [
      ['nameId', 'avatar.name', this.data.avatar.names],
      ['gender', 'avatar.gender', this.data.avatar.genders],
      ['skinColor', 'avatar.skin', this.data.avatar.skinColors],
      ['hairstyle', 'avatar.hairstyle', this.data.avatar.hairstyles],
      ['hairColor', 'avatar.hair', this.data.avatar.hairColors],
      ['shirtColor', 'avatar.shirt', this.data.avatar.shirtColors],
      ['pantsColor', 'avatar.pants', this.data.avatar.pantsColors]
    ];
    for (const [key, title, options] of fields) {
      const field = el('fieldset', 'avatar-field'); field.append(el('legend', '', this.t(title)));
      const choices = el('div', 'choices');
      for (const option of options) {
        const value = option.color ?? (key === 'nameId' ? option.labelId ?? option.id : option.id);
        const label = this.t(option.labelId ?? option.nameId ?? `avatar.${option.id}`);
        const b = button(option.color ? '' : label, 'avatar-option', option.color ? 'swatch' : 'choice');
        b.dataset.field = key; b.dataset.value = value;
        b.setAttribute('aria-label', label); b.setAttribute('aria-pressed', String(draft[key] === value));
        if (option.color) b.style.background = option.color;
        b.onclick = () => {
          draft[key] = value;
          for (const sibling of choices.children) sibling.setAttribute('aria-pressed', String(sibling === b));
          this.view.setAvatar(draft);
          preview.style.setProperty('--shirt', draft.shirtColor);
          preview.style.setProperty('--skin', draft.skinColor);
        };
        choices.append(b);
      }
      field.append(choices); content.append(field);
    }
    // v25.18, ?kidsPrivacy=1 only: no age question anywhere; on first run the start level sits beside the character (default easy).
    let startLevel = null;
    if (kidsPrivacyOn() && !this.engine.state.avatar.created) { startLevel = readStartLevel(); content.append(this.levelField(startLevel, level => { startLevel = level; })); }
    const start = button(this.t('avatar.start'), 'avatar-start', 'primary-button avatar-start');
    start.onclick = () => { if (startLevel) this.setStartLevel(startLevel); this.engine.setAvatar({ ...draft, created: true }); this.closeModal();this.toast('tutorial.welcome'); };
    const footer = el('footer', 'avatar-footer');
    if (kidUx('011')) footer.append(el('p', 'kid-avatar-scroll-hint', '↓ עוד אפשרויות למטה'));
    footer.append(start); modal.append(footer);
  }
  /** v25.18 (?kidsPrivacy=1): easy / medium / challenging, one pressed. */
  /** v25.18 (?kidsPrivacy=1): store the level and set the learning stations' start age from it, as the age buttons did. */
  setStartLevel(level) {
    saveStartLevel(level);
    const age = LEARNING_AGE[level], v2 = this.engine.learningV2;
    try { if (v2?.setAge) v2.setAge(age); else this.engine.setLearningAge?.(age); } catch (error) { console.warn(error); }
  }
  levelField(current, onPick, hint = 'level.hint') {
    const field = el('fieldset', 'avatar-field kids-level-field'); field.dataset.kidsLevel = 'true';
    field.append(el('legend', '', this.t('level.title')));
    const choices = el('div', 'choices');
    for (const level of START_LEVELS) {
      const b = button(this.t('level.' + level), 'kids-level', 'choice'); b.dataset.level = level; b.setAttribute('aria-pressed', String(level === current));
      b.onclick = () => { for (const sibling of choices.children) sibling.setAttribute('aria-pressed', String(sibling === b)); onPick(level); };
      choices.append(b);
    }
    field.append(choices, el('p', 'kids-level-hint', this.t(hint)));
    return field;
  }
  /** v25.18 (?kidsPrivacy=1): the full reset, reached only from the parent window (behind the hold gate) and confirmed here. */
  showFullReset() {
    const modal = this.openModal('parent.fullResetTitle', 'parent.fullResetWarning');
    modal.classList.add('reset-modal'); modal.dataset.fullReset = 'true';
    const backup = button(this.t('parent.resetBackup'), 'full-reset-backup', 'secondary-button'); backup.onclick = () => this.exportBackup();
    const confirm = button(this.t('parent.fullResetConfirm'), 'full-reset-confirm', 'danger-button');
    const cancel = button(this.t('parent.fullResetCancel'), 'full-reset-cancel', 'primary-button'); cancel.onclick = () => this.showParent();
    confirm.onclick = () => {
      confirm.disabled = true;
      const result = fullReset();
      window.location.replace(result.href);
    };
    const stage = el('div', 'reset-stage'); stage.append(el('p', 'full-reset-keeps', this.t('parent.fullResetKeeps')), backup, confirm, cancel);
    modal.append(stage);
  }
  exportBackup() {
    const blob = new Blob([this.engine.exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const anchor = el('a'); anchor.href = url; anchor.download = this.t('parent.exportName'); anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), this.data.config.ui.toastMs);
  }
  showReset() {
    const modal = this.openModal('parent.reset', 'parent.resetWarning');
    modal.classList.add('reset-modal');
    const backup = button(this.t('parent.resetBackup'), 'reset-backup', 'primary-button');
    backup.onclick = () => this.exportBackup();
    const keep = el('input'); keep.type = 'checkbox'; keep.id = 'reset-keep-avatar'; keep.checked = true;
    const keepLabel = el('label', 'reset-keep'); keepLabel.append(keep, document.createTextNode(this.t('parent.keepAvatar')));
    const cancel = button(this.t('parent.resetCancel'), 'reset-cancel', 'secondary-button'); cancel.onclick = () => this.showParent();
    const next = button(this.t('parent.resetNext'), 'reset-next', 'danger-button');
    const first = el('div', 'reset-stage'); first.append(backup, el('p', '', this.t('parent.resetBackupHint')), keepLabel, next, cancel);
    modal.append(first);
    next.onclick = () => {
      const keepAvatar = keep.checked;
      const label = el('label', 'reset-confirm-label', this.t('parent.resetType')); label.htmlFor = 'reset-confirmation';
      const confirmation = el('input'); confirmation.id = 'reset-confirmation'; confirmation.type = 'text'; confirmation.autocomplete = 'off';
      const confirm = button(this.t('parent.resetConfirm'), 'reset-confirm', 'danger-button'); confirm.disabled = true;
      confirmation.oninput = () => { confirm.disabled = confirmation.value.trim() !== this.t('parent.resetWord'); };
      confirm.onclick = () => {
        if (confirmation.value.trim() !== this.t('parent.resetWord')) return;
        confirm.disabled = true;
        const result = this.engine.reset({ keepAvatar });
        if (!result.ok) { this.result(result); confirm.disabled = false; return; }
        // The engine already holds the fresh state, including for pagehide/beforeunload saves.
        window.location.reload();
      };
      first.replaceChildren(el('p', '', this.t(keepAvatar ? 'parent.resetKeepsAvatar' : 'parent.resetDropsAvatar')), label, confirmation, confirm, cancel);
      confirmation.focus();
    };
  }
  showParent() {
    const modal = this.openModal('parent.title', 'parent.subtitle');
    this.learningInterface?.decorateParent(modal);
    const exportButton = button(`↓ ${this.t('parent.export')}`, 'export', 'primary-button');
    exportButton.onclick = () => this.exportBackup();
    const file = el('input', 'import-file'); file.type = 'file'; file.accept = '.json,application/json'; file.id = 'island-import';
    file.setAttribute('aria-label', this.t('parent.import'));
    const importButton = button(`↑ ${this.t('parent.import')}`, 'import', 'secondary-button'); importButton.onclick = () => file.click();
    file.onchange = async () => {
      try {
        const selected = file.files[0]; if (!selected) return;
        const result = this.engine.importJSON(await selected.text());
        if (result.ok) { this.closeModal(); this.toast('parent.imported'); } else this.result(result);
      } catch { this.toast('parent.failed'); }
    };
    // v25.18, ?kidsPrivacy=1: no copy of the full save to the clipboard (Roy, item 8); backup to a file and restore from a file stay.
    const privacy = kidsPrivacyOn();
    const copy = privacy ? null : button(this.t('parent.copy'), 'copy', 'secondary-button');
    if (copy) copy.onclick = async () => {
      try { await navigator.clipboard.writeText(this.engine.exportJSON()); this.toast('parent.copied'); }
      catch { exportButton.click(); }
    };
    const restart = button(this.t('tutorial.restart'), 'restart-tutorial', 'secondary-button'); restart.onclick = () => { this.engine.restartTutorial(); this.closeModal(); };
    const edit = button(this.t('avatar.edit'), 'edit-avatar', 'secondary-button'); edit.onclick = () => this.showAvatar();
    const reset = button(this.t('parent.reset'), 'reset-game', 'danger-button');
    reset.onclick = () => this.showReset();
    const controls = el('div', 'parent-controls');
    if (!privacy) controls.append(exportButton, importButton, copy, restart, edit, reset, file);
    else {
      const full = button(this.t('parent.fullReset'), 'full-reset', 'danger-button'); full.onclick = () => this.showFullReset();
      controls.append(exportButton, importButton, restart, edit, reset, full, file);
    }
    if (creditsEnabled()) addCreditsEntry(modal, controls); // v25.16: ?credits=1 only (ui/credits-entry.mjs)
    modal.append(controls, el('p', '', this.t('parent.importHint')), el('small', '', `${this.t('parent.version')} ${this.engine.state.version}`));
    // v25.18, ?kidsPrivacy=1: the level takes the place of the learning stations' exact-age buttons (no age question anywhere).
    if (privacy) {
      const field = this.levelField(readStartLevel(), level => { this.setStartLevel(level); this.toast('level.saved'); }, 'parent.levelHint');
      field.querySelector('legend').textContent = this.t('parent.level');
      const age = modal.querySelector('fieldset.learning-age');
      if (age) age.replaceWith(field); else controls.before(field);
    }
    appendLoadReports(modal);
    if (this.dev && this.data.featureFlags.devParts) {
      const dev = button(this.t('dev.parts'), 'dev-parts', 'secondary-button');
      dev.onclick = () => { window.islandApi.grantParts(this.data.world.partGroup, this.data.config.devGrantParts); this.toast('dev.granted'); };
      modal.append(dev);
    }
  }
}
