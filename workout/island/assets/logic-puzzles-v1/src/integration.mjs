// Logic puzzles (v25.12, `?logicPuzzles=1`, off by default; it brings learning v3 with it). Wires the Codex bank
// design/logic-puzzles-v1 (600 picture puzzles, 8 kinds, ages 7-12) as a sixth learning-v3 subject, "חידות היגיון".
// app.mjs imports this module only with the flag, in place of learning-v3's integration, and it exports the same two
// names (installLearningV3, LearningV3Interface). Same lazy path as v3: nothing at boot beyond this file; puzzles.json
// is fetched with the other banks when the first round is prepared, and each puzzle's SVG only when it is shown.
// The four options are drawn inside the SVG (a..d, left to right), so they are never reordered; the answer buttons are
// laid over the drawn option cards and carry spoken labels. The adaptive state keeps its v3 key; a 'logic' subject is
// simply ignored again if the flag is later removed.
import { installLearningV2 } from '../../learning-v2/src/integration.mjs?v=island-v2-20261107-35';
import { buildingDomains } from '../../learning-v2/src/integration-runtime.mjs?v=island-v2-20261107-35';
import { LearningV3Interface as BaseV3, domainsFor } from '../../learning-v3/src/integration.mjs?v=island-v2-20261107-35';
import { V3_DOMAINS, loadBankV3, createArranger, selectionAge, MIN_AGE, MAX_AGE } from '../../learning-v3/src/bank.mjs?v=island-v2-20261107-35';

export const LOGIC = 'logic';
export const LOGIC_INFO = Object.freeze({ icon: '🧩', title: 'חידות היגיון' });
export const logicPuzzlesOn = (search = globalThis.location?.search) => {
  try { return typeof search === 'string' && new URLSearchParams(search).get('logicPuzzles') === '1'; } catch { return false; }
};
const DATA = new URL('../puzzles.json?v=island-v2-20261107-35', import.meta.url);
export const svgURL = file => new URL(`../svg/${file}`, import.meta.url).href;
// Option cards in every SVG: x = 10 + 157 i, y = 276, 149 x 114, viewBox 640 x 400 (measured on all 600 files in the test).
export const OPTION_BOXES = Object.freeze([0, 1, 2, 3].map(i => Object.freeze({ x: (10 + 157 * i) / 640, y: 276 / 400, w: 149 / 640, h: 114 / 400 })));
const SPOKEN_OPTIONS = Object.freeze(['הָרִאשׁוֹנָה מִשְּׂמֹאל', 'הַשְּׁנִיָּה מִשְּׂמֹאל', 'הַשְּׁלִישִׁית מִשְּׂמֹאל', 'הָרְבִיעִית מִשְּׂמֹאל']);
const SHOWN_OPTIONS = Object.freeze(['1', '2', '3', '4']);
// One short line per kind (shown and read aloud with niqqud); the parent explanation of the bank is the feedback text.
export const KINDS = Object.freeze({
  sequence: ['מה בא אחר כך?', 'מָה בָּא אַחַר כָּךְ?', 'מַה חוֹזֵר בָּרֶצֶף?'],
  pattern: ['מה חסר בלוח?', 'מָה חָסֵר בַּלּוּחַ?', 'בִּדְקוּ אֵיךְ הַצּוּרוֹת זָזוֹת בְּכׇל שׁוּרָה.'],
  odd: ['מה לא שייך?', 'מָה לֹא שַׁיָּךְ?', 'הַשְׁווּ צֶבַע, צוּרָה וְקַו מִתְאָר.'],
  maze: ['לאן מגיעים במבוך?', 'לְאָן מַגִּיעִים בַּמָּבוֹךְ?', 'עִקְבוּ אַחֲרֵי הַשְּׁבִיל בְּלִי לַעֲבֹר דֶּרֶךְ קִיר.'],
  shadow: ['איזה צל מתאים?', 'אֵיזֶה צֵל מַתְאִים?', 'הַשְׁווּ אֶת קַו הַמִּתְאָר שֶׁל הַצּוּרָה.'],
  count: ['כמה יש?', 'כַּמָּה יֵשׁ?', 'סִפְרוּ רַק אֶת הַצּוּרוֹת שֶׁזֵּהוֹת לַדֻּגְמָה.'],
  symmetry: ['מה רואים במראה?', 'מָה רוֹאִים בַּמַּרְאָה?', 'כׇּל מִשְׁבֶּצֶת נִשְׁאֶרֶת בְּאוֹתָהּ שׁוּרָה וּבְאוֹתוֹ מֶרְחָק מֵהַצִּיר.'],
  order: ['מה קורה אחר כך?', 'מָה קוֹרֶה אַחַר כָּךְ?', 'עִקְבוּ אַחֲרֵי הַחֵלֶק הָעֶלְיוֹן.'],
});

/** One bank row -> a learning question (null when the row cannot be shown). */
export function toQuestion(p) {
  const kind = KINDS[p?.type];
  const answer = ['a', 'b', 'c', 'd'].indexOf(p?.answer);
  if (!kind || answer < 0 || !Number.isInteger(p.age) || p.age < MIN_AGE || p.age > MAX_AGE || ![1, 2, 3].includes(p.difficulty)
    || typeof p.id !== 'string' || !/^lp-\d\d-\d{3}\.svg$/.test(p.svg) || p.options?.map(o => o.id).join('') !== 'abcd') return null;
  return Object.freeze({
    id: p.id, domain: LOGIC, topic: p.type, age: p.age, difficulty: p.difficulty, svg: p.svg,
    prompt: kind[0], hint: kind[2], explanation: String(p.parentExplanation || ''),
    options: [...SHOWN_OPTIONS], answer,
    speech: { prompt: kind[1], hint: kind[2], explanation: '', options: [...SPOKEN_OPTIONS] },
    followUps: { correct: null, incorrect: null }, source: 'logic-puzzles-v1',
  });
}
let request;
export function loadLogicBank({ fetchFn = globalThis.fetch?.bind(globalThis) } = {}) {
  request ??= fetchFn(DATA).then(async response => {
    if (!response.ok) throw new Error(`logic puzzles (${response.status})`);
    const rows = (await response.json()).puzzles || [];
    const questions = rows.map(toQuestion).filter(Boolean);
    if (!questions.length) throw new Error('logic puzzles: empty');
    return questions;
  }).catch(error => { request = undefined; throw error; });
  return request;
}
export const resetLogicCache = () => { request = undefined; };

const CITY = { hebrew: 'hebrew', math: 'math', logic: 'math', general: 'geo', science: 'science' };
const cityDomains = type => [...new Set(buildingDomains(type).map(domain => CITY[domain]))];
export const DOMAINS_WITH_LOGIC = Object.freeze([...V3_DOMAINS, LOGIC]);

/** learning v3 plus the logic subject. Picture puzzles keep their drawn order; the v3 arranger balances the other subjects. */
export function installLearningV3(engine, { changed, load, random = Math.random } = {}) {
  const arrange = createArranger(random);
  return installLearningV2(engine, {
    changed, random,
    load: load ?? (() => Promise.all([loadBankV3(), loadLogicBank()]).then(([bank, logic]) => [...bank, ...logic])),
    domains: DOMAINS_WITH_LOGIC,
    arrange: question => question.domain === LOGIC ? question : arrange(question),
    stateKey: 'adaptiveV3',
    selectorAge: selectionAge,
    cityDomains,
  });
}

function stylesheet(doc) {
  if (!doc?.head || doc.head.querySelector('link[data-logic-puzzles]')) return;
  const css = doc.createElement('link');
  css.rel = 'stylesheet';
  css.dataset.logicPuzzles = '';
  css.href = new URL('./integration.css?v=island-v2-20261107-35', import.meta.url).href;
  doc.head.append(css);
}

/** Lays a picture puzzle into a drawn learning dialog: the SVG under the prompt, the four answer buttons over its option cards. */
export function dressPuzzle(dialog, question, doc = dialog.ownerDocument) {
  const answers = dialog.querySelector('.learning-answers'), prompt = dialog.querySelector('.learning-prompt');
  if (!answers || !prompt || dialog.querySelector('.logic-board')) return false;
  dialog.classList.add('learning-logic');
  const board = doc.createElement('div');
  board.className = 'logic-board';
  const picture = doc.createElement('img');
  picture.src = svgURL(question.svg);
  picture.alt = '';
  picture.draggable = false;
  board.append(picture, answers);
  [...answers.children].forEach((control, i) => {
    const box = OPTION_BOXES[i];
    control.style.left = `${box.x * 100}%`; control.style.top = `${box.y * 100}%`;
    control.style.width = `${box.w * 100}%`; control.style.height = `${box.h * 100}%`;
    control.setAttribute('aria-label', question.speech.options[i]);
  });
  prompt.after(board);
  return true;
}

export class LearningV3Interface extends BaseV3 {
  constructor(options) {
    super(options);
    const doc = globalThis.document;
    stylesheet(doc);
    const root = this.ui?.modalRoot;
    if (root && globalThis.MutationObserver) {
      this.logicWatch = new MutationObserver(() => {
        const dialog = root.querySelector('.learning-screen[data-question-id^="lp-"]');
        const question = dialog && this.engine.learningV2?.current?.()?.question;
        if (question?.domain === LOGIC && dialog.dataset.questionId === question.id) dressPuzzle(dialog, question);
      });
      this.logicWatch.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-question-id'] });
    }
  }
  start(station) {
    const dialog = super.start(station);
    const grid = this.ui?.modalRoot?.querySelector('.learning-v3-domains');
    if (!grid || grid.querySelector('[data-domain="logic"]')) return dialog;
    const pick = grid.firstChild.cloneNode(true);
    pick.dataset.domain = LOGIC;
    pick.setAttribute('aria-label', LOGIC_INFO.title);
    pick.querySelector('.learning-v3-icon').textContent = LOGIC_INFO.icon;
    pick.querySelector('.learning-v3-name').textContent = LOGIC_INFO.title;
    pick.onclick = () => this.openV2('round', `${LOGIC_INFO.icon} ${LOGIC_INFO.title}`, () => this.engine.learningV2.startRound(station, LOGIC));
    if (station === 'puzzles') grid.prepend(pick); else grid.append(pick);
    return dialog;
  }
  dispose() { this.logicWatch?.disconnect(); super.dispose(); }
}
export { domainsFor };
