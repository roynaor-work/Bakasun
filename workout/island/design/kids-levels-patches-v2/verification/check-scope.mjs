import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {basename} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = new URL('../../../../../', import.meta.url);
const base = '54a94b1c17751b88581f8c91a0cc8697e1498e49';
const minigames = 'workout/island/minigames/';
const inventory = ['race', 'tennis', 'ships', 'ski'];
const requested = process.argv.slice(2);
const games = requested.length ? requested : inventory;
for (const game of games) assert.ok(inventory.includes(game), `Unknown manifest ${game}`);

const sources = new Map();
for (const game of games) {
  const entries = JSON.parse(readFileSync(new URL(`../tools/${game}.json`, import.meta.url)));
  for (const {path, before, after} of entries) {
    if (!sources.has(path)) {
      const original = execFileSync('git', ['show', `${base}:${path}`], {
        cwd: fileURLToPath(root), encoding: 'utf8',
      });
      assert.equal(readFileSync(new URL(path, root), 'utf8'), original, `Source drift: ${path}`);
      sources.set(path, {original, patched: original});
    }
    const edit = sources.get(path);
    assert.ok(before && before !== after, `Empty edit in ${path}`);
    assert.equal(edit.patched.split(before).length, 2, `Anchor count in ${path}`);
    edit.patched = edit.patched.replace(before, () => after);
  }
}
for (const [path, {patched}] of sources) {
  if (path.endsWith('.json')) {
    JSON.parse(patched);
  } else {
    const result = spawnSync(process.execPath, ['--input-type=module', '--check'], {
      input: patched, encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr || path);
  }
}

function dataModule(source) {
  return `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
}

function importSource(file, variant, replacements = {}) {
  const path = minigames + file;
  const source = sources.get(path)?.[variant] ?? readFileSync(new URL(path, root), 'utf8');
  const anchored = source.replace(/(\bfrom\s*['"])(\.{1,2}\/[^'"]+)(['"])/g,
    (_match, prefix, specifier, quote) => {
      const url = new URL(specifier, new URL(path, root));
      return prefix + (replacements[basename(url.pathname)] ?? url.href) + quote;
    });
  return import(dataModule(anchored));
}

// Read what the live session hands to its model, stopping before audio or drawing.
const capture = Symbol.for('kidsLevelV2.scope.capture');
function modelProbe(name) {
  return dataModule(`export function ${name}(input) {
    globalThis[Symbol.for('kidsLevelV2.scope.capture')](input)
  }`);
}
function modelInput(session, context, search) {
  globalThis.location = {search};
  const stop = Symbol('model inputs captured');
  let result;
  globalThis[capture] = input => { result = input; throw stop; };
  assert.throws(() => session(context), error => error === stop);
  return result;
}

const off = ['', '?kidsLevelV2=0', '?kidsLevelV2=true', '?kidsLevelV2=2'];
const on = '?kidsLevelV2=1';
const config = JSON.parse(readFileSync(new URL('workout/island/data/config.json', root)));
const {applyKidsLevel: oldKids} = await importSource('kids-level.mjs', 'original');

if (games.includes('ships')) {
  const {applyKidsLevel: newKids} = await importSource('kids-level.mjs', 'patched');
  for (const search of off) {
    assert.deepEqual(newKids(structuredClone(config), search), oldKids(structuredClone(config), search));
  }
  const oldConfig = oldKids(structuredClone(config), on);
  const newConfig = newKids(structuredClone(config), on);
  const oldDepot = oldConfig.minigames.navalDuel.levels[14].base;
  const newDepot = newConfig.minigames.navalDuel.levels[14].base;
  assert.equal(oldDepot.armor, .55);
  assert.equal(newDepot.armor, .38);
  globalThis.location = {search: on};
  assert.deepEqual(newKids(structuredClone(config)), newConfig);
  newDepot.armor = oldDepot.armor;
  assert.deepEqual(newConfig, oldConfig);
  assert.deepEqual(newKids(structuredClone(config), on + '&kidsLevel=0'), config);
  console.log('Ships: only stage 15 base armor changes; rollback and legacy kidsLevel=0 match the base.');
}

if (games.includes('ski')) {
  const {createAlpineRunner: original} = await importSource('alpine-runner-engine.mjs', 'original');
  const {createAlpineRunner: patched} = await importSource('alpine-runner-engine.mjs', 'patched');
  const {generateCourse} = await import(new URL(minigames + 'alpine-runner-generator/index.mjs', root));
  for (const difficulty of [1, 2, 3]) {
    for (const search of [...off, on]) {
      globalThis.location = {search};
      const settings = {seed: 'scope', difficulty, theme: 'pine'};
      const a = original(settings);
      const b = patched(settings);
      assert.deepEqual(b.snapshot(), a.snapshot());
      if (difficulty === 3 && search === on) {
        const hazard = a.snapshot().nextEvents.find(event => event.lane === 1 && event.startDistance);
        const {physics} = generateCourse({...settings, segmentCount: 0});
        const oldStart = hazard.startDistance - physics.playerHalfLengthM - physics.longitudinalClearanceM;
        const frameDistance = physics.maxSpeedMps / 120;
        for (const [engine, start] of [[a, oldStart], [b, hazard.startDistance]]) {
          for (let step = 0; step < 400 && engine.snapshot().status === 'running'; step++) {
            engine.step(1 / 120);
          }
          const state = engine.snapshot();
          assert.equal(state.status, 'crashed');
          assert.deepEqual(engine.drainEvents().find(event => event.type === 'crash').event, hazard);
          assert.ok(state.distance >= start && state.distance <= start + frameDistance);
        }
        continue;
      }
      for (let step = 0; step < 35; step++) {
        if (step === 8) for (const engine of [a, b]) engine.command('jump');
        a.step(.1);
        b.step(.1);
        assert.deepEqual(b.snapshot(), a.snapshot());
        assert.deepEqual(b.drainEvents(), a.drainEvents());
      }
    }
  }
  console.log('Ski: rollback and stages 1–2 preserve traces; stage 3 keeps its course and uses the hazard boundary.');
}

if (games.includes('tennis')) {
  const replacements = {'tennis.mjs': modelProbe('createTennis')};
  const {startTennis: original} = await importSource('tennis-session.mjs', 'original', replacements);
  const {startTennis: patched} = await importSource('tennis-session.mjs', 'patched', replacements);
  const tuned = oldKids(structuredClone(config), '');
  const state = {avatar: {shirtColor: tuned.minigames.tennis.render.shirtColor}, minigameLevels: {},
    minigameProgress: {}, minigameEquipment: {tennis: {}}, minigameWins: {}, buildings: []};
  const engine = {state, data: {config: tuned}};
  for (const level of [1, 15, 29, 30]) {
    for (const difficulty of ['easy', 'normal', 'hard']) {
      for (const search of [...off, on]) {
        const ctx = {engine, state, level, difficulty, seed: 1, balance: tuned.minigames.tennis};
        const expected = modelInput(original, ctx, search);
        const actual = modelInput(patched, ctx, search);
        if (level === 30 && difficulty === 'easy' && search === on) {
          const expectedRow = expected.config.levels[29];
          const actualRow = actual.config.levels[29];
          for (const name of ['rallyPace', 'netChance', 'accuracy']) {
            assert.ok(Number.isFinite(actualRow[name]) && actualRow[name] !== expectedRow[name]);
          }
          const {rallyPace, netChance, accuracy} = expectedRow;
          const levels = actual.config.levels.with(29, {...actualRow, rallyPace, netChance, accuracy});
          assert.deepEqual({...actual, config: {...actual.config, levels}}, expected);
          assert.equal(ctx.balance.levels[29], expectedRow);
        } else {
          assert.deepEqual(actual, expected);
        }
      }
    }
  }
  console.log('Tennis: only three existing model settings change, on easy stage 30 with the flag.');
}

if (games.includes('race')) {
  const replacements = {'racing-physics.mjs': modelProbe('createRacing')};
  const {runRacingSession: original} = await importSource('racing-session.mjs', 'original', replacements);
  const {runRacingSession: patched} = await importSource('racing-session.mjs', 'patched', replacements);
  for (const level of [1, 14, 15, 16, 29, 30]) {
    for (const league of [undefined, {drivers: [], stageOverride: {laps: 2, timeLimit: 250, aiCorner: 12}}]) {
      for (const search of [...off, on]) {
        const ctx = {level, league, seed: 1, equipment: {}, difficulty: 'easy'};
        const expected = modelInput(original, ctx, search);
        const actual = modelInput(patched, ctx, search);
        if ((level === 15 || level === 30) && !league && search === on) {
          assert.ok(actual.config.stage);
          for (const [key, value] of Object.entries(actual.config.stage)) {
            assert.ok(['aiSpeed', 'aiCorner', 'playerSpeed', 'playerLateralAccel'].includes(key), key);
            assert.ok(Number.isFinite(value), key);
          }
          const controls = {...actual.config, tight: expected.config.tight};
          delete controls.stage;
          assert.deepEqual({...actual, config: controls}, expected);
        } else {
          assert.deepEqual(actual, expected);
        }
      }
    }
  }
  for (const level of [15, 30]) {
    const ctx = {level, seed: 1, equipment: {}, difficulty: 'easy'};
    for (const param of ['racingTight=0', 'racingTightA=24', 'racingFeel=0']) {
      const search = on + '&' + param;
      const expected = modelInput(original, ctx, search).config;
      const actual = modelInput(patched, ctx, search).config;
      if (param.startsWith('racingTight')) assert.equal(actual.tight, expected.tight);
      else assert.equal(actual.feel, false);
    }
  }
  if (sources.has(minigames + 'racing-physics.mjs')) {
    const {createRacing: originalRace} = await importSource('racing-physics.mjs', 'original');
    const {createRacing: patchedRace} = await importSource('racing-physics.mjs', 'patched');
    const runStep = (engine, config) => {
      const race = engine({stage: 15, seed: 1, config: {countdown: 0, draft: false, ...config}});
      for (const car of race.state.cars) Object.assign(car, {speed: 25, steer: .8});
      return race.step(1 / 60, {steer: 1});
    };
    const limit = {stage: {playerLateralAccel: 64}};
    assert.deepEqual(runStep(patchedRace), runStep(originalRace));
    assert.deepEqual(runStep(patchedRace, {...limit, feel: false}), runStep(originalRace, {feel: false}));
    const oldState = runStep(originalRace);
    const newState = runStep(patchedRace, limit);
    assert.notEqual(newState.player.heading, oldState.player.heading);
    assert.deepEqual(newState.cars.slice(1), oldState.cars.slice(1));
  }
  console.log('Racing: campaign stages 15 and 30 are isolated, with explicit steering preferences honored.');
}
