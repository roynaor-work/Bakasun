# מדד איכות למשחקי הכדור באי

בסיס המחקר הוא `faeba910db6b4f082c8a0673741965d43c8f1470` בגרסת `island-v2-20261107-36`. החבילה כוללת השוואה לשישה כותרים פומביים, צילומי בסיס ואב־טיפוס אחד לרמז מיקום הכדור.

| תוצר | קובץ |
|---|---|
| רפרנסים, מדדי איכות, פער ותוכנית | [REPORT.md](REPORT.md) |
| ניסוי מקומי עם צילום מהמשחק | [prototype.html](prototype.html) |
| נקודות חיבור וקריטריונים עבור Claude | [INTEGRATION.md](INTEGRATION.md) |
| צילומים, קלטי מדידה ותוצאות | [verification](verification/) |
| שחזור הצילום והמדידה | [tools](tools/) |

## צפייה באב־טיפוס

1. משורש הריפו מגישים את הקבצים בחיבור מקומי בלבד.

   ```text
   python -m http.server 8765 --bind 127.0.0.1
   ```

2. פותחים את [עמוד ההשוואה המקומי](http://127.0.0.1:8765/workout/island/design/quality-benchmark-v1/prototype.html). בוחרים כדורגל או כדורסל ומסמנים ״הצגת הרמז״.
3. באותו צילום אמורות להופיע ארבע קשתות סביב הכדור. אפשר לפתוח את העמוד עם `?ballLocator=1`. ביטול הסימון או טעינה ללא הדגל מציגים את הצילום המקורי.

## שחזור ואימות

כלי הצילום משתמש ב־Python ו־Playwright עם Chromium מקומי. כלי אימות הפיקסלים משתמש ב־Pillow. אלה תלויות של כלי הבדיקה בלבד. קובצי האב־טיפוס נטענים מאותו מקור מקומי ואין בהם CDN, WASM, API, זיהוי משתמש או כתיבה לאחסון.

כדי לצלם שוב, כדאי להשתמש ביעד זמני עם `--out` במצב `baseline`. צילום חוזר מתקדם בזמן אמת וייתכנו בו מיקומים שונים לכדור. נקודות האב־טיפוס מקודדות עבור צילומי המסירה. הרצת `prototype` משתמשת בהם.

```text
python workout/island/design/quality-benchmark-v1/tools/capture.py baseline --chrome /path/to/chromium --out /path/to/new-captures
python workout/island/design/quality-benchmark-v1/tools/capture.py prototype --chrome /path/to/chromium
python workout/island/design/quality-benchmark-v1/tools/verify.py
```

הקשתות הן יצירה מקורית בקוד, והצילומים הם מתוך נכסי האי שכבר נמצאים בריפו. כתובות הרפרנסים משמשות למחקר ב־Markdown. עמוד ההדגמה כולל רק את צילומי האי.
