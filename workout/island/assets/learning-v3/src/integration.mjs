// Learning v3, behind ?learningV3=1 (off by default; app.mjs imports this module only with the flag).
// Same screens and rewards as learning v2. What changes: the questions come from the audited Codex
// banks (math, hebrew, english) and the new science and geo banks, ages 7-12; a learning building
// first shows a row of subject icons; the right answer's position is balanced per session.
import { LearningV2Interface, installLearningV2 } from '../../learning-v2/src/integration.mjs?v=island-v2-20261107-42';
import { V2_STATIONS, buildingDomains } from '../../learning-v2/src/integration-runtime.mjs?v=island-v2-20261107-42';
import { V3_DOMAINS, DOMAIN_INFO, loadBankV3, createArranger, selectionAge } from './bank.mjs?v=island-v2-20261107-42';

if (globalThis.document?.head && !document.head.querySelector('link[data-learning-v3]')) {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.dataset.learningV3 = '';
  css.href = new URL('./integration.css?v=island-v2-20261107-42', import.meta.url).href;
  document.head.append(css);
}

export const learningV3On = (search = globalThis.location?.search) => {
  try { return typeof search === 'string' && new URLSearchParams(search).get('learningV3') === '1'; } catch { return false; }
};

// Every building offers every subject; its own subject comes first.
export const STATION_FIRST = Object.freeze({ language: 'hebrew', math: 'math', animals: 'science', puzzles: 'math', general: 'geo' });
export const domainsFor = station => {
  const first = STATION_FIRST[station] ?? V3_DOMAINS[0];
  return [first, ...V3_DOMAINS.filter(domain => domain !== first)];
};
// The question before a new building (only with ?morningLearning=1) asks from the matching v3 subject.
const CITY = { hebrew: 'hebrew', math: 'math', logic: 'math', general: 'geo', science: 'science' };
const cityDomains = type => [...new Set(buildingDomains(type).map(domain => CITY[domain]))];

export function installLearningV3(engine, { changed, load = loadBankV3, random = Math.random } = {}) {
  return installLearningV2(engine, {
    changed, load, random,
    domains: V3_DOMAINS,
    arrange: createArranger(random),
    stateKey: 'adaptiveV3',
    selectorAge: selectionAge,
    cityDomains,
  });
}

export class LearningV3Interface extends LearningV2Interface {
  start(station) {
    if (this.engine.learningV2.age() < 6) return super.start(station);
    if (!Object.hasOwn(V2_STATIONS, station) || this.engine.isMinigameActive()) return;
    const { ui } = this;
    ui.closeInfo();
    ui.cancelPlacement();
    ui.closeDetails();
    ui.setDockOpen(false);
    const dialog = ui.openModal('learning.title', 'learning.subtitle');
    dialog.classList.add('learning-screen', 'learning-v3-pick');
    dialog.dataset.learningV3 = station;
    dialog.querySelector('h2').textContent = V2_STATIONS[station].icon;
    dialog.querySelector('.modal-subtitle')?.remove();
    this.pauseMap();
    const grid = document.createElement('div');
    grid.className = 'learning-v3-domains';
    for (const domain of domainsFor(station)) {
      const { icon, title } = DOMAIN_INFO[domain];
      const pick = document.createElement('button');
      pick.type = 'button';
      pick.className = 'learning-v3-domain';
      pick.dataset.action = 'learning-v3-domain';
      pick.dataset.domain = domain;
      pick.setAttribute('aria-label', title);
      const glyph = document.createElement('span');
      glyph.className = 'learning-v3-icon';
      glyph.textContent = icon;
      glyph.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.className = 'learning-v3-name';
      name.textContent = title;
      name.dir = 'auto';
      pick.append(glyph, name);
      pick.onclick = () => this.openV2('round', `${icon} ${title}`, () => this.engine.learningV2.startRound(station, domain));
      grid.append(pick);
    }
    dialog.append(grid);
    grid.firstChild.focus();
  }
}
