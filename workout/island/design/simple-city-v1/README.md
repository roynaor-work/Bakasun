# העיר שלי · עיר פשוטה

עשרת המקומות באי מוצגים מוכנים למשחק. נוגעים במגרש או במבנה, ואז בכפתור **שחק**. במסך המשחק יש גם כפתור חזרה. קושי ושלב נקבעים אוטומטית.

| תצוגה | פתיחה | צילומי מסך |
| --- | --- | --- |
| A · מפה, מומלצת | `index.html?simpleCity=1` | [844×390](verification/map_landscape.png) · [390×844](verification/map_portrait.png) |
| B · רצועת קלפים | `cards.html?simpleCity=1` | [844×390](verification/cards_landscape.png) · [390×844](verification/cards_portrait.png) |

1. מתוך שורש עותק הריפו הפעילו `python -m http.server 8765 --bind 127.0.0.1`.
2. פתחו [מפת העיר](http://127.0.0.1:8765/workout/island/design/simple-city-v1/index.html?simpleCity=1) או [רצועת הקלפים](http://127.0.0.1:8765/workout/island/design/simple-city-v1/cards.html?simpleCity=1).
3. בחרו משחק והקישו **שחק**. בדף העצמאי יופיע מסך הדגמת הפעלה. נגיעה קצרה ב״עזרת מבוגר״ משאירה את העיר פתוחה. לחיצה ממושכת פותחת תרגיל חשבון, ותשובה נכונה מציגה את רשימת האזורים למבוגר.

האב־טיפוס משתמש בתמונות קנבס מקוריות, בגופן המכשיר ובקובצי JavaScript ו־CSS מקומיים. דפי ההדגמה פועלים בלי שירות חיצוני, CDN או WASM. פתיחה דרך שרת מקומי מאפשרת לדפדפן לטעון את מודולי ה־JavaScript.

- [REPORT.md](REPORT.md) מכיל את מיפוי הבסיס, השוואת החלופות ותוצאות הבדיקות.
- [INTEGRATION.md](INTEGRATION.md) מכיל את נקודות החיבור ל־Claude ואת מדיניות השמירה.
- [tools/browser.mjs](tools/browser.mjs) מריץ Chromium ומספק את כל הקבצים ממערכת הקבצים דרך יירוט בקשות, ללא שרת רשת. הוא משתמש בעותק בסיס של הריפו וב־Playwright שמותקן בסביבת הבדיקה.
- [verification](verification/) מכילה את הצילומים והנתונים הגולמיים.

להרצה חוזרת, הפעילו `node workout/island/design/simple-city-v1/tools/browser.mjs`. אפשר למסור נתיב ל־Playwright ב־`CITY_PLAYWRIGHT`, נתיב ל־Chrome או Chromium ב־`CITY_CHROMIUM` ושורש עותק בסיס חלופי ב־`CITY_BASELINE`. ארגומנט `preview` מריץ רק את בדיקת האב־טיפוס, `baseline` מריץ את בדיקות היישום וממשק ההפעלה, ו־`supplement` בודק שמירה קיימת ואת מסכי המשחק הפנימיים. בדיקות המודל רצות עם `node --test workout/island/design/simple-city-v1/tools/model.test.mjs`.

האיורים ב־[art.mjs](art.mjs), המפה, הכפתורים וצילומי האב־טיפוס נוצרו למשימה זו. צילומי הבסיס והמשחקים מציגים את קובצי האפליקציה בגרסת הבסיס לצורכי אימות בלבד.
