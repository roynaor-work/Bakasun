import { readFileSync, writeFileSync } from 'node:fs';
import { AGES, DOMAINS, MODES, ROOT, loadFacts, readJson } from './catalog.mjs';
import { spoken } from './language.mjs';

const HINTS = {
  human: 'חפשו התאמה בין החלק בגוף לתפקיד שלו.',
  animals: 'חשבו איזו תכונה מבדילה בין האפשרויות.',
  space: 'חפשו את הפרט שעוזר לזהות גוף, מקום או תופעה בחלל.',
  matter: 'חשבו מה נמצא במצב הזה או מה השתנה בתיאור.',
  environment: 'חפשו בתיאור מי או מה גורם לשינוי.',
  maps: 'חפשו את הכיוון, המיקום או הסימון שבתיאור.',
  continents: 'השתמשו במקום הנוסף שבתיאור כדי לזהות את האזור.',
  countries: 'חפשו רמז על המיקום של המדינה או העיר.',
  israel: 'חפשו בתיאור רמז כמו יישוב קרוב, ים או נחל.',
  history: 'השוו את המקום, התקופה או המטרה שמתוארים.',
};

const points = ['א', 'ב', 'ג', 'ד'];

function makeQuestion(fact, age, serial, mode) {
  const describe = mode === 'describe';
  const prompt = {
    identify: `מה מתאים לתיאור? ${fact.statement}.`,
    describe: `בנושא ${DOMAINS[fact.domain].topics[fact.topic]}, איזה תיאור מתאים ל״${fact.term}״?`,
    apply: fact.scenario,
  }[mode];
  const answers = fact.group.map(entry => describe ? entry.statement : entry.term);
  const correctItem = describe ? fact.statement : fact.term;
  const answer = (serial + age + (fact.domain === 'geo' ? 2 : 0)) % 4;
  const alternatives = answers.filter(option => option !== correctItem);
  const offset = Math.floor((serial + age) / 4) % alternatives.length;
  const options = [...alternatives.slice(offset), ...alternatives.slice(0, offset)];
  options.splice(answer, 0, correctItem);
  const hint = HINTS[fact.topic];
  const explanation = `${fact.term} — ${fact.statement}.`;
  return {
    id: `${fact.domain}-${age}-${String(serial).padStart(3, '0')}`,
    domain: fact.domain, topic: fact.topic, age, difficulty: fact.difficulty, prompt, options, answer,
    hint, explanation, speech: {
      prompt: spoken(prompt), options: options.map(spoken), hint: spoken(hint), explanation: spoken(explanation),
    }, followUps: {},
  };
}

function addFollowUps(items) {
  const byTopic = Map.groupBy(items, q => q.topic);
  for (const rows of byTopic.values()) {
    const levels = Map.groupBy(rows, q => q.difficulty);
    for (const [i, q] of rows.entries()) {
      const correct = levels.get(Math.min(q.difficulty + 1, 3)).filter(item => item !== q);
      const incorrect = levels.get(Math.max(q.difficulty - 1, 1)).filter(item => item !== q);
      q.followUps.correct = correct[i % correct.length].id;
      q.followUps.incorrect = incorrect[i % incorrect.length].id;
    }
  }
}

function makeBanks(facts) {
  const banks = Object.fromEntries(Object.keys(DOMAINS).map(domain => [domain, []]));
  const evidence = {};
  for (const domain of Object.keys(banks)) {
    for (const age of AGES) {
      const mode = MODES[Math.floor((age - 7) / 2)];
      const eligible = [...facts.values()].filter(fact => fact.domain === domain && fact.ageOffset === (age - 7) % 2);
      const items = eligible.map((fact, i) => {
        const question = makeQuestion(fact, age, i + 1, mode);
        evidence[question.id] = { fact: fact.key, mode, source: fact.source, locator: fact.locator };
        return question;
      });
      addFollowUps(items);
      banks[domain].push(...items);
    }
  }
  return { banks, evidence };
}

function makePreview({ banks, evidence }, facts) {
  const sources = readJson('data/sources.json');
  const domains = Object.entries(DOMAINS);
  const samples = AGES.flatMap(age => [1, 1, 2, 2, 3].flatMap((difficulty, topicIndex) =>
    domains.map(([domain, info]) => {
      const [topic, label] = Object.entries(info.topics)[topicIndex];
      const matching = banks[domain].filter(q => q.age === age && q.topic === topic && q.difficulty === difficulty);
      const q = matching[(age - 7 + topicIndex) % matching.length];
      const { source, locator, fact } = evidence[q.id];
      return {
        id: q.id, age, domain, topic: label, difficulty: q.difficulty, prompt: q.prompt,
        options: q.options, answer: q.answer, explanation: q.explanation, hint: q.hint,
        source: `${sources[source].publisher}, ${sources[source].work} · ${locator} · ${facts.get(fact).term}`,
      };
    })));
  const template = readFileSync(new URL('tools/sample-template.html', ROOT), 'utf8');
  const payload = JSON.stringify(samples).replace(/</gu, '\\u003c');
  return template.replace('/* BANK_SAMPLES */', () => payload)
    .replace('/* BANK_AGES */', () => JSON.stringify(AGES))
    .replace('/* CHOICE_LABELS */', () => JSON.stringify(points));
}

const facts = loadFacts();
const output = makeBanks(facts);
const files = {
  'data/science.json': JSON.stringify(output.banks.science, null, 2) + '\n',
  'data/geo.json': JSON.stringify(output.banks.geo, null, 2) + '\n',
  'data/evidence.json': JSON.stringify(output.evidence, null, 2) + '\n',
  'sample.html': makePreview(output, facts),
};
const check = process.argv.includes('--check');
for (const [path, content] of Object.entries(files)) {
  const url = new URL(path, ROOT);
  if (check) {
    if (readFileSync(url, 'utf8') !== content) {
      console.error(`${path}: regeneration differs`);
      process.exitCode = 1;
    }
  } else {
    writeFileSync(url, content);
  }
}
