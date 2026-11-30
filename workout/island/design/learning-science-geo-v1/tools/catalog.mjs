import { readFileSync } from 'node:fs';

export const ROOT = new URL('../', import.meta.url);
export const BASE = '6806a715a5507a62b6e07193e89c91b2519187be';
export const PREFIX = 'workout/island/design/learning-science-geo-v1/';
export const AGES = [7, 8, 9, 10, 11, 12];
export const DOMAINS = {
  science: { label: 'מדע וטבע', topics: {
    human: 'גוף האדם', animals: 'בעלי חיים', space: 'חלל', matter: 'חומרים וכוחות', environment: 'סביבה',
  } },
  geo: { label: 'גיאוגרפיה והיסטוריה', topics: {
    maps: 'מפות', continents: 'יבשות והעולם הפיזי', countries: 'מדינות', israel: 'גיאוגרפיה של ישראל', history: 'היסטוריה',
  } },
};
export const FIELDS = ['id', 'domain', 'topic', 'age', 'difficulty', 'prompt', 'options', 'answer', 'hint', 'explanation', 'speech', 'followUps'];
export const SPEECH_FIELDS = ['prompt', 'options', 'hint', 'explanation'];
export const MODES = ['identify', 'describe', 'apply'];

export function readJson(path) {
  return JSON.parse(readFileSync(new URL(path, ROOT), 'utf8'));
}

export function loadFacts() {
  const facts = new Map();
  for (const [domain, { topics }] of Object.entries(DOMAINS)) {
    for (const topic of Object.keys(topics)) {
      const text = readFileSync(new URL(`data/facts/${topic}.txt`, ROOT), 'utf8');
      const groups = text.trim().split(/^@ /mu).filter(Boolean);
      if (groups.length !== 9) throw new Error(`${topic}: expected nine groups`);
      for (const [index, group] of groups.entries()) {
        const [header, ...rows] = group.trim().split(/\r?\n/u);
        const [slug, source, locator, ...extra] = header.split('|');
        if (!slug || !source || !locator || extra.length || rows.length !== 4) {
          throw new Error(`${topic}: invalid group ${header}`);
        }
        const neighbors = rows.map((row, i) => {
          const [term, statement, scenario, ...extraFields] = row.split('|');
          if (!term || !statement || !scenario?.endsWith('?') || extraFields.length) {
            throw new Error(`${topic}/${slug} line ${i + 1}: invalid fact`);
          }
          return {
            key: `${topic}/${slug}/${i + 1}`, domain, topic, term, statement, scenario,
            source, locator, ageOffset: (index + i) % 2, difficulty: Math.floor(index / 3) + 1,
          };
        });
        for (const fact of neighbors) {
          if (facts.has(fact.key)) throw new Error(`duplicate fact ${fact.key}`);
          facts.set(fact.key, { ...fact, group: neighbors });
        }
      }
    }
  }
  return facts;
}
