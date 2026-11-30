# אימות מקומי

- [banks.json](banks.json) כולל כיסוי, אורך, חלוקת תשובות וגיבוב לשני קובצי השאלות. המכסה וגודל התיקייה מתעדכנים בכל הרצה של הבודק.
- [browser.json](browser.json) כולל תוצאות בשלושה רוחבי תצוגה, עם 60 כרטיסים בכל רוחב.

מהשורש של המאגר. בדיקת הדפדפן משתמשת ב־Playwright לפייתון וב־Chromium שמותקנים בסביבה, ללא התקנה או טעינה מהרשת. אם Chromium מותקן בנתיב שונה, ניתן להגדיר `CHROMIUM_BIN`.

```sh
node workout/island/design/learning-science-geo-v1/tools/validate.mjs
node --test workout/island/design/learning-science-geo-v1/tools/validate.test.mjs
node workout/island/design/learning-science-geo-v1/tools/generate.mjs --check
python3 workout/island/design/learning-science-geo-v1/tools/browser-check.py
```
