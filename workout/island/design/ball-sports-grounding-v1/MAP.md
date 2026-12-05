# מפת משחקים ודמויות

מקור הרישום הוא `workout/island/data/extensions.json` והפונקציות `registerMinigame` ב־`workout/island/extensions/`. שמות הקבצים בטבלה יחסיים ל־`workout/island/minigames/`.

| משחק או מצב | דמויות | קובצי התנועה והתצוגה | `gaitV2` בבסיס | היקף |
|---|---|---|---|---|
| כדורסל, `streetSlam` | חמישיות ובהן רכזים, כנפיים וסנטרים. שופט צד וקהל מונפש | `hoops-tall.mjs`, `gait-v2.mjs`, `hoops-view.mjs`, `hoops-referee.mjs`, `hoops-crowd3d.mjs` | כן, במסלול השלד הגבוה. השופט והקהל משתמשים בתנועה ייעודית | 10 שחקנים בתצוגת המדידה, ללא אולם, שופט, קהל ושידור חוזר |
| כדורגל, `soccer` | שחקני שדה ושני שוערים. שופט וקהל. מצבי משחק מלא ותרגילים | `soccer-design-character.mjs`, `gait-v2.mjs`, `soccer-view.mjs`, `soccer-referee.mjs`, `soccer-v24-crowd.mjs`, `soccer-drill.mjs` | כן, במסלולי דמות עם `createSoccerDesignMotion` | 22 שלדים במשחק מלא, עם סביבת גיבוי. תרגילים, שופט וקהל מחוץ למדידה |
| טניס, `tennis` | הילד והיריב עם מחבט. שופטים וקהל ביציע | `tennis-view.mjs`, `tennis-motion.mjs`, `tennis-motion-v3.mjs`, `tennis-pose.mjs`, `tennis-grip.mjs`, `tennis-v7-venue.mjs`, `tennis-crowd.mjs` | לא | שני השחקנים בשלב 1. שני מאגרי התנועה נטענו. אולם v7 והמסלול הדו־ממדי מחוץ למדידה |
| תפוס את הפושע, `catchCriminal` | במקטע הרגלי הפושע הולך או רץ. לשוטרת יש שלד לתנוחת הכוונה במצלמה החלופית. בתצוגה הראשית רואים ידיים. המרדף עצמו מציג כלי רכב | `catch-actors.mjs`, `catch-bow-view.mjs`, `catch-view6.mjs`, `catch-view.mjs`, `catch-session6.mjs` | לא | הפושע במקטע הרגלי של v6, שלב 1. מרדף המכוניות, השוטרת בתצוגה החלופית, שלבים מרובי דמויות ו־v5 מחוץ למדידה |
| אלפיין, `alpineRush` | גולש יחיד במסלול המכשולים. גולש ויריבים במרוץ ובליגה | `alpine-runner-view.mjs`, `alpine-runner-engine.mjs`, `alpine-view.mjs`, `rider-fallback.mjs` | לא | גלישה והחלפת נתיב במסלול המכשולים. מרוץ וליגה, המגלש והשלג כמערכת מגע מחוץ למדידה |
| כיבוי והצלה, `fireRescue` | כבאי, ילדה נישאת או הולכת ביציאה, חתול וכלב. מצב חוץ כולל משאית ודמויות מאוירות | `fire-v24-scene.mjs`, `fire-crew.mjs`, `fire-levels-rescue-scene.mjs`, `fire-v24-interior.mjs`, `fire-bonus-draw.mjs` | לא | רצף נשיאה של הכבאי ותרחיש פינוי של הילדה במעבדת החדר |
| מרוצים, `islandRacing` | כלי רכב. הנהג אינו דמות הולכת על המסלול | `racing-view.mjs`, `racing-pit-view.mjs` | לא | ללא דמות רצה על משטח |
| דו־קרב ימי, `navalDuel` | ספינות וכלי טיס. פרקי אספקה ובסיס משתמשים בכלי רכב ובמטרות | `naval-view.mjs`, `naval-supply-view.mjs`, `naval-air-view.mjs`, `naval-base-view.mjs` | לא | ללא דמות רצה על משטח |
| הגנה מחייזרים, `alienDefense` | ספינה, כלי טיס ויריבים באוויר | `alien-view.mjs`, `alien-flight-model.mjs` | לא | ללא דמות אדם רצה |
| הגנת חזירים, `boarDefense` | חזירים, תפאורה וממשק כיוון | `boar-session.mjs`, `boar-island/game.js` | לא | אין דמות אדם עם תנועת רגליים למדידה |
| כדוריד וכדורעף | אין רישום משחק או דמויות בגרסה 37 | אין כניסת משחק פעילה ברישום | לא רלוונטי | — |

היקף הסריקה הוא משחקי האי. בוני העיר, נכסי הקהל, הדגמות התרגילים ומשחקי `workout/js/games` מחוץ לחבילת האי מופיעים כאן כגבול הכיסוי.
