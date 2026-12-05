import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { colorMetrics, MODES } from '../colors.mjs';
import { compareKits, KEEPER_THRESHOLDS, resolveKits, thirdKit } from '../resolve-kits.mjs';
import { TEAMS } from '../teams.mjs';

// The two cloth colors from the V1 catalog. V1's atlas has exactly these
// colors in the top two quadrants once the separate number ink is excluded.
const V1_COMMIT = '685e0a09d0f907bba16a24da3377171b2c593ee6';
const BASE_COMMIT = 'faeba910db6b4f082c8a0673741965d43c8f1470';
const V1_BASE_SHIRTS = {
  soccer: ['#2868ee', '#e94d51'],
  basketball: ['#1446a0', '#b3122e'],
};
const V1_CLOTH = {
  soccer: [
    ['#fff0c9', '#b9a781', '#171d3f', '#444c72'],
    ['#e5f6fa', '#a1bbc5', '#2e1a23', '#694353'],
    ['#fff1a9', '#c5ad63', '#0b282b', '#375659'],
    ['#f2ebfa', '#b4aabc', '#302317', '#625038'],
    ['#e2f5dd', '#a1b99e', '#171c36', '#495174'],
    ['#fff4ee', '#c0a9a5', '#371a23', '#67404b'],
    ['#e8f2ff', '#a8b6ce', '#082c3a', '#375464'],
    ['#fff2df', '#bcab93', '#272131', '#544760'],
  ],
  basketball: [
    ['#fff2bb', '#c4ad70', '#201935', '#55436b'],
    ['#e4f7ef', '#a0b9b1', '#132a3b', '#3c566a'],
    ['#f7eaff', '#b6a6c4', '#30172b', '#654361'],
    ['#f9f5df', '#b6af93', '#142c23', '#3e574c'],
    ['#fff1e2', '#c2aa90', '#381e1a', '#634741'],
    ['#e8f5ff', '#a0b8c9', '#151d41', '#465073'],
    ['#f4f5d5', '#b4b88c', '#30221d', '#654b3b'],
    ['#ffedf0', '#c4a8b1', '#092932', '#355563'],
  ],
};
const SPORTS = ['soccer', 'basketball'];
const REQUIRED_MODES = ['normal', 'protanopia', 'deuteranopia'];
const CONTRAST_FLOOR = 3;
const DELTA_E_FLOOR = 35;
const HUE_FLOOR = 30;
const REASON_LEGEND = [
  ...REQUIRED_MODES.flatMap(mode => [`${mode}:contrast`, `${mode}:deltaE`]),
  'normal:hue',
];
const KIT_FIELDS = ['shirt', 'trim', 'shorts', 'socks', 'light', 'dark', 'tone', 'numberColor'];
const HEX = /^#[\da-f]{6}$/i;
const compact = value => JSON.stringify(value, (_, item) =>
  typeof item === 'number' ? Number(item.toFixed(4)) : item);
const matches = (left, right, keys) => keys.every(key => left[key] === right[key]);

function minima(samples) {
  return Object.fromEntries(MODES.map(mode => [
    mode,
    {
      contrast: Math.min(...samples.map(sample => sample[mode].contrast)),
      deltaE: Math.min(...samples.map(sample => sample[mode].deltaE)),
    },
  ]));
}

function cloth(left, right) {
  const samples = left.flatMap(a => right.map(b =>
    Object.fromEntries(MODES.map(mode => [mode, colorMetrics(a, b, mode)]))));
  const hues = samples.map(sample => sample.normal.hue).filter(Number.isFinite);
  return { metrics: minima(samples), hue: hues.length ? Math.min(...hues) : null };
}

function reasonsFor({ metrics, hue }) {
  const reasons = REQUIRED_MODES.flatMap(mode => [
    ...(metrics[mode].contrast < CONTRAST_FLOOR ? [`${mode}:contrast`] : []),
    ...(metrics[mode].deltaE < DELTA_E_FLOOR ? [`${mode}:deltaE`] : []),
  ]);
  if (hue !== null && hue < HUE_FLOOR) reasons.push('normal:hue');
  return reasons;
}

function candidate(left, right) {
  const measured = cloth([left.shirt, left.shorts], [right.shirt, right.shorts]);
  const reasons = reasonsFor(measured);
  const resolverAssessment = compareKits(left, right);
  assert.equal(resolverAssessment.passed, reasons.length === 0);
  assert.deepEqual([...resolverAssessment.reasons].sort(), [...reasons].sort());
  for (const mode of MODES) {
    for (const metric of ['contrast', 'deltaE']) {
      assert.ok(Math.abs(resolverAssessment.metrics[mode][metric] - measured.metrics[mode][metric]) < 1e-9);
    }
  }
  assert.equal(resolverAssessment.hue, measured.hue);
  return { ...measured, reasons };
}

function verifyKeepers(home, away, keepers) {
  assert.ok(keepers?.home);
  assert.ok(keepers?.away);
  for (const [keeper, outfield] of [[keepers.home, home], [keepers.away, away]]) {
    assert.equal(keeper.teamId, outfield.teamId);
    assert.equal(keeper.number, outfield.number);
    assert.equal(keeper.shirt, keeper.shorts);
    assert.equal(keeper.shirt, keeper.socks);
  }
  const pairs = {
    homeKeeperVsHome: [keepers.home, home],
    homeKeeperVsAway: [keepers.home, away],
    awayKeeperVsHome: [keepers.away, home],
    awayKeeperVsAway: [keepers.away, away],
    keeperVsKeeper: [keepers.home, keepers.away],
  };
  return {
    home: keepers.home.shirt,
    away: keepers.away.shirt,
    comparisons: Object.fromEntries(Object.entries(pairs).map(([label, [left, right]]) => {
      const { metrics } = cloth([left.shirt], [right.shirt, right.shorts]);
      const reasons = REQUIRED_MODES.flatMap(mode => {
        const { contrast, deltaE } = metrics[mode];
        assert.ok(deltaE > 0, label);
        return [
          ...(contrast < KEEPER_THRESHOLDS.contrast ? [`${mode}:contrast`] : []),
          ...(deltaE < KEEPER_THRESHOLDS.deltaE ? [`${mode}:deltaE`] : []),
        ];
      });
      return [label, { metrics, reasons }];
    })),
  };
}

function validateCatalog() {
  assert.equal(TEAMS.length, 16);
  assert.equal(new Set(TEAMS.map(team => team.id)).size, TEAMS.length);
  for (const team of TEAMS) {
    assert.ok(Number.isInteger(team.number) && team.number >= 0 && team.number <= 99, team.id);
    for (const sport of SPORTS) {
      for (const selection of ['home', 'away']) {
        const kit = team[sport][selection];
        for (const field of KIT_FIELDS) {
          if (field === 'tone') {
            assert.match(kit.tone, /^(light|dark)$/);
          } else if (sport === 'basketball' && field === 'socks') {
            assert.equal(kit[field], null);
          } else {
            assert.match(kit[field], HEX, `${team.id} ${sport} ${selection} ${field}`);
          }
        }
        assert.notEqual(kit.light, kit.dark, team.id);
        assert.equal(kit.shirt, kit[kit.tone], team.id);
        assert.equal(kit.numberColor, kit[kit.tone === 'light' ? 'dark' : 'light'], team.id);
      }
      assert.notEqual(team[sport].home.tone, team[sport].away.tone, team.id);
    }
  }
}

function verifyPair(home, away, sport) {
  const label = `${sport} ${home.id} vs ${away.id}`;
  const hosted = home[sport].home;
  const candidates = {
    home: candidate(hosted, away[sport].home),
    away: candidate(hosted, away[sport].away),
  };
  const chosen = resolveKits(home.id, away.id, sport);
  assert.deepEqual(resolveKits(home, away, sport), chosen, label);
  assert.ok(matches(chosen.home, hosted, KIT_FIELDS), label);
  assert.equal(chosen.home.teamId, home.id, label);
  assert.equal(chosen.away.teamId, away.id, label);
  assert.equal(chosen.home.number, home.number, label);
  assert.equal(chosen.away.number, away.number, label);
  const first = Object.keys(candidates).find(key => candidates[key].reasons.length === 0);
  if (first) {
    assert.equal(chosen.awayChoice, first, label);
    assert.ok(matches(chosen.away, away[sport][first], KIT_FIELDS), label);
  } else {
    const opposite = hosted.tone === 'light' ? 'dark' : 'light';
    assert.equal(chosen.awayChoice, `third-${opposite}`, label);
    assert.ok(matches(chosen.away, thirdKit(away, sport, opposite), KIT_FIELDS), label);
  }
  const selection = candidate(chosen.home, chosen.away);
  assert.deepEqual(selection.reasons, [], label);
  const shirtTrim = cloth([chosen.home.shirt, chosen.home.trim], [chosen.away.shirt, chosen.away.trim]);
  assert.ok(REQUIRED_MODES.every(mode => shirtTrim.metrics[mode].contrast >= CONTRAST_FLOOR),
    `${label}: shirt and trim contrast`);
  const ink = minima([chosen.home, chosen.away].map(kit => {
    const otherTone = kit.tone === 'light' ? 'dark' : 'light';
    assert.equal(kit.numberColor, kit[otherTone], label);
    return cloth([kit.numberColor], [kit.shirt, kit.trim]).metrics;
  }));
  assert.ok(REQUIRED_MODES.every(mode => ink[mode].contrast >= CONTRAST_FLOOR),
    `${label}: jersey number ink contrast`);
  const shorts = cloth([chosen.home.shorts], [chosen.away.shorts]);
  const shirts = cloth([chosen.home.shirt], [chosen.away.shirt]);
  if (sport === 'basketball') assert.equal(chosen.keepers, null, label);
  return {
    home: home.id,
    away: away.id,
    awayChoice: chosen.awayChoice,
    homeTone: chosen.home.tone,
    awayTone: chosen.away.tone,
    candidates,
    selection,
    shirts: shirts.metrics,
    shorts: shorts.metrics,
    shirtTrim: shirtTrim.metrics,
    ink,
    keepers: sport === 'soccer' ? verifyKeepers(chosen.home, chosen.away, chosen.keepers) : null,
  };
}

function frequency(values) {
  const counts = Object.create(null);
  for (const value of values) counts[value] = (counts[value] ?? 0) + 1;
  return counts;
}

function summarize(rows) {
  const selections = rows.map(row => row.selection);
  const clothFloors = minima(rows.map(row => row.shirtTrim));
  const observedHues = selections.map(row => row.hue).filter(Number.isFinite);
  return {
    count: rows.length,
    mirrorCount: rows.filter(row => row.home === row.away).length,
    choiceCounts: frequency(rows.map(row => row.awayChoice)),
    tones: frequency(rows.map(row => `${row.homeTone}-${row.awayTone}`)),
    homeCandidateFailures: rows.filter(row => row.candidates.home.reasons.length).length,
    awayCandidateFailures: rows.filter(row => row.candidates.away.reasons.length).length,
    bothStandardCandidatesFailed: rows.filter(row => Object.values(row.candidates).every(value => value.reasons.length)).length,
    standardCandidateFailureReasons: frequency(rows.flatMap(row => Object.values(row.candidates)
      .flatMap(value => value.reasons))),
    finalFailures: rows.filter(row => row.selection.reasons.length).length,
    finalShirtShortsCrossMin: minima(selections.map(row => row.metrics)),
    finalShirtMin: minima(rows.map(row => row.shirts)),
    finalShortsMin: minima(rows.map(row => row.shorts)),
    finalShirtTrimMin: clothFloors,
    numberInkMin: minima(rows.map(row => row.ink)),
    shirtTrimBelow3: Object.fromEntries(MODES.map(mode => [
      mode, rows.filter(row => row.shirtTrim[mode].contrast < CONTRAST_FLOOR).length,
    ])),
    chromaticAngularMinDegrees: observedHues.length ? Math.min(...observedHues) : null,
    keeperShirtMin: rows[0].keepers
      ? minima(rows.flatMap(row => Object.values(row.keepers.comparisons).map(sample => sample.metrics)))
      : null,
    keeperThresholdMisses: rows[0].keepers
      ? rows.filter(row => Object.values(row.keepers.comparisons).some(sample => sample.reasons.length)).length
      : null,
  };
}

function references(sport) {
  const [left, right] = V1_BASE_SHIRTS[sport];
  const legacyV1 = V1_CLOTH[sport].map((colors, index) => ({
    pair: index + 1,
    metrics: cloth(colors.slice(0, 2), colors.slice(2)).metrics,
  }));
  return {
    publishedBaselineShirts: cloth([left], [right]).metrics,
    publishedV1ClothMin: minima(legacyV1.map(row => row.metrics)),
    publishedV1Cloth: legacyV1,
  };
}

function metricVector(metrics) {
  return MODES.flatMap(mode => [metrics[mode].contrast, metrics[mode].deltaE]);
}

function reasonIndices(reasons) {
  return reasons.map(reason => REASON_LEGEND.indexOf(reason));
}

function candidateVector(sample) {
  return [...metricVector(sample.metrics), sample.hue, reasonIndices(sample.reasons)];
}

function matrixRow(row) {
  return [
    row.home, row.away, row.awayChoice,
    candidateVector(row.candidates.home),
    candidateVector(row.candidates.away),
    row.awayChoice.startsWith('third-') ? candidateVector(row.selection) : null,
    metricVector(row.shirtTrim),
    row.keepers ? [
      row.keepers.home, row.keepers.away,
      ...Object.values(row.keepers.comparisons).map(sample => [...metricVector(sample.metrics), reasonIndices(sample.reasons)]),
    ] : null,
  ];
}

function fallbackRows(rows) {
  return rows.filter(row => row.awayChoice.startsWith('third-')).map(row => [
    row.home, row.away, row.awayChoice, row.candidates.home.reasons, row.candidates.away.reasons,
  ]);
}

function run() {
  validateCatalog();
  assert.equal(colorMetrics('#FFFFFF', '#000000').contrast, 21);
  assert.ok(Math.abs(colorMetrics('#FFFFFF', '#000000').deltaE - 100) < 1e-4);
  assert.throws(() => resolveKits('__proto__', TEAMS[0].id, 'soccer'), RangeError);
  assert.throws(() => resolveKits(TEAMS[0].id, TEAMS[1].id, 'tennis'), RangeError);
  const original = JSON.stringify(TEAMS);
  const rows = Object.fromEntries(SPORTS.map(sport => [
    sport, TEAMS.flatMap(home => TEAMS.map(away => verifyPair(home, away, sport))),
  ]));
  assert.equal(JSON.stringify(TEAMS), original, 'Resolver mutated the source catalog');
  const overview = Object.fromEntries(SPORTS.map(sport => [sport, summarize(rows[sport])]));
  const baseline = Object.fromEntries(SPORTS.map(sport => [sport, references(sport)]));
  assert.equal(overview.soccer.keeperThresholdMisses, 0);
  // Published V1 verification/measurements.json gives the minimum over both
  // sports and the five modes. This pins the independently measured fixture.
  const v1Floor = Math.min(...SPORTS.flatMap(sport =>
    MODES.map(mode => baseline[sport].publishedV1ClothMin[mode].contrast)));
  assert.ok(Math.abs(v1Floor - 3.2971886384825617) < 1e-9);
  const metadata = {
    baseCommit: BASE_COMMIT,
    v1Commit: V1_COMMIT,
    modes: MODES,
    requiredModes: REQUIRED_MODES,
    thresholds: { contrast: CONTRAST_FLOOR, deltaE: DELTA_E_FLOOR, hueDegrees: HUE_FLOOR },
    keeperThresholds: KEEPER_THRESHOLDS,
    rowColumns: ['home', 'away', 'awayChoice', 'homeCandidate', 'awayCandidate',
      'thirdCandidateIfSelected', 'shirtTrim', 'keepers'],
    comparison: '[contrast, deltaE] for each mode in modes order, flattened',
    candidate: 'comparison followed by normal hue angle (or null) and list of failure reason indices',
    fallbackColumns: ['home', 'away', 'awayChoice', 'homeCandidateReasons', 'awayCandidateReasons'],
    keepers: ['home color', 'away color', 'home keeper/home', 'home keeper/away',
      'away keeper/home', 'away keeper/away', 'keeper/keeper'],
    keeperComparison: 'comparison followed by list of failure reason indices',
    reasonLegend: REASON_LEGEND,
  };
  const lines = [
    '{',
    `  "metadata": ${compact(metadata)},`,
    `  "overview": ${compact(overview)},`,
    `  "before": ${compact(baseline)},`,
    '  "fallbackCases": {',
    ...SPORTS.flatMap((sport, sportIndex) => [
      `    "${sport}": [`,
      ...fallbackRows(rows[sport]).map((row, rowIndex, cases) => `      ${compact(row)}${rowIndex + 1 < cases.length ? ',' : ''}`),
      `    ]${sportIndex + 1 < SPORTS.length ? ',' : ''}`,
    ]),
    '  },',
    '  "matchups": {',
    ...SPORTS.flatMap((sport, sportIndex) => [
      `    "${sport}": [`,
      ...rows[sport].map((row, rowIndex, cases) => `      ${compact(matrixRow(row))}${rowIndex + 1 < cases.length ? ',' : ''}`),
      `    ]${sportIndex + 1 < SPORTS.length ? ',' : ''}`,
    ]),
    '  }',
    '}',
  ];
  const output = `${lines.join('\n')}\n`;
  const verification = new URL('../verification/', import.meta.url);
  mkdirSync(verification, { recursive: true });
  writeFileSync(new URL('matrix.json', verification), output);
  for (const sport of SPORTS) {
    const summary = overview[sport];
    console.log(`${sport}: ${summary.count} matchups, ${summary.finalFailures} unresolved, ${compact(summary.choiceCounts)}`);
  }
  console.log('Measurements written to verification/matrix.json');
}

run();
