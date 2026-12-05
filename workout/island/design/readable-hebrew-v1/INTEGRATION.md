# חיבור שכבת הקריאות

החבילה יושבת תחת `workout/island/design/readable-hebrew-v1/`. `tools/preview-hooks.mjs` מדגים את החיבור באמצעות החלפה בזיכרון בשרת הבדיקה המקומי. הוא עוצר אם עוגן מקור חסר או מופיע פעמיים.

| קובץ ויעד | פעולת חיבור |
|---|---|
| `workout/island/app.mjs`, ליד הייבוא של `createTranslator` | לייבא את `installReadable` ואת `withHebrewCopy` מתוך `./design/readable-hebrew-v1/runtime.mjs`. |
| `app.mjs`, ליד `let t = createTranslator(strings)` | להגדיר `const readableFlags = { lang: document.documentElement.lang, search: location.search }`; לקרוא ל־`installReadable({ document, search: readableFlags.search })`; להעביר `withHebrewCopy(strings, readableFlags)` ליצירת המתרגם. כך החלפת הנוסח פועלת גם בהודעות ובהצגה מחדש. |
| `app.mjs`, בנייה מחדש של `t` אחרי טעינת משימות והתקדמות עיר | להעביר גם שם את אובייקט המחרוזות המאוחד דרך `withHebrewCopy`. |
| `workout/island/ui/activity.mjs`, ב־`menu`, `gameHome` ו־`intro` | להשתמש ב־`copyForHebrew(key, fallback, readableFlags)` למפתחות `chooseGame`, `help`, `library` ובכפתור `game-understood` להשתמש ב־`start` רק בענף הזמין. פעולות שבוחרות שלב שומרות על `play`. לשמור את סיבת הנעילה כשאין כניסה למשחק. |
| `workout/island/ui/ui-kit.mjs`, ב־`kitStageLabel` | כש־`locked` ודגל הקריאות פעיל להציב `node.dataset.islandReadableStatus = hebrewCopy.locked`. מצב הנעילה הקיים מספק את שם הנגישות. התווית הגלויה משתמשת באותו מצב לוגי. |
| מנועי משחק ייחודיים, תוויות שנצרבות בקנבס ותמונות עם טקסט | להשתמש במילון במקור שמצייר את המחרוזת. למדוד תיבות פגיעה וניגודיות בקנבס בנפרד. |

בדיקות חיבור מומלצות במעבר לגרסת מוצר

1. לוודא שהממשק הרגיל זהה עם כתובת ללא דגלים.
2. לפתוח `?readable=1`, `?hebrewCopy=1`, ואז `?readable=1&hebrewCopy=1` באותו חלון 844×390 ולבדוק את ההשפעה העצמאית.
3. לפתוח ספרייה, הוראות פתיחה, מפה עם נעולים ותוצאה. להגיע לפעולות שמתחת לקפל ולבדוק לחיצה ותווית.
4. אם מחברים גם לנתיב התקנה מקומית, לרשום את קובצי ההרצה במנגנון האריזה של הגרסה הרלוונטית ולבדוק טעינה מחדש ללא רשת במסגרת החיבור.
