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

function matched(before, after, marker) {
  const afterRows = new Map(after.map(row => [row.index + ':' + row.id, row]));
  const mask = limits(before, marker);
  const baseline = [], corrected = [];
  let example = null;
  for (const row of before) {
    const other = afterRows.get(row.index + ':' + row.id);
    if (!other) continue;
    const indices = eligible(row, mask.get(row.id), marker);
    if (!indices.length) continue;
    const pre = speed(row, indices, marker), post = speed(other, indices, marker);
    baseline.push(pre);
    corrected.push(post);
    const candidate = pre > slipLimit && post < slipLimit && row.speed > 0.4;
    if (candidate && (!example || pre - post > example.before - example.after)) {
      example = { index: row.index, id: row.id, motion: row.motion, marker, before: pre, after: post };
    }
  }
  return { before: summarize(baseline), after: summarize(corrected), example };
}

function boneJumps(rows, correctedRows) {
  const deltas = [], transitions = [], errors = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i], corrected = correctedRows[i];
    for (let side = 0; side < row.feet.length; side++) {
      const foot = row.feet[side], reference = corrected.feet[side];
      deltas.push(foot.angle);
      errors.push(foot.lengthError);
      if (reference.phase !== reference.previousPhase) transitions.push(foot.angle);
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
  };
}

export function compareRuns(baseline, corrected) {
  const before = baseline.rows, after = corrected.rows;
  if (before.length !== after.length || before.some((row, i) => row.id !== after[i].id || row.index !== after[i].index)) {
    throw new Error('The before and after runs sampled different player-ticks');
  }
  const { example: ankleExample, ...ankle } = matched(before, after, 'ankle');
  const { example: soleExample, ...sole } = matched(before, after, 'sole');
  const metrics = {
    officialAnkleProxy: { before: official(before), after: official(after) },
    fixedBaselineAnkleMask: ankle,
    fixedBaselineSoleMask: sole,
    boneJumps: { before: boneJumps(before, after), after: boneJumps(after, after) },
  };
  const example = ankleExample || soleExample;
  if (!example) throw new Error('No moving stance example improved below 0.6 m/s');
  const signature = JSON.stringify(baseline.engine[example.index]);
  return { metrics, example: { ...example, signature } };
}
