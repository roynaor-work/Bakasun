# מסירה ל־Claude

נקודת החיבור היא `tests/workout-camera-v1.test.mjs:206`, בקריאה ל־`spawnSync(process.execPath, …)` בבדיקה `the pack replay: its own 140 checks pass against the wired modules`. ה־[diff](node24-test-fix.diff) מוסיף `--test-reporter=tap` בין `--test` לשני הנתיבים. בדיקות קוד היציאה וספירות המעבר והכשל ממשיכות לפעול על הפלט המקורי של תהליך הבן.

בדיקת ה־diff משורש ענף החבילה, שבו קובץ הבדיקה תואם לקומיט הבסיס

```bash
git apply --check workout/island/design/node24-test-fix-v1/node24-test-fix.diff
```

בחירת מסלול בכתובת QA מקומית לקראת החיבור

| פרמטר URL | מסלול האימות |
| --- | --- |
| `?node24TestFix=0` | עותק בסיס עם פקודת תהליך הבן המקורית |
| `?node24TestFix=1` או כתובת בלי הפרמטר | עותק בסיס עם ה־diff |
| הפעלת הכלי ללא כתובת | הרצה של שני המסלולים |

```bash
bash workout/island/design/node24-test-fix-v1/tools/verify.sh \
  /tmp/bakasun-node24-legacy "$(command -v node)" \
  'http://localhost/?node24TestFix=0'
```

הכלי קורא את הכתובת כמחרוזת מקומית באמצעות `URL.searchParams`. נקודת החיבור לדגל היא קריאת הכתובת במעטפת QA והעברתה כארגומנט השלישי לכלי. `npm test` רץ בתהליך Node ונקודת החיבור נמצאת בבדיקות, כך שהדגל שייך להרצת QA. הענף מוסר את ה־diff וכלי האימות בלבד.
