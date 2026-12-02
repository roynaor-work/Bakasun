# פרופיל ביצועים למכשירים חלשים

חבילת מדידה וניסוי מבודדת עבור תשעת משחקי האי, על בסיס `589b632ee2de36de772a72ce31e38a1010d3abf5` וגרסה `island-v2-20261107-35`. תרחיש הבדיקה משתמש ב־Chromium headless, ב־SwiftShader ובהאטת CPU של CDP. זו הדמיה.

- `tools/auto-quality.mjs` מכיל את מועמד הבקר. בקרת האיכות מופרדת ממכניקת המשחק.
- `REPORT.md` כולל את המדידות ואת מגבלותיהן.
- `INTEGRATION.md` מתאר את החיבור העתידי עבור Claude ואת נתיב החזרה.

לחבילה אין נכסים גרפיים או קוליים חדשים, תלות ב־CDN, איסוף נתוני משתמשים או חיבור לקוד הריצה.

## שחזור מקומי

מריצים משורש הריפו עם Node 22 ומעלה, Chromium ו־Playwright שכבר מותקנים. הכלי משתמש בשרת התיקייה המקומי של הריפו. השירות מאזין רק ב־loopback והדפדפן חוסם פניות החוצה. ההרצה סדרתית כדי לצמצם תחרות על רינדור התוכנה.

```sh
CHROMIUM_PATH=/usr/bin/chromium \
  ISLAND_PLAYWRIGHT=/opt/codex/cua_node/lib/node_modules/playwright/index.mjs \
  node workout/island/design/low-end-device-v1/tools/benchmark.mjs /tmp/island-low-end-results
```

אפשר להחליף את נתיבי הבינארי והמודול בנתיבים המקומיים. ללולאת בדיקה קצרה ניתן לקבוע `GAMES=tennis`, ‏`RATES=4`, ‏`MODES=before,after` ו־`SECONDS_PER_CASE=12`. מצב `MODES=low` הוא אבחון עם פרופיל נמוך ו־MSAA כבוי בעת פתיחת ההקשר. `REPETITIONS` מוסיף חזרות לקובצי המקור. הדוח מציג את חזרה 1. נתיב ברירת המחדל לפלט הוא `/tmp/island-low-end-results`.

```sh
node --test workout/island/design/low-end-device-v1/verification/*.test.mjs
mkdir -p /tmp/island-low-end-report/verification
node workout/island/design/low-end-device-v1/tools/report.mjs \
  /tmp/island-low-end-results /tmp/island-low-end-report
```

כל תיקיית ריצה כוללת קובץ סביבה וקובץ נפרד לכל שילוב של משחק, האטה וגרסה. ניתן למסור ל־`report.mjs` תיקיות השלמה אחרי יעד הפלט. קובץ תוצאות תקף מאוחר מקבל קדימות לאותה מדידה. מחולל הדוח מחשב שוב את המדדים מעקבות הפריימים ומשווה לערכים ששמר הדפדפן.

`before` מפעיל את מדיניות האיכות הקיימת בתנאי המעבדה. `after` מוסיף את הבקר מעליה. החיבור הזמני לעטיפת הרינדור מתבצע בתוך תגובות השרת המקומי. בכדורסל נמדד האולם הפרוצדורלי הקיים אחרי שנכסי האולם הרגיל נעצרו בלי WASM. פירוט המסלולים והמדידות נמצא בדוח.
