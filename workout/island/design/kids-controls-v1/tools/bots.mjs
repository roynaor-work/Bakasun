import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {overlay} from './overlay.mjs';
import {growActions, kidsControls} from '../controls.mjs';

const dt = 1 / 60;
const profiles = {
  7: {reaction: .60, noise: 1, miss: .20},
  9: {reaction: .40, noise: .60, miss: .15},
  12: {reaction: .25, noise: .35, miss: .10},
};
const randomFor = seed => {
  let state = seed >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
};
const radians = degrees => degrees * Math.PI / 180;

function gesture(seed, age) {
  const p = profiles[age], rand = randomFor(Math.imul(seed, 15485863) ^ Math.imul(age, 104729));
  const triangle = () => (rand() - rand()) * p.noise;
  return {
    miss: rand() < p.miss,
    reaction: Math.round(Math.max(0, p.reaction + triangle() * .10) * 60),
    x: triangle() * 48, y: triangle() * 38,
    holdHoops: triangle() * .21,
    holdSoccer: .54 + triangle() * .16,
    angle: triangle() * 29,
    drag: 31 + triangle() * 12,
  };
}

function hit(layout, center, input) {
  if (input.miss) return false;
  return ['x', 'y'].every((axis, i) => {
    const p = center[i] + input[axis];
    return p >= layout[axis] && p < layout[axis] + layout[i ? 'height' : 'width'];
  });
}

function wilson(successes, n) {
  const p = successes / n, z = 1.96, den = 1 + z * z / n;
  const mean = (p + z * z / (2 * n)) / den;
  const radius = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den;
  return [mean - radius, mean + radius];
}

async function load(dir) {
  globalThis.location = new URL('http://kids-controls.invalid/?dev=1&hoopsProfile=quick');
  const read = async file => JSON.parse(await readFile(path.join(dir, file), 'utf8'));
  const module = file => import(pathToFileURL(path.join(dir, 'minigames', file)));
  const [world, hoopsControls, soccerControls, interaction, hoopTactics, soccerTactics,
    {startHoops}, {initialHoops}, {startSoccer}, {createSoccerGestureRecognizer}
  ] = await Promise.all([
    read('data/config.json'), read('design/controls/hoops.json'), read('design/controls/soccer.json'),
    read('design/controls/interaction.json'), read('design/tactics/basketball.json'), read('design/tactics/soccer.json'),
    module('hoops-session.mjs'), module('hoops-franchise.mjs'), module('soccer-session.mjs'), module('soccer-design-controls.mjs'),
  ]);
  return {world, hoopsControls, soccerControls, interaction, hoopTactics, soccerTactics, startHoops, initialHoops,
    startSoccer, createSoccerGestureRecognizer};
}

function basketball({world, startHoops, initialHoops, hoopTactics}, seed, stage, search, input, accepted) {
  const balance = world.minigames.streetSlam;
  const session = startHoops({balance, seed, level: stage, equipment: {shoes: 1, touch: 0, spring: 1},
    hoops: initialHoops(balance), kidsSearch: search, kidsProbe: true});
  const engine = session.debug.engine;
  engine.setTacticsData(hoopTactics);
  const s = engine.debug.state, home = s.teams[0].roster.filter(p => p.onCourt);
  const p = home[seed % home.length], rim = engine.court.rim(s.dir[0]);
  s.controlled = p.id;
  engine.debug.setPhase('live');
  for (const team of s.teams) for (const q of team.roster) {
    if (q.onCourt) engine.debug.place(q.id, -5 - q.slot, (team.index ? -1 : 1) * (2 + q.slot));
  }
  const distance = [3.3, 4.4, 5.1][seed % 3];
  engine.debug.place(p.id, rim.x - s.dir[0] * distance, (seed % 5 - 2) * .30);
  engine.debug.give(p.id);
  // The policy has the inherited reaction delay and then one touch attempt.
  // The isolated fixture pre-advances the bot clock with the opportunity open.
  const down = input.reaction;
  let up = Infinity, shotId, timing, from, success = false;
  for (let step = 0; step < down + 365; step++) {
    engine.step({shootDown: accepted && step === down, shootUp: step === up});
    if (accepted && step === down && p.shot?.held) {
      const ideal = p.shot.releaseAt;
      up = down + Math.round(Math.max(Math.min(down * dt, ideal), ideal + input.holdHoops) / dt);
    }
    for (const event of engine.drainEvents()) {
      if (event.playerId === p.id && event.type === 'release') {
        shotId = event.shotId;
        timing = event.quality;
        from = event.x;
      }
      if (shotId && event.shotId === shotId && event.type === 'score') success = true;
    }
    if (step === down && !accepted) break;
  }
  session.dispose();
  return {released: shotId != null, success, timing, from};
}

function football({world, startSoccer, soccerTactics, interaction, createSoccerGestureRecognizer},
  seed, stage, search, input, accepted, profile, slot) {
  const config = world.minigames, balance = config.soccer;
  const engine = {data: {config: world}, state: {buildings: [], minigameProgress: {}, minigameLevels: {},
    minigameWins: {}, minigameEquipment: {soccer: {}}, hangar: {}, alienUpgrades: {},
    team: {...balance.team, rank: 0}, players: []}};
  const session = startSoccer({engine, state:engine.state, balance, seed, level: stage, difficulty: 'normal', role: 'field', kidsSearch: search});
  const model = session.debug.model;
  model.setDesignTactics(soccerTactics);
  const s = model.getState(), ballY = balance.physics.ballRadius, p = s.players[0];
  Object.assign(s, {phase:'playing', restart:null, attackDir:1, controlled:0, switchCooldown:100, mode:'attack'});
  for (const q of s.players) {
    Object.assign(q, {x:q.team ? 12 : 0, z:(q.id % 2 ? 1 : -1) * (10 + q.id), recover:100,
      cooldown:0, slideTime:0, vx:0, vz:0, fx:q.team ? -1 : 1, fz:0});
  }
  const flank = seed % 2 ? -1 : 1;
  Object.assign(p, {x:[40, 43, 45][seed % 3], z:flank * [0,2.2,4.5][Math.floor(seed / 3) % 3], recover:0});
  const keeper = s.players.find(q => q.team === 1 && q.role === 'keeper');
  Object.assign(keeper, {x:51, z:flank * (seed % 3) * .9, recover:0});
  Object.assign(s.ball, {owner:0, x:p.x + balance.physics.dribbleOffset, z:p.z, y:ballY, grace:100, lastTeam:0, lastPlayer:0});
  const recognizer = createSoccerGestureRecognizer({
    thresholds: {...interaction.gesture_thresholds, swipe_min_distance_px: profile?.swipe ?? 24}, kids: profile,
  });
  recognizer.setEnabled(true);
  recognizer.setState('attack', ['kick']);
  const rect = {left:slot.x, right:slot.x + slot.width, top:slot.y, bottom:slot.y + slot.height};
  // Paired input originates from the baseline slot centre in the caller.
  const [x, y] = input.point;
  const hx = 52.5;
  const targetZ = keeper.z >= 0 ? -2.45 : 2.45;
  const angle = Math.atan2(targetZ - p.z, hx - p.x) + radians(input.angle);
  const x2 = x + Math.cos(angle) * input.drag, y2 = y + Math.sin(angle) * input.drag;
  const down = input.reaction, up = down + Math.round(input.holdSoccer / dt);
  let released = false, success = false, heading, manual;
  for (let step = 0; step <= up + 220; step++) {
    const time = step * dt * 1000;
    if (accepted && step === down) recognizer.begin('kick', 1, x, y, rect, time);
    if (accepted && step === up - 2) recognizer.move(1, x2, y2, time);
    if (accepted && step === up) recognizer.end(1, x2, y2, time);
    const sample = recognizer.sample(1, time, {kick:{x:hx - p.x,z:-p.z}});
    model.update(dt, sample);
    for (const event of model.drainEvents()) {
      if (event.type === 'shot' && event.player === p.id) {
        released = true;
        heading = +Math.atan2(s.ball.vz, s.ball.vx).toFixed(4);
        manual = sample.kickAim.manual;
      }
      if (event.type === 'goal' && event.player === p.id && event.team === 0) success = true;
    }
    if ((!accepted && step === down) || success) break;
  }
  session.dispose();
  return {released, success, heading, manual};
}

const spreadsheet = new Map();
async function run() {
  const temp = await mkdtemp(path.join(tmpdir(), 'kids-controls-bots-'));
  try {
    const dir = path.join(temp, 'island');
    await overlay(dir);
    const data = await load(dir);
    const sets = [
      {name:'tune', from: 1, count: 72},
      {name:'holdout', from: 30001, count: 180},
    ];
    const rows = [];
    const split = process.argv[3];
    if (split && !sets.some(set => set.name === split)) throw Error('Unknown split');
    for (const {name, from, count} of sets.filter(set => !split || set.name === split)) {
      for (const [game, stages, contract, trial] of [
        ['hoops', [1,5,10], data.hoopsControls, basketball],
        ['soccer', [1,8,15], data.soccerControls, football],
      ]) {
        const slot = contract.layouts['844x390'].slots.primary;
        const center = [slot.x + slot.width / 2, slot.y + slot.height / 2];
        for (const age of [7,9,12]) for (const stage of stages) for (let index = 0; index < count / stages.length; index++) {
          const seed = from + index + stage * 100;
          const synthetic = gesture(seed, age);
          const input = {...synthetic, point: [center[0] + synthetic.x, center[1] + synthetic.y]};
          const modes = [false, true].map(enabled => {
            const search = `?kidsControls=${enabled ? 1 : 0}&kidsControlsAge=${age}`;
            const profile = kidsControls(search), rect = growActions(contract, profile).layouts['844x390'].slots.primary;
            const accepted = hit(rect, center, input);
            return {accepted, ...trial(data, seed, stage, search, input, accepted, profile, rect)};
          });
          if (age === 12) assert.deepEqual(modes[0], modes[1], `${game}/${stage}/${seed}`);
          rows.push({set:name, game, age, stage, seed, miss:input.miss, base:modes[0], assisted:modes[1]});
        }
      }
    }
    for (const row of rows) {
      const key = `${row.set}/${row.game}/${row.age}`;
      if (!spreadsheet.has(key)) spreadsheet.set(key, {n:0, wins:[0,0], released:[0,0], accepted:[0,0], gains:0, losses:0});
      const item = spreadsheet.get(key);
      item.n++;
      for (const [i, mode] of [row.base, row.assisted].entries()) {
        item.wins[i] += Number(mode.success);
        item.released[i] += Number(mode.released);
        item.accepted[i] += Number(mode.accepted);
      }
      item.gains += Number(!row.base.success && row.assisted.success);
      item.losses += Number(row.base.success && !row.assisted.success);
    }
    const summary = Object.fromEntries([...spreadsheet].map(([key, item]) => [key, {...item,
      wilson:item.wins.map(n => wilson(n, item.n))}]));
    if (!split || split === 'holdout') {
      for (const game of ['hoops','soccer']) {
        const youngest = summary[`holdout/${game}/7`];
        const oldest = summary[`holdout/${game}/12`];
        const rate = youngest.wins[1] / youngest.n;
        assert.ok(rate >= .40 && rate <= .70 && youngest.wins[1] > youngest.wins[0], game);
        assert.ok(oldest.wins[1] / oldest.n <= .95, game);
      }
    }
    const out = process.argv[2];
    if (!out) throw Error('Usage: node bots.mjs OUTPUT.json [tune|holdout]');
    await writeFile(out, JSON.stringify({profiles, summary, rows}) + '\n');
    console.table(Object.fromEntries(Object.entries(summary).map(([key, {n,wins,released,gains,losses}]) => [key,
      {n, base:wins[0], assisted:wins[1], released:released.join('/'), gains, losses}])));
  } finally {
    await rm(temp, {recursive:true, force:true});
  }
}

await run();
