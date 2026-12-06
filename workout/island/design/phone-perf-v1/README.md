# ביצועי האי בטלפון

חבילת בדיקה מבודדת לקראת התאמת איכות הציור לטלפון חלש. גרסת הבסיס היא `island-v2-20261107-37` בקומיט `0a5f30dfc3375d7570a61f2c550cd281435b8bc2`.

החבילה מיועדת לסקירה לפני חיבור. הדגל הוא `?autoQuality=1`, וברירת המחדל כבויה. ההתאמה משתמשת בזמני פריימים בזיכרון ומחליפה בהדרגה את רזולוציית ציור ה־WebGL. הממשק נשאר בגודל CSS קבוע ומצב האיכות אינו מוצג לילד.

- [דוח נכסים ומדידות](REPORT.md)
- [נקודות חיבור וחזרה לאיכות הקיימת](INTEGRATION.md)
- [מלאי נכסים](verification/inventory.tsv)
- [מרקמים בתוך מודלים](verification/embedded-textures.tsv)

## שחזור מקומי

יש להריץ משורש הריפו, עם Node 24 ומעלה ו־Chromium או Chrome קיים. הכלי משתמש בדפדפן במצב headless, בפרופיל זמני ובשרת לולאה מקומי בלבד. אפשר להגדיר את נתיב הדפדפן ב־`ISLAND_CHROME`.

```sh
node --test workout/island/design/phone-perf-v1/tools/auto-quality.test.mjs
node workout/island/design/phone-perf-v1/tools/browser.mjs routes
node workout/island/design/phone-perf-v1/tools/browser.mjs cache
node workout/island/design/phone-perf-v1/tools/browser.mjs controlled
node workout/island/design/phone-perf-v1/tools/inventory.mjs
```

לבדיקת הציור תוך כדי משחק אפשר להריץ את מצב `performance` ולהוסיף אחריו את שם הסצנה. לשחזור מדידה יש להריץ פעם אחת בכל זמן כדי למנוע תחרות על אותו מעבד. רשומות הבדיקה נכתבות ב־`verification/`.

הצילומים הם תיעוד מקומי של מסכי הריפו בקומיט הבסיס. החבילה מוסיפה מודול וכלי מדידה מקוריים. קובצי המודל, התמונות, הגופנים והקול הקיימים נשארים במיקומם בריפו.
