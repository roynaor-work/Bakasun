const frameRate = 60;
const jog = r => r.speed >= 2.5 && r.speed <= 3.9;
const sprint = r => r.speed >= 5.6;
const forward = r => r.forward > .70 && !r.action &&
  /^(dribble:)?(?:(?:v9_|v10_)?(?:jog|run|sprint)(?:_[1-5]|_ball)?|dribble_run|closeout)$/.test(r.state);
const roles = ['dribbler', 'defender', 'receiver'];
const low = row => row.pelvis < .65 * row.restPelvis || (row.torsoUp != null && row.torsoUp < .70);
const ordinary = row => ['', 'cross', 'spin', 'pass', 'steal'].includes(row.action);

function raw(row, i) {
  const leg = row.legs[i];
  return [row.id, row.frame, row.state, row.role, row.speed, row.pelvis, row.restPelvis, row.torsoUp,
    i, leg.along, leg.y, leg.knee, leg.thigh, leg.shank, leg.foot, row.stumble ? 1 : 0];
}

function cycle(rows, first, last, i) {
  const samples = rows.slice(first, last + 1);
  const legSamples = samples.flatMap(r => r.legs);
  const finite = key => legSamples.map(leg => leg[key]).filter(Number.isFinite);
  const interval = (samples.at(-1).frame - samples[0].frame) / frameRate;
  const speed = samples.slice(1).reduce((sum, row) => sum + row.speed, 0) / (samples.length - 1);
  const cadence = 2 / interval;
  const bounds = key => finite(key).length ? [Math.min(...finite(key)), Math.max(...finite(key))] : [null, null];
  const peaks = [];
  for (let j = 1; j < samples.length; j++) {
    peaks.push(Math.hypot(...samples[j].legs[i].ankle.map((value, axis) => value - samples[j - 1].legs[i].ankle[axis])));
  }
  const meanDelta = peaks.reduce((sum, v, j) => sum + (j ? Math.abs(v - peaks[j - 1]) : 0), 0) / (peaks.length - 1);
  const sorted = peaks.slice().sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return { i, speed, cadence, step: speed / cadence, state: samples[0].state,
    from: samples[0].frame, to: samples.at(-1).frame, id: samples[0].id,
    knee: bounds('knee'), thigh: bounds('thigh'), shank: bounds('shank'), foot: bounds('foot'),
    reverse: legSamples.filter(leg => leg.knee < -5).length, legFrames: legSamples.length,
    same: peaks.filter(p => p < 1e-5).length, peak: median ? sorted.at(-1) / median : null, jerk: meanDelta };
}

/** A complete cycle runs between the forward reaches of the same ankle. */
function detectCycles(rows, eligible, all, example) {
  for (let i = 0; i < 2; i++) {
    let last = null, trough = Infinity;
    for (let j = 1; j < rows.length - 1; j++) {
      const [p, r, n] = rows.slice(j - 1, j + 2);
      if (r.frame !== p.frame + 1 || n.frame !== r.frame + 1 || !forward(r) || !eligible(r)) {
        last = null;
        trough = Infinity;
        continue;
      }
      const previous = p.legs[i].along, along = r.legs[i].along, next = n.legs[i].along;
      trough = Math.min(trough, along);
      if (along >= previous && along > next && along - trough >= .07) {
        if (last !== null && r.frame - rows[last].frame >= 14 && r.frame - rows[last].frame <= 78) {
          all.push(cycle(rows, last, j, i));
          if (!example.length) example.push(...rows.slice(last, j + 1).map(r => raw(r, i)));
        }
        last = j;
        trough = along;
      }
    }
  }
}

export function analyze(tracks) {
  const cycles = { jog: [], sprint: [] }, samples = { jog: [], sprint: [] };
  const incidents = [], exposure = Object.fromEntries(roles.map(role => [role, 0]));
  const lowCounts = Object.fromEntries(roles.map(role => [role, 0]));
  for (const rows of tracks.values()) {
    detectCycles(rows, jog, cycles.jog, samples.jog);
    detectCycles(rows, sprint, cycles.sprint, samples.sprint);
    let run = [];
    for (let index = 0; index < rows.length; index++) {
      const r = rows[index], prev = rows[index - 1];
      if (r.role in exposure && ordinary(r)) {
        exposure[r.role] += 1 / frameRate;
        if (low(r)) lowCounts[r.role]++;
      }
      if (ordinary(r) && low(r) && (!prev || r.frame === prev.frame + 1)) {
        run.push(r);
        continue;
      }
      const start = run[0];
      const previous = rows[Math.max(0, index - run.length - 1)];
      const role = start && [start.role, previous.role, r.role].find(k => k !== 'other');
      if (run.length >= 3 && run.length <= frameRate && role in exposure &&
          ordinary(r) && !low(r) && ordinary(previous) && !low(previous) && r.frame === run.at(-1).frame + 1) {
        const bottom = run.reduce((a, b) => a.pelvis < b.pelvis ? a : b);
        const from = Math.max(0, index - run.length - 2);
        incidents.push({ role, id: r.id, first: start.frame, bottom: bottom.frame, last: r.frame,
          state: bottom.state, pelvis: bottom.pelvis, rest: bottom.restPelvis, torsoUp: bottom.torsoUp,
          stumble: run.some(row => row.stumble),
          frames: rows.slice(from, index + 2).flatMap(row => [raw(row, 0), raw(row, 1)]) });
      }
      run = [];
    }
  }
  return { cycles, samples, incidents, exposure, lowCounts };
}
