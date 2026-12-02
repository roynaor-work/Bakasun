# עמידות האי במצב לא מקוון

תיקיית בדיקה עצמאית לגרסת האי `island-v2-20261107-35`, על בסיס `589b632ee2de36de772a72ce31e38a1010d3abf5`. סביבת הבדיקה מוגשת מ־loopback בלבד, בפרופילי דפדפן זמניים עם נתוני ניסוי. יש להשתמש בהתקנה מקומית קיימת של Chromium, Python ו־Playwright.

| קובץ | תוכן |
| --- | --- |
| [REPORT.md](REPORT.md) | תוצאות, הבחנה בין מדידה להערכה ומגבלות |
| [INTEGRATION.md](INTEGRATION.md) | מיקומי שינוי מוצעים ודגל חזרה לגרסה הקיימת |
| [tools/](tools/) | הרצת דפדפן ושרת קבצים מקומי |
| [verification/](verification/) | תצפיות מובנות וצילומי מסך מההרצה |

הפעלה משורש הריפו

```sh
python workout/island/design/offline-resilience-v1/tools/run.py
```

ברירת המחדל כותבת תיקייה זמנית ומדפיסה את מיקומה. `--out` בוחר תיקיית תוצאות חדשה, `--chromium` בוחר נתיב בינארי ו־`--only` בוחר תרחישים לפי מזהה מהדוח. התוצרים מקוריים לתרגיל. צילומי המסך מתעדים את האפליקציה הקיימת ואת נתוני הניסוי. לא נוסף נכס ריצה.

הפעלת ה־patch בסביבת בדיקה נפרדת, באמצעות עותקים זמניים שמוגשים באותו שרת מקומי

```sh
python workout/island/design/offline-resilience-v1/tools/run.py --candidate --only airtime pack quota quota-recover tabs local-corrupt clock
```

אפשר להוסיף `--flag-off` למצב החזרה. בדיקת `update` משתמשת בגרסה המדומה של הבסיס ולכן רצה במצב ברירת המחדל.
