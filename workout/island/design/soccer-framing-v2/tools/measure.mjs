import assert from 'node:assert/strict';
import { createSoccerFraming, soccerPhase } from '../camera-director-soccer-framing-v2.mjs';
import { openSources, sources } from './sources.mjs';

const width = 844, height = 390, aspect = width / height, dt = 1 / 60;
const phases = ['all', 'playing', 'corner', 'freeKick', 'penalty', 'throwIn', 'goalKick',
  'otherRestart', 'kickoff', 'goal', 'halftime', 'fulltime', 'finished'];
const experiments = {
  v2: {},
  'fixed-zoom': { density: false },
  'higher-camera': { low: false },
  'no-attack-bias': { attackBias: false },
  'generic-restart': { restarts: false },
};
const modes = (process.env.FRAMING_MODES || 'v1,v2,fixed-zoom,higher-camera,no-attack-bias,generic-restart').split(',');
const gameLimit = Number(process.env.FRAMING_SOCCER_GAMES || 50);
assert.ok(Number.isInteger(gameLimit) && gameLimit > 0 && gameLimit <= 50, 'Expected 1 to 50 soccer recordings');
assert.ok(modes.every(name => name === 'v1' || Object.hasOwn(experiments, name)), 'Unknown comparison mode');
const patched = process.argv.includes('--patched');
const corpus = await openSources(patched);
const { axes, boxes, createFraming, envelope, proxyHeight, viewProject } = corpus.before;
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const vector = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const length = a => Math.hypot(a.x, a.y, a.z);
const dummyCamera = { position: { set() {} }, lookAt() {}, updateProjectionMatrix() {}, updateMatrixWorld() {} };

function fresh() {
  return { frames: 0, reached: 0, playerClips: 0, ballClips: 0, eitherClips: 0, nearSwitchClips: 0,
    phaseEntries: 0, jumps: 0, heightSum: 0, heightMin: Infinity,
    maxStep: 0, maxTurn: 0, maxFovStep: 0, maxClipFrames: 0, jerkSquares: 0, jerkCount: 0,
    bins: new Uint32Array(8401) };
}

function evaluate(frame, pose, last, limit) {
  const a = axes(pose.yaw, pose.elevation);
  const sy = Math.tan(pose.fov * Math.PI / 360), sx = sy * aspect;
  const depth = dot(pose.position, a.back), r = dot(pose.position, a.right), u = dot(pose.position, a.up);
  const [playerClips, ballClips] = boxes(frame).map(subject => {
    const bound = envelope([subject], a, sx, sy);
    return depth < bound.required - 1e-7 || r < bound.left - sx * depth || r > sx * depth - bound.right ||
      u < bound.bottom - sy * depth || u > sy * depth - bound.top;
  });
  const feet = { x: frame.active.x, y: frame.active.y || 0, z: frame.active.z };
  const bottom = viewProject(feet, pose, a), top = viewProject({ ...feet, y: feet.y + proxyHeight }, pose, a);
  const px = bottom.depth > pose.near && top.depth > pose.near ? height / 2 * Math.abs(top.y - bottom.y) : 0;
  const mode = frame.sport === 'soccer' ? soccerPhase(frame) : frame.phase;
  let step = 0, angle = 0, fovStep = 0, jerk = null;
  if (last.position) {
    const delta = vector(pose.position, last.position);
    step = length(delta);
    angle = Math.acos(Math.max(-1, Math.min(1, dot(a.back, last.back)))) * 180 / Math.PI;
    fovStep = Math.abs(pose.fov - last.fov);
    if (last.delta) {
      const accel = vector(delta, last.delta);
      if (last.accel) jerk = length(vector(accel, last.accel)) / dt ** 3;
      last.accel = accel;
    }
    last.delta = delta;
  }
  last.sinceSwitch = last.active != null && last.active !== frame.active.id ? 0 : (last.sinceSwitch ?? Infinity) + dt;
  const either = playerClips || ballClips, phaseEntry = last.mode !== mode;
  last.clipRun = either ? (last.clipRun ?? 0) + 1 : 0;
  last.phaseClipRun = either ? (phaseEntry ? 1 : (last.phaseClipRun ?? 0) + 1) : 0;
  Object.assign(last, { position: pose.position, back: a.back, fov: pose.fov, active: frame.active.id, mode });
  return { mode, px, reached: px >= limit, playerClips, ballClips, either, nearSwitch: either && last.sinceSwitch <= .25,
    phaseEntry, step, angle, fovStep, jerk, jump: step > 2 || angle > 8 || fovStep > 4 || pose.cut === true };
}

function add(row, sample, run) {
  row.frames++;
  row.reached += Number(sample.reached);
  row.playerClips += Number(sample.playerClips);
  row.ballClips += Number(sample.ballClips);
  row.eitherClips += Number(sample.either);
  row.nearSwitchClips += Number(sample.nearSwitch);
  row.phaseEntries += Number(sample.phaseEntry);
  row.jumps += Number(sample.jump);
  row.heightSum += sample.px;
  row.heightMin = Math.min(row.heightMin, sample.px);
  row.maxStep = Math.max(row.maxStep, sample.step);
  row.maxTurn = Math.max(row.maxTurn, sample.angle);
  row.maxFovStep = Math.max(row.maxFovStep, sample.fovStep);
  row.maxClipFrames = Math.max(row.maxClipFrames, run);
  row.bins[Math.min(row.bins.length - 1, Math.floor(sample.px * 10))]++;
  if (sample.jerk !== null) {
    row.jerkSquares += sample.jerk ** 2;
    row.jerkCount++;
  }
}

function finish(row) {
  const { bins, heightSum, jerkSquares, jerkCount, heightMin, ...counts } = row;
  const rate = value => row.frames ? value / row.frames : null;
  function quantile(fraction) {
    if (!row.frames) return null;
    let seen = 0;
    for (const [i, count] of bins.entries()) {
      seen += count;
      if (seen > Math.floor((row.frames - 1) * fraction)) return i / 10;
    }
  }
  return { ...counts, heightRate: rate(row.reached), playerClipRate: rate(row.playerClips),
    ballClipRate: rate(row.ballClips), eitherClipRate: rate(row.eitherClips),
    meanPx: rate(heightSum), minPx: Number.isFinite(heightMin) ? heightMin : null,
    p05Px: quantile(.05), medianPx: quantile(.5), jerkRms: jerkCount ? Math.sqrt(jerkSquares / jerkCount) : null };
}

function wired(game, before) {
  const wire = before ? corpus.oldWire : corpus.wire;
  const apply = wire.createDirectorCamera({
    sport: game.sport, aspect, pitch: game.pitch, court: { rimX: 12.75 }, tune: true, soccerV2: !before,
  });
  return frame => apply.apply(dummyCamera, {
    ...frame,
    controlled: game.sport === 'soccer' ? frame.players.findIndex(p => p.id === frame.controlled) : frame.controlled,
    attackDir: frame.attack,
    ball: { ...frame.ball, lastTeam: frame.possession },
  }, dt, null);
}

try {
  const soccer = Object.fromEntries(modes.map(name => [name, Object.fromEntries(phases.map(p => [p, fresh()]))]));
  let soccerGames = 0, hoopsGames = 0, hoopsFrames = 0;
  let hoopsMismatch = 0;
  const perGame = [];
  for (const [i, entry] of corpus.index.games.entries()) {
    if (entry.sport === 'hoops' ? !patched : soccerGames >= gameLimit) continue;
    const game = corpus.decodeGame(corpus.index, corpus.bytes, i);
    if (entry.sport === 'hoops') {
      const before = wired(game, true), after = wired(game, false);
      for (let tick = 12; tick <= game.ticks; tick++) {
        const frame = corpus.frameAt(game, tick * dt);
        if (JSON.stringify(before(frame)) !== JSON.stringify(after(frame))) hoopsMismatch++;
        hoopsFrames++;
      }
      hoopsGames++;
      continue;
    }
    const camera = Object.fromEntries(modes.map(name => {
      if (patched && name === 'v2') return [name, wired(game, false)];
      const view = name === 'v1' ? createFraming({ sport: 'soccer', aspect })
        : createSoccerFraming({ aspect, pitch: game.pitch, experiments: experiments[name] });
      return [name, frame => view.update(frame, dt)];
    }));
    const history = Object.fromEntries(modes.map(name => [name, {}]));
    const gameRow = Object.fromEntries(modes.map(name => [name, { frames: 0, reached: 0, playerClips: 0, ballClips: 0 }]));
    for (let tick = 12; tick <= game.ticks; tick++) {
      const frame = corpus.frameAt(game, tick * dt);
      for (const name of modes) {
        const pose = camera[name](frame);
        const sample = evaluate(frame, pose, history[name], 36);
        add(soccer[name].all, sample, history[name].clipRun);
        soccer[name][sample.mode] ??= fresh();
        add(soccer[name][sample.mode], sample, history[name].phaseClipRun);
        const row = gameRow[name];
        row.frames++;
        row.reached += Number(sample.reached);
        row.playerClips += Number(sample.playerClips);
        row.ballClips += Number(sample.ballClips);
      }
    }
    perGame.push({ seed: game.seed, stage: game.stage, modes: gameRow });
    soccerGames++;
    if (soccerGames % 10 === 0) console.error('Soccer recordings measured:', soccerGames);
  }
  assert.equal(hoopsMismatch, 0, 'Basketball changed behind soccer-only flag');
  const output = Object.fromEntries(Object.entries(soccer).map(([name, groups]) =>
    [name, Object.fromEntries(Object.entries(groups).map(([phase, values]) => [phase, finish(values)]))]));
  if (gameLimit === 50 && output.v1) {
    const { frames, playerClips, ballClips, reached, jumps } = output.v1.all;
    assert.deepEqual({ frames, playerClips, ballClips, reached, jumps },
      { frames: 620788, playerClips: 10697, ballClips: 3496, reached: 598097, jumps: 0 },
      'Historical baseline did not reproduce');
  }
  if (gameLimit === 50 && output.v2) {
    for (const [phase, row] of Object.entries(output.v2)) {
      if (!row.frames) continue;
      assert.ok(row.heightRate >= .70 && row.eitherClipRate < .01 && row.jumps === 0, 'Framing target missed in ' + phase);
    }
  }
  console.log(JSON.stringify({
    sources, engine: corpus.index.base, recordingSha256: corpus.index.sha256, metadataSha256: corpus.metadataSha256,
    recordings: corpus.index.games.length, sourceFrames: corpus.index.games.reduce((n, g) => n + g.count, 0),
    sourceHz: corpus.index.recordHz, evaluationHz: 60, viewport: [width, height], playerTargetPx: 36,
    soccerGames, hoopsGames, hoopsFrames, hoopsMismatch, patched, soccer: output, perGame,
  }, null, 2));
} finally {
  await corpus.dispose();
}
