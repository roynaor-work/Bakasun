// Replace only the response served by the local audit server.
import { hebrewCopy } from '../hebrew-copy.mjs';

function replaceOnce(source, before, after) {
  const match = source.indexOf(before);
  if (match < 0 || source.indexOf(before, match + before.length) >= 0)
    throw new Error(`Expected one source anchor: ${before}`);
  return source.slice(0, match) + after + source.slice(match + before.length);
}

export function previewApp(source) {
  source = "import { installReadable, withHebrewCopy } from './design/readable-hebrew-v1/runtime.mjs';\n" + source;
  source = replaceOnce(source, 'let t = createTranslator(strings);',
    `const readableFlags = { lang: document.documentElement.lang, search: location.search };
installReadable({ document, search: readableFlags.search });
let t = createTranslator(withHebrewCopy(strings, readableFlags));`);
  return replaceOnce(source,
    'createTranslator({...strings, ...(createCityMissions ? missionsModule.missionStrings : {}), ...cityProgress?.progressStrings})',
    'createTranslator(withHebrewCopy({...strings, ...(createCityMissions ? missionsModule.missionStrings : {}), ...cityProgress?.progressStrings}, readableFlags))');
}

export function previewActivity(source) {
  source = "import { copyForHebrew } from '../design/readable-hebrew-v1/runtime.mjs';\nconst readableCopy = (key, fallback) => copyForHebrew(key, fallback, { lang: document.documentElement.lang, search: location.search });\n" + source;
  for (const [literal, key] of [
    ["subtitle.textContent='בחרו משחק כדי להתחיל.'", 'chooseGame'],
    ["button('איך לשחק','game-help'", 'help'],
    ["button('כל המשחקים','game-library-back'", 'library'],
  ]) {
    source = replaceOnce(source, literal, literal.replace(/'([^']+)'/, "readableCopy('" + key + "','$1')"));
  }
  return replaceOnce(source,
    "const again=button(this.t('minigame.helpAgain')",
    "if(play.textContent===this.t('minigame.play'))play.textContent=readableCopy('start',play.textContent);\n    const again=button(this.t('minigame.helpAgain')");
}

export function previewKit(source) {
  const signature = 'export function kitStageLabel(node, text, {locked = false, stars = 0, done = false} = {}) {';
  return replaceOnce(source, signature, signature + `
  if (locked && new URLSearchParams(location.search).get('readable') === '1') {
    node.dataset.islandReadableStatus = ${JSON.stringify(hebrewCopy.locked)};
  }`);
}
