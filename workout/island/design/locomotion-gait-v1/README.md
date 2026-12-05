# מסירה חלקית · ריצה בכדורסל ובכדורגל

חבילת ניסוי לענף `codex/locomotion-gait-v1`, על בסיס `faeba910db6b4f082c8a0673741965d43c8f1470` (`island-v2-20261107-36`).

השכבה מניעה את הרגליים לפי הדרך שעבר השחקן ומציגה תגובה זקופה למעידה קצרה בכדורסל. החיבור למשחק מיועד לקלוד דרך `?gaitV2=1`.

- [דוח המדידות והתצפיות](REPORT.md)
- [החיבור מאחורי הדגל](INTEGRATION.md)
- [Patch לקלוד](runtime.patch) · [שכבת הרגליים](tools/gait-v2.mjs)
- [סיכום ההרצות](verification/summary.json) · [מחזורים](verification/cycles.csv) · [דגימות פריים](verification/samples.csv) · [אירועי תנוחה נמוכה](verification/incidents.csv)

## שחזור מקומי

הכלים משתמשים בעותק המקומי של קובצי הבסיס. נדרשים Node.js, Chromium ו־Playwright מותקנים. אפשר להעביר נתיב מקומי לדפדפן ב־`GAIT_CHROME` ונתיב לכניסת Playwright ב־`GAIT_PLAYWRIGHT`. בוחרים תיקיית פלט זמנית משותפת. כלי האיסוף דורש Python עם Pillow.

```powershell
node --test workout/island/design/locomotion-gait-v1/tools/gait-v2.test.mjs
node workout/island/design/locomotion-gait-v1/tools/browser.mjs --games=soccer --variants=before,after,patched-off --seeds=50 --seconds=12 --captures=1 --fixtures=1 --out="gait-raw"
node workout/island/design/locomotion-gait-v1/tools/browser.mjs --games=hoops --variants=before,after --seeds=50 --seconds=18 --captures=1 --fixtures=1 --out="gait-raw"
node workout/island/design/locomotion-gait-v1/tools/browser.mjs --games=hoops --variants=before-feet,after-both,patched-off --seeds=50 --seconds=18 --out="gait-raw"
node workout/island/design/locomotion-gait-v1/tools/browser.mjs --games=hoops --variants=before,after --seeds=0 "--incident=20080,stars-3,246,dribbler;12161,waves-1,409" --receiver=12161 --out="gait-raw"
python workout/island/design/locomotion-gait-v1/tools/collect.py gait-raw workout/island/design/locomotion-gait-v1/verification
```

דפדפן הבדיקה מקבל תשובות מהדיסק דרך Playwright, בלי שרת ובלי בקשות חיצוניות. בכדורסל נבדקים מנוע המשחק, הדגמים והקליפים הקיימים בסצנת בדיקה, משום שטעינת אולם המשחק דורשת Draco ב־WASM. בכדורגל נטענה תצוגת המשחק עם סביבת גיבוי.

## מקורות לנכסים

| פריט | מקור |
|---|---|
| קוד ותצוגת המדידה בכדורסל | קוד מקורי לחבילה. המשטח, קווי המדידה וכדור התצוגה נוצרים מקומית מגאומטריה בסיסית |
| דמויות, מדים וקליפים | נכסים מתוך קומיט הבסיס. הצילומים מתעדים את המודלים בסצנה. החבילה אינה מוסיפה עותקים שלהם |
| תמונות האימות | צילומי המסך מהרצות החבילה בדפדפן |
