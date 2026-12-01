# מפת אחסון מקומי

המפה מתייחסת לקומיט `c59996e92114cbe2f5d1d7dae6c311126e6bef71`. נתיבים יחסיים ל־`workout/island/`. המספר אחרי הנתיב הוא שורת מקור בגרסה שנבדקה. `מדוד` מציין בתים ב־UTF‑8 של ערך שנוצר בהרצה סינתטית. `הערכה` מציינת סדר גודל או אורך שנגזר מהפורמט. המכסה של הדפדפן יכולה להיספר ביחידות אחרות.

## התקדמות ושחזורים קיימים

| מפתח | קובץ ושורה | מה נשמר | סכמה | גודל טיפוסי לדוגמה |
|---|---|---|---|---|
| `island.v1` | `engine/persistence.mjs:20`, `:202`, `:217`, `:243` | עיר, מבנים, מטבעות וחומרים, משימות, דמות, תרגול, ציוד, שיאים, ניצחונות ושלבים. כולל `learning.v2`, `cityMissions`, `hoops` וליגת המרוצים בתוך ה־JSON | `version:19`, מיגרציות 1–18. תתי־פורמטים נפרדים, למשל `hoops.v:1` וליגת מרוצים `version:1` | מדוד 28,756–29,305 B |
| `island.cityProgress.v1` | `assets/city-progression-v1/storage.mjs:1`, `:25`, `:31`, `app.mjs:56`, `:64` | עותק נפרד של העיר בדגל העיר המדורגת, כולל פרויקטים, פתיחות ושעון בנייה. קריאה ראשונה יכולה ליפול לעיר הרגילה | עולם 19, `cityProgress.version:1` | מדוד 28,862 B בתחילת העותק |
| `island.openStages.v1` | `kids-tonight.mjs:19`, `:22`, `:36`, `engine/engine.mjs:538`, `:593` | כוכבים משלבים ששוחקו לפני הפתיחה הרגילה, לפי משחק ומספר שלב | `version:1`, `stars[game][stage]` | מדוד 207 B ל־24 שלבים ב־3 משחקים |
| `island.alpine.league.v1` | `minigames/alpine-league-store.mjs:6`, `:8`, `:19`, `minigames/alpine-league-core.mjs:77` | ליגת סקי, שלב, תוצאות, ציוד, גביעים וטבלאות | `version:1` | מדוד 225 B בתחילת ליגה. הערכה כמה KB עם היסטוריה |
| `island.alpine.v1` ו־`island.alpine.v1.rules-v241-<hex16>` | `data/config.json:13516`, `minigames/alpine-records.mjs:13`, `:24`, `:37`, `:65` | זמן ודירוג מובילים למסלול ועד 20 מזהי ריצות. סיומת לפי פיזיקה ומסלול | `version:1`, שיאים ללא תג הם גרסה 0 | מדוד 173 B לשלושה שיאים ושלושה מזהי ריצות במפתח אחד |
| `island.alpine.ghosts.v1` ו־`island.alpine.ghosts.v1.rules-v241-<hex16>` | `minigames/alpine-league-ghost.mjs:5`, `:51`, `:60`, `minigames/alpine-records.mjs:65` | מסלול הריצה המהירה בכל שלב כדגימות מספריות | `version:1` ו־`v:1` לכל ריצה | מדוד 2,077 B ל־60 שניות. הערכה כמה עשרות KB למפתח מרובה שלבים |
| `island.alpine.runner.best.v1` | `minigames/alpine-runner-session.mjs:8`, `:23`, `:253` | תוצאה מיטבית אחת, ניקוד, מרחק, זמן, מטבעות, ערכת נוף וקושי | 1 בשם המפתח בלבד | הערכה 90–150 B |
| `island.racing.best.<trackId>` | `minigames/racing-session.mjs:49`, `:126` | זמן הקפה מיטבי בשניות לכל מזהה מסלול | מספר כמחרוזת, ללא תג סכמה | הערכה 3–20 B למסלול |
| `boar-island-v1` | `minigames/boar-island/game.js:88`, `:95`, `:99`, `minigames/boar-island/core.mjs:2`, `:59`, `minigames/boar-island/levels.mjs:244` | התקדמות אי החזירים, גל, מטבעות, רכישות וציוד, כולל `campaignLevelsV1` | מעטפת 2, מיגרציה מ־1, קמפיין 1 בשם השדה | מדוד 268 B בתחילת משחק. הערכה עד כמה KB בקמפיין |
| `bakasun-progress-board-v1` | `assets/progress-board-v1/src/store.mjs:3`, `:44`, `:55`, `assets/progress-board-v1/src/progress.mjs:28` | לוח משותף לפעילויות, כוכבים, ימים, הישגים, העדפות ועד 400 מזהי אירועים | 1 בשם המפתח בלבד | מדוד 1,900 B אחרי 30 אירועים סינתטיים. הערכה כמה KB ויותר לפי היסטוריה ומספר מדדים |
| `island.v1.corrupt.<timestamp>`, `island.cityProgress.v1.corrupt.<timestamp>` | `engine/persistence.mjs:211`, `:229`, `assets/city-progression-v1/storage.mjs:15` | העתק גולמי מהטעינה שנדחתה, כולל גרסה עתידית. מספר המפתחות גדל לפי ניסיונות | זהה לערך המקור, כולל JSON פגום | הערכה גודל המקור לכל עותק. בדיקת JSON קטוע יצרה עותק בגודל כמעט זהה לשמירה |
| `island.alpine.league.v1.corrupt`, `island.alpine.v1.corrupt`, `island.alpine.v1.rules-v241-<hex16>.corrupt` | `minigames/alpine-league-store.mjs:16`, `minigames/alpine-records.mjs:33`, `:77` | ערך סקי גולמי שנדחה. בליגה נשמר הראשון בלבד. בשיאים כתיבה חוזרת אפשרית | זהה למקור | הערכה גודל המקור לכל עותק |

## הגדרות, נתונים זמניים ואבחון

| מפתח | קובץ ושורה | מה נשמר | סכמה | גודל טיפוסי משוער |
|---|---|---|---|---|
| `island.sound`, `island.cityProgress.sound` | `minigames/sound.mjs:3`, `:7`, `:27`, `assets/city-progression-v1/storage.mjs:3`, `:18` | הצליל מופעל או כבוי. העותק המדורג ממפה את המפתח כשמשתמשים במתאם | `on` או `off` | 2–3 B |
| `island.placementHints` | `data/config.json:36`, `ui/interface.mjs:106`, `:544` | מזהי רמזי הצבה שכבר הוצגו | מערך JSON בלי תג | 15–300 B |
| `island.aliens.hand`, `island.fire.hand`, `island.naval.hand`, `island.soccer.handed`, `island.tennis.hand` | `data/config.json:3169`, `:5035`, `:7737`, `:8838`, `:11410`, `ui/activity.mjs:341`, `:343` | העדפת יד לפי משחק. הגדרות כדורגל וטניס קיימות גם במסלולים שבהם מתג היד הוסר | `left` או `right` | 4–5 B למפתח |
| `island.naval.vibration` | `minigames/naval-upgrades.mjs:23`, `:25` | העדפת רטט | `on` או `off` | 2–3 B |
| `island.alpine.theme`, `island.alpine.runner.theme.v1` | `minigames/alpine-session.mjs:177`, `:181`, `minigames/alpine-runner-session.mjs:9`, `:50`, `:163` | ערכת נוף נבחרת בכל מצב סקי | טקסט, ב־runner גרסה 1 בשם בלבד | 3–7 B למפתח |
| `island.soccer.kit` | `minigames/soccer-design-screens.mjs:1`, `:20`, `:42` | מזהה תלבושת במסכי העיצוב | טקסט בלי תג | עד כמה עשרות B |
| `island.catch.help2`, `island.catch.help6`, `island.catch.kid-practice` | `minigames/catch-session.mjs:93`, `minigames/catch-session6.mjs:188`, `:196`, `:213` | אישור מסך עזרה או תרגול | דגל כמחרוזת | 1 B למפתח |
| `island.catch.lockHint`, `island.catch.lockHint7` | `minigames/catch-fire-hud.mjs:119`, `minigames/catch-arsenal-hud.mjs:183` | מונה הצגות רמז נעול | מספר כמחרוזת | 1 B למפתח תקין |
| `island.racing.auto`, `island.racing.driftTip` | `minigames/racing-controls.mjs:8`, `:50`, `minigames/racing-session.mjs:66`, `:134` | מצערת אוטומטית ורמז החלקה שכבר הוצג | דגלים כמחרוזות | 1 B למפתח |
| `boar-island-aim`, `boar-island-quality` | `minigames/boar-island/game.js:69`, `:72`, `minigames/boar-island/kit.js:11`, `:16`, `:18` | רגישות כוונון ואיכות תצוגה | מזהה טקסטואלי | 3–6 B למפתח |
| `boar-island-bench` | `minigames/boar-island/game.js:1198`, `:1200`, `:1212`, `:1231` | דגימות מדידת ביצועים מקומית במצב בדיקה | מערך JSON בלי תג | 0.5–20 KB לפי ריצות |
| `bakasun-progress-board-v1:probe` | `assets/progress-board-v1/src/store.mjs:26` | בדיקת הרשאת כתיבה. נכתב ואז נמחק | `1` | 1 B זמני |
| `island.quality.auto` | `ui/device-tier.mjs:7`, `:21`, `:43`, `:83` | סיווג איכות לפי מדידת ביצועים, חותמת זמן | אובייקט בלי תג | 40–150 B |
| `island.offline.status` | `ui/offline.mjs:18`, `:125`, `:213` | מצב הורדת חבילות, ספירת קבצים וכשלים אחרונים | כולל תג שחרור של האפליקציה | 0.3–5 KB |
| `island.offline.prepared`, `island.offline.coldSwitch` | `ui/update-now.mjs:16`, `:17`, `:55`, `:73`, `:76` | גרסה שהוכנה לעדכון וניסיון החלפה אחרון | `{version,at}`, גרסת הפצה | 50–100 B למפתח |
| `island.offline.rescue` | `boot-rescue.js:12`, `:15`, `:27` | מניעת לולאת שחזור בהפעלה, גרסה, זמן וסיבה | גרסת הפצה | 70–170 B |
| `island.<game>.lastLoadReport` | `ui/load-report.mjs:7`, `:19`, `:26`, `ui/activity.mjs:473`, `minigames/soccer-session.mjs:105` | דוח טעינה או אתחול ידני מקומי. חלק מהדוחות כוללים מזהה דפדפן, מסך וזמני טעינה | טקסט בלי תג. `<game>` לפי מזהי החבילות והמסכים הקיימים | 0.3–3 KB לדוח, אתחולים מוסיפים שורות |
| `island.soccer.telemetry` | `minigames/soccer-telemetry.mjs:5`, `:30`, `:36`, `minigames/soccer-session.mjs:325` | עד 20 תקצירי משחק וביצועים מקומיים בקוד הבסיס | מערך JSON בלי תג | 0.4–12 KB |

הטבלה מכסה שימושי ריצה תחת האי, כולל חבילות מחוברות ב־`assets/`. סקיצות בתיקיית `design/` וכלים תחת `tests/`, `tools/` ו־`verification/` מחוץ למדידה. לדוגמה, `island.hoops.hand` מופיע בכותב של כלי בדיקה בלבד. מטמון חבילות של Service Worker שייך ל־Cache API.

`island.saveIntegrity.v1` הוא מפתח חדש של המודול. הוא מחזיק עד שלושה עותקים, יחד עם תיאור כתיבה זמני, בסכמת יומן 1. אפשר להשוות מדידות מלאות ב־[verification/sizes.json](verification/sizes.json).
