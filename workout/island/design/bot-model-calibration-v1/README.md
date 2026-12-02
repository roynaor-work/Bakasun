# כיול מודלי הבוטים של האי

סימולציית Node לכדורסל, טניס וכיבוי אש מול סשנים של גרסת `island-v2-20261107-34`. הסימולציה מפעילה את מנועי המשחק עם פרופילים סינתטיים של בני 7, 9 ו־12. היא משתמשת בקובצי התצורה המקומיים ומחזירה את אותו מבנה JSONL של כלי המדידה המקורי. החבילה מיועדת לעבודה על כלי המדידה. חיבור עתידי מתואר ב־[INTEGRATION.md](INTEGRATION.md).

## הרצת Node

מריצים משורש הריפו. לפרופיל הילדים שהושווה בדפדפן משתמשים ב־`kids=1`.

```sh
p=workout/island/design/bot-model-calibration-v1
node "$p/tools/kids-level-sim.mjs" game=tennis stages=1,15,30 profiles=k7,k9,k12 kids=1 n=10
node "$p/tools/kids-level-sim.mjs" game=tennis stages=30 profiles=k9 kids=1 n=10 'search=?botModel=legacy'
node --test "$p/verification/calibration.test.mjs"
```

מזהי המשחקים הם `hoops`, `tennis` ו־`fire`. אפשר לשלוט בזרע הראשון באמצעות `seed0=21`. `kids=0` מפעיל את תצורת האיזון לפני התאמת הילדים של האי. פלט `seconds` ב־CLI הוא ממוצע לכל הניסיונות. פלט ההשוואה מחשב חציון לזמני ניצחון בלבד.

## שחזור מטריצת הדפדפן

שחזור נתוני הייחוס דורש Chromium ו־Playwright מותקנים מראש. לטעינת מודלים דחוסים נדרשים Python 3 ו־`libassimp.so.5` מקומיים. `PLAYWRIGHT_MODULE` יכול להצביע לנתיב ההתקנה המקומי ו־`CHROMIUM_PATH` יכול לבחור קובץ הרצה. כל כתובת בדפדפן מסופקת מקובץ מקומי ביירוט של Playwright. דפדפן הבדיקה חוסם חיבורים חיצוניים, מונע רישום של Service Worker ומריץ את הסשנים עם WebAssembly כבוי.

```sh
p=workout/island/design/bot-model-calibration-v1
tmp=$(mktemp -d)
node "$p/tools/browser-matrix.mjs" --split fit --render-sports --jobs 4 --out "$tmp/fit.json"
node "$p/tools/browser-matrix.mjs" --split holdout --jobs 3 --out "$tmp/holdout.json"
node "$p/tools/model-matrix.mjs" --out "$tmp/model.json"
node "$p/tools/compare.mjs" --browser "$tmp/fit.json" --browser "$tmp/holdout.json" --model "$tmp/model.json"
```

`--games` מקבל רשימה מופרדת בפסיקים לצורך הרצה חלקית. להשוואה עם ספי הקבלה נדרשת מטריצה מלאה. במקרה ששמרת מטריצה עם תקלות טעינה, חזור על אותה פקודה עם `--retry-from` המצביע לקובץ התוצאות ו־`--out` חדש. אחרי תקלה בציור ספורט אפשר להשמיט את `--render-sports`. הרצה חוזרת משמרת את הניסיונות התקינים ומודדת רק את התאים והזרעים החסרים. קובצי האימות מכילים רק מזהי פרופילים סינתטיים, זרעים ותוצאות בדיקה. אין בחבילה ממשק משחק, פרסומות או נכסי מדיה חדשים.

[הדוח וטבלאות המדידה](REPORT.md)
