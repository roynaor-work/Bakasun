import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { createEngine } from '../workout/island/engine/engine.mjs';
import { loadData } from '../workout/island/engine/load-data.mjs';
import { installLearningV2 } from '../workout/island/assets/learning-v2/src/integration-runtime.mjs';
import { createAdaptiveSelector } from '../workout/island/assets/learning-v2/src/adaptive.mjs';
import { V3_DOMAINS, MIN_AGE, MAX_AGE, DOMAIN_INFO, validQuestion, acceptBank, loadBankV3, resetBankCache, createArranger, selectionAge, normalizeOption } from '../workout/island/assets/learning-v3/src/bank.mjs';
import { installLearningV3, learningV3On, domainsFor, STATION_FIRST } from '../workout/island/assets/learning-v3/src/integration.mjs';
import { buildBanks } from '../workout/island/tools/learning-v3-banks.mjs';
import { isManagedPath } from '../workout/island/ui/offline.mjs';

const island = fileURLToPath(new URL('../workout/island/', import.meta.url));
const fileFetch = async url => ({ ok: true, status: 200, json: async () => JSON.parse(await readFile(url, 'utf8')) });
const raw = Object.fromEntries(await Promise.all(V3_DOMAINS.map(async domain =>
  [domain, JSON.parse(await readFile(`${island}assets/learning-v3/data/${domain}.json`, 'utf8'))])));
resetBankCache();
const bank = await loadBankV3({ fetchFn: fileFetch });

test('learning v3 banks: five files load whole, ages 7-12, every age and difficulty in every subject', () => {
  const counts = {};
  for (const domain of V3_DOMAINS) {
    const { questions, rejected } = acceptBank(domain, raw[domain]);
    assert.deepEqual(rejected, [], domain + ' has no rejected question');
    assert.equal(questions.length, raw[domain].length);
    counts[domain] = questions.length;
    for (let age = MIN_AGE; age <= MAX_AGE; age++) for (const difficulty of [1, 2, 3]) {
      assert.ok(questions.some(q => q.age === age && q.difficulty === difficulty), `${domain} age ${age} difficulty ${difficulty}`);
    }
  }
  assert.deepEqual(counts, { math: 1054, hebrew: 962, english: 1080, science: 540, geo: 540 });
  assert.equal(bank.length, 4176);
  assert.ok(bank.every(q => q.age >= 7 && q.age <= 12), 'no age 6 question');
});

test('learning v3 banks: every question has four different options, one answer in range and a source', () => {
  const ids = new Set();
  for (const domain of V3_DOMAINS) for (const q of raw[domain]) {
    assert.equal(validQuestion(q), null, q.id);
    assert.equal(q.options.length, 4, q.id);
    assert.equal(new Set(q.options.map(normalizeOption)).size, 4, q.id + ' options differ');
    assert.equal(new Set(q.speech.options.map(o => JSON.stringify(o))).size, 4, q.id + ' spoken options differ');
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3, q.id);
    assert.ok(typeof q.source === 'string' && q.source.length > 8, q.id + ' source');
    assert.equal(ids.has(q.id), false, q.id + ' unique');
    ids.add(q.id);
  }
  // Numeric options never repeat a value in another form (3/4 and 0.75).
  for (const q of raw.math) assert.equal(validQuestion({ ...q }), null);
  assert.equal(validQuestion({ ...raw.math[0], options: ['3/4', '0.75', '1', '2'] }), 'equal values');
  assert.equal(validQuestion({ ...raw.math[0], options: ['1', '2', '3', ' 3 '] }), 'duplicate options');
  assert.equal(validQuestion({ ...raw.math[0], source: '' }), 'source');
  assert.equal(validQuestion({ ...raw.math[0], answer: 4 }), 'answer');
  assert.equal(validQuestion({ ...raw.math[0], options: raw.math[0].options.slice(0, 3) }), 'four options');
  assert.equal(validQuestion({ ...raw.math[0], age: 6 }), 'age');
  // Niqqud makes two options different (the niqqud and agreement questions ask exactly that).
  assert.notEqual(normalizeOption('יָפָה'), normalizeOption('יָפֶה'));
  // A bad record inside a file is left out, never shown.
  const { questions, rejected } = acceptBank('math', [raw.math[0], { ...raw.math[1], options: ['1', '1', '2', '3'] }, raw.math[0]]);
  assert.equal(questions.length, 1);
  assert.deepEqual(rejected.map(r => r[1]), ['duplicate options', 'duplicate id']);
});

test('learning v3 banks: the files on disk are exactly the derivation from the Codex deliveries, with nothing unverifiable', async () => {
  const { out, dropped } = await buildBanks();
  assert.deepEqual(dropped, []);
  for (const domain of V3_DOMAINS) assert.deepEqual(out[domain], raw[domain], domain + ' is up to date (node workout/island/tools/learning-v3-banks.mjs)');
  const audit = new Map((await readFile(`${island}design/learning-banks-audit-v1/verification/questions.jsonl`, 'utf8')).trim().split('\n').map(line => { const q = JSON.parse(line); return [q.id, q]; }));
  const removed = [...audit.values()].filter(q => q.outcome === 'removed');
  assert.equal(removed.length, 142);
  const live = new Set(bank.map(q => q.id));
  for (const q of removed) assert.equal(live.has(q.id), false, q.id + ' was removed by the audit');
  const unverifiable = removed.filter(q => q.reasons.some(r => /לא ניתן לאימות/.test(r.reason) || /unverif/i.test(r.code)));
  assert.ok(unverifiable.length >= 4, 'the audit marks its unverifiable questions');
  for (const q of bank.filter(q => audit.has(q.id))) {
    const a = audit.get(q.id);
    assert.ok(['valid', 'corrected'].includes(a.outcome), q.id);
    assert.equal(a.finalAnswer, raw[q.domain].find(r => r.id === q.id).answer, q.id + ' answer as audited');
  }
});

test('learning v3 selector: age filter (one year each side, clamped to 7-12) and no near repeat', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const age of [7, 9, 12]) {
    const selector = createAdaptiveSelector(bank, { age, random, domains: V3_DOMAINS });
    const seen = [];
    for (let i = 0; i < 200; i++) {
      const q = selector.select({ domains: [V3_DOMAINS[i % 5]] });
      assert.ok(Math.abs(q.age - age) <= 1, `age ${age} got ${q.age}`);
      assert.equal(seen.slice(-24).includes(q.id), false, 'no repeat within 24');
      seen.push(q.id);
      selector.record(q, { correct: random() < 0.7 });
    }
  }
  assert.deepEqual([4, 6, 7, 10, 12, 13].map(selectionAge), [7, 7, 7, 10, 12, 12]);
});

test('learning v3 arranger: the right answer stays right and its position is balanced', () => {
  let seed = 11;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const arrange = createArranger(random);
  const positions = [0, 0, 0, 0];
  for (let i = 0; i < 400; i++) {
    const q = bank[(i * 37) % bank.length], a = arrange(q);
    assert.equal(a.options[a.answer], q.options[q.answer], q.id);
    assert.equal(a.speech.options[a.answer], q.speech.options[q.answer], q.id + ' spoken answer');
    assert.deepEqual([...a.options].sort(), [...q.options].sort());
    assert.equal(a.id, q.id);
    positions[a.answer]++;
  }
  assert.ok(Math.max(...positions) - Math.min(...positions) <= 1, JSON.stringify(positions));
});

const data = await loadData(new URL('./', pathToFileURL(island)), async url => ({ ok: true, json: async () => JSON.parse(await readFile(url, 'utf8')) }));
const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };

test('learning v3 in the engine: a building round per subject, science and geo included, eight new questions', async () => {
  const engine = createEngine(data, { storage: store(), now: () => Date.UTC(2026, 10, 30, 12),
    installLearningV2: (e, context) => installLearningV3(e, { ...context, load: () => loadBankV3({ fetchFn: fileFetch }), random: () => 0.42 }) });
  engine.skipTutorial();
  const v3 = engine.learningV2;
  assert.equal(v3.setAge(9).ok, true);
  await v3.prepare();
  assert.equal(v3.startRound('general', 'logic').ok, false, 'a v2-only subject is not offered');
  for (const domain of V3_DOMAINS) {
    assert.equal(v3.startRound('general', domain).ok, true, domain);
    const seen = new Set(), positions = [0, 0, 0, 0];
    for (let i = 0; i < 8; i++) {
      const { question } = v3.current();
      assert.equal(question.domain, domain);
      assert.ok(question.age >= 8 && question.age <= 10);
      assert.equal(validQuestion({ ...question, speech: raw[domain].find(r => r.id === question.id).speech }), null);
      assert.equal(seen.has(question.id), false);
      seen.add(question.id);
      positions[question.answer]++;
      assert.equal(v3.answer(question.answer).correct, true);
      v3.advance();
    }
    assert.equal(v3.current(), null, 'round complete');
    assert.ok(Math.max(...positions) <= 3, JSON.stringify(positions));
  }
  assert.equal(typeof engine.state.learning.v2.adaptiveV3, 'object', 'v3 progress is saved beside v2, not over it');
  assert.equal(engine.state.learning.v2.adaptive, undefined);
});

test('learning v3 flag: off by default, ?learningV3=1 turns it on, the app imports it only then', async () => {
  assert.equal(learningV3On('?learningV3=1'), true);
  for (const search of ['', '?learningV3=0', '?learningV3', '?morningLearning=1', undefined]) assert.equal(learningV3On(search), false, String(search));
  const app = await readFile(`${island}app.mjs`, 'utf8');
  assert.match(app, /query\.get\('learningV3'\) === '1'\s*\n?\s*\? await import\('\.\/assets\/learning-v3\/src\/integration\.mjs/);
  assert.match(app, /learningV3\?\.installLearningV3 \?\? learningV2\?\.installLearningV2/);
  assert.match(app, /learningV3\?\.LearningV3Interface \?\? learningV2\?\.LearningV2Interface \?\? LearningInterface/);
  assert.deepEqual(Object.keys(DOMAIN_INFO), V3_DOMAINS);
  for (const station of Object.keys(STATION_FIRST)) {
    assert.deepEqual([...domainsFor(station)].sort(), [...V3_DOMAINS].sort());
    assert.equal(domainsFor(station)[0], STATION_FIRST[station]);
  }
  assert.equal(domainsFor('animals')[0], 'science');
  assert.equal(domainsFor('general')[0], 'geo');
});

test('learning v3 without the flag: the v2 runtime keeps its own banks and saves', async () => {
  const engine = createEngine(data, { storage: store(), now: () => Date.UTC(2026, 10, 30, 12),
    installLearningV2: (e, context) => installLearningV2(e, { ...context, load: async () => [{ id: 'g', domain: 'general', topic: 't', age: 9, difficulty: 2, options: ['א', 'ב', 'ג', 'ד'], answer: 1, followUps: {} }], random: () => 0 }) });
  engine.skipTutorial();
  const v2 = engine.learningV2;
  v2.setAge(9);
  await v2.prepare();
  assert.equal(v2.startRound('general', 'geo').ok, false, 'no domain override without v3');
  assert.equal(v2.startRound('general').ok, true);
  assert.equal(v2.current().question.answer, 1, 'v2 does not move answers');
  assert.equal(v2.answer(1).correct, true);
  assert.equal(typeof engine.state.learning.v2.adaptive, 'object');
  assert.equal(engine.state.learning.v2.adaptiveV3, undefined);
});

test('learning v3 size: the banks are measured, managed assets, and not part of the offline shell or any game pack', async () => {
  const manifest = JSON.parse(await readFile(`${island}offline-manifest.json`, 'utf8'));
  const listed = new Set([...manifest.core, ...manifest.shell, ...Object.values(manifest.games).flat()]);
  let bytes = 0;
  for (const domain of V3_DOMAINS) {
    const p = `assets/learning-v3/data/${domain}.json`;
    bytes += (await stat(`${island}${p}`)).size;
    assert.equal(isManagedPath('/workout/island/' + p), true, p);
    assert.equal(listed.has(p), false, p + ' loads lazily, only with the flag');
  }
  console.log('learning v3 banks MB', (bytes / 1048576).toFixed(2));
  assert.ok(bytes < 6 * 1048576, 'the five banks stay under 6 MB');
  assert.ok(listed.has('assets/learning-v3/src/integration.mjs') && listed.has('assets/learning-v3/src/bank.mjs'), 'the code is in the shell');
});
