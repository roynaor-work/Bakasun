// SPDX-License-Identifier: CC0-1.0
// Summarize existing test evidence and lock its inputs. Does not run a test suite.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {unpack} from './glb.mjs';
import {fk} from '../runtime/rig.mjs';
const base=new URL('../',import.meta.url),dir=fileURLToPath(base),repo=path.resolve(dir,'../../../..'),prefix='workout/island/design/tennis-motion-v4/',baseCommit='6806a715a5507a62b6e07193e89c91b2519187be';
const read=async file=>JSON.parse(await fs.readFile(new URL(file,base),'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const data=await read('runtime/motions.json'),metrics=await read('verification/metrics.json'),browser=await read('verification/browser.json'),regression=await fs.readFile(new URL('verification/regression.txt',base),'utf8');
assert.equal(metrics.status,'pass');assert.equal(browser.status,'pass');assert.match(regression,/pass 76/);assert.match(regression,/fail 0/);
assert.equal(data.baseCommit,baseCommit);assert.equal(data.nativeRate,30);assert.equal(data.skeleton.length,18);assert.equal(data.clips.length,23);
const v13=JSON.parse(await fs.readFile(path.join(repo,'workout/island/design/soccer-clips-v13/runtime/motions.json')));assert.deepEqual(data.skeleton,v13.skeleton);
for(const [file,expected] of Object.entries(browser.sourceHashes))assert.equal(sha(await fs.readFile(new URL(file,base))),expected,'browser evidence must match final '+file);
const library=unpack(await fs.readFile(new URL('runtime/tennis-motion-v4.glb',base))),reference=unpack(await fs.readFile(new URL('runtime/player.glb',base)));
assert.equal(library.document.animations.length,23);assert.equal(library.document.extensionsUsed,undefined);assert.equal(library.document.extensionsRequired,undefined);
for(const [i,b] of data.skeleton.entries()){
 assert.equal(library.document.nodes[i].name,b.name);assert.deepEqual(library.document.nodes[i].translation,b.rest);
 const source=reference.document.nodes.find(n=>n.name===b.name);assert.ok(source);assert.deepEqual(source.translation??[0,0,0],b.rest);
}
for(const c of data.clips){assert.equal(c.frameCount,c.duration*30+1);assert.equal(c.frames.length,c.frameCount);
 assert.ok(c.supports.length>=2);for(const e of c.events){assert.ok(e.frame>=0&&e.frame<c.frameCount);assert.equal(e.time,e.frame/30);}}
let maxPositionErrorM=0,maxRotationErrorDegrees=0;
for(const comparison of browser.comparisons){const expected=fk(comparison.json),actual=comparison.measured.world;
 for(const b of data.skeleton){const a=actual[b.name],e=expected[b.name];maxPositionErrorM=Math.max(maxPositionErrorM,Math.hypot(...a.p.map((v,i)=>v-e.position[i])));
  const dot=a.q.reduce((s,v,i)=>s+v*e.rotation[i],0)/Math.hypot(...a.q)/Math.hypot(...e.rotation);maxRotationErrorDegrees=Math.max(maxRotationErrorDegrees,2*Math.acos(Math.min(1,Math.abs(dot)))*180/Math.PI);}}
assert.ok(maxPositionErrorM<1e-5);assert.ok(maxRotationErrorDegrees<.01);assert.equal(browser.mirror.axisSign,-1);
const git=(...args)=>execFileSync('git',args,{cwd:repo,encoding:'utf8'}).trim();
assert.equal(git('branch','--show-current'),'codex/tennis-motion-v4');assert.equal(git('rev-parse','c376735b^'),baseCommit);assert.equal(git('merge-base',baseCommit,'HEAD'),baseCommit);
const changed=git('diff','--name-status',baseCommit).split('\n').filter(Boolean);
assert.ok(changed.every(line=>line.startsWith('A\t'+prefix)),'only additions under v4 relative to base');
const untracked=git('ls-files','--others','--exclude-standard').split('\n').filter(Boolean);assert.ok(untracked.every(file=>file.startsWith(prefix)));
const max=key=>Math.max(...metrics.rows.map(r=>r[key])),num=(x,n=5)=>x.toFixed(n),table=metrics.rows.map(r=>`| ${r.id} | ${r.frames} | ${r.duration.toFixed(3)} | ${num(r.plantedSlipCm)} | ${num(r.bridgeMaxStepDegrees120Hz,4)} | ${num(r.wristMaxDegrees,2)} |`).join('\n');
const tossTable=data.clips.filter(c=>c.toss).map(c=>{const t=c.toss,apex=t.position[1]+t.velocity[1]**2/(2*t.gravity);return `| ${c.id} | ${t.releaseTime.toFixed(3)} | ${t.contactTime.toFixed(3)} | ${num(apex,3)} | ${num(t.velocity[0],3)}, ${num(t.velocity[1],3)}, ${num(t.velocity[2],3)} |`;}).join('\n');
const report=`# דוח תנועה v4

הערכה נבנתה מ־main בקומיט \`${baseCommit}\` — island-v25-5, בענף \`codex/tennis-motion-v4\`. קומיט היצירה \`c376735b\` נדחף לפני הרצת הבדיקות. קומיט האימות מוסיף את התוצאות ואת התיקונים. כל השינויים הם תוספות ביחס לבסיס, בתיקייה המותרת בלבד. שום קובץ מנוע לא שונה.

23 קליפים מקוריים ב־30 הרץ ובפורמט soccer-clips-v13, על אותו שלד 18 העצמות. JSON ו־GLB שומרים את אותם ערכי float32. הצירים הם Y למעלה, Z קדימה, X לשמאל אנטומי. ההגשות שלמות וכוללות שחרור, הטלה, מגע ומעקב. פורהנד ובקהנד ביד ימין וביד שמאל נכתבו בנפרד. בקהנד ימין בשתי ידיים ובקהנד שמאל ביד אחת; זו בחירה כוריאוגרפית מפורשת.

| בדיקה | תוצאה |
|---|---|
| דגימות מן ה־GLB הסופי | ${metrics.samples}, ב־120 הרץ |
| החלקת סוליה נטועה, מרבית | ${num(max('plantedSlipCm'),6)} ס״מ, סף 2 ס״מ |
| חדירת נקודות סוליה, מרבית | ${num(max('floorPenetrationCm'),6)} ס״מ |
| גשרים | ${metrics.bridges}, כניסה/יציאה לקבלה, שלבי תנועה ממשיים וקטיעת גשר |
| קפיצת סיבוב בקצה גשר | ${num(metrics.maximumSeamDegrees,8)} מעלות, סף 3 |
| צעד סיבוב מרבי בתוך גשר ב־120 הרץ | ${num(metrics.maximumBridgeStepDegrees120Hz,6)} מעלות, סף 3 |
| ברך / מרפק, כיפוף מרבי | ${num(max('kneeMaxDegrees'),2)} / ${num(max('elbowMaxDegrees'),2)} מעלות |
| שני פרקי כף היד, כיפוף מרבי | ${num(max('wristMaxDegrees'),2)} מעלות, סף 70 |
| סטייה מציר ציר הברך/המרפק | ${num(max('hingeOffAxis'),8)}; כיוון הכיפוף תקין |
| שגיאת אורך גפה | ${max('limbLengthErrorM').toExponential(3)} מטר |
| שגיאת מרחק כדור ממתרים ברגע מגע | ${num(max('contactErrorMm'),7)} מ״מ |
| שגיאת מסלול הטלה בליסטי | ${num(max('ballisticErrorMm'),7)} מ״מ |
| שגיאת חיבור כדור לכף היד לפני השחרור | ${num(max('palmErrorMm'),7)} מ״מ |
| דפדפן | Chromium ${browser.browser}, WebGL עם ANGLE ו־SwiftShader |
| צילום | 23 גיליונות, 8 זמנים × 4 זוויות, ${browser.totalRenderedViews} תצוגות |
| שגיאות דפדפן / חריגות מסגור / בקשות חיצוניות | 0 / 0 / 0 |
| השוואת הדמות המוצגת לפוזות JSON | מיקום עד ${maxPositionErrorM.toExponential(3)} מטר; סיבוב עד ${num(maxRotationErrorDegrees,6)} מעלות |
| רגרסיות טניס קיימות | 76 עברו, 0 נכשלו, 0 דולגו |

## לפי קליפ

| קליפ | פריימים | שניות | החלקה נטועה, ס״מ | צעד גשר ב־120 הרץ, מעלות | כיפוף כף יד מרבי, מעלות |
|---|---:|---:|---:|---:|---:|
${table}

תמיכות נמדדות לפי חמש נקודות בכל סוליה: מרכז, שתי פינות עקב ושתי פינות קדמה. הדגימה כוללת את כל חלונות התמיכה ואת הסיבוב והתרגום בפועל של ערוצי ה־GLB הסופי. חלונות ההחלקה בחימר מסומנים \`intentional-clay-skid\` ונפרדים מתמיכה נטועה; אין לטעון שהחלקת החימר עצמה מוגבלת ל־2 ס״מ. מדידת הגשר כוללת את כל 18 העצמות, עם גשר C1 של 0.30 שנ׳. סף 3 המעלות נבדק בקצות הגשר וגם בין דגימות פנימיות ב־120 הרץ; אין להסיק ממנו סף 3 מעלות לפריים ניגון ב־30 הרץ. אין קפיצה של 90 מעלות או יותר בין פריימים עוקבים בתוך הקליפים.

## הטלות ההגשה

| קליפ | שחרור, שנ׳ | מגע, שנ׳ | שיא בליסטי, מ׳ | מהירות שחרור X,Y,Z, מ׳/ש׳ |
|---|---:|---:|---:|---|
${tossTable}

כוח הכבידה הוא 9.81 מ׳/ש׳², ורדיוס הכדור הוא 0.0335 מ׳. הטבלה והבדיקה מתייחסות למסלול ההדגמה המקורי. במנוע ההגשה הנוכחי השחקן יכול לחבוט בזמן אחר, ולכן עדיין נדרש contact IK ותיאום השעונים לפי [INTEGRATION](INTEGRATION.md).

## דפדפן וכיסוי מצבי המגע

הצילומים הופקו ב־Playwright עם \`--use-gl=angle --use-angle=swiftshader\`. ארבע הזוויות: חזית, שמאל, גב וימין. כל גיליון נלקח ישירות מקנבס WebGL של הדמות המלאה, עם המחבט והמרקמים המקומיים; PNG של הדפדפן קודד ל־WebP באיכות 92 ללא הרכבת תמונות. זמני הדגימה כוללים את רגע המגע, ובהגשות גם את השחרור. מזהי הפריימים מופיעים על כל אריח ונרשמים ב־browser.json. נשמר גם צילום במידה 390×844, ללא גלילה רוחבית.

סמאש, וולי גבוה וחצי וולי נבחרו בבדיקות מכוונות משני צדי המגרש, גם בבורר v3 המקורי וגם במתאם v4 המוצע. אלה שישה מצבי בדיקה על state של createTennis, ולא ראלי טבעי או חיבור של v4 למשחק. הקליפים עצמם צולמו בתצוגת v4. אין אירוע מנוע ייעודי לשלוש החבטות האלה.

ה־X המקומי של ירך שמאל ב־kid-full הוא ${num(browser.mirror.leftHip[0],3)}, לעומת +0.100 בשלד הקנוני. [MIRROR](MIRROR.md) מצביע על מסלול v1 שחסר בו תיקון הסימן ועל מסלול v3 שכבר מבצע אותו. לא נעשה שינוי בקוד.

## תיקונים שהבדיקות חשפו

חלונות הנטיעה של תחילת החלקה הוחזקו עד פריים תחילת ה־skid. יעדי הידיים הוזזו יחד עם תנועת האגן. רצפת מרחק IK לזרוע הותאמה ל־v2 כדי למנוע קיפול יתר של המרפק. הגבלת שני פרקי כף היד משתמשת כעת בסיבוב מזערי רציף, ובקהנד שמאל נכתב ביד אחת כדי להסיר היפוך של בסיס האחיזה. נוספה בדיקת היפוך בין פריימים. התצוגה מתירה blob מקומי לצורך מרקמי GLB מוטמעים. הספים לא הוגדלו. סיכום הריצה הראשונה נשמר ב־[iterations.json](verification/iterations.json).

## מה לא נבדק

לא חובר דבר למשחק. לא הוכחה הופעה טבעית של סמאש, וולי גבוה או חצי וולי במשחק מלא. לא נבדקו כל התנגשויות המשולשים של רשת הגוף או הנפח הפנימי של האצבעות; האנטומיה נבדקה באמצעות כיוון הצירים, טווחי מפרקים, אורכי גפיים וגיליונות דפדפן. לא נבדקה נטיעת סוליה במהלך גשר שרירותי בלי IK של הצרכן, ולא במהירויות פיזיקה שונות מן המסלול האפוי. לא הורץ Khronos glTF Validator ולא הורצה כל חבילת npm test; הורצו שבע חבילות רגרסיה רלוונטיות לטניס. לא נבדקו מכשיר נייד פיזי, WebKit או Firefox. אין קלט שמע בסביבה ולא נבדק שמע.

נפילה, קימה, לחיצת ידיים, שינוי כיוון ושני שיעורי ההגשה הישנים נשארים ללא אירוע חיבור, כפי שמתועד ב־INTEGRATION. אין הרשאה או תלות ברשת לצורך בנייה, ניגון או בדיקות; הגישה החיצונית היחידה במשימה הייתה פעולות Git שאושרו במפורש.

## שחזור ועדויות

משורש הריפו: \`node workout/island/design/tennis-motion-v4/tools/build.mjs\`, אחריו \`tools/measure.mjs\` ו־\`tools/capture.mjs\` מאותה תיקייה, ואז \`tools/finish.mjs\`. פקודת הרגרסיה המלאה נרשמת ב־validation.json. אין התקנת תלות. [מדידות](verification/metrics.json), [דפדפן](verification/browser.json), [רגרסיות](verification/regression.txt), [מלאי וחתימות](verification/manifest.json), [חוזה ומגבלות](verification/validation.json).
`;
await fs.writeFile(new URL('REPORT.md',base),report);
const copies=[['runtime/player.glb','tennis-motion-v2/source/reference/grip-player.glb'],['runtime/player.mjs','soccer-clips-v13/runtime/player.mjs'],['tools/glb.mjs','soccer-clips-v13/source/glb.mjs'],...['three.module.js','GLTFLoader.js','BufferGeometryUtils.js','LICENSE.three'].map(f=>['vendor/'+f,'tennis-motion-v2/vendor/'+f])];
const sources=[];for(const [target,source] of copies){const a=await fs.readFile(new URL(target,base)),b=await fs.readFile(path.join(repo,'workout/island/design',source));assert.equal(sha(a),sha(b));sources.push({target,source:'workout/island/design/'+source,commit:baseCommit,sha256:sha(a),byteIdentical:true});}
const validation={status:'pass',baseCommit,firstPushCommit:git('rev-parse','c376735b'),branch:git('branch','--show-current'),canonicalSkeleton:'byte-equivalent JSON skeleton to soccer-clips-v13',format:'soccer-clips-v13',clipCount:23,nativeRate:30,
 noDecoderExtensions:true,sources,browserSourceHashes:browser.sourceHashes,renderedPoseAgreement:{maxPositionErrorM,maxRotationErrorDegrees},scope:'Only added files under '+prefix,
 regressionCommand:'node --test --test-reporter=spec tests/island-tennis-motion.test.mjs tests/island-tennis-v25.test.mjs tests/island-tennis-deep.test.mjs tests/island-tennis-accessible-gameplay.test.mjs tests/island-tennis-tour-gameplay.test.mjs tests/island-tennis-controls.test.mjs tests/island-tennis-playout.test.mjs',regression:{pass:76,fail:0,skipped:0},network:'Git only explicitly authorized; browser non-loopback requests blocked',audioInput:'unavailable',limits:{files:60,bytes:10000000}};
await fs.writeFile(new URL('verification/validation.json',base),JSON.stringify(validation,null,2)+'\n');
async function files(directory){const result=[];for(const entry of await fs.readdir(directory,{withFileTypes:true})){const file=path.join(directory,entry.name);if(entry.isDirectory())result.push(...await files(file));else result.push(file);}return result;}
const inventory=[];for(const file of (await files(dir)).sort()){const relative=path.relative(dir,file);if(relative==='verification/manifest.json')continue;
 const bytes=await fs.readFile(file);if(/\.(md|html|css|mjs|json|txt)$/.test(relative)){const s=bytes.toString('utf8');assert.ok(!/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/u.test(s),'no Arabic script in '+relative);if(relative.endsWith('.md'))assert.ok(!s.includes('!'),'no exclamation marks in prose');}
 inventory.push({path:relative,bytes:bytes.length,sha256:sha(bytes),license:relative.startsWith('vendor/')?'MIT':'CC0-1.0'});}
const manifest={baseCommit,files:inventory,fileCountIncludingManifest:inventory.length+1,bytesWithoutManifest:inventory.reduce((s,f)=>s+f.bytes,0)};
const manifestBytes=Buffer.from(JSON.stringify(manifest,null,2)+'\n');assert.ok(manifest.fileCountIncludingManifest<=60);assert.ok(manifest.bytesWithoutManifest+manifestBytes.length<=10000000);
await fs.writeFile(new URL('verification/manifest.json',base),manifestBytes);
console.log(JSON.stringify({status:'pass',files:manifest.fileCountIncludingManifest,bytes:manifest.bytesWithoutManifest+manifestBytes.length,maxPositionErrorM,maxRotationErrorDegrees}));
