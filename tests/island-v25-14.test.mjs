// v25.14 (05/12/2026): four Codex packages behind URL flags that are off by default: ball-sports grounding under the existing ?gaitV2=1
// (design/ball-sports-grounding-v1), ?gaitV2=1&gaitV3=1 (design/gait-polish-v2), ?simpleCity=1&simpleCityV2=1 (design/simple-city-v2) and
// ?readable=1 / ?hebrewCopy=1 (design/readable-hebrew-v1). Here: the flags, the runtime copies, the pure parts and the wiring that must stay
// behind its flag.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createGroundLift} from '../workout/island/minigames/ground-lift.mjs';
import {gaitV3Enabled, hoopsGaitV3Frame, soccerGaitV3Frame} from '../workout/island/minigames/gait-v3.mjs';
import {withHebrewCopy, copyForHebrew, hebrewCopy} from '../workout/island/ui/readable/runtime.mjs';
import {planSimpleRace} from '../workout/island/ui/simple-city-v2/city-v2.mjs';

const island = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../workout/island');
const read = file => readFile(path.join(island, file), 'utf8');
const manifest = JSON.parse(await read('offline-manifest.json'));
const strip = text => text.replace(/\?v=island-v2-\d+-\d+/g, '');

test('runtime copies are in the offline shell and match the Codex modules (only tags and import paths differ)', async () => {
  const pairs = [
    ['minigames/ground-lift.mjs', 'design/ball-sports-grounding-v1/tools/support.mjs'],
    ['minigames/ground-probe.mjs', 'design/ball-sports-grounding-v1/tools/pose-probe.mjs'],
    ['minigames/gait-v3.mjs', 'design/gait-polish-v2/gait-v3.mjs'],
    ['ui/simple-city-v2/city-v2.mjs', 'design/simple-city-v2/city-v2.mjs'],
    ['ui/simple-city-v2/result.mjs', 'design/simple-city-v2/result.mjs'],
    ['ui/simple-city-v2/city-v2.css', 'design/simple-city-v2/city-v2.css'],
    ['ui/readable/runtime.mjs', 'design/readable-hebrew-v1/runtime.mjs'],
    ['ui/readable/hebrew-copy.mjs', 'design/readable-hebrew-v1/hebrew-copy.mjs'],
    ['ui/readable/readable.css', 'design/readable-hebrew-v1/readable.css'],
  ];
  const paths = text => strip(text).replace("'./ground-lift.mjs'", "'./support.mjs'").replace("'./gait-v2.mjs'", "'../../locomotion-gait-v1/tools/gait-v2.mjs'");
  // v25.17 appended one block to the runtime readable.css (the upgrade-offer buttons keep 52px); it is compared without it.
  const v2517 = (runtime, text) => runtime === 'ui/readable/readable.css' ? text.replace(/\n\n\/\* v25\.17:[\s\S]*$/, '\n') : text;
  for (const [runtime, design] of pairs) {
    assert.equal(paths(v2517(runtime, await read(runtime))), paths(await read(design)), runtime);
    if (runtime.endsWith('.mjs') && !runtime.startsWith('ui/simple-city-v2/')) assert.ok(manifest.shell.includes(runtime), runtime + ' in the shell');
  }
  for (const file of ['minigames/ground-v2.mjs', 'ui/readable/runtime.mjs', 'ui/readable/hebrew-copy.mjs', 'ui/readable/readable.css',
    'ui/simple-city-v2/city-v2.mjs', 'ui/simple-city-v2/result.mjs', 'ui/simple-city-v2/city-v2.css']) assert.ok(manifest.shell.includes(file), file);
});

test('flags: gaitV3 needs gaitV2=1 too; Hebrew wording and readable styles need their own =1', () => {
  for (const s of ['', '?gaitV3=1', '?gaitV2=1', '?gaitV2=1&gaitV3=0', '?gaitV2=0&gaitV3=1', '?gaitV2=1&gaitV3=true']) assert.equal(gaitV3Enabled(s), false, s);
  assert.equal(gaitV3Enabled('?gaitV2=1&gaitV3=1'), true);
  const strings = {'minigame.play': 'שחק', 'minigame.win': 'ניצחון', other: 'x'};
  for (const search of ['', '?hebrewCopy=0', '?readable=1', '?hebrewCopy=true']) assert.equal(withHebrewCopy(strings, {lang: 'he', search}), strings, search);
  assert.equal(withHebrewCopy(strings, {lang: 'en', search: '?hebrewCopy=1'}), strings);
  const copy = withHebrewCopy(strings, {lang: 'he', search: '?hebrewCopy=1'});
  assert.notEqual(copy, strings);
  assert.deepEqual(copy, {...strings, 'minigame.play': hebrewCopy.play, 'minigame.win': hebrewCopy.win});
  assert.equal(copyForHebrew('help', 'איך לשחק', {lang: 'he', search: ''}), 'איך לשחק');
  assert.equal(copyForHebrew('help', 'איך לשחק', {lang: 'he', search: '?hebrewCopy=1'}), hebrewCopy.help);
  assert.equal(copyForHebrew('start', null, {lang: 'he', search: ''}), null, 'the opening button keeps its text without the flag');
});

test('ground lift: no offset in the air, bounded per frame, reset to zero', () => {
  const lift = createGroundLift({floor: .008, maxLift: .18, maxDrop: .18, responseRate: 35, maxSpeed: 3, preventDeepPenetration: false, pelvisStep: .082});
  assert.equal(lift.solve(.20, 1 / 60, false), 0, 'not grounded: the goal is zero');
  let last = 0;
  for (let i = 0; i < 120; i++) { const v = lift.solve(-.05, 1 / 60, true); assert.ok(v - last <= 3 / 60 + 1e-9, 'max speed'); last = v; }
  assert.ok(last > .05 && last <= .18, 'a sole 5 cm under the floor is lifted back to the clearance');
  lift.reset();
  assert.equal(lift.solve(NaN, 1 / 60, true), 0);
  assert.equal(lift.solve(.008, 0, true), 0, 'dt 0 keeps the last offset');
});

test('gait v3 frames: live only when the game is live and visible; holds the hands and protected actions', () => {
  const s = {phase: 'playing', ball: {owner: 7}};
  const f = soccerGaitV3Frame({id: 7, restartMotion: false}, s, {mode: 'run', height: 0}, 'v9_run_1', 1 / 60, true);
  assert.deepEqual([f.live, f.grounded, f.motion, f.action], [true, true, 'dribble', false]);
  assert.equal(soccerGaitV3Frame({id: 7}, s, {mode: 'run'}, 'v9_run_1', 1 / 60, false).live, false, 'a replay frame stays on the previous path');
  assert.equal(soccerGaitV3Frame({id: 7}, s, {mode: 'kick'}, 'v9_run_1', 1 / 60, true).action, true);
  const h = hoopsGaitV3Frame({hasBall: true, y: 0}, {gaitLive: true}, {kind: 'loop', group: 'gait', dribble: true}, 1 / 60, {visible: true});
  assert.deepEqual([h.live, h.motion, h.hands, h.floor], [true, 'dribble', true, .008]);
  assert.equal(hoopsGaitV3Frame({}, {gaitLive: false}, {kind: 'loop', group: 'gait'}, 1 / 60).live, false);
});

test('simple city v2: only a child league race is replanned; a finished season refuses', () => {
  const games = (only, next) => ({racingLeagueOnly: () => only, engine: {racingLeague: {next: () => next}}});
  const rescue = {attempts: 0, simple: true};
  assert.deepEqual(planSimpleRace(games(true, {race: 0}), 'tennis', 3, rescue), {stage: 3, rescue});
  assert.deepEqual(planSimpleRace(games(false, null), 'islandRacing', 2, rescue), {stage: 2, rescue});
  assert.deepEqual(planSimpleRace(games(true, {race: 1}), 'islandRacing', 2, {attempts: 0}), {stage: 2, rescue: {attempts: 0}});
  assert.deepEqual(planSimpleRace(games(true, {race: 1}), 'islandRacing', 2, rescue), {stage: undefined, rescue: {...rescue, league: true}});
  assert.equal(planSimpleRace(games(true, null), 'islandRacing', 2, rescue), null);
});

test('wiring stays behind its flag', async () => {
  const app = await read('app.mjs');
  assert.match(app, /if \(simpleCity && query\.get\('simpleCityV2'\) === '1'\) \{/);
  assert.match(app, /let t = createTranslator\(withHebrewCopy\(strings, readableFlags\)\);/);
  const simple = await read('ui/simple-city.mjs');
  assert.match(simple, /const v2 = kidMode\(\) \? games\.simpleCityV2 : null;/);
  const activity = await read('ui/activity.mjs');
  assert.match(activity, /if\(simple&&!eventId&&this\.simpleCityV2\)\{this\.simpleCityV2\.showSimpleCityV2Result\(this,id,result\);return;\}/);
  assert.match(activity, /if\(progressRun&&!\(simple&&!eventId&&this\.simpleCityV2\)\)this\.onProgressResult\(/);
  assert.match(activity, /const startCopy=readableCopy\('start',null\);if\(startCopy&&/);
  const hoops = await read('minigames/hoops-tall.mjs');
  assert.match(hoops, /const groundFix=gait\?createGroundFix\(/);
  assert.match(hoops, /const gait3=gait&&gaitV3Enabled\(\)\?createGaitV3\(THREE,root,\{sport:'hoops'\}\):null;/);
  assert.match(hoops, /if\(p\.hasBall&&type!=='ft'&&\(!ctx\.groundingV2\|\|p\.shotHeld\)\)/);
  assert.match(hoops, /\{\.\.\.ctx,groundingV2:Boolean\(gait\),/);
  const soccer = await read('minigames/soccer-design-character.mjs');
  assert.equal(soccer.split('const groundFix=gait?createGroundFix(').length - 1, 3);
  assert.equal(soccer.split("const gait3=gait&&gaitV3Enabled()?createGaitV3(T,mixer.getRoot(),{actor:pivot,sport:'soccer'}):null;").length - 1, 3);
  assert.equal(soccer.split('if(gait3&&(dt>0||p.restartMotion))gait3.restore();').length - 1, 3);
  assert.match(await read('minigames/soccer-view.mjs'), /character\.update\(p,s,animation,dt\*rate,!show\?\.replaying&&!replay\.active\)/);
  for (const [file, gate] of [['minigames/tennis-view.mjs', 'if(groundV2On())characters[index].groundFix=createGroundFix('],
    ['minigames/catch-actors.mjs', "const groundFix = groundV2On() && role === 'thief' ? createGroundFix("],
    ['minigames/fire-v24-scene.mjs', "if(groundV2On()&&!('groundFix' in data))data.groundFix=createGroundFix("]]) assert.ok((await read(file)).includes(gate), file);
  const kit = await read('ui/ui-kit.mjs');
  assert.match(kit, /if \(locked && new URLSearchParams\(globalThis\.location\?\.search \|\| ''\)\.get\('readable'\) === '1'\) node\.dataset\.islandReadableStatus = hebrewCopy\.locked;/);
});

test('stylesheets are scoped: readable.css only under the readable flag, city-v2.css only on the v2 map and result', async () => {
  const blocks = css => css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map(b => b.split('{')[0].trim()).filter(sel => sel && !sel.startsWith('@') && !/^(from|to|\d+%)$/.test(sel));
  for (const sel of blocks(await read('ui/readable/readable.css'))) assert.ok(sel.split(/,(?![^(]*\))/).every(s => s.trim().startsWith('html[data-island-readable="1"]')), sel);
  for (const sel of blocks(await read('ui/simple-city-v2/city-v2.css'))) assert.ok(sel.split(/,(?![^(]*\))/).every(s => /#simple-city\[data-city-v2\]|\.scv2-result/.test(s)), sel);
});
