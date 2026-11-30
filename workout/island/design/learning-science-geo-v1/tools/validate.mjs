// Adapted from the Hebrew question-bank validator. See LICENSES.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { AGES, BASE, DOMAINS, FIELDS, MODES, PREFIX, ROOT, SPEECH_FIELDS, loadFacts, readJson } from './catalog.mjs';
import { spoken } from './language.mjs';

const sameKeys = (object, keys) => object && typeof object === 'object' && !Array.isArray(object)
  && Object.keys(object).sort().join('|') === [...keys].sort().join('|');
const canonical = text => text.normalize('NFC').replace(/[\u0591-\u05C7]/gu, '').replace(/\s+/gu, ' ').trim();
const forbidden = /[!！\p{Script_Extensions=Arabic}\u202A-\u202E\u2066-\u2069]/u;
const speechChars = /[^א-ת\u05b0-\u05bc\u05c1\u05c2\u05c7\s.,?]/u;
const nonblank = text => typeof text === 'string' && Boolean(text.trim());
const validSource = source => sameKeys(source, ['publisher', 'work', 'reference'])
  && Object.values(source).every(nonblank);

function count(metrics, q) {
  const { domain, age, topic, difficulty } = q;
  if (!AGES.includes(age) || !Object.hasOwn(DOMAINS, domain) || !Object.hasOwn(DOMAINS[domain].topics, topic) ||
    ![1, 2, 3].includes(difficulty)) return;
  const band = metrics.ages[age];
  band.total++;
  band.domains[domain]++;
  band.difficulties[difficulty - 1]++;
  band.matrix[topic][difficulty - 1]++;
  if (typeof q.prompt === 'string') band.maxPrompt = Math.max(band.maxPrompt, [...q.prompt].length);
}

function checkEvidence(q, proof, context, fail) {
  const { facts, sources, usage } = context;
  if (!sameKeys(proof, ['fact', 'mode', 'source', 'locator'])) {
    fail(q.id, 'missing documented source');
    return false;
  }
  const fact = facts.get(proof.fact);
  if (!fact || !validSource(sources[proof.source]) || proof.source !== fact.source || proof.locator !== fact.locator) {
    fail(q.id, 'unresolved or mismatched source');
    return false;
  }
  const mode = MODES[Math.floor((q.age - 7) / 2)];
  if (q.domain !== fact.domain || q.topic !== fact.topic || q.difficulty !== fact.difficulty ||
      (q.age - 7) % 2 !== fact.ageOffset || proof.mode !== mode) {
    fail(q.id, 'source classification');
    return false;
  }
  const useKey = `${fact.key}/${mode}`;
  if (usage.has(useKey)) fail(q.id, 'duplicate fact/mode certificate');
  usage.add(useKey);
  const describe = mode === 'describe';
  const field = describe ? 'statement' : 'term';
  const expected = fact[field];
  const expectedPrompt = {
    identify: `מה מתאים לתיאור? ${fact.statement}.`,
    describe: `בנושא ${DOMAINS[fact.domain].topics[fact.topic]}, איזה תיאור מתאים ל״${fact.term}״?`,
    apply: fact.scenario,
  }[mode];
  if (q.prompt !== expectedPrompt || q.explanation !== `${fact.term} — ${fact.statement}.`) {
    fail(q.id, 'prompt or explanation does not match authored fact');
  }
  const answerMatches = q.options.filter(option => canonical(option) === canonical(expected));
  const alternatives = new Set(fact.group.map(neighbor => canonical(neighbor[field])));
  if (q.options.some(option => !alternatives.has(canonical(option)))) fail(q.id, 'option outside authored group');
  if (answerMatches.length !== 1 || q.options[q.answer] !== expected) {
    fail(q.id, 'expected exactly one answer matching the authored fact');
    return false;
  }
  return true;
}

export function validate(banks, evidence, sources, facts = loadFacts()) {
  const errors = [];
  const fail = (id, msg) => errors.push(`${id}: ${msg}`);
  const metrics = {
    total: 0, documentedAnswers: 0, authoredFacts: facts.size, sourceRecords: Object.keys(sources).length,
    answerPositions: [0, 0, 0, 0],
    ages: Object.fromEntries(AGES.map(age => [age, {
      total: 0, domains: { science: 0, geo: 0 }, difficulties: [0, 0, 0], maxPrompt: 0,
      matrix: Object.fromEntries(Object.values(DOMAINS).flatMap(d => Object.keys(d.topics)).map(t => [t, [0, 0, 0]])),
    }])),
  };
  const ids = new Map(), prompts = new Set(), usage = new Set();
  for (const [domain, info] of Object.entries(DOMAINS)) {
    const bank = banks[domain];
    if (!Array.isArray(bank)) {
      fail(domain, 'expected an array');
      continue;
    }
    metrics.total += bank.length;
    for (const q of bank) {
      if (!q || typeof q !== 'object') {
        fail(domain, 'invalid question');
        continue;
      }
      const id = q.id ?? 'missing-id';
      if (!sameKeys(q, FIELDS)) fail(id, 'schema keys');
      if (typeof id !== 'string' || !/^(?:science|geo)-(?:[7-9]|1[0-2])-[0-9]{3}$/u.test(id) ||
          !AGES.includes(q.age) || !id.startsWith(`${domain}-${q.age}-`)) fail(id, 'id format');
      if (ids.has(id)) fail(id, 'duplicate id');
      ids.set(id, q);
      if (q.domain !== domain) fail(id, 'domain');
      if (!AGES.includes(q.age)) fail(id, 'age');
      if (!Object.hasOwn(info.topics, q.topic)) fail(id, 'topic');
      if (![1, 2, 3].includes(q.difficulty)) fail(id, 'difficulty');
      count(metrics, q);
      if (!Array.isArray(q.options) || q.options.length !== 4 || !q.options.every(nonblank)) {
        fail(id, 'four string options required');
        continue;
      }
      if (new Set(q.options.map(canonical)).size !== 4) fail(id, 'duplicate options');
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) fail(id, 'answer index');
      else metrics.answerPositions[q.answer]++;
      const speech = q.speech;
      if (!sameKeys(speech, SPEECH_FIELDS) || !Array.isArray(speech.options) || speech.options.length !== 4) {
        fail(id, 'speech schema');
        continue;
      }
      const displayFields = [q.prompt, q.hint, q.explanation, ...q.options];
      const spokenFields = [speech.prompt, speech.hint, speech.explanation, ...speech.options];
      for (const value of [...displayFields, ...spokenFields]) {
        if (!nonblank(value)) fail(id, 'nonempty text required');
        else if (value.normalize('NFC') !== value || forbidden.test(value)) fail(id, 'forbidden or noncanonical text');
      }
      for (const [i, value] of spokenFields.entries()) {
        if (typeof value !== 'string' || speechChars.test(value)) fail(id, 'unspoken symbol in speech');
        try {
          if (nonblank(displayFields[i]) && value !== spoken(displayFields[i])) fail(id, 'speech mapping');
        } catch {
          fail(id, 'undocumented spoken numeral');
        }
      }
      if (typeof q.prompt === 'string') {
        const normalized = canonical(q.prompt);
        if (prompts.has(normalized)) fail(id, 'duplicate normalized prompt');
        prompts.add(normalized);
        if ([...q.prompt].length > (q.age <= 8 ? 120 : 240)) fail(id, 'prompt exceeds age length limit');
      }
      if (checkEvidence(q, evidence[id], { facts, sources, usage }, fail)) metrics.documentedAnswers++;
    }
  }
  for (const [id, q] of ids) {
    if (!sameKeys(q.followUps, ['correct', 'incorrect'])) {
      fail(id, 'followUps schema');
      continue;
    }
    for (const branch of ['correct', 'incorrect']) {
      const target = ids.get(q.followUps[branch]);
      if (!target) {
        fail(id, `missing followUp ${branch}`);
        continue;
      }
      if (target.id === id || target.age !== q.age || target.topic !== q.topic || target.domain !== q.domain) {
        fail(id, `followUp ${branch} must be another question of same age, topic and domain`);
      }
      const expected = branch === 'correct' ? Math.min(q.difficulty + 1, 3) : Math.max(q.difficulty - 1, 1);
      if (target.difficulty !== expected) fail(id, `followUp ${branch} difficulty`);
    }
  }
  if (metrics.total < 1000) fail('banks', 'at least 1000 questions required');
  for (const [age, band] of Object.entries(metrics.ages)) {
    if (band.total < 150) fail(age, 'at least 150 questions required');
    for (const [topic, counts] of Object.entries(band.matrix)) {
      if (counts.some(n => n !== 6)) fail(`${age}/${topic}`, 'expected six questions per difficulty');
    }
  }
  if (metrics.answerPositions.some(n => n !== metrics.total / 4)) fail('banks', 'unbalanced answer positions');
  if (usage.size !== facts.size * MODES.length) fail('evidence', 'incomplete authored fact coverage');
  for (const id of Object.keys(evidence)) if (!ids.has(id)) fail(id, 'orphan evidence');
  return { ok: errors.length === 0, ...metrics, errors };
}

function checkPackage() {
  let files = 0, bytes = 0;
  const errors = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const name = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(name);
      else if (!entry.isFile() || !/\.(?:mjs|md|html|json|py|txt)$/u.test(name)) errors.push(`unexpected asset: ${name}`);
      else {
        files++;
        bytes += fs.statSync(name).size;
        if (/\p{Script_Extensions=Arabic}/u.test(fs.readFileSync(name, 'utf8'))) errors.push(`forbidden script: ${name}`);
      }
    }
  }
  walk(fileURLToPath(ROOT));
  if (files > 40) errors.push(`file cap: ${files}`);
  if (bytes > 12_000_000) errors.push(`size cap: ${bytes}`);
  return { files, bytes, errors };
}

function checkGit() {
  const cwd = fileURLToPath(new URL('../../../../', ROOT));
  const git = args => execFileSync('git', args, { cwd, encoding: 'utf8' });
  git(['merge-base', '--is-ancestor', BASE, 'HEAD']);
  const diff = git(['diff', '--no-renames', '--name-status', '-z', BASE, '--']).split('\0');
  const errors = [];
  for (let i = 0; i + 1 < diff.length; i += 2) {
    if (diff[i] !== 'A' || !diff[i + 1].startsWith(PREFIX)) errors.push(`out of scope: ${diff[i]} ${diff[i + 1]}`);
  }
  const untracked = git(['ls-files', '--others', '--exclude-standard', '-z']).split('\0').filter(Boolean);
  for (const name of untracked) if (!name.startsWith(PREFIX)) errors.push(`untracked outside scope: ${name}`);
  return errors;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const banks = Object.fromEntries(Object.keys(DOMAINS).map(d => [d, readJson(`data/${d}.json`)]));
    const report = validate(banks, readJson('data/evidence.json'), readJson('data/sources.json'));
    const pkg = checkPackage();
    report.package = { files: pkg.files, bytes: pkg.bytes };
    report.sha256 = Object.fromEntries(Object.keys(DOMAINS).map(domain => {
      const bytes = fs.readFileSync(new URL(`data/${domain}.json`, ROOT));
      return [domain, createHash('sha256').update(bytes).digest('hex')];
    }));
    report.errors.push(...pkg.errors);
    if (!process.argv.includes('--no-git')) report.errors.push(...checkGit());
    report.ok = report.errors.length === 0;
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.ok ? 0 : 1;
  } catch (error) {
    console.error(error.stack);
    process.exitCode = 1;
  }
}
