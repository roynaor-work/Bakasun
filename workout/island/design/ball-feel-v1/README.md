# תחושת כדור ורשת · v1

חבילת תצוגה מבודדת לכדורסל ולכדורגל. בסיס: `54a94b1c17751b88581f8c91a0cc8697e1498e49`, גרסה `island-v2-20261107-34`. ענף: `codex/ball-feel-v1`.

החבילה כוללת סיבוב לפי מהירות, מעיכה עד 8%, צל לפי גובה, שובל קצר ושני כתמי אבק קלים. רשת סל עם 40 צמתים ורשת שער עם בליטה מקומית והחלקה מטה. המודולים משתמשים ב־three.js המקומי של הריפו, ללא קובצי נכס חיצוניים, WASM, CDN, שמע, פרסומות או אחסון נתוני משתמש.

קריטריון סיום: ESM מקומי לתצוגת כדור, רשת סל עד 40 צמתים ורשת שער קלה; ארבעה רצפים מצולמים בשמונה זמנים לכל רצף, מדידות לפני ואחרי, ותיעוד חיבור בלי שינוי קוד המשחק.

כל הקבצים החדשים נשמרים בתיקייה זו. הוראת המשתמש על קבצים חדשים בלבד גוברת על עדכון `ops/CONTROL.md`, ולכן רישום הסשן נשמר כאן. אין חיבור למשחק, שינוי פיזיקה או שינוי גרסה.

| תוצר | קובץ |
|---|---|
| קוד ריצה | [ball-feel.mjs](ball-feel.mjs), [nets.mjs](nets.mjs), [atlas.mjs](atlas.mjs) |
| מדידות והיקף האימות | [REPORT.md](REPORT.md) |
| חיבור עתידי ודגל `?ballFeel=1` | [INTEGRATION.md](INTEGRATION.md) |
| מקור ורישוי | [LICENSES.md](LICENSES.md) |
| מה כבר נעשה בתשעת הענפים הקודמים | [prior-work.md](verification/prior-work.md) |
| 8 פריימים לכל רצף | [קליעה](verification/swish-8-frames.png), [טבעת](verification/rim-8-frames.png), [שער](verification/goal-8-frames.png), [בעיטה לצד](verification/wide-8-frames.png) |
| 8–14 פיקסלים, לפני ואחרי | [כדורסל](verification/readability-swish.png), [כדורגל](verification/readability-goal.png) |

## צפייה מקומית

1. משורש הריפו, להפעיל שרת קבצים מקומי:

   ```sh
   python3 -m http.server 8765 --bind 127.0.0.1
   ```

2. לפתוח [את במת הביקורת](http://127.0.0.1:8765/workout/island/design/ball-feel-v1/preview.html?ballFeel=1).
3. לבחור רצף, לעבור בין לפני ואחרי ולגרור את הזמן. הקנבס נשאר ללא מלל. המצלמות אורתוגרפיות ומכוילות לקוטר כדור; זו במת תצוגה מבוקרת, לא המשחק או שידור חוזר שלו.

## שחזור אימות

הפקודות אינן מתקינות תלויות או מורידות נכסים. Playwright, Chromium ו־Pillow חייבים להיות זמינים מקומית. אפשר להעביר `PLAYWRIGHT_MODULE` ו־`CHROMIUM_PATH` אם נתיבי הסביבה שונים.

```sh
node --test --test-reporter=tap workout/island/design/ball-feel-v1/tools/check.mjs
```

```sh
node workout/island/design/ball-feel-v1/tools/browser.mjs
```

```sh
node workout/island/design/ball-feel-v1/tools/browser.mjs --smoke
```

```sh
node workout/island/design/ball-feel-v1/tools/browser.mjs --benchmark --benchmark-only
node workout/island/design/ball-feel-v1/tools/summarize.mjs
```

כלי הדפדפן מגיש את קובצי הריפו דרך route מקומי, כשההקשר במצב offline ו־WebAssembly מושבת. הוא אינו דורש שרת HTTP. הצילומים המקוריים הזמניים נמצאים ב־`/tmp/ball-feel-captures`; גיליונות PNG ללא איבוד שומרים את כל פריימי 844×390 בקנה מידה מקורי. `browser.json` שומר זמנים וחתימות של כל פריים.

אומדן הטלפון והגבלותיו נמצאים בדוח. אין אישור ביצועים למכשיר פיזי או למשחק מחובר. החיבור, בדיקת הריפליי והבדיקה בטלפון נשארים לשלב Claude תחת הדגל.
