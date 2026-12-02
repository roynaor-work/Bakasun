/** Exact exposed-state replay: production engine, relocated engine, relocated engine + presentation.
 * Run from any working directory with Node. No package download or network is used.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {createHoopsEngine as originalHoops, HOOPS_DT, NO_INPUT} from '../../../minigames/hoops-engine.mjs';
import {createHoopsEngine as copiedHoops} from '../source/hoops-engine.mjs';
import {initialHoops, matchTeams} from '../../../minigames/hoops-franchise.mjs';
import {engineV250, hoopsV250Flags} from '../../../minigames/hoops-v250.mjs';
import {createSoccer as originalSoccer} from '../../../minigames/soccer.mjs';
import {createSoccer as copiedSoccer} from '../source/soccer.mjs';
import {applySoccerFull} from '../../../minigames/soccer-full.mjs';
import {expandSoccerConfig} from '../../../minigames/soccer-squad.mjs';
import {applySoccerPitchV23, applySoccerControlV23} from '../../../minigames/soccer-v23.mjs';
import {applySoccerV249View} from '../../../minigames/soccer-r249.mjs';
import {applySoccerV250View} from '../../../minigames/soccer-r250.mjs';
import {applyReadablePlayersSoccer} from '../../../minigames/readable-players.mjs';
import {createHumanBot} from '../../../tools/soccer-gameplay-metrics.mjs';
import {interpolateRenderState, smoothCamera, limitJump} from '../frame-pacing.mjs';

const BASE = '54a94b1c17751b88581f8c91a0cc8697e1498e49';
const configBytes = await readFile(new URL('../../../data/config.json', import.meta.url));
const config = JSON.parse(configBytes).minigames;
const sha = text => createHash('sha256').update(text).digest('hex');
const moduleShaAtStart = sha(await readFile(new URL('../frame-pacing.mjs', import.meta.url)));

/** JSON number encoding round-trips every finite binary64 value. Tag non-JSON numbers,
 * negative zero and undefined, and inspect non-enumerable own state (soccer headerArm etc.).
 * No toFixed, rounding, snapshots, tolerances or sample skipping enter the state comparison.
 */
export function canonical(value) {
  const seen = new Set();
  function encode(v) {
    if (typeof v === 'number') return Object.is(v, -0) ? {$number: '-0'} : Number.isFinite(v) ? v : {$number: String(v)};
    if (v === undefined) return {$undefined: true};
    if (typeof v === 'function') return {$function: String(v)};
    if (v === null || typeof v !== 'object') return v;
    if (seen.has(v)) throw new TypeError('Unexpected cyclic exposed engine state');
    seen.add(v);
    let result;
    if (Array.isArray(v)) result = v.map(encode);
    else if (v instanceof Map) result = {$map: [...v.entries()].map(([k, entry]) => [encode(k), encode(entry)])};
    else if (v instanceof Set) result = {$set: [...v].map(encode)};
    else result = Object.fromEntries(Object.getOwnPropertyNames(v).sort().map(key => [key, encode(v[key])]));
    seen.delete(v);
    return result;
  }
  return JSON.stringify(encode(value));
}

function exact(actual, expected, label) {
  if (actual !== expected) throw new Error(`${label}: exact binary64 state/event mismatch (${sha(actual)} vs ${sha(expected)})`);
}

function projection(game, kind) {
  const s = kind === 'hoops' ? game.debug.state : game.getState();
  if (kind === 'soccer') return s;
  // Keep live references: an accidental write by presentation would affect the state
  // compared below, rather than silently modifying an isolated rounded snapshot.
  return {tick: s.tick, seed: s.seed, phase: s.phase, quarter: s.quarter,
    controlled: s.controlled, possession: s.possession,
    players: s.teams.flatMap(team => team.roster.filter(p => p.onCourt)), ball: s.ball};
}

function stateOf(game, kind) { return kind === 'hoops' ? game.debug.state : game.getState(); }
const ALPHAS = [0, 0.25, 0.5, 0.999, 1];
const CAMERA_DTS = [1 / 30, 1 / 60, 1 / 90, 1 / 120, 2 / 60, 4 / 60, 11 / 30];

function presentationProbe(previous, current, camera, tick) {
  const cameraBefore = canonical(camera);
  for (const alpha of ALPHAS) {
    const rendered = interpolateRenderState(previous, current, alpha, {maxPlayerDistance: 1.5, maxBallDistance: 3});
    assert.notStrictEqual(rendered, current);
    assert.notStrictEqual(rendered.ball, current.ball);
    // Exercise output isolation as well as call purity. This output is discarded.
    rendered.ball.x += 1234;
    if (rendered.players.length) rendered.players[0].x += 1234;
  }
  const b = current.ball;
  const target = {x: b.x * 0.7, y: 10 + b.y * 0.1, z: b.z * 0.4 - 18,
    tx: b.x, ty: b.y, tz: b.z, distance: 24 + Math.hypot(b.vx || 0, b.vz || 0) * 0.1,
    fov: 40, direction: current.attackDir ?? 1};
  const dt = CAMERA_DTS[tick % CAMERA_DTS.length];
  const targetBefore = canonical(target);
  const nextCamera = smoothCamera(camera?.zoh ?? null, target, dt, {tau: 0.12, maxSpeed: 30, lookSpeed: 40, scalarSpeeds: {distance: 8, fov: 15}});
  const nextFohCamera = smoothCamera(camera?.foh ?? null, target, dt, {
    tau: 0.12, maxSpeed: 30, lookSpeed: 40, scalarSpeeds: {distance: 8, fov: 15},
    previousTarget: camera?.target ?? null, gapThreshold: 0.04, gapMotionScale: 0.9,
  });
  limitJump(camera?.zoh ?? null, nextCamera, dt, 30);
  exact(canonical(camera), cameraBefore, `Camera history nonmutation at tick ${tick}`);
  exact(canonical(target), targetBefore, `Camera target nonmutation at tick ${tick}`);
  return {zoh: nextCamera, foh: nextFohCamera, target};
}

function streams() {
  return Object.fromEntries(['state', 'ball', 'events', 'contacts', 'input'].map(key => [key, createHash('sha256')]));
}
function add(hash, value) { hash.update(value).update('\n'); }
function digest(hashes) { return Object.fromEntries(Object.entries(hashes).map(([key, hash]) => [key, hash.digest('hex')])); }

const CONTACT = /possession|receiv|release|steal|intercept|rebound|block|bounce|rim|board|post|catch|save|tackle|slide|foul|header|volley|basket|score|goal|net|contact|land/i;

async function replay({name, kind, seed, make, input, minimumTicks = 7200, maximumTicks = minimumTicks, finishMatch = false}) {
  const start = performance.now();
  const games = [make(false), make(true), make(true)];
  const hashes = games.map(streams);
  const counts = {}, contactCounts = {}, ownershipTransitions = [], eventSamples = [];
  let previous = structuredClone(projection(games[2], kind)), camera = null, ticks = 0, checks = 0, lastOwner, ownershipTransitionCount = 0;
  function compareAndRecord(events, tick, command) {
    const live = games.map(game => stateOf(game, kind));
    const stateStrings = live.map(canonical), eventStrings = events.map(canonical);
    exact(stateStrings[1], stateStrings[0], `${name} relocated state at tick ${tick}`);
    exact(stateStrings[2], stateStrings[0], `${name} presentation state at tick ${tick}`);
    exact(eventStrings[1], eventStrings[0], `${name} relocated events at tick ${tick}`);
    exact(eventStrings[2], eventStrings[0], `${name} presentation events at tick ${tick}`);
    checks += 4;
    const step = kind === 'hoops' ? HOOPS_DT : config.soccer.match.fixedStep;
    for (let branch = 0; branch < games.length; branch++) {
      add(hashes[branch].state, stateStrings[branch]);
      add(hashes[branch].ball, canonical({fixedTick: tick, ball: live[branch].ball}));
      add(hashes[branch].input, canonical(command));
      add(hashes[branch].events, canonical({fixedTick: tick, time: tick * step, gameElapsedAfter: live[branch].elapsed, events: events[branch]}));
      for (const event of events[branch]) if (CONTACT.test(event.type)) {
        add(hashes[branch].contacts, canonical({fixedTick: tick, time: tick * step, gameElapsedAfter: live[branch].elapsed, event}));
      }
    }
    for (const event of events[0]) {
      counts[event.type] = (counts[event.type] || 0) + 1;
      if (CONTACT.test(event.type)) contactCounts[event.type] = (contactCounts[event.type] || 0) + 1;
      if (eventSamples.length < 48 || /basket|score|goal|fulltime|quarter/.test(event.type) && eventSamples.length < 80) {
        eventSamples.push({fixedTick: tick, time: tick * step, gameElapsedAfter: live[0].elapsed, event});
      }
    }
    if (live[0].ball.owner !== lastOwner) {
      ownershipTransitionCount++;
      if (ownershipTransitions.length < 40) ownershipTransitions.push({fixedTick: tick, time: tick * step, owner: live[0].ball.owner});
      lastOwner = live[0].ball.owner;
    }
    const current = projection(games[2], kind);
    const previousString = canonical(previous);
    camera = presentationProbe(previous, current, camera, tick);
    exact(canonical(live[2]), stateStrings[2], `${name} module nonmutation at tick ${tick}`);
    exact(canonical(previous), previousString, `${name} previous-state nonmutation at tick ${tick}`);
    checks += 2;
    previous = structuredClone(current);
  }
  compareAndRecord(games.map(game => game.drainEvents()), 0, null);
  while (ticks < maximumTicks) {
    const command = input(games[0], ticks);
    for (const game of games) {
      if (kind === 'hoops') game.step(structuredClone(command));
      else game.update(config.soccer.match.fixedStep, structuredClone(command));
    }
    ticks++;
    compareAndRecord(games.map(game => game.drainEvents()), ticks, command);
    if (ticks >= minimumTicks && finishMatch && games[0].result) break;
  }
  assert.ok(ticks >= minimumTicks, `${name}: insufficient fixed ticks`);
  if (finishMatch) assert.ok(games[0].result, `${name}: match did not finish within ${maximumTicks} ticks`);
  const final = stateOf(games[0], kind), outHashes = hashes.map(digest);
  exact(canonical(outHashes[0]), canonical(outHashes[1]), `${name} relocated stream hashes`);
  exact(canonical(outHashes[0]), canonical(outHashes[2]), `${name} presentation stream hashes`);
  const result = {name, kind, seed, ticks, checks, alphaCalls: (ticks + 1) * ALPHAS.length,
    cameraCalls: (ticks + 1) * 2, cameraPurityChecks: (ticks + 1) * 2,
    elapsedWallMs: performance.now() - start,
    score: kind === 'hoops' ? final.teams.map(team => team.score) : final.score,
    phase: final.phase, result: games[0].result, eventCounts: counts, contactEventCounts: contactCounts,
    ownershipTransitionCount, ownershipTransitionSamples: ownershipTransitions, eventSamples,
    streams: {production: outHashes[0], relocatedBefore: outHashes[1], relocatedAfterPresentation: outHashes[2]},
    exactAllExposedStateAndEvents: true, exactBallStream: true, exactContactStream: true, presentationDidNotMutateState: true};
  for (const game of games) game.dispose?.();
  console.log(`${name}: ${ticks} ticks, score ${result.score.join(':')}, ${checks} exact checks`);
  return result;
}

function makeHoops(seed, autopilot) {
  return relocated => {
    const c = structuredClone(config.streetSlam), setup = matchTeams(c, initialHoops(c));
    const create = relocated ? copiedHoops : originalHoops;
    const game = create({config: c, teams: setup.teams, seed, userTeam: 0,
      profile: 'quick', difficulty: setup.difficulty, assist: setup.assist, autopilot,
      aiVersion: 'v2', rimPhysics: true, impactDetails: true, timeoutFeedback: true,
      v250: engineV250(hoopsV250Flags(new URLSearchParams())), stopClips: null});
    game.setAutoSub(setup.autoSub !== false);
    return game;
  };
}

function hoopsScript(game, tick) {
  const s = game.debug.state, p = game.debug.api.byId(s.controlled);
  if (!p) return {...NO_INPUT};
  const targetX = s.dir[p.team] * (config.streetSlam.court.length / 2 - 3), dx = targetX - p.x,
    dz = Math.sin(tick / 110) * 2 - p.z, length = Math.hypot(dx, dz) || 1;
  return {...NO_INPUT, move: {x: dx / length, z: dz / length}, sprint: tick % 300 < 190,
    shootDown: tick % 180 === 0, shootUp: tick % 180 === 36,
    passPress: tick % 313 === 0, passLong: tick % 626 === 0,
    altPress: tick % 71 === 0, switchPress: tick % 421 === 0,
    fakePress: tick % 503 === 0, movePress: tick % 547 === 0, spinPress: tick % 613 === 0};
}

function soccerConfig() {
  return applyReadablePlayersSoccer(applySoccerV250View(applySoccerV249View(
    applySoccerControlV23(applySoccerPitchV23(expandSoccerConfig(
      applySoccerFull(structuredClone(config.soccer), {v241: true})), 'v23'), 'v23'),
    {enabled: true, look: true}), {enabled: true, saveReplay: true}), {enabled: true});
}

function makeSoccer(seed, stage) {
  return relocated => (relocated ? copiedSoccer : originalSoccer)({config: soccerConfig(), seed, stage,
    difficulty: 'normal', role: 'field', league: true, aiVersion: 'v2', rulesVersion: 'v1', feelVersion: 'v2',
    switchVersion: 'v23', airVersion: 'v23', v241: true, v249: true, v250: true});
}

export async function verifyPhysics() {
  const cases = [];
  cases.push(await replay({name: 'hoops-autopilot-4242', kind: 'hoops', seed: 4242,
    make: makeHoops(4242, true), input: () => NO_INPUT}));
  cases.push(await replay({name: 'hoops-scripted-2026', kind: 'hoops', seed: 2026,
    make: makeHoops(2026, false), input: hoopsScript}));
  for (const [seed, stage, profile] of [[4242, 5, 'strong'], [2026, 12, 'eager']]) {
    const bot = createHumanBot(seed, {profile}), c = soccerConfig();
    cases.push(await replay({name: `soccer-full-${profile}-${seed}`, kind: 'soccer', seed,
      make: makeSoccer(seed, stage), input: game => bot(game, c.match.fixedStep, c),
      minimumTicks: 7200, maximumTicks: 30000, finishMatch: true}));
  }
  for (const kind of ['hoops', 'soccer']) {
    const group = cases.filter(entry => entry.kind === kind);
    assert.ok(group.reduce((sum, entry) => sum + entry.score[0] + entry.score[1], 0) > 0, `${kind}: vacuous score coverage`);
    assert.ok(group.some(entry => (entry.eventCounts.pass || 0) > 0), `${kind}: no pass coverage`);
    const shotEvent = kind === 'hoops' ? 'release' : 'shot';
    assert.ok(group.some(entry => (entry.eventCounts[shotEvent] || 0) > 0), `${kind}: no released-shot coverage`);
    assert.ok(group.some(entry => Object.keys(entry.contactEventCounts).length > 1), `${kind}: no contact coverage`);
  }
  assert.equal(sha(await readFile(new URL('../frame-pacing.mjs', import.meta.url))), moduleShaAtStart,
    'Module changed during verification; run again against the final module');
  const evidence = {schema: 'frame-pacing-physics-v1', baseCommit: BASE,
    generatedAt: new Date().toISOString(), runtime: {node: process.version, platform: process.platform, arch: process.arch},
    configSha256: sha(configBytes), moduleSha256: moduleShaAtStart,
    comparison: 'Every exposed own live-state property, including non-enumerable properties; exact canonical binary64 JSON; all fixed ticks and emitted events; no rounded snapshot is used.',
    branches: ['production engine', 'relocated engine before presentation', 'relocated engine after presentation and output-isolation probes'],
    alphas: ALPHAS, cameraDtSeconds: CAMERA_DTS,
    cameraBranches: ['Default held-target exponential smoothing',
      'FOH previousTarget with gapThreshold=0.04 seconds and gapMotionScale=0.9; independent persistent camera history'],
    contactDefinition: 'Emitted event types matching ownership/receive/release/steal/rebound/block/bounce/rim/board/post/catch/save/tackle/slide/foul/header/volley/basket/score/goal/net/contact/land; full event payload hashed. Score/goal/release are included as crossing/release boundaries, not claimed as surface collisions.',
    contactTiming: 'fixedTick is the external fixed-step call boundary, time=fixedTick*fixedStep; native event tick/time and soccer elapsed are retained. This is exact emitted-event timing, not an independent continuous collision-time measurement.',
    trajectoryDefinition: 'Full-precision complete ball object after every fixed tick, including position, velocity, ownership, shot/pass/flight state.',
    unobserved: ['Private closure variables are not serialized; any effect they have on exposed state/events is compared each tick.',
      'This test does not alter the production loop or prove equality between different display schedules.',
      'It does not measure pixels, animation/IK contact, browser scheduling, mobile hardware or audio.'],
    cases, totals: {ticks: cases.reduce((sum, entry) => sum + entry.ticks, 0),
      exactChecks: cases.reduce((sum, entry) => sum + entry.checks, 0),
      alphaCalls: cases.reduce((sum, entry) => sum + entry.alphaCalls, 0),
      cameraCalls: cases.reduce((sum, entry) => sum + entry.cameraCalls, 0),
      cameraPurityChecks: cases.reduce((sum, entry) => sum + entry.cameraPurityChecks, 0)}, passed: true};
  const serialized = JSON.stringify(evidence, null, 2) + '\n';
  assert.ok(Buffer.byteLength(serialized) < 500000, 'Physics evidence exceeds 500 KB');
  await writeFile(new URL('../verification/physics.json', import.meta.url), serialized);
  console.log(`Physics identity passed: ${evidence.totals.ticks} ticks, ${Buffer.byteLength(serialized)} evidence bytes`);
  return evidence;
}

if (process.argv[1] && new URL(`file://${process.argv[1]}`).href === import.meta.url) await verifyPhysics();
