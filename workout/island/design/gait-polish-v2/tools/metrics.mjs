export const LANDMARKS = Object.freeze([
  'Hips', 'Head', 'LeftLeg', 'LeftFoot', 'RightLeg', 'RightFoot', 'LeftHand', 'RightHand',
]);

const SCOPES = ['all', 'run', 'stop', 'turn', 'dribble', 'action', 'idle'];
const FOOT_INDEX = [3, 5];
const SAME_METRES = 1e-5;
const CONTACT_BAND = .025;

function bucket() {
  return {
    steps: [], jerk: 0, jerkSamples: 0, moving: 0, same: 0,
    hipJerk: 0, hipJerkPeak: 0, handTravel: 0, handSamples: 0, stillHands: 0,
    plantedTravel: 0, plantedSamples: 0, plantedPeak: 0,
    reverseKnees: 0, measuredKnees: 0, extreme: null,
  };
}

function quantile(sorted, fraction) {
  if (!sorted.length) return null;
  const rank = (sorted.length - 1) * fraction;
  const lo = Math.floor(rank), hi = Math.ceil(rank);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (rank - lo);
}

function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function localPose({ yaw, position, joints }) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return joints.map(([x, y, z]) => {
    const dx = x - position[0], dz = z - position[2];
    return [c * dx - s * dz, y - position[1], s * dx + c * dz];
  });
}

function validSample({ position, joints, yaw }) {
  const point = p => p?.length === 3 && p.every(Number.isFinite);
  return Number.isFinite(yaw) && point(position) && joints?.length === LANDMARKS.length && joints.every(point);
}

function measureFall(track, player, contiguous, fps, falls, exposure) {
  const { canFall, restPelvis, torsoUp, joints, position, role, frame } = player;
  if (!canFall || !(restPelvis > 0)) {
    track.low = null;
    track.wasUpright = false;
    return;
  }
  const actorRole = role || 'other';
  exposure[actorRole] = (exposure[actorRole] || 0) + 1;
  const below = joints[0][1] - position[1] < .65 * restPelvis ||
    (Number.isFinite(torsoUp) && torsoUp < .70);
  if (!contiguous) {
    track.low = null;
    track.wasUpright = false;
  }
  if (below) {
    if (track.wasUpright && !track.low) track.low = { first: frame, role: actorRole };
    track.wasUpright = false;
  } else {
    const low = track.low;
    if (low && frame - low.first >= 3 && frame - low.first <= fps) {
      falls[low.role] = (falls[low.role] || 0) + 1;
    }
    track.low = null;
    track.wasUpright = true;
  }
}

function addObservation(out, sample, previous) {
  out.steps.push(sample.step);
  if (!out.extreme || sample.step > out.extreme.step) {
    out.extreme = { actor: sample.actor, frame: sample.frame, step: sample.step };
  }
  if (previous) {
    out.jerk += Math.abs(sample.step - previous.step);
    const hipJerk = Math.abs(sample.hipStep - previous.hipStep);
    out.hipJerk += hipJerk;
    out.hipJerkPeak = Math.max(out.hipJerkPeak, hipJerk);
    out.jerkSamples++;
  }
  if (sample.moving) {
    out.moving++;
    out.same += Number(sample.same);
    out.handTravel += sample.handTravel;
    out.handSamples += 2;
    out.stillHands += Number(sample.stillHands);
  }
  for (const travel of sample.planted) {
    out.plantedTravel += travel;
    out.plantedSamples++;
    out.plantedPeak = Math.max(out.plantedPeak, travel);
  }
  for (const knee of sample.knees || []) {
    if (!Number.isFinite(knee)) continue;
    out.measuredKnees++;
    out.reverseKnees += Number(knee < -5);
  }
}

function observations(player, last, local, fps) {
  const { joints, position, yaw } = player;
  const deltas = joints.map((p, i) => distance(p, last.joints[i]));
  const articulation = local.map((p, i) => distance(p, last.local[i]));
  const angle = Math.atan2(Math.sin(yaw - last.yaw), Math.cos(yaw - last.yaw));
  const moving = fps * Math.hypot(position[0] - last.position[0], position[2] - last.position[2]) >= .35 ||
    fps * Math.abs(angle) >= .4;
  const planted = [];
  if (Math.abs(position[1]) < .03 && Math.abs(last.position[1]) < .03) {
    for (const [side, i] of FOOT_INDEX.entries()) {
      const height = player.restAnkle?.[side];
      if (!Number.isFinite(height) || Math.abs(joints[i][1] - height) > CONTACT_BAND ||
          Math.abs(last.joints[i][1] - height) > CONTACT_BAND) continue;
      planted.push(Math.hypot(joints[i][0] - last.joints[i][0], joints[i][2] - last.joints[i][2]));
    }
  }
  return {
    actor: player.id, frame: player.frame,
    step: Math.sqrt(deltas.reduce((sum, d) => sum + d * d, 0) / LANDMARKS.length),
    hipStep: local[0][1] - last.local[0][1],
    moving,
    same: articulation.every(d => d <= SAME_METRES),
    handTravel: articulation[6] + articulation[7],
    stillHands: articulation[6] <= SAME_METRES && articulation[7] <= SAME_METRES,
    planted,
    knees: player.knees,
  };
}

export function createRunMetrics({ fps = 60 } = {}) {
  const tracks = new Map();
  const buckets = Object.fromEntries(SCOPES.map(scope => [scope, bucket()]));
  const falls = {}, exposure = {};
  let valid = 0, missing = 0, cuts = 0;
  return {
    pushPlayer(player) {
      const { id, frame, live = true, scope, position } = player;
      if (!live || !validSample(player)) {
        if (live) missing++;
        tracks.delete(id);
        return;
      }
      valid++;
      const last = tracks.get(id);
      const consecutive = last?.frame + 1 === frame;
      // Known presentation cuts, plus positions more than 0.75 m apart in one 60 Hz tick.
      const cut = player.cut || (consecutive && distance(position, last.position) > .75 * 60 / fps);
      if (cut) cuts++;
      const contiguous = consecutive && !cut;
      const local = localPose(player);
      const track = {
        frame, position, local, yaw: player.yaw, joints: player.joints, scope,
        low: last?.low, wasUpright: last?.wasUpright, previous: null,
      };
      measureFall(track, player, contiguous, fps, falls, exposure);
      if (contiguous) {
        const obs = observations(player, last, local, fps);
        addObservation(buckets.all, obs, last.previous);
        if (scope !== 'all' && buckets[scope]) {
          addObservation(buckets[scope], obs, last.scope === scope ? last.previous : null);
        }
        track.previous = obs;
      }
      tracks.set(id, track);
    },
    finish() {
      const byScope = {};
      for (const [scope, { steps, ...sums }] of Object.entries(buckets)) {
        steps.sort((a, b) => a - b);
        const median = quantile(steps, .5);
        const maxStep = steps.at(-1) ?? null;
        const peak = steps.length >= 8 && median > SAME_METRES ? maxStep / median : null;
        byScope[scope] = { ...sums, pairs: steps.length, medianStep: median, maxStep, peak };
      }
      return { fps, valid, missing, cuts, falls, exposure, byScope };
    },
  };
}

export function summarizeRuns(records) {
  if (!records.length) throw new RangeError('At least one seed is required');
  const runs = records.map(row => row.metrics);
  const total = (rows, key) => rows.reduce((n, row) => n + (row[key] || 0), 0);
  const mean = (rows, value, count) => total(rows, count) ? total(rows, value) / total(rows, count) : null;
  const maximum = (rows, key) => rows.reduce((peak, row) =>
    row[key] == null ? peak : Math.max(peak ?? 0, row[key]), null);
  const sumRoles = key => {
    const roles = new Set(runs.flatMap(run => Object.keys(run[key])));
    return Object.fromEntries([...roles].map(role => [role, total(runs.map(run => run[key]), role)]));
  };
  const byScope = {};
  for (const scope of SCOPES) {
    const rows = runs.map(run => run.byScope[scope]);
    const peaks = rows.map(row => row.peak).filter(Number.isFinite).sort((a, b) => a - b);
    const peakIndex = peaks.length ? rows.findIndex(row => row.peak === peaks.at(-1)) : -1;
    byScope[scope] = {
      pairs: total(rows, 'pairs'), peakSeeds: peaks.length,
      peakMax: peaks.at(-1) ?? null, peakP95: quantile(peaks, .95), peakMedian: quantile(peaks, .5),
      peakExample: peakIndex < 0 ? null : { seed: records[peakIndex].seed, ...rows[peakIndex].extreme },
      maxStep: maximum(rows, 'maxStep'), jerk: mean(rows, 'jerk', 'jerkSamples'),
      jerkSamples: total(rows, 'jerkSamples'), moving: total(rows, 'moving'), same: total(rows, 'same'),
      hipJerk: mean(rows, 'hipJerk', 'jerkSamples'), hipJerkPeak: maximum(rows, 'hipJerkPeak'),
      handTravel: mean(rows, 'handTravel', 'handSamples'), stillHands: total(rows, 'stillHands'),
      plantedTravel: mean(rows, 'plantedTravel', 'plantedSamples'), plantedSamples: total(rows, 'plantedSamples'),
      plantedPeak: maximum(rows, 'plantedPeak'),
      reverseKnees: total(rows, 'reverseKnees'), measuredKnees: total(rows, 'measuredKnees'),
    };
  }
  return {
    seeds: records.length, fps: runs[0].fps, valid: total(runs, 'valid'), missing: total(runs, 'missing'),
    cuts: total(runs, 'cuts'), falls: sumRoles('falls'), exposure: sumRoles('exposure'), byScope,
  };
}
