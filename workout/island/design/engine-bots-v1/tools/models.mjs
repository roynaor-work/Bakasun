import {GAMES, PROFILES} from '../../../tools/kids-level-bots.mjs';
import {loadConfig} from '../../../tools/kids-level-sim.mjs';
import {runTrials} from '../../../tests/boar-aim-model.mjs';

const MODEL_GAMES = {
  soccer: 'soccer',
  streetSlam: 'hoops',
  tennis: 'tennis',
  alpineRush: 'ski',
  islandRacing: null,
  navalDuel: 'naval',
  fireRescue: 'fire',
  alienDefense: 'aliens',
};

export const MODEL_SOURCE = 'workout/island/tools/kids-level-bots.mjs';
export const MODEL_CONFIG = 'workout/island/tools/kids-level-sim.mjs';
export const BOAR_REQUESTED_SOURCE = 'workout/island/tools/boar-kid-model.mjs';
export const BOAR_AIM_SOURCE = 'workout/island/tests/boar-aim-model.mjs';

const MODEL_CAVEATS = {
  soccer: 'המודל משתמש בהרכב ובטייס משלו. בין הגילים הוא משנה את חביון הקלט.',
  hoops: 'המודל משתמש בטייס משלו ומדווח 360 שניות קבועות. זמן הניצחון של המודל הוא אומדן.',
  tennis: 'המודל משחק במצב קל עם דרגות מחבט שהותאמו לשלב.',
  ski: 'יעד המודל הוא סימון המרחק הראשון. המודל שומר את הזמן עד סיום הגלישה ולכן זמן ההגעה ליעד חסר.',
  racing: 'השוואת שלבים אינה זמינה. המודל משחק מרוץ מתוך לוח עונה ומדרג לפי סף העונה. בדפדפן נמדדו שלבי המרוץ הרגילים.',
  naval: 'המודל והדפדפן השתמשו באותו בוט נעילה וירי. המעטפת, התצוגה ותנאי יצירת הסשן נבדקו בדפדפן.',
  fire: 'המודל משתמש בטייס משלו ובציוד שנרכש במסלול ההתקדמות. בדפדפן הותקן ציוד התחלתי. זמן הפנים במודל סופר משחק בחדר, ובדפדפן נכללו גם המעברים.',
  aliens: 'המודל נמדד לפי השלמת גלים ומשתמש באסטרטגיית תנועה וירי משלו.',
};

function statusOf(result) {
  if (result.win) return 'win';
  if (/^timeout\b|time budget/i.test(result.note ?? '')) return 'timeout';
  if (/^stuck:/i.test(result.note ?? '')) return 'error';
  return 'loss';
}

/**
 * Run the existing child model on each stage, age and seed in the browser
 * schedule. Keep the individual outcomes because the legacy CLI prints the
 * average duration of all attempts, including losses.
 */
export async function loadHeadlessComparisons({stages, ages, runs, seed = 1, kids = true}) {
  const cases = [];
  for (const [game, levels] of Object.entries(stages)) {
    const model = MODEL_GAMES[game];
    for (const stage of levels) for (const age of ages) {
      const descriptor = {game, stage, age, model};
      if (!model) {
        const limitation = game === 'boarDefense'
          ? 'מודל הכיוון מדמה ירי בחזירים בודדים. ההסתברות לניצחון בשלב מלא חסרה.'
          : MODEL_CAVEATS.racing;
        cases.push({...descriptor, source: game === 'boarDefense' ? BOAR_AIM_SOURCE : MODEL_SOURCE, limitation});
        continue;
      }
      const profile = PROFILES[`k${age}`];
      const config = loadConfig(kids);
      const attempts = [];
      for (let i = 0; i < runs; i++) {
        const trial = {...descriptor, seed: seed + i};
        try {
          const result = await GAMES[model].play({config, stage, seed: trial.seed,
            profile, search: kids ? '' : '?kidsLevel=0', kids});
          const outcome = statusOf(result);
          const seconds = model === 'ski' || outcome === 'error' || /^stuck:/i.test(result.note ?? '') ? null : result.seconds;
          attempts.push({...trial, outcome, seconds,
            details: {modelRunSeconds: result.seconds, failAt: result.failAt,
              errors: result.errors, hazards: result.hazards, note: result.note}});
        } catch (error) {
          attempts.push({...trial, outcome: 'error', seconds: null, reason: String(error.message ?? error)});
        }
      }
      const limitation = model === 'fire' && process.env.KIDS_FIRE_NOGEAR
        ? 'המודל משתמש בטייס משלו ובציוד ההתחלתי באמצעות KIDS_FIRE_NOGEAR. זמן הפנים במודל סופר משחק בחדר, ובדפדפן נכללו גם המעברים.'
        : MODEL_CAVEATS[model];
      cases.push({...descriptor, source: MODEL_SOURCE, limitation, attempts});
    }
  }

  return {cases, boarAim: Object.hasOwn(stages, 'boarDefense') ? ages.map(age => {
    const profile = PROFILES[`k${age}`];
    const sigmaDeg = 7 + 5 * profile.noise;
    const result = runTrials({
      version: 'v241', seed, trials: Math.max(2, runs), sigmaDeg,
      kid: {react: [profile.reaction * .8, profile.reaction * 1.2]},
    });
    const kills = result.rows.filter(row => row.killed);
    return {age, source: BOAR_AIM_SOURCE, sigmaDeg, seed, targets: result.rows.length,
      kills: kills.length, shots: result.all.shots, hits: result.all.hits,
      killSeconds: kills.map(row => row.killTime)};
  }) : []};
}
