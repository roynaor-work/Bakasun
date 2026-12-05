# מסגור כדורגל לטלפון

אב־טיפוס לתצוגת הכדורגל באי עבור מסך רוחבי בגודל 844×390, על בסיס `0a5f30dfc3375d7570a61f2c550cd281435b8bc2`, גרסה `island-v2-20261107-37`.

הניסוי משווה פתיחה, התקפה, בעיטה, שער והגנה באותה תצוגת תלת־ממד. ההמלצה היא המצלמה הקרובה עם הילה לכדור, קו שער מודגש, סמן שוער וחצים בצבעי הקבוצות. הדגל `?soccerFraming=2` מפעיל אותה בהרצה המבודדת. Claude אחראי לחיבור לקוד המוצר.

| קובץ | תוכן |
|---|---|
| [REPORT.md](REPORT.md) | ביקורת המסגור, צילומים, מדידות לפני ואחרי ואימות הדגל הכבוי |
| [framing-v2.mjs](framing-v2.mjs) | המצלמה, מסגרת השער והסמנים |
| [INTEGRATION.md](INTEGRATION.md) | נקודות חיבור מדויקות והחזרה לתצוגה הקודמת |
| [verification](verification/) | הצילומים, מדידות גולמיות ומקורות |

## שחזור מקומי

נדרשים עותק מקומי של קומיט הבסיס, Node לבדיקות היחידה, ו־Python עם Playwright ו־Chrome או Chromium מותקנים. בודק הדפדפן מיירט את כל הבקשות, קורא מהכונן וחוסם כתובות חיצוניות וקובצי WASM.

כדי לשחזר גם את ההצעה הקודמת, ייצא את המודול בדיוק כפי שהוא בקומיט הקודם. הפקודות הבאות רצות משורש המאגר. אפשר להשמיט את ההשוואה הקודמת בעזרת `--arms before,off,stock-v2,near,wide`.

```sh
git show b96c1d64c1747dd0e13a70ce660416134e2e22f8:workout/island/design/soccer-framing-v2/camera-director-soccer-framing-v2.mjs
```

שמור את הפלט בקובץ זמני ב־UTF-8, והעבר את הנתיב ל־`--previous`. העבר ל־`--out` תיקיית תוצאות חדשה אם ברצונך לשמור את הצילומים המקוריים.

```sh
node --test workout/island/design/soccer-framing-v2/tools/framing.test.mjs
```

```sh
python workout/island/design/soccer-framing-v2/tools/capture.py --chrome CHROMIUM_PATH --previous PREVIOUS_MODULE_PATH --out OUTPUT_DIR
```

```sh
python workout/island/design/soccer-framing-v2/tools/capture.py --chrome CHROMIUM_PATH --timing --out OUTPUT_DIR
```
