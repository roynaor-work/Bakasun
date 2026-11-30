# תקציבי ביצועים לאי

[הדוח](REPORT.md) מרכז את המדידות, התקציבים והצעות החיסכון עבור גרסת האי שבקומיט `6806a715a5507a62b6e07193e89c91b2519187be`. [נתוני האימות](verification/README.md) כוללים את הדגימות הגולמיות.

## הרצה מקומית

משורש העותק המכיל את התיקייה. דרושות התקנות קיימות של Node.js, Chromium ו־Playwright. ניתוח החיסכון בתמונות משתמש ב־Python וב־Pillow מקומיים.

    node workout/island/design/perf-budget-v1/tools/measure.mjs
    node workout/island/design/perf-budget-v1/tools/assets.mjs
    python3 workout/island/design/perf-budget-v1/tools/opportunities.py
    node workout/island/design/perf-budget-v1/tools/check.mjs

אם Playwright מותקן מחוץ לנתיבי החיפוש של הכלי, הגדירו `PLAYWRIGHT_MODULE` למיקום ההתקנה. `CHROMIUM_PATH` בוחר בינארי Chromium. ברירת המחדל היא חלון של שש שניות לכל סצנה וסבב אחד, עם אפשרות למדידה ארוכה יותר ולחזרות.

    node workout/island/design/perf-budget-v1/tools/measure.mjs --scenes tennis,tennisNoCrowd,hoops,hoopsDefault --seconds 6 --repeats 2 --out /tmp/island-perf.json

`--scenes` מקבל גם את `city,soccer,alpine,racing,naval,fire,alien,boar`. השתמשו ב־`--out` להשוואות. ללא נתיב חלופי, קובצי המדידה מתעדכנים תחת `verification/`.

הדפדפן משתמש ב־Chromium headless, בחלון 844×390 עם DPR 1 ובדגלים `--use-gl=angle --use-angle=swiftshader`. כל בקשת דפדפן מסופקת מהדיסק באמצעות Playwright או נחסמת. הריצה משתמשת בפרופיל משחק חלש, ללא Service Worker או מטמון קודם, עם השתקת פלט האודיו ועם חסימת WASM. דוח הנכסים משתמש ברשימות המניפסט של הקומיט.

`hoops` מפעיל מתאם בדיקה לזירה הפרוצדורלית הקיימת ולדגמי שחקנים זמינים ללא WASM. `hoopsDefault` מודד את נתיב ההפעלה של המשחק הרגיל עם המדיניות המחמירה. `tennisNoCrowd` מוסיף את דגל הכיבוי של הקהל התלת־ממדי. הבדלי המסלולים מתועדים בהרחבה בדוח.
