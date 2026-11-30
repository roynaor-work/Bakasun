import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {GAMES} from './catalog.mjs';
import {loadHeadlessComparisons} from './models.mjs';
import {renderReport} from './report.mjs';

export function mergeMeasurements(measurements) {
  if (!measurements.length) throw new Error('No measurement files');
  const {metadata} = measurements[0];
  const keys = new Set();
  const runs = [];
  const audit = [];
  for (const measurement of measurements) {
    for (const field of ['baseCommit', 'engineCommit', 'release', 'mode', 'requestedRuns', 'seed', 'browser']) {
      if (measurement.metadata[field] !== metadata[field]) throw new Error(`Inconsistent measurement field: ${field}`);
    }
    for (const run of measurement.runs) {
      const key = `${run.game}/${run.stage}/${run.age}/${run.seed}`;
      if (keys.has(key)) throw new Error(`Duplicate trial: ${key}`);
      keys.add(key);
      runs.push(run);
    }
    audit.push(...measurement.audit);
  }
  const stages = Object.fromEntries(Object.entries(GAMES).flatMap(([game, entry]) => {
    const levels = entry.stages.filter(stage => runs.some(run => run.game === game && run.stage === stage));
    return levels.length ? [[game, levels]] : [];
  }));
  const ages = [...new Set(runs.map(run => run.age))].sort((a, b) => a - b);
  return {metadata, stages, ages, runs, audit};
}

export async function writeReport(measurements, modelResults) {
  const merged = mergeMeasurements(measurements);
  const {metadata, stages, ages} = merged;
  const comparisons = modelResults ?? await loadHeadlessComparisons({
    stages, ages, runs: metadata.requestedRuns, seed: metadata.seed,
  });
  return renderReport({...merged, comparisons}) + methodNotes(merged);
}

function methodNotes({metadata, runs, audit}) {
  const mounted = runs.filter(run => run.setup?.debug);
  const liveEngine = mounted.filter(run => run.setup.renderCheck === 'engine-ready').length;
  const actualTouch = runs.filter(run => run.setup?.trustedTouchStart || run.touchEvents > 0).length;
  const errors = [...new Set(audit.flatMap(worker => worker.pageErrors ?? []))];
  const legacyDecodeErrors = errors.filter(line => line.includes('decode-draco.py'));
  const assetErrors = new Set([...legacyDecodeErrors, ...audit.flatMap(worker => worker.assetErrors ?? [])]);
  const pageErrors = errors.length - legacyDecodeErrors.length;
  const tennisFallback = audit.some(worker => (worker.missingLocalFiles ?? [])
    .some(path => path.includes('/assets/tennis-v7/')));
  const decoded = new Set(audit.flatMap(worker => worker.decodedDraco ?? [])).size;
  const external = new Set(audit.flatMap(worker => worker.externalRequests ?? [])).size;
  const wasm = new Set(audit.flatMap(worker => worker.blockedWasm ?? [])).size;
  const planned = Object.keys(GAMES).length * 3 * 3 * metadata.requestedRuns;
  return `
## מסלול המדידה

- נדגמו תחילת הקמפיין, האמצע והסוף מתוך תשעת המשחקים שבקטלוג הבסיס. במרוצים נדגמו שלבים רגילים ובסקי המסלול האינסופי עד יעד המרחק הראשון. תועדו ${runs.length} מתוך ${planned} הניסיונות בתוכנית של מצב ההרצה.
- זרעי המנוע היו זהים בין הגילים. הפרופיל התחיל משמירה נקייה וציוד התחלתי. יישום ההשהיה, הרעש והחמצת הלחיצה מותאם לפעולות בכל משחק.
- הופעלו ${mounted.length} סשנים עם נקודת בדיקה קיימת. התצוגה הייתה 844×390 במצב מגע ב־Chromium עם SwiftShader. נרשם מגע מהימן בפתיחה או במשחק ב־${actualTouch} ניסיונות. את שאר פעולות המשחק העבירו המתאמים דרך קלט המנוע או מאזיני מגע של המשחק, לפי המתאם.
- ב־${liveEngine} חזרות על שלבים בכדורגל, בכדורסל או בטניס, המדידה החלה כשהמנוע המותקן והנתונים הנדרשים לו היו מוכנים. פריים הפתיחה נבדק קודם באותו שלב ובאותו חלון בדיקה.
- זמני הניצחון נמדדו בשעון הסימולציה של הסשן. טעינה וספירת הפתיחה של מעטפת האי לא נכללו. בכדורגל נכללות הפסקות המשחק, ובטניס נכללת ההמתנה להגשה.
- לכדורגל נבחרה דרגת תצוגה קלה עם האצטדיון המקורי, בלי שכבות המגרש, חבילת האפקטים והקהל התלת־ממדי. באותו שלב וזרע התקבל אותו מצב מנוע התחלתי עם הגדרות התצוגה הרגילות.
- דפי המשחק נטענו מקבצים מקומיים דרך ניתוב בדפדפן. מספר כתובות החוץ שנחסמו היה ${external}, מספר נתיבי WebAssembly שנחסמו היה ${wasm}, ומספר קובצי Draco שהומרו בזיכרון בספרייה מקומית היה ${decoded}. ביומן תועדו ${pageErrors} שגיאות דף ו־${assetErrors.size} שגיאות נכס ייחודיות.${tennisFallback ? '\n- בטניס, קובצי התצוגה הדחוסים של חבילת v7 נכשלו בפענוח המקומי. הסשן השתמש בתצוגת התלת־ממד החלופית המובנית והמשיך עם מנוע הטניס של הגרסה הנבדקת.' : ''}

## מה לא נבדק

- משחק בפועל של ילדים, זמני תגובה שנמדדו אצל ילדים, ביצועים ותזמון מגע בטלפון, נגישות, שמע ומראה על מכשיר פיזי.
- שלבים שבין נקודות הדגימה, הליגות הנפרדות של הסקי והמרוצים, ציוד שנרכש בדרך, והמשחק ״תפוס את הפושע״ שמחוץ לקטלוג התשעה שנדגם.
- רוב ההרצות קידמו את המנוע המותקן בקפיצות זמן קבועות. שיעור הניצחון מודד את מדיניות הבוט בתנאי הדפדפן והציוד שנבחרו. שינוי בקצב הפריימים או בזיהוי מחוות אמיתי דורש בדיקת מגע נפרדת.
`;
}

// Pass raw files from runs with disjoint game/stage/age selections.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {values, positionals: [target, ...inputs]} = parseArgs({
    allowPositionals: true, options: {models: {type: 'string'}},
  });
  if (!target || inputs.length === 0) throw new Error('report-files.mjs [--models model.json] REPORT.md measurements.json [...]');
  const measurements = await Promise.all(inputs.map(async path => JSON.parse(await readFile(path, 'utf8'))));
  const models = values.models ? JSON.parse(await readFile(values.models, 'utf8')) : undefined;
  await writeFile(target, await writeReport(measurements, models), {flag: 'wx'});
}
