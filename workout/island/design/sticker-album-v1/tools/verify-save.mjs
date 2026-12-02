import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initialActivity } from '../../../activity/state.mjs';
import { recordStageWin } from '../../../activity/progress.mjs';
import { createEngine } from '../../../engine/engine.mjs';
import { loadData } from '../../../engine/load-data.mjs';
import { CURRENT_VERSION, STORAGE_KEY, exportWorld, importWorld, migrateSave } from '../../../engine/persistence.mjs';
import { OPEN_STAGES_KEY, readOpenStars, recordOpenStars } from '../../../kids-tonight.mjs';
import { applyRace, createLeague, HISTORY_CAP, LEAGUE_IDS } from '../../../minigames/racing-league-core.mjs';
import { eligibleIds } from './eligibility.mjs';

const loadJson = async url => JSON.parse(await readFile(url, 'utf8'));
const manifest = await loadJson(new URL('../achievements.json', import.meta.url));
const data = await loadData(new URL('../../../', import.meta.url), async url => ({
  ok: true, json: () => loadJson(url),
}));
const activeKeys = Object.keys(data.config.minigameLevels);
const missionIds = data.missions.map(row => row.id);
const cityGoals = data.city.goals.map(row => row.id);
const cache = new Map();
const storage = { setItem: (key, value) => cache.set(key, value), getItem: key => cache.get(key) ?? null };
const now = 1794000000000;
const engine = createEngine(data, { storage, now: () => now });
const empty = eligibleIds(manifest, engine.state);
assert.deepEqual(empty, []);
assert.deepEqual(eligibleIds(manifest, null), []);
assert.equal(manifest.save.key, STORAGE_KEY);
assert.equal(manifest.save.verifiedVersion, CURRENT_VERSION);
assert.equal(manifest.save.optionalEarlyStarsKey, OPEN_STAGES_KEY);

let conditionPaths = 0;
let boundaryChecks = 0;
function sample(rule, increment) {
  switch (rule.op) {
    case 'atLeast': return rule.minimum + increment;
    case 'contains': return increment < 0 ? [] : [rule.value];
    case 'uniqueCount': {
      assert.deepEqual(rule.values, missionIds);
      return [...rule.values.slice(0, rule.minimum + increment), 'unknown-mission', rule.values[0]];
    }
    case 'stageCount': return Array(rule.minimum + increment).fill(rule.minimumStars);
    case 'raceCount': return [
      ...Array.from({ length: rule.minimum + increment }, () => ({ place: rule.maximumPlace })),
      { place: rule.maximumPlace + 1 }, { place: 0 }, { place: '1' },
    ];
    default: throw new Error(rule.op);
  }
}

function input(path, value) {
  return path.reduceRight((nested, key) => ({ [key]: nested }), value);
}

for (const theme of manifest.pages) {
  if (theme.game) {
    assert.ok(activeKeys.includes(theme.game));
    assert.equal(theme.stageCount, data.config.minigames[theme.game].levels.length);
  }
}

for (const sticker of manifest.stickers) {
  const theme = manifest.pages.find(page => page.id === sticker.page);
  for (const rule of sticker.condition.any || [sticker.condition]) {
    const [key, selector] = rule.path;
    assert.ok(Object.hasOwn(engine.state, key), sticker.id);
    if (['minigameWins', 'minigameProgress'].includes(key)) assert.equal(selector, theme.game);
    if (rule.op === 'contains') assert.ok((key === 'city' ? cityGoals : missionIds).includes(rule.value));
    if (rule.op === 'stageCount') assert.ok(rule.minimum <= theme.stageCount);
    if (rule.op === 'raceCount') assert.ok(rule.minimum <= HISTORY_CAP && rule.maximumPlace <= LEAGUE_IDS.length);
    conditionPaths += 1;
    for (const delta of [-1, 0, 1]) {
      assert.equal(eligibleIds(manifest, input(rule.path, sample(rule, delta))).includes(sticker.id),
        delta >= 0, `${sticker.id}: ${rule.op}, delta ${delta}`);
      boundaryChecks += 1;
    }
  }
}

const primary = structuredClone(engine.state);
const expectedSoccer = ['soccer.ball', 'soccer.boot', 'soccer.goal', 'soccer.corner-flag'];
primary.minigameWins.soccer = 1;
recordStageWin(primary, data, 'soccer', 1, 2);
assert.deepEqual(eligibleIds(manifest, primary), ['soccer.ball', 'soccer.goal']);
recordOpenStars(storage, 'soccer', 1, 3);
recordOpenStars(storage, 'soccer', 2, 1);
recordOpenStars(storage, 'soccer', 99, 3);
const early = readOpenStars(storage);
assert.deepEqual(eligibleIds(manifest, primary, early), expectedSoccer);
assert.deepEqual(eligibleIds(manifest, primary, { soccer: { 1: 3, 99: 3 } }),
  ['soccer.ball', 'soccer.goal', 'soccer.corner-flag'], 'Same stage counts once and out-of-range stages are ignored');
assert.deepEqual(eligibleIds(manifest, primary, { soccer: { 2: '3' } }), ['soccer.ball', 'soccer.goal']);
const simulatedOld = structuredClone(primary);
simulatedOld.version = 18;
delete simulatedOld.islandRacingLeague;
const migrated = migrateSave(simulatedOld, data, engine.registry);
assert.ok(migrated.ok);
assert.deepEqual(eligibleIds(manifest, migrated.state, early), expectedSoccer);

const raceSave = structuredClone(engine.state);
raceSave.islandRacingLeague = createLeague();
const grid = Array.from({ length: LEAGUE_IDS.length - 1 }, (_, index) => `ai-${index + 1}`);
applyRace(raceSave.islandRacingLeague, { order: [...grid, 'player'] });
assert.deepEqual(eligibleIds(manifest, raceSave), ['racing.tire']);
applyRace(raceSave.islandRacingLeague, { order: ['player', ...grid] });
assert.deepEqual(eligibleIds(manifest, raceSave), ['racing.tire', 'racing.helmet', 'racing.finish-flag', 'racing.circuit']);
const roundTrip = migrateSave(JSON.parse(exportWorld(raceSave)), data, engine.registry);
assert.ok(roundTrip.ok);
assert.deepEqual(eligibleIds(manifest, roundTrip.state), eligibleIds(manifest, raceSave));

const merged = importWorld(exportWorld(primary), engine.state, data, engine.registry);
assert.ok(merged.ok);
assert.deepEqual(eligibleIds(manifest, merged.state), ['soccer.ball', 'soccer.goal']);

const legacyVersions = [];
for (const name of ['save-v8.json', 'save-v12.json', 'save-v15.json']) {
  const fixture = await loadJson(new URL(`../../../../../tests/fixtures/${name}`, import.meta.url));
  const before = JSON.stringify(fixture);
  const loaded = migrateSave(fixture, data, engine.registry);
  assert.ok(loaded.ok, name);
  const matched = eligibleIds(manifest, loaded.state);
  assert.equal(new Set(matched).size, matched.length);
  assert.equal(JSON.stringify(fixture), before, 'migration or evaluation mutated a fixture');
  legacyVersions.push({ version: fixture.version, eligible: matched.length });
}
assert.deepEqual(initialActivity(data, now).minigameWins, {});
const output = { schema: CURRENT_VERSION, predicatesChecked: conditionPaths, boundaryChecks, blankSaveEligible: 0,
  legacyVersions, simulatedV18Migration: true, leagueFinishAndWin: true,
  saveRoundTrip: true, mergedImport: true, earlyStarsDeduplicated: true };
console.log(JSON.stringify(output, null, 2));
