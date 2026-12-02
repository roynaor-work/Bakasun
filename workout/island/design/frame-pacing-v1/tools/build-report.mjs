/** Build the review tables from recorded data, never from hand-entered results. */
import {readFile,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {summarizeFrames} from './metrics.mjs';
import {decodeTraceRun} from './trace-codec.mjs';

const root=new URL('../',import.meta.url),read=async p=>{
  try{return JSON.parse(await readFile(new URL(p,root),'utf8'));}
  catch(error){if(error.code!=='ENOENT')throw error;return JSON.parse(gunzipSync(await readFile(new URL(p+'.gz',root))).toString());}
};
const shards=await Promise.all(['hoops','soccer'].map(game=>read(`verification/browser-${game}.json`)));
for(const field of ['baseCommit','version','browser','viewport','flags','params','drawEveryFrame','warmupSeconds','scriptedSeconds'])assert.deepStrictEqual(shards[0][field],shards[1][field],`Mismatched browser metadata: ${field}`);
const cases=shards.flatMap(x=>x.cases);
assert.equal(cases.length,64);
for(const shard of shards)for(const key of ['errors','failures','blocked','wasm'])assert.equal(shard[key].length,0,`${key} must be empty`);
const traces=(await Promise.all(['hoops','soccer'].map(async game=>gunzipSync(await readFile(new URL(`verification/traces-${game}.jsonl.gz`,root))).toString().trim().split('\n').map(JSON.parse).map(decodeTraceRun)))).flat();
const key=r=>`${r.game}/${r.hz}/${r.drop}/${r.smooth}`;
const traceByKey=new Map(traces.map(r=>[key(r),r]));
const fmt=n=>Number(n).toFixed(3),pct=(a,b)=>a?(100*(a-b)/a).toFixed(1):'0.0';
const pairs=[];
for(const game of ['hoops','soccer'])for(const hz of [30,60,90,120])for(const drop of [0,1,3,10]){
  const before=cases.find(r=>key(r)===`${game}/${hz}/${drop}/false`),after=cases.find(r=>key(r)===`${game}/${hz}/${drop}/true`);
  assert.ok(before&&after);
  assert.equal(before.physicsSha256,after.physicsSha256);assert.equal(before.eventsSha256,after.eventsSha256);
  const traceA=traceByKey.get(key(before)),traceB=traceByKey.get(key(after));
  const A=traceA.frames.filter(f=>f.t>=2),B=traceB.frames.filter(f=>f.t>=2);
  const scanout=trace=>summarizeFrames([...trace.frames.map(f=>({...f,dt:1/hz})),...trace.skipped].sort((a,b)=>a.t-b.t).filter(f=>f.t>=2).map(f=>({...f,cut:false})));
  before.scanoutSummary=scanout(traceA);after.scanoutSummary=scanout(traceB);
  assert.equal(A.length,B.length);
  let playerMaxDifference=0,ballMaxDifference=0,cameraMaxDifference=0,cameraSquaredDifference=0,maxFovDifference=0;
  for(let i=0;i<A.length;i++){
    assert.equal(A[i].t,B[i].t);assert.equal(A[i].steps,B[i].steps);
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
    playerMaxDifference=Math.max(playerMaxDifference,distance(A[i].player,B[i].player));
    ballMaxDifference=Math.max(ballMaxDifference,distance(A[i].ball,B[i].ball));
    const d=distance(A[i].camera,B[i].camera);cameraMaxDifference=Math.max(cameraMaxDifference,d);cameraSquaredDifference+=d*d;
    maxFovDifference=Math.max(maxFovDifference,Math.abs(A[i].camera.fov-B[i].camera.fov));
  }
  // Also report derivatives THROUGH state transitions. These do not exclude cuts.
  const allMotionBefore=summarizeFrames(A.map(f=>({...f,cut:false}))),allMotionAfter=summarizeFrames(B.map(f=>({...f,cut:false})));
  pairs.push({game,hz,drop,before,after,allMotionBefore,allMotionAfter,playerMaxDifference,ballMaxDifference,cameraMaxDifference,cameraRmsDifference:Math.sqrt(cameraSquaredDifference/A.length),maxFovDifference});
}
const physics=await read('verification/physics.json');assert.equal(physics.passed,true);
const main= pairs.map(p=>({game:p.game,hz:p.hz,drop:p.drop,playerMaxDifference:p.playerMaxDifference,ballMaxDifference:p.ballMaxDifference,cameraMaxDifference:p.cameraMaxDifference,cameraRmsDifference:p.cameraRmsDifference,maxFovDifference:p.maxFovDifference,before:p.allMotionBefore,after:p.allMotionAfter}));
const primaryPass=main.every(p=>p.after.camera.jerkRms<p.before.camera.jerkRms);
const scanoutPass=pairs.every(p=>p.after.scanoutSummary.camera.jerkRms<p.before.scanoutSummary.camera.jerkRms);
const output={baseCommit:shards[0].baseCommit,version:shards[0].version,browser:shards[0].browser,viewport:shards[0].viewport,flags:shards[0].flags,params:shards[0].params,drawPolicy:shards[0].drawPolicy,warmupSeconds:2,scriptedSeconds:8,physicsIdentity:true,primaryCriterion:'camera xyz jerk RMS over all presented callbacks, including state transitions',primaryPass,scanoutPass,pairs:main};
await writeFile(new URL('verification/browser.json',root),JSON.stringify({...output,cases},null,2)+'\n');

let report=`# דוח frame-pacing-v1\n\nבסיס: \`${output.baseCommit}\`, גרסה \`${output.version}\`. ענף: \`codex/frame-pacing-v1\`. קומיט פתיחה \`2d426cd9\` נדחף מיד אחרי יצירת README, לפני בדיקות. התיקונים והראיות נמסרים בקומיט הבא. כל הקבצים חדשים בתיקייה זו; אין חיבור למשחק.\n\n`;
report+=`## תוצאה שנמדדה\n\n${primaryPass?'מדד ה־jerk של מיקום המצלמה ירד בכל 32 הזוגות':'לא כל 32 הזוגות עברו את קריטריון ירידת ה־jerk של המצלמה'}. ${scanoutPass?'גם במודל scanout, שמחזיק את התמונה בזמן נפילה, jerk המצלמה ירד בכל 32 הזוגות.':'קריטריון scanout לא עבר בכל הזוגות; יש לקרוא את טבלת הנפילות.'} הטבלאות נבנות אוטומטית מהעקבות. נכללות גם נגזרות שחוצות שינויי phase, בלי הסרת פריימים סביב נפילות או מעברים. מסלולי הציור של השחקן והכדור נשארו זהים בשני הצדדים: הפרש מרבי ${fmt(Math.max(...pairs.map(p=>p.playerMaxDifference)))} ו־${fmt(Math.max(...pairs.map(p=>p.ballMaxDifference)))} מטר בהתאמה. לכן זו הוכחת שיפור של מצלמה, ולא הוכחה לשיפור נוסף באינטרפולציית שחקן או כדור שכבר קיימת.\n\n`;
report+=`הקריטריון הראשי הוא RMS של jerk במצלמה, ולא ציון תפיסתי של ילד. סינון מוריד גם שינויי מהירות רצויים ומוסיף השהיה. קפיצה מרבית, כפולים, scanout ויציאה מהמסגרת מדווחים בנפרד גם כשהם אינם משתפרים.\n\n`;
report+=`## שיטת הרצה ומגבלות המדידה\n\nChromium ${output.browser}, Playwright מותקן מקומית, 844×390, DPR=1, דגלים \`${output.flags.join(' ')}\`. seed=4242. לכל זוג אותו seed, קלט ולוח callbacks: 8 שניות מדומות; 2 שניות חימום קבועות, ואחריהן 6 שניות מדידה. נופלים 0, 1, 3 או 10 callbacks רצופים, החל ממשבצת הקרובה ל־2.5 שניות. dt בפער כולל את כל הזמן שעבר. פיזיקת כדורסל נשארת 60Hz; בכדורגל נעשה שימוש ב־fixedStep המקורי ו־pacingClock לקריאת מספר ticks בפועל גם בעצירות.\n\n`;
report+=`השעון מועבר ידנית לקריאות view בדפדפן; אין כאן שינוי בקצב המסך הפיזי או הוכחת FPS. בכל callback מתבצע עדכון ה־view האמיתי ונמדדות מטריצות הציור לפני GPU. רק ארבעת צילומי 90Hz/drop10 נשלחים ל־GPU בניסוי, נוסף לחימום הטעינה הקיים בכדורגל. \`--draw-every-frame\` מאפשר הרצת GPU בכל callback, אך מצב זה לא שימש למטריצה. אין להסיק מה־CPU telemetry קצב ציור זמין במכשיר.\n\n`;
report+=`בזמן הריצה נקראות כל הדמויות עם id ו־visible. בעקבה הנשמרת נרשמים השחקן הקבוע, הכדור המצויר בפועל, מצלמת ה־renderer, alpha, צעדי פיזיקה, מיקום מוקרן ומצב מנוע. השדות נארזים lossless כטורי XOR binary64 ו־gzip; read-trace.mjs משחזר אותם, וכל פריים עבר השוואת שחזור מדויקת. השחקן הנמדד הוא אותו id מתחילת התרחיש, גם אם אינו הנשלט בהמשך; מיקום הנשלט נבדק בנפרד למסגור. אין החלפה לשחקן אחר כשהוא מוסתר. כדור מוחזק נמדד אחרי מגע הידיים/כדרור ולא רק מ־snapshot.ball. יעד המבט tx/ty/tz בעקבה הוא נקודה משוחזרת 20 מטר קדימה, לא יעד הבקר המקורי.\n\n`;
report+=`מקורות: העתקים של hoops-engine, soccer, hoops-view ו־soccer-view; תלויות מקור מקומיות בלבד. מנועי הפיזיקה שומרים גוף זהה אחרי הסרת rebasing של imports ו־getter תצפית בלבד בכדורגל. הטרנספורמציות וה־SHA-256 מתועדים ב־[sources.json](verification/sources.json).\n\n`;
report+=`כדי לעמוד באיסור WASM, בשני צדדי ההשוואה הושבתו האולמות הדחוסים: בכדורסל נשאר buildArena המקורי עם כדור בדיקה פשוט וטקסטורת הכדור הקיימת; בכדורגל stadium v8 ו־designScene כבויים. גופי השחקנים, הקליפים ומצלמות המשחק הנוכחיים נשארו. כדורגל הוא 11 מול 11 עם applySoccerFull ומצלמת full, דרגת איכות 1 קבועה, league=true וקבוצת config סינתטית. התקדמות אישית ו־adaptive state אינם נטענים. replays, שמע, שופט, קהל3D ואפקטי v24 כבויים בשני הצדדים. דגלי ההרצה המדויקים: \`${output.params}\`.\n\n`;
report+=`ההרצות הראשוניות חשפו דרישה ל־WASM בטועני האולם ונעצרו; הניסוי הסופי עקף את הטוענים בלי להפעיל WASM. הגדרה קצרה ראשונית בכדורסל הגדילה jerk בחלון התחלה. המדידה הסופית מגדירה חימום אחיד של 2 שניות בשני המשחקים ובכל התרחישים. בגרסת ZOH ראשונית ירד jerk בין callbacks, אך scanout החמיר בשבע נפילות כדורסל. לכן נוסף FOH עם יעד קודם ותקציב התאוששות אחרי פער, ונמדדה מחדש כל המטריצה. לא הוסרו מהתוצאה פריימי נפילה.\n\n`;
report+=`## הגדרות המדדים\n\nמהירות בין מיקומים היא \`v=(p[i]-p[i-1])/(t[i]-t[i-1])\`. Δv הוא RMS של נורמת ההפרש בין מהירויות עוקבות, ביחידות מטר/שנייה. תאוצה ו־jerk מחושבים בהפרשי זמני midpoint אמיתיים, ביחידות מטר/שנייה² ומטר/שנייה³. בטבלאות מוצג RMS רגיל; RMS משוקלל זמן, FOV ויעד מבט נמצאים ב־browser.json. הספים והבדיקות ב־metrics.test.mjs, כולל תנועה ליניארית וריבועית ב־dt משתנה.\n\nכפול הוא אותו מיקום עד 1e-9 מטר. movingDuplicate בודק תנועה בשכנות; staticDuplicate מדווח בנפרד. זו כפילות של טרנספורם, לא השוואת תמונה מלאה. scanout מחזיר לתוך ציר הזמן את משבצות המסך שנפלו עם מיקום התמונה הקודמת. אלה פריימים חוזרים שהמודול אינו יכול ליצור מחדש.\n\n`;
for(const game of ['hoops','soccer']){
  report+=`## ${game==='hoops'?'כדורסל':'כדורגל'}: לפני → אחרי\n\nΔv ביחידות מטר/שנייה; J הוא jerk מצלמה במטר/שנייה³. כל המספרים נמדדו.\n\n| Hz | חסרים | Δv שחקן | Δv כדור | Δv מצלמה | J מצלמה | ירידת J |\n|---:|---:|---:|---:|---:|---:|---:|\n`;
  for(const p of pairs.filter(p=>p.game===game)){
    const a=p.allMotionBefore,b=p.allMotionAfter;
    report+=`| ${p.hz} | ${p.drop} | ${fmt(a.player.velocityDeviationRms)} → ${fmt(b.player.velocityDeviationRms)} | ${fmt(a.ball.velocityDeviationRms)} → ${fmt(b.ball.velocityDeviationRms)} | ${fmt(a.camera.velocityDeviationRms)} → ${fmt(b.camera.velocityDeviationRms)} | ${fmt(a.camera.jerkRms)} → ${fmt(b.camera.jerkRms)} | ${pct(a.camera.jerkRms,b.camera.jerkRms)}% |\n`;
  }
}
report+=`\n## כפולים, נפילות וצעדי פיזיקה\n\nP/B/C הם כפולים בשחקן/כדור/מצלמה. לפני ואחרי מוצגים בנפרד. Jscan כולל החזקת התמונה בזמן נפילה. אובדן זמן פיזיקה הוא המגבלה שכבר קיימת בלולאה, ונשאר זהה לפני ואחרי.\n\n| משחק | Hz | חסרים | כפולים לפני → אחרי P/B/C | צעדים לפריים min–max | אובדן זמן שניות | Jscan לפני → אחרי |\n|---|---:|---:|---|---|---:|---:|\n`;
for(const p of pairs){const a=p.before.summary,b=p.after.summary,h=Object.keys(a.steps.histogram).map(Number);report+=`| ${p.game} | ${p.hz} | ${p.drop} | ${a.player.duplicateCount}/${a.ball.duplicateCount}/${a.camera.duplicateCount} → ${b.player.duplicateCount}/${b.ball.duplicateCount}/${b.camera.duplicateCount} | ${Math.min(...h)}–${a.steps.max} | ${fmt(a.physicsLostSeconds)} | ${fmt(p.before.scanoutSummary.camera.jerkRms)} → ${fmt(p.after.scanoutSummary.camera.jerkRms)} |\n`;}
report+=`\nהיסטוגרמת steps המלאה, כפולים נעים/סטטיים, cuts, מרווח הפריים המרבי, תאוצה, jerk משוקלל זמן ו־FOV נמצאים ב־[browser.json](verification/browser.json). רשומות callbacks ומשבצות מוחזקות נמצאות ב־[עקבות כדורסל](verification/traces-hoops.jsonl.gz) וב־[עקבות כדורגל](verification/traces-soccer.jsonl.gz).\n\n`;
report+=`## השהיה, קפיצה מרבית ומסגור\n\nהמודול משתמש בניסוי ב־τ=0.08s, תקרת מיקום מצלמה 30m/s, יעד מבט 40m/s ו־FOV של 45°/s. בכדורסל נמסר previousTarget לסינון FOH: אינטגרציה אקספוננציאלית מדויקת תחת הנחת יעד נע בקצב קבוע בין callbacks. בפער גדול מ־0.04s, התזוזה המותרת של xyz ושל יעד המבט מוגבלת גם ל־90% מתזוזת היעד מאז הדגימה הקודמת. אין תקרה לפי מספר פריימים. כך הפיגור אינו נסגר כולו בקפיצה אחרי פער; כשהגבול רווי נוספת השהיה. בכדורגל נשמר מסלול ZOH בלי previousTarget. זהו תקציב ניסוי, לא כיול מוצר מאושר. τ=80ms הוא זמן הגעה ל־63.2% של יעד קבוע; כ־240ms ל־95%. אלה ערכים אנליטיים, לא מדידת קלט־עד־פיקסל. Δcam להלן הוא הפרש מיקום סימולטני מול הבסיס, לא זמן latency מדוד.\n\n`;
report+=`לכל משחק/תדר מוצג המקרה המחמיר מארבע הנפילות: maxJumpBefore/After הוא גודל קפיצה בין callbacks כולל פערים; היציאה מהמסגרת היא אחוז callbacks שבהם הכדור/הנשלט מחוץ ל־frustum. תקרה לפי dt אינה מבטיחה קפיצה מרבית קטנה יותר אחרי פער ארוך.\n\n| משחק | Hz | maxJump לפני → אחרי, m | Δcam מרבי, m | מחוץ למסגרת כדור לפני → אחרי | מחוץ למסגרת נשלט לפני → אחרי |\n|---|---:|---:|---:|---:|---:|\n`;
for(const game of ['hoops','soccer'])for(const hz of [30,60,90,120]){const set=pairs.filter(p=>p.game===game&&p.hz===hz),max=f=>Math.max(...set.map(f));report+=`| ${game} | ${hz} | ${fmt(max(p=>p.before.summary.camera.maxJump))} → ${fmt(max(p=>p.after.summary.camera.maxJump))} | ${fmt(max(p=>p.cameraMaxDifference))} | ${(100*max(p=>1-p.before.coverage.ball)).toFixed(1)}% → ${(100*max(p=>1-p.after.coverage.ball)).toFixed(1)}% | ${(100*max(p=>1-p.before.coverage.controlled)).toFixed(1)}% → ${(100*max(p=>1-p.after.coverage.controlled)).toFixed(1)}% |\n`;}
report+=`\nהמצלמה הניסיונית מסוננת אחרי hard-fit ו־culling; אין כאן הוכחה שכל העצמים נשארים במסגרת או ש־LOD/culling תואמים למצלמה הסופית. יש להעביר את חישוב המצלמה הסופית לפני מבחני נראות ולתת קדימות למסגור בטיחותי בחיבור המוצר, ואז למדוד שוב. אין להפעיל את הדגל כברירת מחדל על סמך ירידת jerk לבדה.\n\n`;
report+=`## זהות פיזיקה\n\n[physics.json](verification/physics.json) נוצר בריצה עצמאית של המקור, עותק בלי מודול ועותק עם קריאות ציור. נבדק כל tick בדיוק מלא כולל שדות לא־מנויים, undefined ו־negative zero, בלי עיגול ובלי tolerance. נשמרים SHA-256 למצב, לכדור, לקלט, לכל האירועים ולתת־קבוצת אירועי מגע, וכן חותמות tick/time של האירועים. כל הזרמים זהים בשלוש הזרועות.\n\n| תרחיש | ticks | ניקוד | זהות |\n|---|---:|---|---|\n`;
for(const p of physics.cases)report+=`| ${p.name||p.scenario||p.kind||p.game} / ${p.seed} | ${p.ticks??p.steps} | ${(p.finalScore||p.score||[]).join(':')} | עבר |\n`;
report+=`\nסיכום מכונה: \`${JSON.stringify(physics.totals)}\`. בנוסף, בכל אחד מ־32 זוגות הדפדפן הושוו מסלול כדור מדוגם בסופי callbacks, ניקוד ורצף אירועים בדיוק. דגימת דפדפן אינה כוללת כל tick פנימי של callback; הוכחת כל־tick מגיעה מהכלי העצמאי. זמני מגע הם טיק/אירוע מנוע, לא פותר TOI רציף עצמאי. זו הוכחה לתרחישים שנבדקו, לא לכל קלט אפשרי.\n\n`;
report+=`## בדיקות נוספות וצילומים\n\n[בדיקות המודול והמדדים](verification/module-tests.txt), [סיכום רגרסיית הריפו](verification/repository-tests.txt), [הפלט המלא ללא שינוי](verification/repository-tests.tap.gz), [הרצת כדורסל](verification/browser-hoops-run.txt), [הרצת כדורגל](verification/browser-soccer-run.txt). רגרסיית הריפו: 5042 בדיקות, 4919 עברו, 123 דולגו, אפס כשלונות. ב־Node24 הרגרסיה מורצת עם \`NODE_OPTIONS=--test-reporter=tap\`, לפי מגבלת TAP שכבר תועדה בענפים הקודמים. תוצאת הרגרסיה נקראת מהלוג ואינה מוסקת מבדיקות המודול.\n\nצילומי 90Hz עם נפילה של 10 פריימים, אחרי סיום התרחיש: [כדורסל לפני](verification/hoops-before.png), [כדורסל אחרי](verification/hoops-after.png), [כדורגל לפני](verification/soccer-before.png), [כדורגל אחרי](verification/soccer-after.png). הצילומים נפתחו ונבדקו. בכדורגל אחרי ההחלקה נצפו כתמי צל מרובעים בדשא; מקורם לא בודד. לכן אין כאן טענה לשיפור חזותי מלא. צילום בודד מאמת ציור ומסגור בלבד, לא רציפות תנועה.\n\n`;
report+=`## מה כבר נעשה בענפים קודמים\n\nכל הדוחות נקראו לפני המימוש. הנתיב בכל ענף הוא \`workout/island/design/<שם>/REPORT.md\`. לא נוצרו שוב קליפים, גופים, IK, מדים או נכסי מגרש.\n\n| ענף codex | SHA שנקרא | עבודה קודמת שנשמרת |\n|---|---|---|\n`;
for(const r of [
['hoops-locomotion-v2','0d3c3cfd43bbaf4e609e08dbcac6da5175482d6e','16 קליפים, בלימות/פיבוטים/חיתוכים ותמיכה; תדרי פיזיקה אינם refresh'],
['hoops-look-v1','895b6d0fd082c63bf68acdc0e247ef5364cbaff9','מדים, מספרים, פרקט, קהל וסל; צילומי פוזה קבועה'],
['soccer-animation-v2','2215b2e8fa4fead5e90bb79b67b0bdfdcae09cd3','17 קליפים, תמיכה וגשרים; root קבוע'],
['soccer-clips-v13','fb47463f58eb1e364d1638a20d1b53c33d6ac6de','8 פעולות ו־64 גשרי C1; גשרים אינם אירועי מנוע'],
['soccer-pitch-v1','936d513a517655b81561aebc144b0520af444049','מגרש, שערים וכדור, 2286 משולשים; בדיקת מידות'],
['soccer-fx-v1','e2acd51615c9373622fac362cc668e9ae1abae90','ספרייטים וצלילים מקוריים; אירועים חד־פעמיים'],
['athlete-body-v5','aca7ef59d3938a78a36e3f70d4b92c9db6b566a2','מעטפת סוליות, ידיים ו־IK; לא pacing'],
['foot-contact-v1','8176ebbc4be1604c3d676bd229a5ef7169ecfc9b','מגעי רגל ותזמון קליפים; 900 ticks hoops ב־60Hz, לא תדרי ציור'],
['kits-v1','685e0a09d0f907bba16a24da3377171b2c593ee6','16 צמדי מדים ומספרים; קריאות סטטית'],
])report+=`| ${r.join(' | ')} |\n`;
report+=`\n## מה לא נבדק ומה נותר הערכה\n\n- מסך אמיתי ב־30/60/90/120Hz, טלפון, עומס GPU מלא, נפילות טבעיות בגלל GC/קומפילציה, צריכת חשמל או input-to-photon.\n- תחושת ילד, קלות מעקב, איכות עיצוב כללית או טענה שהמשחק נראה חלק יותר בעין. הירידה המספרית ב־jerk היא מדידה; התועלת התפיסתית היא הערכה לבדיקה.\n- אולמות דחוסים הדורשים WASM, עומס קהל מלא, replay/live cuts, pause/resume, resize, tab hidden, context loss או נתוני התקדמות אישיים.\n- IK/מגע רגל מצויר, איכות קליפים, שיפור גבולות הפיזיקה או זמן התנגשות רציף. אף אחד מהם לא שונה.\n- שוויון בין תדרי תצוגה שונים כאשר הלולאה כבר משמיטה זמן או דוגמת קלט ברגעים אחרים. הזהות נבדקת לפני/אחרי באותו רצף.\n- מקור רעידה ממכשיר מסוים: מציאת חוסר סנכרון cameraFor/cur וה־hard-fit היא ממצא קוד. תרומתו המדויקת בנפרד לכל תת־רכיב לא בודדה בניסוי factorial.\n\nהמגבלה המרכזית למסירה: זהו מודול וניסוי ציור מבודד. Claude נדרש לחבר מאחורי \`?smoothFrames=1\`, לתקן את סדר מסגור/LOD ולבדוק במכשיר לפני הפעלה. אין בחבילה חיבור למוצר, תוספת שמע, פרסומות או איסוף מידע.\n`;
await writeFile(new URL('REPORT.md',root),report);
console.log(`Report built: ${pairs.length} paired cases; callbacks ${primaryPass?'passed':'failed'}, scanout ${scanoutPass?'passed':'failed'}`);
if(!primaryPass||!scanoutPass)process.exitCode=1;
