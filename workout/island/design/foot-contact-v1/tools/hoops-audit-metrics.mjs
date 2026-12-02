const hz = 60;
const slipLimit = 0.6;
const ankleHeightBand = 0.025;
const jumpAngle = 25;

function quantile(data, q) {
  if (!data.length) return null;
  const values = [...data].sort((a, b) => a - b);
  return values[Math.min(values.length - 1, Math.floor(values.length * q))];
}

function limits(rows, marker) {
  const minimumHeights = new Map();
  for (const row of rows) {
    if (!minimumHeights.has(row.id)) minimumHeights.set(row.id, []);
    minimumHeights.get(row.id).push(Math.min(...row.feet.map(foot => foot[marker + 'Y'])));
  }
  return new Map([...minimumHeights].map(([id, heights]) =>
    [id, quantile(heights, 0.1) + ankleHeightBand]));
}

function eligible(row, threshold, marker) {
  return row.feet.map((foot, index) => foot[marker + 'Y'] <= threshold ? index : -1).filter(index => index >= 0);
}

function speed(row, indices, marker) {
  return Math.min(...indices.map(index => row.feet[index][marker + 'D'] * hz));
}

function summarize(speeds) {
  const bad = speeds.filter(speed => speed > slipLimit).length;
  return {
    n: speeds.length,
    bad,
    badPct: speeds.length ? 100 * bad / speeds.length : null,
    meanMetersSecond: speeds.length ? speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length : null,
    p95MetersSecond: quantile(speeds, 0.95),
  };
}

function official(rows) {
  const mask = limits(rows, 'ankle');
  const samples = [], switching = [], groups = new Map();
  for (const row of rows) {
    const indices = eligible(row, mask.get(row.id), 'ankle');
    if (!indices.length) continue;
    const value = speed(row, indices, 'ankle');
    samples.push(value);
    if (row.switched) switching.push(value);
    if (!groups.has(row.motion)) groups.set(row.motion, []);
    groups.get(row.motion).push(value);
  }
  return {
    ...summarize(samples),
    switches: { ...summarize(switching), over1_5MetersSecond: switching.filter(value => value > 1.5).length },
    clips: Object.fromEntries([...groups].filter(([, values]) => values.length >= 30)
      .map(([name, values]) => [name, summarize(values)])),
  };
}

function matched(before, after, marker, correctedMarker = marker) {
  const afterRows = new Map(after.map(row => [row.index + ':' + row.id, row]));
  const mask = limits(before, marker);
  const baseline = [], corrected = [];
  let example = null, largestReduction = null;
  for (const row of before) {
    const other = afterRows.get(row.index + ':' + row.id);
    if (!other) continue;
    const indices = eligible(row, mask.get(row.id), marker);
    if (!indices.length) continue;
    const pre = speed(row, indices, marker), post = speed(other, indices, correctedMarker);
    baseline.push(pre);
    corrected.push(post);
    const sideIndex = indices.find(index => row.feet[index][marker + 'D'] * hz === pre);
    const sample = { index: row.index, id: row.id, motion: row.motion, marker,
      side: sideIndex === 0 ? 'left' : 'right', before: pre,
      after: other.feet[sideIndex][correctedMarker + 'D'] * hz };
    if (row.speed > 0.4 && (!largestReduction || pre - sample.after > largestReduction.before - largestReduction.after)) {
      largestReduction = sample;
    }
    const foot = other.feet[sideIndex];
    const candidate = pre > slipLimit && sample.after < slipLimit && row.speed > 0.4 &&
      foot.phase === 'planted' && foot.previousPhase === 'planted';
    if (candidate && (!example || pre - sample.after > example.before - example.after)) {
      example = sample;
    }
  }
  return { before: summarize(baseline), after: summarize(corrected), example: example ?? largestReduction };
}

function boneJumps(rows, correctedRows) {
  const deltas = [], transitions = [], errors = [], byCorrectedPhase = new Map();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i], corrected = correctedRows[i];
    for (let side = 0; side < row.feet.length; side++) {
      const foot = row.feet[side], reference = corrected.feet[side];
      deltas.push(foot.angle);
      errors.push(foot.lengthError);
      if (reference.phase !== reference.previousPhase) transitions.push(foot.angle);
      if (!byCorrectedPhase.has(reference.phase)) byCorrectedPhase.set(reference.phase, []);
      byCorrectedPhase.get(reference.phase).push(foot.angle);
    }
  }
  return {
    n: deltas.length, above25Degrees: deltas.filter(value => value > jumpAngle).length,
    p95Degrees: quantile(deltas, 0.95), maxDegrees: deltas.reduce((a, b) => Math.max(a, b), 0),
    maxSegmentLengthErrorMeters: errors.reduce((a, b) => Math.max(a, b), 0),
    contactPhaseChanges: {
      n: transitions.length, above25Degrees: transitions.filter(value => value > jumpAngle).length,
      maxDegrees: transitions.reduce((a, b) => Math.max(a, b), 0),
    },
    byCorrectedPhase: Object.fromEntries([...byCorrectedPhase].map(([phase, values]) => [phase, {
      n: values.length, above25Degrees: values.filter(value => value > jumpAngle).length,
      maxDegrees: values.reduce((a, b) => Math.max(a, b), 0),
    }])),
  };
}

function contactCounts(rows) {
  const totals = new Map();
  for (const row of rows) {
    if (!totals.has(row.motion)) totals.set(row.motion, { feet: 0, planted: 0, releasing: 0,
      acquisitions: 0, reachErrorAbove2cm: 0, angularLimited: 0 });
    const group = totals.get(row.motion);
    for (const foot of row.feet) {
      group.feet++;
      if (foot.phase === 'planted') {
        group.planted++;
        if (foot.previousPhase !== 'planted') group.acquisitions++;
      }
      if (foot.phase === 'release') group.releasing++;
      if (foot.reachError > 0.02) group.reachErrorAbove2cm++;
      if (foot.limited) group.angularLimited++;
    }
  }
  return Object.fromEntries([...totals].sort(([a], [b]) => a.localeCompare(b)));
}

export function compareRuns(baseline, corrected) {
  const before = baseline.rows, after = corrected.rows;
  if (before.length !== after.length || before.some((row, i) => row.id !== after[i].id || row.index !== after[i].index)) {
    throw new Error('The before and after runs sampled different player-ticks');
  }
  const { example: ankleExample, ...ankle } = matched(before, after, 'ankle');
  const { example: soleExample, ...sole } = matched(before, after, 'sole');
  const { before: preIkBefore, after: preIkAfter } = matched(after, after, 'rawSole', 'sole');
  const metrics = {
    officialAnkleProxy: { before: official(before), after: official(after) },
    fixedBaselineAnkleMask: ankle,
    fixedBaselineSoleMask: sole,
    preIkCandidateSoleMask: { before: preIkBefore, after: preIkAfter },
    boneJumps: { before: boneJumps(before, after), after: boneJumps(after, after) },
    contactCountsByClip: contactCounts(after),
  };
  const example = soleExample || ankleExample;
  if (!example) return { metrics, example: null };
  const signature = JSON.stringify(baseline.engine[example.index]);
  return { metrics, example: { ...example, signature } };
}
