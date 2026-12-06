// Learning v3 (?learningV3=1, off by default): the Codex banks after the audit (math, hebrew,
// english) and the new science and geo banks, ages 7-12. The banks are managed assets loaded only
// when the flag is on; they are not part of the offline shell. Pure module: no DOM.
export const V3_DOMAINS = Object.freeze(['math', 'hebrew', 'english', 'science', 'geo']);
export const MIN_AGE = 7;
export const MAX_AGE = 12;
export const DOMAIN_INFO = Object.freeze({
  math: { icon: '🧮', title: 'חשבון' },
  hebrew: { icon: '📖', title: 'עברית' },
  english: { icon: '🔤', title: 'English' },
  science: { icon: '🔬', title: 'מדע' },
  geo: { icon: '🌍', title: 'גיאוגרפיה' },
});

const files = {
  math: new URL('../data/math.json?v=island-v2-20261107-39', import.meta.url),
  hebrew: new URL('../data/hebrew.json?v=island-v2-20261107-39', import.meta.url),
  english: new URL('../data/english.json?v=island-v2-20261107-39', import.meta.url),
  science: new URL('../data/science.json?v=island-v2-20261107-39', import.meta.url),
  geo: new URL('../data/geo.json?v=island-v2-20261107-39', import.meta.url),
};

export const selectionAge = age => Math.min(MAX_AGE, Math.max(MIN_AGE, Number.isInteger(age) ? age : MIN_AGE));

// Spaces, closing punctuation and case do not make two options different. Niqqud does: the
// niqqud and agreement questions ask exactly that (יָפָה / יָפֶה), and signs do ("-2" / "2").
export const normalizeOption = text => String(text).normalize('NFC')
  .replace(/[.,!?;:]+$/u, '').replace(/\s+/g, ' ').trim().toLowerCase();

// "3/4", "0.75", "75%", "−2" and "1 1/2" as exact numbers, to catch two options with the same value.
function numberValue(text) {
  const s = normalizeNumber(text);
  let m = /^(-?)(\d+) (\d+)\/(\d+)$/.exec(s);
  if (m) return (m[1] ? -1 : 1) * (Number(m[2]) + Number(m[3]) / Number(m[4]));
  m = /^(-?\d+)\/(\d+)$/.exec(s);
  if (m) return Number(m[1]) / Number(m[2]);
  m = /^(-?\d+(?:\.\d+)?)(%?)$/.exec(s);
  if (m) return Number(m[1]) / (m[2] ? 100 : 1);
  return null;
}
const normalizeNumber = text => String(text).replace(/[−–]/g, '-').replace(/,(?=\d{3}\b)/g, '').replace(/\s+/g, ' ').trim();

const text = value => typeof value === 'string' && value.trim().length > 0;
const spoken = value => text(value) || (Array.isArray(value) && value.length > 0 && value.every(part => part && text(part.text) && text(part.lang)));

/** null when the question can be shown; otherwise a short reason. */
export function validQuestion(q) {
  if (!q || typeof q !== 'object') return 'not an object';
  if (!text(q.id)) return 'id';
  if (!V3_DOMAINS.includes(q.domain)) return 'domain';
  if (!Number.isInteger(q.age) || q.age < MIN_AGE || q.age > MAX_AGE) return 'age';
  if (![1, 2, 3].includes(q.difficulty)) return 'difficulty';
  if (!text(q.topic) || !text(q.prompt) || !text(q.hint) || !text(q.explanation)) return 'text';
  if (!Array.isArray(q.options) || q.options.length !== 4 || !q.options.every(text)) return 'four options';
  if (new Set(q.options.map(normalizeOption)).size !== 4) return 'duplicate options';
  if (q.domain === 'math') {
    const values = q.options.map(numberValue);
    if (values.every(v => v !== null) && new Set(values.map(v => v.toFixed(9))).size !== 4) return 'equal values';
  }
  if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) return 'answer';
  if (!text(q.source)) return 'source';
  const s = q.speech;
  if (!s || !spoken(s.prompt) || !spoken(s.hint) || !spoken(s.explanation) || !Array.isArray(s.options) || s.options.length !== 4 || !s.options.every(spoken)) return 'speech';
  if (!q.followUps || typeof q.followUps !== 'object') return 'followUps';
  return null;
}

// The island reads aloud with one Hebrew voice: english segments become plain text in reading order.
const flat = value => Array.isArray(value) ? value.map(part => part.text).join(' ') : value;
export function forRuntime(q) {
  return { ...q, speech: { prompt: flat(q.speech.prompt), hint: flat(q.speech.hint), explanation: flat(q.speech.explanation), options: q.speech.options.map(flat) } };
}

/** Checks every file: a question that fails validQuestion() is left out and counted, never shown. */
export function acceptBank(domain, rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error(`learning v3 bank: ${domain}`);
  const seen = new Set(), questions = [], rejected = [];
  for (const q of rows) {
    const problem = q?.domain !== domain ? 'domain' : seen.has(q?.id) ? 'duplicate id' : validQuestion(q);
    if (problem) { rejected.push([q?.id, problem]); continue; }
    seen.add(q.id);
    questions.push(forRuntime(q));
  }
  if (!questions.length) throw new Error(`learning v3 bank: ${domain} is empty`);
  return { questions, rejected };
}

let request;
export function loadBankV3({ fetchFn = globalThis.fetch?.bind(globalThis), domains = V3_DOMAINS } = {}) {
  request ??= Promise.all(domains.map(async domain => {
    const response = await fetchFn(files[domain]);
    if (!response.ok) throw new Error(`learning v3 bank: ${domain} (${response.status})`);
    const { questions, rejected } = acceptBank(domain, await response.json());
    if (rejected.length) console.warn('learning v3: questions left out', domain, rejected.length);
    return questions;
  })).then(groups => groups.flat()).catch(error => {
    request = undefined;
    throw error;
  });
  return request;
}
export const resetBankCache = () => { request = undefined; };

/**
 * Places the right answer where it has been least often in this session (ties at random) and
 * shuffles the other three, so the answer position is balanced whatever the bank order.
 */
export function createArranger(random = Math.random) {
  const counts = [0, 0, 0, 0];
  return question => {
    const least = Math.min(...counts);
    const slots = counts.map((n, i) => n === least ? i : -1).filter(i => i >= 0);
    const target = slots[Math.floor(random() * slots.length)];
    const others = [0, 1, 2, 3].filter(i => i !== question.answer);
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    const order = [];
    for (let slot = 0, k = 0; slot < 4; slot++) order.push(slot === target ? question.answer : others[k++]);
    counts[target]++;
    return {
      ...question,
      options: order.map(i => question.options[i]),
      answer: target,
      speech: { ...question.speech, options: order.map(i => question.speech.options[i]) },
    };
  };
}
