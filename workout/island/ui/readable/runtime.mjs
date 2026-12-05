import { copyForHebrew, hebrewCopy } from './hebrew-copy.mjs?v=island-v2-20261107-37';
export { copyForHebrew, hebrewCopy };

const translationKeys = Object.freeze({
  'minigame.play': 'play',
  'minigame.exit': 'exit',
  'minigame.again': 'replay',
  'minigame.helpAgain': 'listen',
  'minigame.win': 'win',
  'minigame.lose': 'loss',
  'minigame.stages': 'stages',
  'minigame.continue': 'nextStage',
  'minigame.resultHint': 'resultHint',
  'minigame.progressHint': 'progressHint',
  'reason.gameBusy': 'gameBusy',
  'tutorial.welcome': 'welcome',
  'help.world': 'worldHelp',
});

export function withHebrewCopy(strings, flags) {
  if (flags.lang !== 'he' || new URLSearchParams(flags.search).get('hebrewCopy') !== '1') return strings;
  const localized = { ...strings };
  for (const [id, key] of Object.entries(translationKeys)) {
    if (Object.hasOwn(strings, id)) localized[id] = hebrewCopy[key];
  }
  return localized;
}

export function installReadable({ document: doc, search }) {
  if (new URLSearchParams(search).get('readable') !== '1') return;
  const root = doc.documentElement;
  if (root.dataset.islandReadable === '1') return;
  const stylesheet = doc.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('./readable.css?v=island-v2-20261107-37', import.meta.url).href;
  root.dataset.islandReadable = '1';
  doc.head.append(stylesheet);
}
