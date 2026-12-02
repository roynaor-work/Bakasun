# חיבור לענף של Claude

יעד ה־patch הוא `claude/wire-frame-camera-v25-12` בקומיט
`362de45a3641228a94f86612c1bbd106449e6186`. החבילה נמצאת בענף עיצוב נפרד
שמבוסס על `589b632ee2de36de772a72ce31e38a1010d3abf5`.
מדידות הכיסוי ב־[REPORT.md](REPORT.md) משאירות את כוונון המצלמה במעמד ניסוי.

## מסגור

1. העתק את [camera-director-framing-tune.mjs](camera-director-framing-tune.mjs) אל
   `workout/island/minigames/camera-director-framing-tune.mjs` בענף החיבור.
2. החל את [director.patch](tools/patches/director.patch) אחרי `git apply --check`.
   הקובץ עורך את `workout/island/minigames/camera-director-wire.mjs` בלבד.
   בגרסת המקור נקודות החיבור הן הדגלים בשורות 25–26, בחירת הפותר
   ב־`createDirectorCamera` בשורות 40–43, בניית הקלט ב־`apply`
   בשורות 46–50 ומסירת התנוחה והמדדים בשורות 59–69.
3. הוסף את קובץ הריצה החדש לרשימת ההכנה לשימוש לא מקוון ובנה מחדש את גיבובי הקבצים, ליד
   `camera-director-wire.mjs` ב־`workout/island/offline-manifest.json`.
   נהל את חותמת הגרסה כחלק מפרסום האי.
4. בנתיבי הבדיקה הפעל `?cameraDirector=1&cameraDirectorTune=1`. שחזר את
   חיבור Claude עם `?cameraDirector=1&cameraDirectorTune=0` או בהשמטת
   `cameraDirectorTune`. `?cameraDirector=1&cameraDirectorTune=0&cameraDirectorFit=codex`
   מחזיר את מסגור Codex. `?cameraDirector=0` מחזיר את מצלמת המשחק המקורית.

הנתיב המכוון מקבל את השחקן הנשלט האמיתי. הוא משתמש בגוף הכדור הנראה שמגיע
מ־`hoops-view.mjs`, תוך שימור `owner`, ‏`state` ונתוני המסירה של המנוע.
בכדורגל `soccer-view.mjs` קורא ל־`apply` לפני עדכון הצמדת הכדור לגוף,
ולכן מקור הכדור הוא ה־snapshot באותו פריים. הקוד משתמש ב־`ball.lastTeam`
לזיהוי חילופי חזקה בכדורגל וב־`possession` בכדורסל. החטאת כדורסל
מוערכת ממעבר `shot → loose` במשחק חי. בכדורגל אפשר לזהות בעיטה שהסתיימה
בבעיטת שוער דרך `ball.shot` ו־`restart.type`; חילוץ של כל אירועי ההחטאה
דורש חיווט עתידי של אירועי המנוע.

`camera-director.mjs`, ‏`camera-director-geometry.mjs`
ו־`camera-director-adapters.mjs` ממשיכים לספק את הנתיב הקודם.
`setAspect`, ‏`reset` והחתימה של `apply` נשמרים. שני ה־views ממשיכים
להחליט מתי ריפליי קיים מחזיק במצלמה. בבדיקה הראשית `smoothFrames` כבוי.
הפעלת המסננים יחד דורשת מדידת השהיה וכיסוי מחדש.

## דשא כפול בכדורגל

החל את [turf.patch](tools/patches/turf.patch) בנפרד אחרי `git apply --check`.
הבדיקה פועלת עם `?soccerTurfFix=1` ומחזירה את ההתנהגות הקודמת עם
`?soccerTurfFix=0` או בהשמטת הדגל. הדגל עצמאי וניתן להשוות גם עם
`cameraDirector=0`.

| קובץ | נקודת חיבור | שינוי |
|---|---|---|
| `ultra-soccer-stadium.mjs` | ערך ההחזרה של `createUltraSoccerStadium` | `setPitchVisible` משנה את נראות משטח הבסיס בלבד |
| `soccer-design-scene.mjs` | יצירת mesh של `pitchGeometry` וערך ההחזרה של `createSoccerDesignScene` | אותו API נשמר גם לפני טעינת ה־mesh האסינכרונית |
| `soccer-view.mjs` | ליד `kitReady` ובתוך `kitDone` לפני חימום השיידרים | רק אחרי הצלחה של ערכת המגרש מסתירים את דשא הבסיס והעיצוב. ענף ההסתרה הקיים ל־v8 נשאר בתוקף |

אם הערכה כבויה או נכשלה, משטח הגיבוי נשאר. משטח הערכה נשאר מקבל צל,
והקוד משמר את התאורה, הקווים שלא הוחלפו, המבנה וה־LOD.

## תנאי קבלה לפני הפעלה רחבה

1. להשוות בגודל 844×390 וב־390×844 עם נכסי הריצה המלאים, בייחוד
   החלפת שחקן רחוקה, מסירות ארוכות, החטאות, פסק זמן, חזרה ממחצית וכניסה
   ויציאה מריפליי. למדוד את מעטפת הרשת המצוירת והכדור, כולל הצמדות גוף.
2. למדוד שוב עם `smoothFrames=1` ובטלפון פיזי. לבדוק חסימה בידי היציע
   ובכדורסל גם את המגע, 30/60 הרץ והתנועה המופחתת.
3. בסבב הצל להשוות ערכת דשא פועלת, כבויה ונכשלת, עם v8 ועם האצטדיונים
   החלופיים. לחזור על צילום ה־A/B במעבד הגרפי של המכשיר.
