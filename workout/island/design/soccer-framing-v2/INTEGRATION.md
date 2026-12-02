# חיבור המסגור לענף של Claude

הטלאי מיועד ל־`claude/wire-frame-camera-v25-12`, בקומיט
`362de45a3641228a94f86612c1bbd106449e6186`, אחרי טלאי המסגור של
`camera-framing-tune-v1` מהקומיט
`8675940321e145ed8112a53e373fc0f0dfea35fc`. ענף העיצוב
מבוסס על `main` בקומיט `589b632ee2de36de772a72ce31e38a1010d3abf5`.
קובצי החיבור קיימים בענף של Claude, ולכן בדיקת הטלאי מתבצעת מולו.

## סדר החיבור

1. פתח את ענף החיבור. אם חיבור v1 טרם קיים בו, העתק מן החבילה הקודמת
   את `camera-director-framing-tune.mjs` אל `workout/island/minigames/`
   והחל את `tools/patches/director.patch` של v1 אחרי `git apply --check`.
   זהו המסלול שהדגל מחזיר. [חיבור v1](https://github.com/roynaor-work/Bakasun/blob/8675940321e145ed8112a53e373fc0f0dfea35fc/workout/island/design/camera-framing-tune-v1/INTEGRATION.md)
2. העתק את [מודול v2](camera-director-soccer-framing-v2.mjs) אל
   `workout/island/minigames/camera-director-soccer-framing-v2.mjs`.
   משורש המאגר הרץ `git apply --check` על [הטלאי](tools/director.patch),
   והחל אותו בענף החיבור. הטלאי משנה קובץ אחד, `camera-director-wire.mjs`.
3. לאחר החיבור הרץ `node workout/island/tools/offline-shell.mjs` בענף החיבור.
   הסורק עוקב אחר הייבוא הסטטי ומעדכן את רשימת המעטפת וגיבובי הקבצים
   ב־`offline-manifest.json`. עדכון הגרסה נשאר בפרסום המרכזי של האי.
4. טען מחדש כל מצב עם ערכי הכתובת שלהלן. `view.director.fit` צריך להיות
   `soccer-v2` בבדיקה הפעילה ו־`tune-v1` אחרי החזרה.

| מצב | שורת שאילתה |
|---|---|
| הפעלה בכדורגל | `?cameraDirector=1&cameraDirectorTune=1&soccerFraming=2` |
| חזרה מדויקת למסגור v1 | `?cameraDirector=1&cameraDirectorTune=1&soccerFraming=1` |
| מסגור החיבור `near` | `?cameraDirector=1&cameraDirectorTune=0&soccerFraming=1` |
| מצלמת הכדורגל המקורית | `?cameraDirector=0` |

הערך `2` גובר על בחירת הכוונון רק בכדורגל ורק כאשר `cameraDirector=1`.
ערך אחר או השמטת `soccerFraming` משאירים את הבחירה בידי הדגלים הקודמים.

## נקודות החיבור

מספרי השורות מתייחסים ל־`camera-director-wire.mjs` בקומיט של Claude,
לפני שני הטלאים.

| שורות | ממשק | תפקיד |
|---|---|---|
| 21–26 | ייבואים ודגלים | ייבוא המודול והוספת `soccerFramingV2Enabled` |
| 39–44 | `createDirectorCamera` | בחירת `createSoccerFraming` לכדורגל כאשר הדגל פעיל, מופע לכל תצוגה |
| 46–51 | `apply(camera,s,dt,ball)` | שימוש ב־`soccerFrame` והעברת סוג החידוש, הקבוצה, שעון העצירה ומועמדים למסירה ולהחלפת שליטה |
| 59–69 | החלת התנוחה ומדדים | אותו ממשק ל־Three, ל־`setAspect` ול־`reset` עם שם המצב `soccer-v2` |

`soccer-view.mjs` כבר מעביר את תצורת המגרש ליצרן, את יחס המסך
ל־`setAspect`, ואת תמונת המצב והזמן ל־`apply`. ערך הכדור שמתקבל בנקודת
החיבור הנוכחית הוא מיקום תמונת המצב לפני הצמדות הגרפיקה. אם יימסר
מיקום תצוגה, המתאם שומר את מהירות הכדור ואת הבעלות מתמונת המצב.
שחקן המצלמה הוא `s.players[s.controlled]`, כולל בעת חידוש של היריב.
שכבות הריפליי של ענף החיבור עדיין מחזיקות במצלמה בזמנים שהן מנהלות.

בכלי הבדיקה שני הטלאים עברו `git apply --check` על עותק זמני של קובץ
היעד. ב־Chromium שתי הכתובות הראשונות החזירו את ערכי `fit` הצפויים.
בדיקת התנוחות השוותה את החזרה ל־v1 ול־`near` מול המתאם הקודם. מסלול
כדורסל מסר תנוחות זהות עם דגל הכדורגל בשני ערכיו לאורך 50 ההקלטות.

## לפני הפעלה מעבר לדגל

יש לבדוק על טלפון את מעבר השליטה, קרן חיה, הצמדת הכדור בזמן חידוש
ויציאה מריפליי. השוו בגרסת הריצה בפועל גם עם `smoothFrames=1` ובמסך
לאורך. בדוח מפורטים שיעור החיתוך בתרחיש הקרן המאולצת והבדלים בין
מדידת המעטפות לבין ציור התצוגה.
