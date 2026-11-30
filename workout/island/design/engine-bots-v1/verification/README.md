# קובצי אימות

- המדגם המלא בדפדפן נמצא בהרצה. קובץ `browser-full.json` יכיל את התוצאות ואת יומן הבקשות והטעינה.
- `browser-quick.json` הוא המדגם של 3 ניסיונות לכל משחק, שלב וגיל עם בדיקת פריים בפועל בכל ניסיון.
- `browser-repeat-probe.json` בודק את מסלול ההכנה המקוצר במשחקי הספורט. בשלב הראשון של כל אחד משלושת המשחקים השווינו את גיל 9 בזרעים 1–3 לשורות המקבילות במדגם המקוצר. תוצאת המנוע, זמן המשחק ופרטי התוצאה היו זהים בכל תשעת הזוגות. בשש הרצות ההכנה הסתיימה עם מוכנות המנוע והנתונים הנדרשים לו.
- `headless-models.json` מכיל את אומדני המודלים הקיימים ואת בדיקת הכוונת המבודדת לחזירים.

סביבת המדידה השתמשה ב־Node.js 24.19.0, Playwright 1.62.1, Chromium 151.0.7922.173 וב־libassimp 5.4.3. הפלט הגולמי כולל זרעים, מזהי שלבים, מצב תוצאה, זמני מנוע וזמני הכנה בדפדפן. חציון זמן הניצחון בדוח מחושב מזמני המנוע.

157 בדיקות קיימות מהריפו עברו, ללא כישלונות או דילוגים.

```sh
node --test --test-concurrency=1 \
  tests/island-kids-level.test.mjs tests/island-boar-core.test.mjs \
  tests/island-hoops-gameplay.test.mjs tests/island-soccer-campaign.test.mjs \
  tests/island-alpine-gameplay.test.mjs tests/island-naval-lock-v23.test.mjs \
  tests/island-alien-flight-model.test.mjs tests/island-fire-campaign30.test.mjs \
  tests/island-tennis-tour-gameplay.test.mjs
```
