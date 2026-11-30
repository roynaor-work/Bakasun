import { readFileSync, writeFileSync } from 'node:fs';
import { AGES, DOMAINS, MODES, ROOT, loadFacts, readJson } from './catalog.mjs';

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

const statementText = ({ statement }) => statement[0].toUpperCase() + statement.slice(1);
const points = ['א', 'ב', 'ג', 'ד'];
const years = {
  1825: 'אלף שמונה מאות עשרים וחמש', 1876: 'אלף שמונה מאות שבעים ושש',
  1895: 'אלף שמונה מאות תשעים וחמש', 1890: 'אלף שמונה מאות ותשעים',
  1903: 'אלף תשע מאות ושלוש', 1909: 'אלף תשע מאות ותשע', 1925: 'אלף תשע מאות עשרים וחמש',
  1930: 'אלף תשע מאות ושלושים', 1936: 'אלף תשע מאות שלושים ושש',
  1949: 'אלף תשע מאות ארבעים ותשע', 1969: 'אלף תשע מאות שישים ותשע',
  1973: 'אלף תשע מאות שבעים ושלוש', 1990: 'אלף תשע מאות ותשעים',
  2023: 'אלפיים עשרים ושלוש',
  1793: 'אלף שבע מאות תשעים ושלוש', 1759: 'אלף שבע מאות חמישים ותשע',
  1870: 'אלף שמונה מאות ושבעים', 1846: 'אלף שמונה מאות ארבעים ושש',
  1889: 'אלף שמונה מאות שמונים ותשע', 1931: 'אלף תשע מאות שלושים ואחת',
  1976: 'אלף תשע מאות שבעים ושש', 1896: 'אלף שמונה מאות תשעים ושש',
  1964: 'אלף תשע מאות שישים וארבע', 1992: 'אלף תשע מאות תשעים ושתיים',
  1924: 'אלף תשע מאות עשרים וארבע', 1957: 'אלף תשע מאות חמישים ושבע',
  1965: 'אלף תשע מאות שישים וחמש', 1882: 'אלף שמונה מאות שמונים ושתיים',
  2021: 'אלפיים עשרים ואחת',
};
const spoken = text => text
  .replace(/־(?=[0-9])/gu, ' ')
  .replace(/\d+/gu, year => years[year] ?? year)
  .replace(/[־–—]/gu, ' ')
  .replace(/:/gu, ',')
  .replace(/[׳״]/gu, '')
  .replace(/\s+/gu, ' ')
  .trim();

function makeQuestion(fact, age, serial, mode) {
  const describe = mode === 'describe';
  const prompt = {
    identify: `מה מתאים לתיאור? ${statementText(fact)}.`,
    describe: `איזה תיאור מתאים לשם ${fact.term}?`,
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
  const explanation = `${fact.term}: ${fact.statement}.`;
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
  const samples = AGES.flatMap(age => Object.entries(DOMAINS).flatMap(([domain, info], domainIndex) =>
    Object.entries(info.topics).map(([topic, label], topicIndex) => {
      const eligible = banks[domain].filter(q => q.age === age && q.topic === topic);
      const difficulty = 1 + (age + topicIndex + domainIndex) % 3;
      const matching = eligible.filter(q => q.difficulty === difficulty);
      const q = matching[(age + topicIndex) % matching.length];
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
