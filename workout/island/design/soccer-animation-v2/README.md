# תנועות כדורגל 2

17 קליפים מקוריים, על בסיס `main` בקומיט `6806a715a5507a62b6e07193e89c91b2519187be`, בענף `codex/soccer-animation-v2`. קריטריון הסיום: 17 קובצי GLB עצמאיים, מדידת סוליות וגשרים מהערוצים הסופיים, וצילום שמונה זמנים מכל אחת מארבע זוויות לכל קליפ בדפדפן אמיתי. כל תוספות הסשן מוגבלות לתיקייה זו; `ops/CONTROL.md` נשאר ללא שינוי לפי האילוץ המפורש.

השלד, שמות העצמות, היררכיית המנוחה, היחידות והצירים תואמים ל־soccer-clips-v13: 18 עצמות, 30 הרץ, מטרים, Y למעלה, Z קדימה, X לשמאל האנטומי. Root נשאר קבוע. בתחילת כל קליפ ובסופו נשמר מרווח נייח של פריים. הסיבוב מסתיים בפנייה לאחור ואינו חוזר קדימה.

| קבוצה | קליפים |
|---|---|
| שליטה בתנועה | `dribble_slow`, `dribble_medium`, `dribble_fast`, `feint_left`, `feint_right`, `turn_180` |
| עצירה והתמודדות | `stop_sprint`, `decelerate_jog`, `shoulder_challenge` |
| קבלה | `receive_chest`, `receive_thigh`, `receive_foot` |
| בעיטה ומסירה | `half_volley`, `pass_inside`, `pass_deep` |
| פעולות מלאות | `slide_tackle_rise`, `throw_in` |

לכל GLB עור וגאומטריה מוטמעים, וכל קליפ ניתן לטעינה בנפרד. `runtime/motions.json` מספק פוזות קנוניות; `runtime/catalog.json` מספק משכים, נתיבים, SHA-256, אירועי מגע, מסלולי כדור להדגמה וחלונות תמיכה. הבנייה אינה דורשת התקנת חבילות או גישה חיצונית. שלוש מהירויות הדריבל הן 2.5, 4.5 ו־6.5 מ׳ לשנייה, עם מחזורי צעד שונים. כל הקליפ חד־פעמי; אפשר לחזור על טווח הליבה של הדריבל לאחר חיבור מנוע ובדיקת התפר.

משורש המאגר:

```sh
node workout/island/design/soccer-animation-v2/tools/build.mjs
node workout/island/design/soccer-animation-v2/tools/verify.mjs
```

לתצוגה מקומית, להפעיל שרת ואז לפתוח [את התצוגה](http://127.0.0.1:8765/workout/island/design/soccer-animation-v2/preview.html):

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

לצילום, כאשר השרת פועל, להשתמש ב־Playwright, Chromium ו־sharp המותקנים בסביבה:

```sh
node workout/island/design/soccer-animation-v2/tools/capture.mjs
```

הצילום חוסם בקשות מחוץ לשרת המקומי ומשבית WebAssembly. אין בקשת מיקרופון ואין רכיב שמע. ראו [דוח](REPORT.md), [הנחיות חיבור](INTEGRATION.md) ו[רישיונות](LICENSES.md). החבילה מכינה נכסים; חיבור למשחק ומבחן טלפון אינם חלק מהשינויים בקוד הקיים.
