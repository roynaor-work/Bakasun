// v25.13 (05/12/2026): three Codex packages behind URL flags that are off by default: ?kitsV2=1 (design/kits-v2-home-away),
// ?gaitV2=1 (design/locomotion-gait-v1) and ?simpleCity=1 (design/simple-city-v1). Here: the flags, the kits route and precedence
// table, the runtime copies, the availability policy, the simple-city launch plan and the code paths that must stay as they were without a flag.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {kitsV2Enabled, kitsRoute, matchKits, catalogIdFor, athleteKitV2, HOOPS_TO_CATALOG} from '../workout/island/minigames/kits-v2.mjs';
import {compareKits} from '../workout/island/minigames/kits-v2/resolve-kits.mjs';
import {TEAMS as HOOPS_TEAMS} from '../workout/island/minigames/hoops-league.mjs';
import {gaitEnabled} from '../workout/island/minigames/gait-v2.mjs';
import {simpleCityEnabled, planLaunch, cityAvailability, venues} from '../workout/island/ui/simple-city/city-model.mjs';
import {gameAvailability, setAvailabilityPolicy} from '../workout/island/activity/availability.mjs';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../workout/island');
const read = file => readFile(path.join(island, file), 'utf8');
const manifest = JSON.parse(await read('offline-manifest.json'));

test('flags: all three are off unless =1', () => {
  for (const s of ['', '?kitsV2=0', '?kitsV2=true', '?kitsV1=1']) assert.equal(kitsV2Enabled(s), false, s);
  for (const s of ['', '?gaitV2=0', '?gaitV2=yes', '?hoopsFootContact=1&motionBlend=1']) assert.equal(gaitEnabled(s), false, s);
  for (const s of ['', '?simpleCity=0', '?simpleCity=true']) assert.equal(simpleCityEnabled(s), false, s);
  assert.equal(kitsV2Enabled('?kitsV2=1'), true);
  assert.equal(gaitEnabled('?gaitV2=1'), true);
  assert.equal(simpleCityEnabled('?simpleCity=1'), true);
});

test('kits v2: the route follows the precedence table of INTEGRATION.md', () => {
  assert.equal(kitsRoute(''), 'base');
  assert.equal(kitsRoute('?kitsV2=0'), 'base');
  assert.equal(kitsRoute('?kitsV1Pair=4'), 'base');
  assert.equal(kitsRoute('?kitsV1=1&kitsV1Pair=4'), 'v1');
  assert.equal(kitsRoute('?kitsV2=1'), 'v2');
  assert.equal(kitsRoute('?kitsV2=1&kitsV1=1&kitsV1Pair=4'), 'v2');
  // simulated failure of v2: the whole pair goes to v1 when it is on, otherwise to the base
  assert.equal(kitsRoute('?kitsV2=1&kitsV1=1', {probe: () => null}), 'v1');
  assert.equal(kitsRoute('?kitsV2=1', {probe: () => null}), 'base');
  assert.equal(matchKits('soccer', ['a', 'b'], {resolve: () => { throw new Error('broken'); }}), null);
});

test('kits v2: every hoops pairing and every soccer opponent resolves, both sides pass the contrast check, keepers in soccer only', () => {
  assert.deepEqual(Object.keys(HOOPS_TO_CATALOG).sort(), HOOPS_TEAMS.map(t => t.id).sort());
  for (const a of HOOPS_TEAMS) for (const b of HOOPS_TEAMS) {
    if (a === b) continue;
    for (const hostIndex of [0, 1]) {
      const m = matchKits('hoops', [a.id, b.id], {hostIndex});
      assert.ok(m, a.id + ' v ' + b.id);
      assert.notEqual(m.clubs[0], m.clubs[1]);
      assert.equal(m.keepers, null);
      assert.equal(compareKits(m.kits[0], m.kits[1]).passed, true);
      assert.equal(m.kits[hostIndex].teamId, m.clubs[hostIndex]);
    }
  }
  for (const n of [0, 1, 2, 11, 16, 21, 26, 30]) {
    const m = matchKits('soccer', [{id: 'islandTeam', nameId: 'team.default'}, {nameId: n < 3 ? 'minigame.soccer.opponent.' + n : 'soccer.campaign.opponent.' + n}]);
    assert.ok(m);
    assert.equal(m.clubs[0], 'squall');
    assert.equal(compareKits(m.kits[0], m.kits[1]).passed, true);
    assert.equal(m.keepers.length, 2);
    assert.ok(m.keepers.every(k => k.tone === 'keeper'));
  }
  // the mapping is stable: the same key always gives the same club, and an avoided club is never returned
  assert.equal(catalogIdFor('soccer.campaign.opponent.17'), catalogIdFor('soccer.campaign.opponent.17'));
  assert.notEqual(catalogIdFor('waves', 'squall'), 'squall');
  const kit = athleteKitV2(matchKits('hoops', ['waves', 'stars']).kits[0], 'basketball');
  assert.deepEqual(Object.keys(kit).sort(), ['bootAccent', 'boots', 'primary', 'secondary', 'shorts', 'shortsTrim', 'socks', 'socksTrim', 'style'].sort());
});

test('kits v2 and gait v2 and simple city: runtime copies are in the offline shell and match the design modules', async () => {
  for (const file of ['minigames/kits-v2.mjs', 'minigames/kits-v2/colors.mjs', 'minigames/kits-v2/teams.mjs', 'minigames/kits-v2/resolve-kits.mjs', 'minigames/gait-v2.mjs',
    'ui/simple-city.mjs', 'ui/simple-city/city-model.mjs', 'ui/simple-city/city-view.mjs', 'ui/simple-city/art.mjs', 'ui/simple-city/city.css'])
    assert.ok(manifest.shell.includes(file), file);
  // v25.14 (simple-city-v2): city-view.mjs reads the refusal reason to say "העונה הסתיימה"; those three edits are undone before the comparison.
  const strip = text => text.replace(/\?v=island-v2-\d+-\d+/g, '').replace('let started = false, reason = null;', 'let started = false;')
    .replace('\n        reason = response?.reason ?? null;', '').replace(/\n +\/\/ v25\.14: simple-city-v2 refuses[^\n]*\n( +)feedback\.textContent = reason === 'simpleCityV2\.seasonEnded' \? 'העונה הסתיימה' : /, "\n$1feedback.textContent = ");
  for (const [runtime, design] of [['minigames/kits-v2/colors.mjs', 'design/kits-v2-home-away/colors.mjs'], ['minigames/kits-v2/teams.mjs', 'design/kits-v2-home-away/teams.mjs'],
    ['minigames/kits-v2/resolve-kits.mjs', 'design/kits-v2-home-away/resolve-kits.mjs'], ['minigames/gait-v2.mjs', 'design/locomotion-gait-v1/tools/gait-v2.mjs'],
    ['ui/simple-city/city-model.mjs', 'design/simple-city-v1/city-model.mjs'], ['ui/simple-city/city-view.mjs', 'design/simple-city-v1/city-view.mjs'], ['ui/simple-city/art.mjs', 'design/simple-city-v1/art.mjs']])
    assert.equal(strip(await read(runtime)), strip(await read(design)), runtime);
  // the scoped copy of the stylesheet never styles the page outside #simple-city
  const css = await read('ui/simple-city/city.css');
  for (const rule of css.replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{}]+(?=\{)/g)) {
    const sel = rule.trim();
    if (sel.startsWith('@media')) continue;
    for (const part of sel.split(',')) assert.match(part.trim(), /^(#simple-city|html\[data-simple-city=|\.simple-city-back)/, part);
  }
});

test('simple city: the stage is the one reached in the save, tennis and hoops get the easy preset, nothing is planted', () => {
  assert.equal(venues.length, 10);
  for (const v of venues) assert.deepEqual({...planLaunch(v.id, null)}, {id: v.id, stage: 1, ...(['tennis', 'streetSlam'].includes(v.id) ? {difficulty: 'easy'} : {})});
  const save = {minigameProgress: {soccer: {stage: 7}, alpineRush: {stage: 9}, boarDefense: {stage: 4}}};
  const before = JSON.stringify(save);
  assert.equal(planLaunch('soccer', save).stage, 7);
  assert.equal(planLaunch('alpineRush', save).stage, 3);
  assert.equal(planLaunch('boarDefense', save).stage, 1);
  assert.equal(JSON.stringify(save), before);
});

test('simple city: one availability policy for menu, engine and events; without it the base rule is unchanged', () => {
  const config = {minigames: {soccer: {requiresBuilding: 'soccer'}, navalDuel: {requiresBuilding: 'harbor'}}};
  const state = {buildings: []};
  const base = id => gameAvailability(state, config, id);
  const original = globalThis.location;
  try {
    globalThis.location = {search: '?openStages=0'};
    assert.equal(base('soccer').ok, false);
    setAvailabilityPolicy((id, legacy) => cityAvailability(id, {enabled: true, legacy, eligible: () => true}));
    assert.equal(base('soccer').ok, true);
    assert.equal(base('navalDuel').ok, true);
    assert.equal(base('someOtherGame').ok, true);   // no building needed in the base rule either
    setAvailabilityPolicy((id, legacy) => cityAvailability(id, {enabled: true, legacy, eligible: () => false}));
    assert.deepEqual(base('soccer'), {ok: false, reason: 'reason.locked'});
    setAvailabilityPolicy(null);
    assert.equal(base('soccer').ok, false);
  } finally { setAvailabilityPolicy(null); if (original === undefined) delete globalThis.location; else globalThis.location = original; }
});

test('without the flags: the integration points are guarded', async () => {
  const app = await read('app.mjs');
  assert.match(app, /query\.get\('simpleCity'\) === '1'\) \{\n\s+try \{ simpleCity = await \(await import\('\.\/ui\/simple-city\.mjs/);
  assert.doesNotMatch(app, /^import .*simple-city/m);
  const activity = await read('ui/activity.mjs');
  assert.match(activity, /const simple=Boolean\(rescue\.simple\);if\(simple\)/);
  assert.match(activity, /if\(simple&&!eventId\)\{this\.simpleResult/);
  for (const [file, guard] of [['minigames/racing-session.mjs', 'skipIntro:Boolean(ctx.simpleCity)'], ['minigames/catch-session6.mjs', '!ctx.simpleCity'],
    ['minigames/boar-session.mjs', 'if(ctx.simpleCity)bridge.startCampaign?.()'], ['minigames/alpine-runner-session.mjs', 'const autoStart = Boolean(ctx.simpleCity);']])
    assert.ok((await read(file)).includes(guard), file);
  const engine = await read('engine/engine.mjs');
  assert.ok(engine.includes("if(id==='tennis'&&context.simpleCity&&"));
  const soccerView = await read('minigames/soccer-view.mjs'), hoopsView = await read('minigames/hoops-view.mjs');
  assert.ok(soccerView.includes("const kitsRoute=kitsV2Enabled()?kitsRouteFor():(kitsV1Enabled()?'v1':'base');"));
  assert.ok(hoopsView.includes("const kitsRouteNow=kitsV2Enabled()?kitsRouteFor():(kitsV1Enabled()?'v1':'base');"));
  assert.ok(hoopsView.includes('if(gaitEnabled(search))assets.gaitV2=true;'));
});
