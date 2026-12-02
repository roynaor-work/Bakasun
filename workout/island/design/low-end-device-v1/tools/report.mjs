import assert from 'node:assert/strict';
import {readdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {KIT_GAMES} from '../../../ui/ui-kit.mjs';
import {summarize} from './statistics.mjs';
import {createAutoQuality, LATE_FRAME_MS} from './auto-quality.mjs';

const names = {
  soccer: 'כדורגל',
  tennis: 'טניס',
  streetSlam: 'כדורסל',
  alpineRush: 'סקי',
  islandRacing: 'מרוצים',
  navalDuel: 'ספינות',
  fireRescue: 'כיבוי אש',
  alienDefense: 'חלליות',
  boarDefense: 'אי החזירים',
  catchCriminal: 'תפוס את הפושע',
};
const games = [...KIT_GAMES, 'catchCriminal'];
const modes = ['before', 'after'];
const rates = [4, 6];
const [input, output, ...extraInputs] = process.argv.slice(2);
assert.ok(input && output, 'Usage: node tools/report.mjs RAW_DIRECTORY OUTPUT_DIRECTORY [EXTRA_RAW_DIRECTORY ...]');
const read = (dir, name) => readFile(path.join(dir, name), 'utf8').then(JSON.parse);
const environment = await read(input, 'environment.json');
const rows = new Map();
const unresolved = new Map();
for (const dir of [input, ...extraInputs]) {
  const runEnvironment = await read(dir, 'environment.json');
  for (const key of ['base','version','viewport','dpr','args','cpu','availableParallelism']) {
    assert.deepEqual(runEnvironment[key], environment[key], `Incompatible runs for ${key}`);
  }
  for (const filename of await readdir(dir)) {
    const key = filename.replace(/\.json$|\.error\.txt$/, '');
    if (filename.endsWith('.error.txt')) {
      unresolved.set(key, (await readFile(path.join(dir, filename), 'utf8')).replace(/\u001b\[[0-9;]*m/g, '').split('\n')[0]);
    } else if (filename.endsWith('.json') && filename !== 'environment.json') {
      const row = await read(dir, filename);
      assert.equal(key, `${row.game}-${row.rate}x-${row.mode}-${row.iteration}`);
      assert.deepEqual(summarize(row.trace), row.stats, `Unable to reproduce stats in ${key}`);
      assert.equal(row.gameScreen, row.game);
      assert.match(row.gpu, /SwiftShader/i);
      assert.equal(row.physicalDevice, false);
      assert.deepEqual(row.external, []);
      row.targetSeconds = runEnvironment.seconds;
      row.autoSlowAverageMs = runEnvironment.autoSlowAverageMs ?? 32;
      if (!rows.has(key) || row.stats.frames > 0) rows.set(key, row);
    }
  }
}
for (const [key, row] of rows) if (row.stats.frames > 0) unresolved.delete(key);

const rowFor = (game, rate, mode) => rows.get(`${game}-${rate}x-${mode}-1`);
const f = (value, digits = 1) => value == null ? '—' : value.toFixed(digits);
const groups = [];
function dataTable(rate, mode) {
  const entries = games.map(game => {
    const row = rowFor(game, rate, mode);
    if (!row || row.stats.frames === 0) return `| ${names[game]} | אין מדידה תקפה | — | — | — | — | — | — | — |`;
    const s = row.stats;
    return `| ${names[game]} | ${f(s.fps)} ‏(${s.frames}) | ${f(s.p50)} / ${f(s.p95)} / ${f(s.p99)} | ${s.drops30} / ${f(s.totalMs / 1000, 2)} | ${f(row.firstLoadMs / 1000, 2)} | ${f(row.peakBytes == null ? null : row.peakBytes / 1048576)} | ${s.gl.p50} / ${s.gl.p95} | ${s.canvas2d.p50} / ${s.canvas2d.p95} | ${s.stable30 ? 'עומד' : '**חורג**'} |`;
  });
  groups.push(`### ${rate}× · ${mode === 'before' ? 'לפני' : 'אחרי, בקר אוטומטי'}\n\n` +
    `| משחק | FPS ‏(פערים) | פריים p50 / p95 / p99 במ״ש | נפילות משוערות / שניות דגימה | טעינה ראשונה בש׳ | שיא JS ב־MiB | draw GL ‏p50 / p95 | ציורי 2D ‏p50 / p95 | 30 FPS יציב |\n` +
    `|---|---:|---:|---:|---:|---:|---:|---:|---|\n` + entries.join('\n'));
}

for (const rate of rates) for (const mode of modes) dataTable(rate, mode);
const switches = games.flatMap(game => rates.map(rate => {
  const before = rowFor(game, rate, 'before');
  const after = rowFor(game, rate, 'after');
  if (!before || !after) return `| ${names[game]} | ${rate}× | — | — | — | — |`;
  const change = after.changes.find(item => item.tier === 'low');
  const end = change ? after.changes.find(item => item.sample > change.sample) : null;
  const lowStats = change ? summarize(after.trace.slice(change.sample + 2, end?.sample)) : null;
  return `| ${names[game]} | ${rate}× | ${f(before.stats.fps)} → ${f(after.stats.fps)} | ${change ? f(after.trace.slice(0, change.sample + 1).reduce((ms, sample) => ms + sample[0], 0) / 1000, 2) : 'ללא מעבר'} | ${lowStats?.frames ?? '—'} | ${f(lowStats?.p95)} |`;
}));
const summary = ['| האטה | חריגות לפני | חריגות אחרי | זוגות עם p95 נמוך יותר אחרי |', '|---|---:|---:|---:|'];
for (const rate of rates) {
  const counts = modes.map(mode => {
    const valid = KIT_GAMES.map(game => rowFor(game, rate, mode)).filter(row => row?.stats.frames > 0);
    return `${valid.filter(row => !row.stats.stable30).length}/${valid.length}`;
  });
  const pairs = KIT_GAMES.map(game => modes.map(mode => rowFor(game, rate, mode)))
    .filter(pair => pair.every(row => row?.stats.frames > 0));
  summary.push(`| ${rate}× | ${counts[0]} | ${counts[1]} | ${pairs.filter(([a, b]) => b.stats.p95 < a.stats.p95).length}/${pairs.length} |`);
}

const sorted = [...rows.values()].sort((a, b) =>
  games.indexOf(a.game) - games.indexOf(b.game) || a.rate - b.rate || a.mode.localeCompare(b.mode) || a.iteration - b.iteration);
const afterRows = sorted.filter(row => row.mode === 'after' && row.stats.frames > 0);
const replayed = afterRows.filter(row => {
  const policy = createAutoQuality();
  const recomputed = row.trace.flatMap(([gap], sample) => {
    const tier = policy.observe(gap);
    return tier ? [{tier, sample}] : [];
  });
  return JSON.stringify(recomputed) === JSON.stringify(row.changes.map(({tier, sample}) => ({tier, sample})));
}).length;
const particleCases = afterRows.filter(row => row.renderers.some(renderer => renderer.pointBatchesMax > 0)).length;
const blocked = sorted.reduce((n, row) => n + row.wasmBlocked.length, 0);
const notes = games.flatMap(game => {
  const cases = sorted.filter(row => row.game === game);
  const messages = [...new Set(cases.flatMap(row => row.errors))];
  const missing = [...new Set(cases.flatMap(row => row.missing))];
  const fallback = cases.some(row => row.assetFallback === 'procedural-hoops-arena') ? '. אולם פרוצדורלי של המשחק, דרך גיבוי של המעבדה בשתי הריצות' : '';
  const rendering = [...new Set(cases.map(row => row.stats.gl.p50 === 0 ? 'Canvas2D' :
    row.stats.canvas2d.p50 > 0 ? 'WebGL עם Canvas2D' : 'WebGL'))];
  if (!cases.length) return [];
  const format = values => values.map(value => '\x60' + value.replaceAll('\x60', '') + '\x60').join(', ');
  return `- ${names[game]} · ${rendering.join(' / ')}${fallback}${messages.length ? '. הודעות שנרשמו · ' + format(messages) : ''}${missing.length ? '. נתיבים מקומיים עם תשובת שגיאה · ' + format(missing) : ''}.`;
});
const low = sorted.filter(row => row.mode === 'low');
const lowTable = low.length ? `| משחק | האטה | MSAA של המאגר | FPS | p95 במ״ש |\n|---|---|---|---:|---:|\n` +
  low.map(row => `| ${names[row.game]} | ${row.rate}× | ${row.renderers.map(item => item.aa ? 'פעיל' : 'כבוי').join(', ') || 'Canvas2D'} | ${f(row.stats.fps)} | ${f(row.stats.p95)} |`).join('\n') : 'אין ריצה נוספת במצב low קבוע.';
const errors = [...unresolved].map(([key, error]) => `- \`${key}\` · ${error}`);
const trace = {
  environment,
  methodology: {traceColumns: ['frameIntervalMs','webglDraws','canvas2dPaints','jsUsedHeapBytes'], missedTargetFps: 30},
  calibration: {lateFrameMs: LATE_FRAME_MS, replays: afterRows.length, sameTransitions: replayed, particleCases},
  unresolved: Object.fromEntries(unresolved),
  rows: sorted,
};

const report = `# ביצועי תשעת משחקי האי

בסיס \`${environment.base}\` · גרסה \`${environment.version}\`. המדידה היא הדמיה ב־Chromium headless ‏${sorted[0]?.browser ?? '—'} עם ANGLE SwiftShader ו־CDP \`Emulation.setCPUThrottlingRate\` ב־4× וב־6×.

${summary.join('\n')}

תשעת המשחקים הראשיים נקבעו לפי \`KIT_GAMES\` של הגרסה. ״תפוס את הפושע״ רשום גם הוא במאגר המשחקים ונכלל בשורה נוספת. הוא מחוץ לספירת התשע.

## שיטת המדידה

- ריצה סדרתית בענן עם 4 ליבות זמינות, ${environment.cpu}, תצוגה אופקית ${environment.viewport.width}×${environment.viewport.height}, ‏DPR ‏${environment.dpr}, עם תמיכה במגע. כל מדידה פתחה Chromium והקשר חדשים עם מטמון HTTP כבוי. שרת loopback מקומי הגיש את הקבצים מהקומיט. החיבור לשירות חיצוני נחסם. בנתונים התקפים אין בקשות חיצוניות. נחסמו ${blocked} ניסיונות לטעון קובצי WASM. מפענחי WASM נחסמו גם בסקריפטים וב־workers. שני הנתיבים השתמשו באותו כלל.
- האי והדמות הסינתטית הוכנו לפני החלת ההאטה. אחרי החלתה, המשחק נפתח דרך \`ActivityInterface.launch\` בשלב 1, בלי סרטון הדרכה ובהגרלה עם seed קבוע. הסקי והחזירים הופעלו מהתפריט למסלול ולקרב. במרוצים הופעלה ספירת הזינוק הסימולטיבית דרך מודל המשחק לפני חלון הדגימה. חלון הדגימה הוא פתיחת השלב בתרחיש קל עם מעט קלט. נאספה דגימה אחת לכל תא בטבלאות, יעד ${environment.seconds} שניות משחק אחרי סיום ספירת הכניסה וציור מוכן. בהרצות איטיות מאוד הותרו עד 30 שניות נוספות כדי לאסוף שמונה פערים. אם שלב הסתיים מוקדם, החלון נעצר בציור האחרון. אורכי החלון ומספרי הפריימים בפועל נשמרו בנתוני המקור.
- זמן פריים הוא פער rAF בין פריימים שבהם נשלח ציור של המשחק. האחוזונים משתמשים ב־nearest rank. בדגימות קצרות p99 עשוי להיות הפער המרבי. FPS הוא מספר הפערים חלקי סכומם בשניות. "יציב" מוגדר כאן כ־30 פריימים מדודים לפחות, ממוצע של לפחות 29.5 FPS ו־p95 של לכל היותר 34.5 מ״ש. מספר הנפילות הוא אומדן למשבצות של 30Hz מתוך הפערים, \`sum(max(0, round(gap / 33.333) - 1))\`. רינדור headless אינו נותן מונה הצגה פיזית.
- טעינה ראשונה היא זמן מהקריאה לפתיחת המשחק ועד זיהוי מחזור rAF עם ציור ראשון. הקוד שהאי כבר טען בהכנה נשאר מחוץ למדד. זמני הספירה והציור שנצפה אחרי אות המוכנות נשמרו בנפרד ב־JSON. שיא JS הוא שיא דגימות \`performance.memory.usedJSHeapSize\` מהקריאה לפתיחת המשחק עד סיום החלון. נמדד heap של הדף עם האי שכבר בזיכרון. מרווחי הדגימה, זיכרון GPU ובאפרים חיצוניים מגבילים את הפרשנות.
- עמודת draw GL סופרת קריאות WebGL מהמאגר של המשחק, כולל ציורים חוזרים, ציורי צל וקריאות instancing. עמודת 2D סופרת פעולות ציור ב־Canvas, לרבות העתקת WebGL אל Canvas. אפס GL בשלב שעבר ל־Canvas מתאר את הנתיב שנמדד. ערכי 2D ו־GL מופיעים בנפרד.
- לפני הוא ההתנהגות הקיימת בתנאי הניסוי, כולל בקרי האיכות והגיבוי של הגרסה. אחרי מוסיף את הבקר המקומי על פני אותו משחק. ה־HTML וקוד הריצה בריפו נשארים כפי שהיו. כלי המדידה מספק לדפדפן עטיפת רינדור זמנית על loopback. השלב הראשון נשאר עם הגדרת MSAA של ההקשר המקורי בשני הנתיבים.

## מדידות לפי משחק והאטה

${groups.join('\n\n')}

## מעבר לאיכות נמוכה

הבקר בודק חלונות של לפחות שנייה ולפחות ארבעה פערים. שני חלונות רצופים עם ממוצע מעל ${LATE_FRAME_MS} מ״ש או 25% פערים מעל אותו סף עוברים ל־low. חזרה דורשת חמישה חלונות רצופים עם ממוצע של עד 23 מ״ש ועד 5% פערים מעל 34.5 מ״ש. נדרשות לפחות שמונה שניות פעילות בין מעברים. החלונות מתאפסים בהפסקה. ה־low מגביל DPR, מכבה צללי מפה ומקטין אצוות \`Points\` פעילות. חלון האיכות הנמוכה בטבלה מתחיל אחרי פריים המעבר והפער הראשון שאחריו כדי להציג את העלות המתמשכת בנפרד מעלות המעבר.

| משחק | האטה | FPS לפני → אחרי | זמן עד low בחלון בש׳ | פערים ב־low | p95 ב־low במ״ש |
|---|---|---:|---:|---:|---:|
${switches.join('\n')}

במדידות הראשונות סף הממוצע היה 32 מ״ש. בכיול הועלה הסף ל־${LATE_FRAME_MS} מ״ש כדי שמשחק שמחזיק 30 FPS יציב לא יעבור ל־low רק כי הוא קרוב לתקציב הפריים. בהרצת ההחלטות מחדש על עקבות המדידה, ${replayed} מתוך ${afterRows.length} תרחישים קיבלו אותם מעברים באותם פריימים. ערך הסף בזמן ההרצה מופיע בכל שורה ב־JSON. מגבלת חלקיקים פעלה על אצוות \`Points\` נראות ב־${particleCases} מתוך ${afterRows.length} תרחישים. הנתון מודד הפעלת מגבלה על אצווה, והשינוי ב־FPS כולל את מלוא הפרופיל.

### אימות MSAA בהקשר חדש

${lowTable}

מסלול low קבוע הוא אבחון של יצירת הקשר חדש. הוא נפרד מהשוואת לפני ואחרי וממחיש את מצב האתחול המוצע אחרי החלטת low בגבול סיבוב. התרומה של MSAA לביצועים מעורבת כאן עם יתר מאפייני low.

## מסלולי רינדור והודעות שנצפו

יומן הדף כולל גם הודעות מהאי בזמן הכנת הסשן.

${notes.join('\n')}
${errors.length ? '\n### ריצות שלא סיפקו דגימה תקפה\n\n' + errors.join('\n') + '\n' : ''}
## הערכה ומה טרם נבדק

- מגבלת CPU של CDP ו־SwiftShader מודדות סביבת תוכנה אחת. דפוסי קירור, GPU ומנהלי התקן של Android, קצבי רענון בטלפונים, סוללה, תגובת מגע והצגת פריימים הושארו לבדיקה על מכשיר.
- הבדיקה מכסה חלון קצר בתחילת שלב 1. תרחישי עומס בשלבים מתקדמים, סשן משחק מלא, מעבר בין סיבובים, מסך אנכי, הסתרה ממושכת וחדות התצוגה לילדים הושארו לבדיקה. גם מסלולים חלופיים באותו משחק, כולל ליגת הסקי, חדרי כיבוי אש מתקדמים ותפיסה רגלית, הושארו לבדיקה.
- רינדור שכבר מוגבל ב־CPU, בסימולציה, בצללי השתקפות או בכמות אובייקטים עשוי להישאר מעל תקציב הפריים גם אחרי הקטנת DPR. ירידה ב־DPR משפיעה בעיקר על עלות צביעה. המסקנה לגבי קביעת סף או LOD בפועל מחייבת חזרות ארוכות יותר במכשיר.
- פתיחת הכדורסל המקורית נעצרה לפני דגימה עם \`Basketball Draco requires WebAssembly\`. בשתי גרסאות ההשוואה כלי המדידה חיבר את האולם הפרוצדורלי שהמשחק כבר בונה, עם קוד המשחק והאנימציה הקיימים. זמן ההפעלה של הכדורסל כולל את זמן הכשל לפני השימוש באולם החלופי.
- גיבויי נכסים תחת האילוץ ללא WASM משפיעים על משקל הסצנה ועל זמן ההפעלה. זמני הטעינה משווים את אותו פרוטוקול מקומי בשני הנתיבים. ההבדלים בין ריצות הטעינה אינם אומדן לתועלת בזמן האתחול, מפני שהבקר מתחיל למדוד רק לאחר עליית המשחק.
- היסטרזיס, קטיעת חלון, קדימות \`renderQ\` והחזרה לאיכות המקור נבדקים גם ביחידה עם פערים מבוקרים. אתחול מחדש של הקשר אחרי מעבר low במהלך סיבוב נשאר נקודת חיבור עתידית.

נתוני המדידה נמצאים ב־[verification/raw.json](verification/raw.json). אבחון פתיחת הכדורסל לפני חיבור האולם החלופי נמצא ב־[verification/hoops-startup.json](verification/hoops-startup.json).
`;
await writeFile(path.join(output, 'REPORT.md'), report);
await writeFile(path.join(output, 'verification', 'raw.json'), JSON.stringify(trace) + '\n');
