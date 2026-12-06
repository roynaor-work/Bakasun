import { MODES, colorMetrics } from './colors.mjs?v=island-v2-20261107-40';
import { TEAM_BY_ID } from './teams.mjs?v=island-v2-20261107-40';

export const REQUIRED_MODES = Object.freeze(['normal', 'protanopia', 'deuteranopia']);
export const OUTFIELD_THRESHOLDS = Object.freeze({ contrast: 3, deltaE: 35, hue: 30 });
export const KEEPER_THRESHOLDS = Object.freeze({ contrast: 1.2, deltaE: 25 });

const body = (kit) => [kit.shirt, kit.shorts];

export function compareKits(left, right) {
  const pairs = body(left).flatMap((a) => body(right).map((b) => [a, b]));
  const metrics = {};
  const reasons = [];
  let hue = null;
  for (const mode of MODES) {
    const samples = pairs.map(([a, b]) => colorMetrics(a, b, mode));
    const contrast = Math.min(...samples.map((sample) => sample.contrast));
    const deltaE = Math.min(...samples.map((sample) => sample.deltaE));
    metrics[mode] = { contrast, deltaE };
    if (!REQUIRED_MODES.includes(mode)) continue;
    if (contrast < OUTFIELD_THRESHOLDS.contrast) reasons.push(`${mode}:contrast`);
    if (deltaE < OUTFIELD_THRESHOLDS.deltaE) reasons.push(`${mode}:deltaE`);
    if (mode === 'normal') {
      const angles = samples.map((sample) => sample.hue).filter((angle) => angle !== null);
      hue = angles.length === 0 ? null : Math.min(...angles);
      if (hue !== null && hue < OUTFIELD_THRESHOLDS.hue) reasons.push('normal:hue');
    }
  }
  return { passed: reasons.length === 0, reasons, metrics, hue };
}

function teamRecord(value) {
  const id = typeof value === 'string' ? value : value?.id;
  if (typeof id !== 'string' || !Object.hasOwn(TEAM_BY_ID, id)) {
    throw new RangeError(`Unknown team: ${String(id)}`);
  }
  return TEAM_BY_ID[id];
}

const withIdentity = (kit, team) => ({ ...kit, teamId: team.id, number: team.number });

/** Build a neutral base for the visiting team while preserving its jersey ink. */
export function thirdKit(team, sport, tone) {
  if (sport !== 'soccer' && sport !== 'basketball') throw new RangeError(`Unsupported sport: ${sport}`);
  if (tone !== 'light' && tone !== 'dark') throw new RangeError(`Unsupported third-kit tone: ${tone}`);
  const palette = teamRecord(team)[sport].home;
  const lightThird = tone === 'light';
  const light = lightThird ? '#FBFCFD' : palette.light;
  const dark = lightThird ? palette.dark : '#101014';
  const shorts = lightThird ? '#F2F4F6' : '#111317';
  return {
    shirt: lightThird ? light : dark, shorts, trim: shorts, light, dark, tone,
    numberColor: lightThird ? dark : light,
    socks: sport === 'soccer' ? shorts : null,
  };
}

// Full-body keeper colors. Neutral ink is only used for the number and collar.
const keeperColors = [
  '#266BC4', '#308AE5', '#5277E6', '#3EABFC', '#00A5DC', '#00A28A',
  '#26B67A', '#4DAC32', '#58AE18', '#80B522', '#AF9300', '#DB8E00',
  '#FF7A06', '#E06219', '#DA4653', '#E65392', '#C65DCB', '#A85BEC',
  '#8761D5', '#A36B51', '#899498', '#746CA2',
];

function keeperSeparation(a, b) {
  return Math.min(...REQUIRED_MODES.map((mode) => {
    const { contrast, deltaE } = colorMetrics(a, b, mode);
    return Math.min(contrast / KEEPER_THRESHOLDS.contrast, deltaE / KEEPER_THRESHOLDS.deltaE);
  }));
}

const mutualKeeperScores = keeperColors.map((a) => keeperColors.map((b) => keeperSeparation(a, b)));

function keeperKit(color, team) {
  const light = '#FBFCFD';
  const dark = '#101014';
  const useDarkInk = Math.min(...REQUIRED_MODES.map((mode) => colorMetrics(color, dark, mode).contrast))
    >= Math.min(...REQUIRED_MODES.map((mode) => colorMetrics(color, light, mode).contrast));
  const trim = useDarkInk ? dark : light;
  return withIdentity({
    shirt: color, trim, shorts: color, socks: color, light, dark, tone: 'keeper', numberColor: trim,
  }, team);
}

function chooseKeepers(home, away, host, visitor) {
  const outfieldColors = [...new Set([...body(home), ...body(away)])];
  const outfieldScores = keeperColors.map((color) =>
    Math.min(...outfieldColors.map((outfield) => keeperSeparation(color, outfield))),
  );
  let best = null;
  for (let first = 0; first < keeperColors.length; first += 1) {
    for (let second = first + 1; second < keeperColors.length; second += 1) {
      const minimum = Math.min(outfieldScores[first], outfieldScores[second], mutualKeeperScores[first][second]);
      if (best === null || minimum > best.minimum) best = { first, second, minimum };
    }
  }
  if (best === null || best.minimum < 1) {
    throw new RangeError(`No compatible goalkeepers: ${host.id} vs ${visitor.id}`);
  }
  return {
    home: keeperKit(keeperColors[best.first], host),
    away: keeperKit(keeperColors[best.second], visitor),
  };
}

/**
 * Resolve a soccer or basketball matchup from catalog IDs or records carrying
 * those IDs. Return independent kit records while leaving the catalog intact.
 */
export function resolveKits(homeTeam, awayTeam, sport) {
  if (sport !== 'soccer' && sport !== 'basketball') throw new RangeError(`Unsupported sport: ${sport}`);
  const host = teamRecord(homeTeam);
  const visitor = teamRecord(awayTeam);
  const home = withIdentity(host[sport].home, host);
  const thirdTone = home.tone === 'light' ? 'dark' : 'light';
  const candidates = [
    ['home', visitor[sport].home],
    ['away', visitor[sport].away],
    [`third-${thirdTone}`, thirdKit(visitor, sport, thirdTone)],
  ];
  const selected = candidates.find(([, candidate]) => compareKits(home, candidate).passed);
  if (selected === undefined) throw new RangeError(`No compatible kit: ${host.id} vs ${visitor.id}`);
  const [awayChoice, awayKit] = selected;
  const away = withIdentity(awayKit, visitor);
  return { home, away, awayChoice, keepers: sport === 'soccer' ? chooseKeepers(home, away, host, visitor) : null };
}
