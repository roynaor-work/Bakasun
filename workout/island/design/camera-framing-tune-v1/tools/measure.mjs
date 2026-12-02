import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { axes, boxes, createFraming, envelope, limitsFor, proxyHeight, viewProject, STRATEGIES } from '../camera-director-framing-tune.mjs';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const island = 'workout/island/';
const source = {
  base: '589b632ee2de36de772a72ce31e38a1010d3abf5',
  recordings: '5047bc76b28a2f3f0af80284b0dc99406e423094',
  wire: '362de45a3641228a94f86612c1bbd106449e6186',
};
const pack = island + 'design/camera-director-v1/';
const scratch = mkdtempSync(join(tmpdir(), 'camera-tune-'));
const git = (ref, path) => execFileSync('git', ['show', ref + ':' + path], { cwd: root, maxBuffer: 16_000_000 });
function materialize(ref, path, destination = path) {
  const file = join(scratch, destination);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, git(ref, path));
}
const load = (path) => import(pathToFileURL(join(scratch, path)));
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const vector = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const norm = (a) => Math.hypot(a.x, a.y, a.z);

function statistics(sport) {
  const limit = limitsFor(sport);
  return { n: 0, clipsBall: 0, clipsPlayer: 0, clipsEither: 0, switchClips: 0, maxClipRun: 0, tooSmall: 0, infeasibleHeightBound: 0, heights: Array(8401).fill(0),
    sumHeight: 0, minHeight: Infinity, safetyFrames: 0, jumps: 0, maxStep: 0, jerkSum: 0, jerkN: 0,
    transition: 0, live: 0, dead: 0, liveBall: 0, livePlayer: 0, liveTooSmall: 0, limit: limit.height };
}

function sample(row, motion, frame, camera, h, dt, isTune) {
  const a = axes(camera.yaw, camera.elevation);
  const subjects = boxes(frame);
  const tan = Math.tan(camera.fov * Math.PI / 360);
  const sx = tan * camera.aspect, sy = tan;
  const depth = dot(camera.position, a.back);
  const r = dot(camera.position, a.right);
  const u = dot(camera.position, a.up);
  const clipped = subjects.map((subject) => {
    const f = envelope([subject], a, sx, sy);
    return depth < f.required - 1e-7 || r < f.left - sx * depth || r > sx * depth - f.right ||
      u < f.bottom - sy * depth || u > sy * depth - f.top;
  });
  const feet = { x: frame.active.x, y: frame.active.y || 0, z: frame.active.z };
  const head = { ...feet, y: feet.y + proxyHeight };
  const bottom = viewProject(feet, camera, a), top = viewProject(head, camera, a);
  const height = bottom.depth > (camera.near ?? .1) && top.depth > (camera.near ?? .1) ? h / 2 * Math.abs(top.y - bottom.y) : 0;

  row.n++;
  row.clipsPlayer += Number(clipped[0]);
  row.clipsBall += Number(clipped[1]);
  const lost = clipped.some(Boolean);
  if (motion.active != null && motion.active !== frame.active.id) motion.sinceSwitch = 0;
  else motion.sinceSwitch = (motion.sinceSwitch ?? Infinity) + dt;
  motion.active = frame.active.id;
  motion.clipRun = lost ? (motion.clipRun ?? 0) + 1 : 0;
  row.clipsEither += Number(lost);
  row.switchClips += Number(lost && motion.sinceSwitch <= .25);
  row.maxClipRun = Math.max(row.maxClipRun, motion.clipRun);
  row.tooSmall += Number(height < row.limit);
  row.sumHeight += height;
  row.minHeight = Math.min(row.minHeight, height);
  row.heights[Math.min(row.heights.length - 1, Math.floor(height * 10))]++;
  row.safetyFrames += Number(!!camera.safetyFit);
  row.transition += Number(camera.mode === 'transition');
  if (frame.dead) row.dead++;
  else {
    row.live++;
    row.livePlayer += Number(clipped[0]);
    row.liveBall += Number(clipped[1]);
    row.liveTooSmall += Number(height < row.limit);
  }
  if (isTune) {
    const f = envelope(subjects, a, sx, sy);
    const bound = h / 2 * proxyHeight * (Math.cos(camera.elevation) + Math.sin(camera.elevation) * tan) /
      (tan * Math.max(.4, f.required - dot(head, a.back)));
    row.infeasibleHeightBound += Number(bound < row.limit);
  }
  if (motion.camera) {
    const delta = vector(camera.position, motion.camera.position), step = norm(delta);
    const b = motion.axes;
    const angle = Math.acos(Math.max(-1, Math.min(1, dot(a.back, b.back)))) * 180 / Math.PI;
    if (step > 2 || angle > 8 || Math.abs(camera.fov - motion.camera.fov) > 4 || camera.cut) row.jumps++;
    row.maxStep = Math.max(row.maxStep, step);
    if (motion.delta) {
      const accel = vector(delta, motion.delta);
      if (motion.accel) {
        row.jerkSum += (norm(vector(accel, motion.accel)) / dt ** 3) ** 2;
        row.jerkN++;
      }
      motion.accel = accel;
    }
    motion.delta = delta;
  }
  motion.camera = camera;
  motion.axes = a;
}

function report(row) {
  function quantile(p) {
    let count = 0;
    for (let i = 0; i < row.heights.length; i++) {
      count += row.heights[i];
      if (count > Math.floor(p * (row.n - 1))) return i / 10;
    }
  }
  const { heights, sumHeight, minHeight, jerkSum, jerkN, ...counts } = row;
  return { ...counts, mean: sumHeight / row.n, p05: quantile(.05), median: quantile(.5), min: minHeight, jerkRms: Math.sqrt(jerkSum / jerkN) };
}

try {
  const compressed = git(source.recordings, pack + 'verification/recordings.bin.gz');
  const index = JSON.parse(gunzipSync(git(source.recordings, pack + 'verification/recordings.json.gz')));
  if (createHash('sha256').update(compressed).digest('hex') !== index.sha256) throw Error('Recording checksum');
  const data = gunzipSync(compressed);
  for (const name of ['recordings', 'existing-camera', 'profiles', 'geometry']) materialize(source.recordings, pack + name + '.mjs');
  for (const name of ['camera-director', 'camera-director-wire', 'camera-director-geometry', 'camera-director-adapters']) {
    materialize(source.wire, island + 'minigames/' + name + '.mjs', island + 'wire/' + name + '.mjs');
  }
  for (const folder of ['vendor', 'minigames']) symlinkSync(join(root, island, folder), join(scratch, island, folder), 'dir');
  const { decodeGame, frameAt } = await load(pack + 'recordings.mjs');
  const { createExistingCamera } = await load(pack + 'existing-camera.mjs');
  const { soccerProfile } = await load(pack + 'profiles.mjs');
  const { createDirectorCamera } = await load(island + 'wire/camera-director-wire.mjs');
  const config = JSON.parse(readFileSync(join(root, island, 'data/config.json'))).minigames;
  const feel = JSON.parse(readFileSync(join(root, island, 'design/feel/hoops.json')));
  const dt = 1 / 60, groups = [];
  const count = Number(process.env.CAMERA_TUNE_GAMES || 50);
  const selected = process.env.CAMERA_TUNE_STRATEGY?.split(',') || ['existing', 'codex', 'near', ...STRATEGIES];

  function wired(sport, aspect, framing) {
    const director = createDirectorCamera({ sport, aspect, court: { rimX: 12.75 }, pitch: { length: 105 }, fit: framing });
    const mockCamera = { position: { set() {} }, lookAt() {}, updateProjectionMatrix() {}, updateMatrixWorld() {} };
    return (frame) => director.apply(mockCamera, sport === 'hoops' ? frame : {
      ...frame, attackDir: frame.attack, controlled: frame.players.findIndex(p => p.id === frame.controlled),
    }, dt, frame.ball);
  }

  for (const sport of ['hoops', 'soccer']) {
    for (const [width, height] of [[844, 390], [390, 844]]) {
      const aspect = width / height, stats = Object.fromEntries(selected.map(name => [name, statistics(sport)]));
      const group = { sport, width, height, games: 0, modes: null };
      const games = index.games.map((g, i) => ({ ...g, i })).filter(g => g.sport === sport).slice(0, count);
      for (const { i } of games) {
        const game = decodeGame(index, data, i);
        const c = sport === 'hoops' ? config.streetSlam : soccerProfile(config.soccer);
        const runs = Object.fromEntries(selected.map(name => {
          if (name === 'existing') {
            const camera = createExistingCamera(sport, c, aspect, feel);
            return [name, (f, events) => camera.update(f, dt, events)];
          }
          if (name === 'codex' || name === 'near') return [name, wired(sport, aspect, name)];
          const camera = createFraming({ sport, aspect, strategy: name });
          return [name, f => camera.update(f, dt)];
        }));
        const motion = Object.fromEntries(selected.map(name => [name, {}]));
        let eventIndex = 0;
        for (let tick = 12; tick <= game.ticks; tick++) {
          const frame = frameAt(game, tick * dt), events = [];
          while (eventIndex < game.events.length && game.events[eventIndex].tick <= tick) events.push(game.events[eventIndex++]);
          for (const name of selected) sample(stats[name], motion[name], frame, runs[name](frame, events), height, dt, STRATEGIES.includes(name));
        }
      }
      group.games = games.length;
      group.modes = Object.fromEntries(selected.map(name => [name, report(stats[name])]));
      groups.push(group);
      console.error(sport, width, height, groups.length, 'of 4', JSON.stringify(Object.fromEntries(selected.map(name => {
        const r = group.modes[name];
        return [name, [r.mean.toFixed(1), r.p05, (100*r.clipsBall/r.n).toFixed(1), (100*r.clipsPlayer/r.n).toFixed(1), r.jumps]];
      }))));
    }
  }
  console.log(JSON.stringify({ source, sourceHz: index.recordHz, evaluationHz: 60,
    recordingSHA256: index.sha256, games: groups }, null, 2));
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
