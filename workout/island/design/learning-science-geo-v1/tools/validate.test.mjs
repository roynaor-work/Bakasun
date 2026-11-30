import assert from 'node:assert/strict';
import test from 'node:test';
import { loadFacts, readJson } from './catalog.mjs';
import { validate } from './validate.mjs';

const facts = loadFacts();
const sources = readJson('data/sources.json');
const original = {
  banks: { science: readJson('data/science.json'), geo: readJson('data/geo.json') },
  evidence: readJson('data/evidence.json'),
};

test('both banks pass the source and schema checks', () => {
  const result = validate(original.banks, original.evidence, sources, facts);
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.equal(result.documentedAnswers, 1080);
});

const cases = [
  ['wrong answer', ({ q }) => { q.answer = (q.answer + 1) % 4; }, /exactly one answer/],
  ['duplicate option', ({ q }) => { q.options[1] = q.options[0]; }, /duplicate options/],
  ['missing citation', ({ q, evidence }) => { delete evidence[q.id]; }, /missing documented source/],
  ['mismatched citation', ({ q, evidence }) => { evidence[q.id].locator = 'other locator'; }, /mismatched source/],
  ['unexpected schema field', ({ q }) => { q.source = 'extra'; }, /schema keys/],
  ['different question with the same prompt', ({ q, banks }) => { q.prompt = banks.science[1].prompt; }, /duplicate normalized prompt/],
  ['self link', ({ q }) => { q.followUps.correct = q.id; }, /must be another question/],
  ['unrelated speech text', ({ q }) => { q.speech.prompt = 'טקסט אחר'; }, /speech mapping/],
  ['unspoken number', ({ q }) => { q.hint = 'מספר 81'; }, /undocumented spoken numeral/],
  ['forbidden script', ({ q }) => { q.hint += String.fromCodePoint(0x0628); }, /forbidden or noncanonical text/],
  ['exclamation mark', ({ q }) => { q.hint += '!'; }, /forbidden or noncanonical text/],
  ['missing band coverage', ({ banks }) => { banks.science = banks.science.filter(q => q.age !== 7); }, /7: at least 150/],
];

for (const [label, mutate, expected] of cases) {
  test(`checker rejects ${label}`, () => {
    const { banks, evidence } = structuredClone(original);
    mutate({ q: banks.science[0], banks, evidence });
    const result = validate(banks, evidence, sources, facts);
    assert.equal(result.ok, false);
    assert.match(result.errors.join('\n'), expected);
  });
}
