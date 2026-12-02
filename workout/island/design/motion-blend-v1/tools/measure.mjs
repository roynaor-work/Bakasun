/** Offline pairwise transition measurements. Independent FK and quaternion math.
 * CC0-1.0. This runner measures canonical data and baseline formula adapters;
 * it is not a replay of either live game or a perceptual smoothness test.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadData, transitions, makeScenario } from '../data.mjs';

const OUT = new URL('../verification/', import.meta.url);
const METHODS = ['cut', 'current', 'crossfade', 'inertial', 'support'];
const CANDIDATES = ['crossfade', 'inertial', 'support'];
const DEG = 180 / Math.PI;
const EPS = 1e-5;
const RATE = 120;
const INTERIOR_STEP_GUARD_DEG = 15;
const SOLE = { heel: [0, -.08, -.08], toe: [0, -.08, .16] };
const LIMITS = { poseJumpDeg: 3, angularVelocityJumpDegPerSec: 120, lockedFootSlideCm: 2, floorPenetrationCm: .5 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const mul = (a, s) => a.map(v => v * s);
const norm = a => Math.hypot(...a);
const qn = q => { const n = norm(q); assert(n > 1e-12, 'nonzero quaternion'); return mul(q, 1 / n); };
const qi = q => [-q[0], -q[1], -q[2], q[3]];
const qm = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
function qlog(q) {
  q = qn(q); if (q[3] < 0) q = mul(q, -1);
  const s = norm(q.slice(0, 3));
  return s < 1e-14 ? mul(q.slice(0, 3), 2) : mul(q.slice(0, 3), 2 * Math.atan2(s, q[3]) / s);
}
function qexp(v) { const n = norm(v), s = n > 1e-14 ? Math.sin(n / 2) / n : .5; return [...mul(v, s), Math.cos(n / 2)]; }
const qangle = (a, b) => norm(qlog(qm(qn(b), qi(qn(a))))) * DEG;
const rotate = (q, p) => qm(qm(q, [...p, 0]), qi(q)).slice(0, 3);
const wrapped = a => Math.atan2(Math.sin(a), Math.cos(a));
const rootOf = p => p.root ?? { position: [0, 0, 0], yaw: 0 };
const rootQ = p => { const y = rootOf(p).yaw || 0; return [0, Math.sin(y / 2), 0, Math.cos(y / 2)]; };
const round = v => v == null ? null : Number(v.toFixed(6));
const clean = x => JSON.parse(JSON.stringify(x, (_, v) => typeof v === 'number' ? round(v) : v));

let skeleton;
function fk(p) {
  const out = {};
  for (const b of skeleton) {
    const parent = b.parent ? out[b.parent] : { position: rootOf(p).position || [0, 0, 0], rotation: rootQ(p) };
    const local = b.name === 'Hips' ? p.hips : b.rest;
    out[b.name] = { position: add(parent.position, rotate(parent.rotation, local)), rotation: qn(qm(parent.rotation, p.rotations[b.name])) };
  }
  return out;
}
const marker = (world, bone, local) => add(world[bone].position, rotate(world[bone].rotation, local));

// Extrapolate epsilon-sided samples to the seam. This removes the ordinary
// angular travel across epsilon from a numerical C0 estimate. Residual error is
// O(epsilon^2) for a smooth trajectory, not a claim of exact analytic limits.
function sidedLimit(sample, at, side) {
  const d = side * EPS, a = sample(at + d), b = sample(at + 2 * d), rotations = {};
  for (const name of Object.keys(a.rotations)) {
    const delta = qlog(qm(qn(b.rotations[name]), qi(qn(a.rotations[name]))));
    rotations[name] = qn(qm(qexp(mul(delta, -1)), qn(a.rotations[name])));
  }
  const ar = rootOf(a), br = rootOf(b);
  return { hips: sub(mul(a.hips, 2), b.hips), rotations,
    root: { position: sub(mul(ar.position || [0, 0, 0], 2), br.position || [0, 0, 0]), yaw: ar.yaw - wrapped(br.yaw - ar.yaw) } };
}
function sidedVelocity(sample, at, side) {
  const a = side < 0 ? sample(at - 2 * EPS) : sample(at + EPS);
  const b = side < 0 ? sample(at - EPS) : sample(at + 2 * EPS);
  return Object.fromEntries(Object.keys(a.rotations).map(name => [name, mul(qlog(qm(qn(b.rotations[name]), qi(qn(a.rotations[name])))), DEG / EPS)]));
}
function seamMetrics(sample, at) {
  const a = sidedLimit(sample, at, -1), b = sidedLimit(sample, at, 1);
  const av = sidedVelocity(sample, at, -1), bv = sidedVelocity(sample, at, 1);
  let poseJumpDeg = 0, angularVelocityJumpDegPerSec = 0, poseBone = '', velocityBone = '';
  for (const name of Object.keys(a.rotations)) {
    const angle = qangle(a.rotations[name], b.rotations[name]);
    const velocity = norm(sub(bv[name], av[name]));
    if (angle > poseJumpDeg) { poseJumpDeg = angle; poseBone = name; }
    if (velocity > angularVelocityJumpDegPerSec) { angularVelocityJumpDegPerSec = velocity; velocityBone = name; }
  }
  return { poseJumpDeg, angularVelocityJumpDegPerSec, poseBone, velocityBone,
    rootTranslationJumpCm: norm(sub(rootOf(b).position, rootOf(a).position)) * 100,
    rootYawJumpDeg: Math.abs(wrapped(rootOf(b).yaw - rootOf(a).yaw)) * DEG };
}

function endpointClip(endpoint) { return endpoint.clip ?? endpoint; }
function supports(endpoint, at, end) {
  const clip = endpointClip(endpoint), result = [];
  const native = endpoint.supports ?? clip.supports ?? [];
  const loop = endpoint.loop ?? clip.loop ?? false;
  const duration = endpoint.duration ?? clip.durationSeconds ?? clip.duration;
  const k0 = loop && duration > 0 ? Math.floor(at / duration) - 1 : 0;
  const k1 = loop && duration > 0 ? Math.floor(end / duration) + 1 : 0;
  for (let k = k0; k <= k1; k++) for (const [index, support] of native.entries()) {
    if (!(support.end > support.start) || !/^(Left|Right)Foot$/.test(support.bone)) continue;
    const offset = k * (duration || 0), start = support.start + offset, stop = support.end + offset;
    if (stop >= at - 1e-9 && start <= end + 1e-9) result.push({ ...support, start, end: stop, index, cycle: k });
  }
  return result;
}
function lockWindows(scenario, transition) {
  const duration = scenario.duration;
  const fromTime = scenario.from.time ?? transition.fromTime;
  const toTime = scenario.blend?.toTime ?? scenario.toTime ?? scenario.to.time ?? transition.toTime;
  const incoming = supports(scenario.to, toTime, toTime + duration);
  const strictSource = supports(scenario.from, fromTime, fromTime + duration)
    .filter(s => s.start <= fromTime + 1e-9 && s.end > fromTime + 1e-9)
    .map(s => ({ bone: s.bone, start: 0, end: Math.min(duration, s.end - fromTime), origin: 'strict-hypothetical-source', sourceIndex: s.index, heel: s.heel ?? SOLE.heel, toe: s.toe ?? SOLE.toe, anchorTime: 0 }));
  const release = [];
  const source = strictSource.flatMap(s => {
    const common = incoming.find(t => t.bone === s.bone && t.start <= toTime + 1e-9 && t.end > toTime + 1e-9);
    if (!common) { release.push({ ...s, end: Math.min(.06,s.end), origin: 'source-release' }); return []; }
    return [{ ...s, end: Math.min(s.end,common.end-toTime), origin: 'source-contact-transfer' }];
  });
  const target = incoming
    .map(s => ({ bone: s.bone, start: Math.max(0, s.start - toTime), end: Math.min(duration, s.end - toTime), origin: 'incoming-support', sourceIndex: s.index, heel: s.heel ?? SOLE.heel, toe: s.toe ?? SOLE.toe }))
    .filter(s => s.end > s.start + 1e-9)
    .map(s => { const carry = source.find(c => c.bone === s.bone && c.end >= s.start - 1e-9); return { ...s, anchorTime: carry ? 0 : s.start }; });
  return { windows: [...source, ...target].filter(s => s.end > s.start + 1e-9), strictSource, release, fromTime, toTime };
}
function unionDuration(windows) {
  const pieces = windows.map(w => [w.start, w.end]).sort((a, b) => a[0] - b[0]);
  let sum = 0, start = 0, end = 0;
  for (const [a, b] of pieces) { if (a > end) { sum += end - start; start = a; } end = Math.max(end, b); }
  return sum + end - start;
}
function eventAudit(scenario, transition, toTime) {
  const requested = scenario.to.time ?? transition.toTime;
  const events = scenario.to.events ?? endpointClip(scenario.to).events ?? [];
  const functional = events.filter(e => !['plant','release_foot','lift','lift_off','footstep','support','land','takeoff'].includes(e.type ?? e.event) && !(/Foot$/.test(e.bone || '') && ['release','contact'].includes(e.type ?? e.event)));
  const skipped = toTime > requested + 1e-9 ? functional.filter(e => e.time >= requested - 1e-9 && e.time < toTime - 1e-9).map(e => ({ type: e.type ?? e.event, time: e.time })) : [];
  return { phaseShiftSeconds: toTime - requested, skippedFunctionalEvents: skipped,
    nextFunctionalEvent: functional.filter(e => e.time >= toTime - 1e-9).map(e => ({ type: e.type ?? e.event, originalDelaySeconds: e.time - requested, effectiveDelaySeconds: e.time - toTime }))[0] ?? null };
}
function measureScenario(scenario, transition) {
  const sample = scenario.sample, duration = scenario.duration;
  const seamEntry = seamMetrics(sample, 0), seamExit = seamMetrics(sample, duration);
  const { windows, strictSource, release, fromTime, toTime } = lockWindows(scenario, transition);
  const fullStart = -1 / 30, fullEnd = duration + 1 / 30;
  const times = new Set([fullStart, 0, duration, fullEnd]);
  for (let i = 0; fullStart + i / RATE <= fullEnd; i++) times.add(fullStart + i / RATE);
  // Include every declared support boundary, not only samples on the 120Hz grid.
  for (const w of [...windows,...strictSource,...release]) { times.add(w.start); times.add(w.end); times.add(w.anchorTime); }
  const sorted = [...times].sort((a, b) => a - b);
  const sampled = sorted.map(t => ({ t, pose: sample(t) }));
  let floorPenetrationCm = 0, floorWholeWindowCm = 0, peak120StepDeg = 0, peak120VelocityChangeDegPerSec = 0;
  let rootPeak120StepCm = 0, finite = true, peak120StepBone = '', peak120StepTime = null;
  let intrinsicFromFloorPenetrationCm = 0, intrinsicToFloorPenetrationCm = 0;
  const worldByTime = new Map();
  for (const { t, pose } of sampled) {
    finite &&= [...pose.hips, ...rootOf(pose).position, ...Object.values(pose.rotations).flat()].every(Number.isFinite);
    const world = fk(pose); worldByTime.set(t, world);
    for (const bone of ['LeftFoot', 'RightFoot']) for (const local of Object.values(SOLE)) {
      const cm = Math.max(0, -marker(world, bone, local)[1] * 100);
      floorWholeWindowCm = Math.max(floorWholeWindowCm, cm);
      if (t >= -1e-9 && t <= duration + 1e-9) floorPenetrationCm = Math.max(floorPenetrationCm, cm);
    }
  }
  for (const t of sorted.filter(t => t >= 0 && t <= duration)) {
    const sourceWorld = fk(scenario.from.sample(fromTime + t)), targetWorld = fk(scenario.to.sample(toTime + t));
    for (const bone of ['LeftFoot','RightFoot']) for (const local of Object.values(SOLE)) {
      intrinsicFromFloorPenetrationCm = Math.max(intrinsicFromFloorPenetrationCm, -marker(sourceWorld,bone,local)[1]*100, 0);
      intrinsicToFloorPenetrationCm = Math.max(intrinsicToFloorPenetrationCm, -marker(targetWorld,bone,local)[1]*100, 0);
    }
  }
  // Uniform samples for comparable finite-step diagnostics. These intentionally
  // include native LINEAR-track velocity knots and in-transition IK changes.
  const uniform = [];
  for (let i = 0; i <= Math.ceil((fullEnd - fullStart) * RATE); i++) uniform.push(sample(Math.min(fullEnd, fullStart + i / RATE)));
  let previousV;
  for (let i = 1; i < uniform.length; i++) {
    const a = uniform[i - 1], b = uniform[i], v = {};
    rootPeak120StepCm = Math.max(rootPeak120StepCm, norm(sub(rootOf(b).position, rootOf(a).position)) * 100);
    for (const name of Object.keys(a.rotations)) {
      const delta = qlog(qm(qn(b.rotations[name]), qi(qn(a.rotations[name]))));
      const stepDeg = norm(delta) * DEG;
      if (stepDeg > peak120StepDeg) { peak120StepDeg = stepDeg; peak120StepBone = name; peak120StepTime = Math.min(fullEnd, fullStart + i / RATE); }
      v[name] = mul(delta, DEG * RATE);
      if (previousV) peak120VelocityChangeDegPerSec = Math.max(peak120VelocityChangeDegPerSec, norm(sub(v[name], previousV[name])));
    }
    previousV = v;
  }
  const measureWindows = list => list.map(w => {
    const anchorWorld = worldByTime.get(w.anchorTime) ?? fk(sample(w.anchorTime));
    const anchors = { heel: marker(anchorWorld, w.bone, w.heel), toe: marker(anchorWorld, w.bone, w.toe) };
    let maxCm = 0, maxVerticalCm = 0, at = w.start, point = 'heel', count = 0;
    for (const t of [...new Set([...sorted.filter(t => t >= w.start - 1e-9 && t <= w.end + 1e-9), w.start, w.end])]) {
      const world = worldByTime.get(t) ?? fk(sample(t)); count++;
      for (const which of ['heel','toe']) {
        const p = marker(world, w.bone, w[which]);
        const cm = Math.hypot(p[0] - anchors[which][0], p[2] - anchors[which][2]) * 100;
        maxVerticalCm = Math.max(maxVerticalCm, Math.abs(p[1] - anchors[which][1]) * 100);
        if (cm > maxCm) { maxCm = cm; at = t; point = which; }
      }
    }
    return { ...w, maxCm, maxVerticalCm, at, point, sampleCount: count };
  });
  const lockResults = measureWindows(windows), strictSourceResults = measureWindows(strictSource), releaseResults = measureWindows(release);
  const lockedFootSlideCm = lockResults.length ? Math.max(...lockResults.map(r => r.maxCm)) : null;
  const coverageSeconds = unionDuration(windows);
  const audit = eventAudit(scenario, transition, toTime);
  const measured = {
    poseJumpDeg: Math.max(seamEntry.poseJumpDeg, seamExit.poseJumpDeg),
    angularVelocityJumpDegPerSec: Math.max(seamEntry.angularVelocityJumpDegPerSec, seamExit.angularVelocityJumpDegPerSec),
    lockedFootSlideCm, floorPenetrationCm, floorWholeWindowCm, intrinsicFromFloorPenetrationCm, intrinsicToFloorPenetrationCm,
    rootTranslationJumpCm: Math.max(seamEntry.rootTranslationJumpCm, seamExit.rootTranslationJumpCm),
    rootYawJumpDeg: Math.max(seamEntry.rootYawJumpDeg, seamExit.rootYawJumpDeg),
    peak120StepDeg, peak120StepBone, peak120StepTime, peak120VelocityChangeDegPerSec, rootPeak120StepCm,
    seamEntry, seamExit, locks: { count: lockResults.length, coverageSeconds, coverageRatio: coverageSeconds / duration, windows: lockResults },
    strictSourceCarrySlideCm: strictSourceResults.length ? Math.max(...strictSourceResults.map(r=>r.maxCm)) : null,
    strictSourceCarryWindows: strictSourceResults,
    maxReleaseDriftCm: releaseResults.length ? Math.max(...releaseResults.map(r=>r.maxCm)) : null,
    releaseWindows: releaseResults,
    fromTime, toTime, duration, samples: sampled.length, finite, ...audit,
    supportSource: { from: scenario.from.supportSource ?? 'catalog', to: scenario.to.supportSource ?? 'catalog' },
    baseline: scenario.baseline ?? null,
    diagnostics: scenario.blend?.diagnostics ?? null,
  };
  const applied = Object.entries(LIMITS).filter(([key]) => measured[key] != null);
  measured.violations = applied.filter(([key, limit]) => measured[key] > limit + 1e-5).map(([key]) => key);
  measured.constraintViolationCount = measured.violations.length;
  measured.score = applied.reduce((sum, [key, limit]) => sum + measured[key] / limit, 0) + Math.abs(audit.phaseShiftSeconds) / .2;
  measured.eligibilityFailures = [!finite && 'nonfinite-pose', audit.skippedFunctionalEvents.length > 0 && 'skipped-functional-event', peak120StepDeg > INTERIOR_STEP_GUARD_DEG && 'interior-step-guard'].filter(Boolean);
  measured.eligible = measured.eligibilityFailures.length === 0;
  return measured;
}

function sensitivityChecks() {
  const names = skeleton.map(b => b.name);
  const pose = () => ({ hips: [0, .86, 0], rotations: Object.fromEntries(names.map(n => [n, [0, 0, 0, 1]])), root: { position: [0, 0, 0], yaw: 0 } });
  const jump = t => { const p = pose(); if (t >= 0) p.rotations.LeftArm = qexp([Math.PI / 6, 0, 0]); return p; };
  assert(Math.abs(seamMetrics(jump, 0).poseJumpDeg - 30) < 1e-6);
  const speed = t => { const p = pose(); p.rotations.LeftArm = qexp([(t < 0 ? 1 : 2) * t, 0, 0]); return p; };
  assert(Math.abs(seamMetrics(speed, 0).angularVelocityJumpDegPerSec - DEG) < 1e-5);
  const p = pose(); const w = fk(p); const moved = pose(); moved.root.position[0] = .1;
  const sliding = norm(sub(marker(fk(moved), 'LeftFoot', SOLE.heel), marker(w, 'LeftFoot', SOLE.heel))) * 100;
  assert(Math.abs(sliding - 10) < 1e-9);
  p.root.position[1] = -.02;
  const floor = -marker(fk(p), 'LeftFoot', SOLE.heel)[1] * 100;
  assert(Math.abs(floor - 2) < 1e-9);
  assert(seamMetrics(pose, 0).poseJumpDeg < 1e-6);
  return { passed: true, poseJump30Deg: 30, velocityJumpRadPerSecond: 1, rootDrift10Cm: sliding, penetration2Cm: floor, constantPoseZero: true };
}

await loadData();
const sourceRaw = await readFile(new URL('../sources.json', import.meta.url));
skeleton = JSON.parse(sourceRaw).skeleton;
assert.equal(skeleton.length, 18);
const controls = sensitivityChecks();
const rows = [];
for (const transition of transitions) {
  const methods = {};
  for (const method of METHODS) {
    const scenario = makeScenario(transition, method);
    methods[method] = clean(measureScenario(scenario, transition));
    assert(methods[method].finite, `${transition.id}/${method} has nonfinite values`);
  }
  const rank = (a,b) => methods[a].constraintViolationCount-methods[b].constraintViolationCount || methods[a].score-methods[b].score || CANDIDATES.indexOf(a)-CANDIDATES.indexOf(b);
  const ordered = CANDIDATES.filter(method => methods[method].eligible).sort(rank);
  const preferredCandidate = [...CANDIDATES].sort(rank)[0], selected = ordered[0] ?? 'none';
  rows.push({ ...transition, selected, preferredCandidate,
    selectionBlockedReason: selected === 'none' ? 'No candidate passes the finite-pose, no-skipped-event and <=15-degree interior-step guards.' : null,
    selectionPassedAllLimits: selected !== 'none' && methods[selected].constraintViolationCount === 0 && methods[selected].lockedFootSlideCm != null, methods });
}
const aggregation = Object.fromEntries(METHODS.map(method => [method, {
  pairs: rows.length,
  max: Object.fromEntries(Object.keys(LIMITS).map(key => [key, Math.max(...rows.map(r => r.methods[method][key]).filter(v => v != null))])),
  mean: Object.fromEntries(Object.keys(LIMITS).map(key => { const values = rows.map(r => r.methods[method][key]).filter(v => v != null); return [key, values.reduce((a, b) => a + b, 0) / values.length]; })),
  allLimitsPassed: rows.filter(r => r.methods[method].constraintViolationCount === 0 && r.methods[method].lockedFootSlideCm != null).length,
}]));
const selectedCounts = Object.fromEntries(CANDIDATES.map(method => [method, rows.filter(r => r.selected === method).length]));
const typeSelection = [...new Set(rows.map(r => r.sport+'/'+r.type))].map(key => {
  const group = rows.filter(r => r.sport+'/'+r.type === key);
  const methods = Object.fromEntries(CANDIDATES.map(method => [method, {
    ineligiblePairs: group.filter(r => !r.methods[method].eligible).length,
    totalMetricViolations: group.reduce((sum,r) => sum+r.methods[method].constraintViolationCount,0),
    meanScore: group.reduce((sum,r) => sum+r.methods[method].score,0)/group.length,
    allLimitsPassedPairs: group.filter(r => r.methods[method].constraintViolationCount===0 && r.methods[method].lockedFootSlideCm != null).length,
    max: Object.fromEntries(Object.keys(LIMITS).map(metric => {
      const values=group.map(r=>r.methods[method][metric]).filter(v=>v!=null);
      return [metric,values.length?Math.max(...values):null];
    })),
  }]));
  const ordered=[...CANDIDATES].sort((a,b)=>methods[a].ineligiblePairs-methods[b].ineligiblePairs || methods[a].totalMetricViolations-methods[b].totalMetricViolations || methods[a].meanScore-methods[b].meanScore || CANDIDATES.indexOf(a)-CANDIDATES.indexOf(b));
  const method=methods[ordered[0]].ineligiblePairs===0?ordered[0]:'none';
  return {sport:group[0].sport,type:group[0].type,pairs:group.length,method,preferredCandidate:ordered[0],methods,
    pairOverrides:group.filter(r=>r.selected!==method).map(r=>({id:r.id,method:r.selected}))};
});
const implementationSha256 = Object.fromEntries(await Promise.all(['blend.mjs','math.mjs','data.mjs','foot-contact-v1.mjs','tools/measure.mjs'].map(async name => [name,createHash('sha256').update(await readFile(new URL('../'+name,import.meta.url))).digest('hex')])));
const result = clean({ schemaVersion: 1, implementationSha256, baseCommit: '54a94b1c17751b88581f8c91a0cc8697e1498e49', builtAt: new Date().toISOString(), dataSha256: createHash('sha256').update(sourceRaw).digest('hex'),
  measured: true, sampleRateHz: RATE, seamEpsilonSeconds: EPS, methods: METHODS,
  scope: 'Canonical pair scenarios and exact baseline weight formulas. No game integration, physics replay, device or perceptual claim.',
  definitions: {
    poseJumpDeg: 'Maximum local-bone geodesic C0 gap at t=0 and t=duration; epsilon-sided samples extrapolated to the seam.',
    angularVelocityJumpDegPerSec: 'Maximum norm of local-bone angular velocity vector difference across either seam, using parent-frame quaternion logs and epsilon-sided derivatives.',
    lockedFootSlideCm: 'Largest horizontal displacement of heel or toe in incoming support windows plus same-foot source-contact transfer. Source transfer ends at the earlier source or target lift-off. A source foot absent from initial target support is released and its first <=0.06s drift is reported separately. Incoming acquisition retains t=0 anchor only when overlapping a source transfer. Null means no positive-duration lock annotation. This lifecycle rule is identical for every method.',
    floorPenetrationCm: 'Largest depth of heel or toe below y=0 in t=[0,duration], sampled at 120Hz plus support boundaries. floorWholeWindowCm adds 1/30s before and after.',
    finiteStep: 'Supplementary 120Hz angular step and velocity-change maxima include native LINEAR-track knots and interior IK changes; seam-only C1 does not imply smooth interior motion.',
    contactCoverage: 'Union duration of main contact lifecycle constraints. Per-foot windows may overlap. Missing catalog metadata may use separately labelled foot-contact-v1 FSM-derived windows; the runner never infers contact from its blended output.',
    strictSourceCarrySlideCm: 'Supplementary drift while hypothetically requiring all active outgoing source supports to remain planted until their original source lift-off, even when target requests a swing. This can overconstrain idle-to-run transitions and is not used to select a method.',
    maxReleaseDriftCm: 'Supplementary drift over <=0.06s for an outgoing source foot absent from initial target supports; this is release motion, not a locked-foot constraint.',
    intrinsicFloor: 'Source and target native floor penetrations are measured separately with the same markers to distinguish inherited clip floor depth from blending artifacts.',
  },
  selectionPolicy: { candidates: CANDIDATES, limits: LIMITS, order: 'Eligible candidates only; lexicographically fewest exceeded metric limits, then sum(metric/limit) + abs(phaseShift)/0.2, then candidate order. Thresholds are engineering scales, not child perception evidence.', noSkippedFunctionalEvent: true, interiorStepGuardDeg: INTERIOR_STEP_GUARD_DEG, guardReason: 'A 120Hz angular step over 15 degrees blocks selection as a numerical continuity guard; it does not prove smaller steps are perceptually smooth. All raw metrics remain published. A blocked pair returns none plus preferredCandidate.', typeDefaultOrder: 'Fewest ineligible pairs, then total exceeded metric limits across the type, then mean pair score; pairOverrides preserve more suitable per-pair choices.' },
  controls, aggregation, selectedCounts, blockedSelections: rows.filter(r=>r.selected==='none').length, typeSelection, selectedAllLimitsPassed: rows.filter(r => r.selectionPassedAllLimits).length,
  rows });
const selection = { schemaVersion: 1, baseCommit: result.baseCommit, dataSha256: result.dataSha256, policy: result.selectionPolicy, typeDefaults: clean(typeSelection),
  rows: rows.map(r => ({ id: r.id, sport: r.sport, type: r.type, from: r.from, to: r.to, fromTime: r.fromTime, requestedToTime: r.toTime, duration: r.duration,
    method: r.selected, preferredCandidate: r.preferredCandidate, blockedReason: r.selectionBlockedReason, toTime: r.selected==='none'?null:r.methods[r.selected].toTime, phaseShiftSeconds: r.selected==='none'?null:r.methods[r.selected].phaseShiftSeconds,
    passedAllLimits: r.selectionPassedAllLimits, violations: r.selected==='none'?[]:r.methods[r.selected].violations, measured: true })) };
const fmt = x => x == null ? 'ללא חלון' : x.toFixed(3);
let md = '# מדידות ובחירת מעברים\n\n';
md += `בסיס: \`${result.baseCommit}\`. ${rows.length} זוגות, חמש שיטות לכל זוג, דגימת ${RATE} הרץ. אלה מדידות של השלד הקנוני ושל נוסחאות המיזוג על זוגות קליפים, ולא A/B במשחק מחובר.\n\n`;
md += 'קפיצת פוזה ומהירות נמדדות בשתי נקודות החיבור. החלקה מודדת בנפרד עקב וקצה סוליה בחלונות התמיכה המקוריים. חדירה נמדדת על הסוליות בכל המעבר; הנתונים הגולמיים כוללים גם חלון של פריים לפני ואחרי, כיסוי התמיכות ושינויי מהירות בתוך המעבר.\n\n';
md += 'למחזור חיי המגע כלל אחיד בכל השיטות: העברת תמיכה מהמקור נמשכת עד ההרמה המוקדמת מבין המקור והיעד. כף שאינה תומכת בתחילת היעד משתחררת, ותנועתה ב־0.06 השניות הראשונות נמדדת בנפרד. תמיכת יעד שנרכשת במהלך המעבר נמדדת מעוגן הרכישה. הנתונים שומרים גם מדד מחמיר של המשך תמיכות המקור ההיפותטיות, כדי לא להסתיר תנועה ששויכה לשחרור.\n\nמדדי קצה בלבד אינם מעידים על תנועה חלקה לאורך כל המעבר. מפתחות המקור משתמשים ב־LINEAR וב־slerp ולכן קיימות קפיצות מהירות פנימיות גם לפני המיזוג.\n\n';
md += 'ספי בחירה הנדסיים: 3 מעלות, 120 מעלות לשנייה, 2 ס״מ החלקה ו־0.5 ס״מ חדירה. תחילה נבחר מספר ההפרות המזערי, ואחר כך סכום המדדים המחולקים בסף שלהם ותוספת לשינוי פאזה. דילוג אירוע פעולה פוסל מועמד. אלה ספי דירוג ולא תוצאה תפיסתית. נוסף שער רציפות מספרי: צעד גדול מ־15 מעלות ב־120 הרץ פוסל שיטה לבחירה. אם כל שלוש השיטות נפסלות, הבחירה מסומנת none והצעה פחות טובה נשמרת רק כ־preferredCandidate.\n\n';
md += `בחירה: crossfade ${selectedCounts.crossfade}, inertial ${selectedCounts.inertial}, support ${selectedCounts.support}. ${result.selectedAllLimitsPassed}/${rows.length} בחירות עומדות בכל ארבעת הספים.\n\n`;
md += '| מעבר | שיטה | פוזה ° | מהירות °/ש | החלקה ס״מ | חדירה ס״מ | הפרות |\n|---|---|---:|---:|---:|---:|---|\n';
for (const r of rows) for (const method of METHODS) {
  const m = r.methods[method];
  md += `| ${r.id} | ${method}${method === r.selected ? ' ← נבחר' : ''} | ${fmt(m.poseJumpDeg)} | ${fmt(m.angularVelocityJumpDegPerSec)} | ${fmt(m.lockedFootSlideCm)} | ${fmt(m.floorPenetrationCm)} | ${m.violations.join(', ') || 'אין'} |\n`;
}
md += '\n## ברירת מחדל לפי סוג מעבר\n\nהבחירה הקבוצתית ממזערת תחילה מועמדים שנפסלו, אחר כך את סכום הפרות הספים ואת הציון הממוצע. חריגים לפי זוג נשמרים בטבלת הבחירה המפורטת.\n\n| משחק | סוג | זוגות | שיטה | פוזה מרבית ° | מהירות מרבית °/ש | החלקה מרבית ס״מ | חדירה מרבית ס״מ | זוגות בכל הספים |\n|---|---|---:|---|---:|---:|---:|---:|---:|\n';
for (const group of typeSelection) {
  const m=group.methods[group.method==='none'?group.preferredCandidate:group.method];
  md += `| ${group.sport} | ${group.type} | ${group.pairs} | ${group.method} | ${fmt(m.max.poseJumpDeg)} | ${fmt(m.max.angularVelocityJumpDegPerSec)} | ${fmt(m.max.lockedFootSlideCm)} | ${fmt(m.max.floorPenetrationCm)} | ${m.allLimitsPassedPairs}/${group.pairs} |\n`;
}
md += '\n## טבלת בחירה\n\n| מעבר | מקור ← יעד | שניות מקור / יעד | משך | שיטה | פאזה בפועל | כל הספים |\n|---|---|---|---:|---|---:|---|\n';
for (const r of rows) md += `| ${r.id} | ${r.from} → ${r.to} | ${r.fromTime} / ${r.toTime} | ${r.duration} | ${r.selected} | ${r.selected==='none'?'חסום':fmt(r.methods[r.selected].toTime)} | ${r.selectionPassedAllLimits ? 'כן' : 'לא'} |\n`;
md += '\n## מגבלות\n\nלא נבדקו משחק חי, סקין ייצור, כל קודקודי הנעל, פיזיקה וכדור, שכבות גוף עליון, קטיעת מעבר על ידי הקלט, ביצועי טלפון, עייפות, תחושת שליטה או תפיסה עם ילדים. אין מדידת שמע. חלונות ללא תמיכה חיובית מסומנים כלא מדידים ואינם נספרים כאפס החלקה.\n';
await mkdir(OUT, { recursive: true });
await writeFile(new URL('metrics.json', OUT), JSON.stringify(result, null, 2) + '\n');
await writeFile(new URL('selection.json', OUT), JSON.stringify(clean(selection), null, 2) + '\n');
await writeFile(new URL('metrics.md', OUT), md);
console.log(JSON.stringify({ pairs: rows.length, selectedCounts, selectedAllLimitsPassed: result.selectedAllLimitsPassed, aggregation: result.aggregation, output: fileURLToPath(OUT) }, null, 2));
