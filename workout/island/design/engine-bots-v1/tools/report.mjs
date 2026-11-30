import {GAMES, PROFILES} from './catalog.mjs';
import {BOAR_AIM_SOURCE, BOAR_REQUESTED_SOURCE, MODEL_CONFIG, MODEL_SOURCE} from './models.mjs';

const OUTCOMES = ['win', 'loss', 'timeout', 'impossible', 'error'];
const DASH = '—';
const numeral = new Intl.NumberFormat('he-IL', {maximumFractionDigits: 1, useGrouping: false});
const localTime = new Intl.DateTimeFormat('he-IL', {
  timeZone: 'Asia/Jerusalem', dateStyle: 'medium', timeStyle: 'medium',
});

export function wilson(successes, total) {
  if (total === 0) return null;
  const z = 1.959963984540054;
  const p = successes / total;
  const d = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / d;
  const margin = z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total)) / d;
  return [successes === 0 ? 0 : center - margin, successes === total ? 1 : center + margin];
}

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(values.length / 2);
  return (sorted[half] + sorted[Math.floor((values.length - 1) / 2)]) / 2;
}

export function summarizeRuns(runs) {
  const outcomes = Object.fromEntries(OUTCOMES.map(outcome => [outcome, 0]));
  for (const run of runs) {
    if (!Object.hasOwn(outcomes, run.outcome)) throw new Error('ערך תוצאה לא מוכר');
    outcomes[run.outcome]++;
  }
  const {win: wins, loss: losses, timeout: timeouts, impossible, error: errors} = outcomes;
  const total = wins + losses + timeouts + impossible;
  const winTimes = runs.filter(run => run.outcome === 'win' && Number.isFinite(run.seconds)).map(run => run.seconds);
  const stuck = runs.filter(run => run.outcome === 'timeout' && (run.stuck === true || run.details?.stuck === true)).length;
  return {
    total, wins, losses, timeouts, impossible, errors, stuck,
    winRate: total ? wins / total : null,
    winCI: wilson(wins, total), winSeconds: median(winTimes), timedWins: winTimes.length,
  };
}

const pct = value => value === null ? DASH : `${numeral.format(value * 100)}%`;
const seconds = value => value === null ? DASH : numeral.format(value);
const interval = stats => stats.winCI ? stats.winCI.map(pct).join('–') : DASH;
const share = stats => stats.total ? `${stats.wins}/${stats.total} (${pct(stats.winRate)})` : DASH;
const impossibleShare = stats => stats.total ? `${stats.impossible}/${stats.total} (${pct(stats.impossible / stats.total)})` : DASH;
const row = cells => `| ${cells.join(' | ')} |`;
const key = ({game, stage, age}) => `${game}/${stage}/${age}`;
const mdText = value => String(value ?? '').replace(/[!|\r\n\p{Script=Arabic}]/gu, ' ').trim();

function table(labels, entries) {
  return [row(labels), row(labels.map(() => '---')), ...entries.map(row)].join('\n');
}

function observedDirection(browser, model) {
  if (browser.winRate === null || model.winRate === null) return DASH;
  const points = 100 * Math.abs(model.winRate - browser.winRate);
  const diff = numeral.format(points);
  if (points === 0) return 'שיעור זהה';
  return model.winRate > browser.winRate ? `המודל קל יותר (${diff} נק׳ אחוז)` : `המודל קשה יותר (${diff} נק׳ אחוז)`;
}

/**
 * The report uses win rate by the run horizon. Infrastructure failures remain
 * visible in the counts and are excluded from the binomial sample.
 */
export function renderReport({metadata = {}, stages, ages, runs, comparisons = {cases: [], boarAim: []}}) {
  const all = summarizeRuns(runs);
  const grouped = new Map();
  for (const run of runs) {
    const id = key(run);
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id).push(run);
  }
  const models = new Map((comparisons.cases ?? []).map(item => [key(item), item]));
  const gameName = game => metadata.gameNames?.[game] ?? GAMES[game]?.name ?? game;
  const results = [];
  for (const [game, levels] of Object.entries(stages)) {
    for (const stage of levels) for (const age of ages) {
      const id = {game, stage, age};
      const browser = summarizeRuns(grouped.get(key(id)) ?? []);
      const ref = models.get(key(id));
      const model = summarizeRuns(ref?.attempts ?? []);
      results.push([gameName(game), stage, age, share(browser), interval(browser), seconds(browser.winSeconds),
        browser.losses, `${browser.timeouts} / ${browser.stuck}`, impossibleShare(browser), browser.errors,
        share(model), interval(model), seconds(model.winSeconds),
        ref?.attempts ? `${model.timeouts} / ${model.errors}` : DASH,
        observedDirection(browser, model)]);
    }
  }

  const caveats = [...new Map((comparisons.cases ?? [])
    .filter(item => item.limitation)
    .map(item => [item.game, item.limitation])).entries()]
    .map(([game, note]) => `- **${gameName(game)}** — ${note}`);
  const proofs = [...new Map(runs.filter(run => run.outcome === 'impossible' && run.reason)
    .map(run => [`${key(run)}/${run.reason}`, run])).values()]
    .map(run => `- ${gameName(run.game)}, שלב ${run.stage}, גיל ${run.age} — ${mdText(run.reason)}`);
  const boarAim = comparisons.boarAim ?? [];
  const aimNotes = boarAim.map(ref => {
    const hitRate = ref.shots ? pct(ref.hits / ref.shots) : DASH;
    const time = seconds(median(ref.killSeconds));
    return `- גיל ${ref.age}, ${ref.kills} מתוך ${ref.targets} מטרות חוסלו, ${hitRate} פגיעות, חציון חיסול ${time} שניות.`;
  });
  const boarAimSection = aimNotes.length ? [
    '### מודל כיוון בהגנת החווה',
    '',
    `הקובץ \`${BOAR_REQUESTED_SOURCE}\` חסר בגרסת הבסיס. הקובץ \`${BOAR_AIM_SOURCE}\` מספק אומדן לירי במטרות בודדות עם סיוע הכיוון v24.1 ומגבלה של שש שניות למטרה. גיל הבוט קובע את זמן התגובה ואת שגיאת הכיוון.`,
    '',
    ...aimNotes,
    '',
  ] : [];
  const samples = metadata.requestedRuns;
  const profileSetup = PROFILES.filter(profile => ages.includes(profile.age)).map(profile => {
    return `גיל ${profile.age} עם תגובה של ${profile.reaction} שניות, שגיאת קלט ${profile.noise} והחמצת לחיצה של ${pct(profile.miss)}`;
  });
  const setup = [
    metadata.baseCommit && `- קומיט הבסיס \`${mdText(metadata.baseCommit)}\`.`,
    metadata.engineCommit && metadata.engineCommit !== metadata.baseCommit && `- קומיט העותק בזמן המדידה \`${mdText(metadata.engineCommit)}\`.`,
    metadata.release && `- גרסה \`${mdText(metadata.release)}\`.`,
    metadata.browser && `- דפדפן \`${mdText(metadata.browser)}\`.`,
    metadata.mode && `- מצב מדידה \`${mdText(metadata.mode)}\`.`,
    samples && `- ${samples} ניסיונות מתוכננים לכל צירוף משחק, שלב וגיל.`,
    `- פרופילי הבוטים כוללים ${profileSetup.join('. ')}.`,
    metadata.seed != null && `- זרע ראשון ${metadata.seed}.`,
    metadata.generatedAt && `- תחילת המדידה ${localTime.format(new Date(metadata.generatedAt))}, שעון ישראל.`,
    ...(metadata.scopeNotes ?? []).map(note => `- ${mdText(note)}`),
  ].filter(Boolean);

  return [
    '# בדיקת בוטים במנוע המשחקים של האי',
    '',
    ...setup,
    '',
    `התקבלו תוצאות תקינות ב־${all.total} מתוך ${runs.length} הניסיונות בדפדפן. שיעור הניצחון הכולל הוא ${share(all)}. מספר שגיאות המדידה הוא ${all.errors}.`,
    '',
    '## מדידות והשוואה לפי משחק, שלב ופרופיל',
    '',
    'שיעור ניצחון מחושב מתוך הניסיונות התקינים, כולל הפסדים, מגבלות זמן ואי־אפשרות מוכחת. רווחי הסמך הם רווחי וילסון של 95%. חציון זמן הניצחון מבוסס על ניסיונות שהסתיימו בניצחון ושזמנם נמדד. עצירת התקדמות נספרת רק כשהבוט הגיע למגבלת הזמן והריצה תיעדה היעדר התקדמות. הגעה למגבלת הזמן לבדה מעידה על תוצאה שנשארה פתוחה בזמן המדידה.',
    '',
    `עמודות המודל מקורן בבוטים שבקובץ \`${MODEL_SOURCE}\` ובהגדרות שמטעין \`${MODEL_CONFIG}\`. תוצאותיהם הן אומדן עבור הבוט ותנאי המדידה של המודל. כיוון ההבדל מבוסס על שיעורי הניצחון שנצפו במדגם. הוא כולל השפעות של טייס הבוט, הציוד וחוקי הסבב. רווחי הסמך מתארים אי־ודאות בכל מדגם בנפרד.`,
    '',
    table(['משחק', 'שלב', 'גיל', 'ניצחונות בדפדפן', 'וילסון בדפדפן 95%', 'חציון זמן ניצחון בדפדפן בשניות',
      'הפסדים ותיקו בדפדפן', 'מגבלת זמן / מהם ללא התקדמות', 'אי־אפשרות מוכחת', 'שגיאות מדידה',
      'ניצחונות במודל', 'וילסון במודל 95%', 'חציון זמן ניצחון במודל בשניות',
      'מגבלת זמן במודל / שגיאות מודל', 'כיוון ההבדל במדגם'], results),
    '',
    '### לא ניתן להשלמה',
    '',
    `מספר הניסיונות שבהם תועדה אי־אפשרות מוכחת הוא ${all.impossible}.`,
    '',
    ...proofs,
    ...(proofs.length ? [''] : []),
    '## תנאי ההשוואה למודלים',
    '',
    ...caveats,
    '',
    ...boarAimSection,
  ].join('\n');
}
