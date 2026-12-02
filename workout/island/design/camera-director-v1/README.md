# במאי מצלמה לכדורסל ולכדורגל

חבילת ביקורת מבודדת מ־`main` בקומיט `54a94b1c17751b88581f8c91a0cc8697e1498e49`,
גרסה `island-v2-20261107-34`, ענף `codex/camera-director-v1`. קומיט היצירה `b8176296`
נדחף לפני הבדיקות. החבילה אינה מחוברת למשחק. כל ההפרש מול הבסיס הוא קבצים חדשים בתיקייה זו.

[תצוגה צד לצד](preview.html) · [מדידות ומגבלות](REPORT.md) · [מפת חיבור](INTEGRATION.md) · [מקור ורישוי](LICENSES.md)

הבמאי הוא ESM טהור: מקדמת מהירות כדור ושחקן, שלושה שלבי סינון, זום דולי לפי מרחק לשער/סל,
מסגור מעטפת הכדור והשחקן הפעיל, ושמירת צד המגרש. הילוך חוזר של 2.8 שניות מציג שתי זוויות
במעבר רציף אחרי ניקוד בנקודה מתה; נגיעה מחזירה ברכות. בתנועה מופחתת הריפליי כבוי.
אין טקסט על מגרשי הביקורת, פרסומות, שמע או איסוף נתונים. כל הטעינה מקומית, ללא CDN או WASM.

קריטריון הסיום: מודול, תצוגה, הקלטות של 50 משחקים מלאים מכל מנוע, מדידה על מסלול זהה בשתי
מצלמות, הוראות חיבור ואימות. תוצאת הנוחות והקריאות עדיין דורשת בדיקת משתמש ומכשיר.
המסגור הרחב מקטין במיוחד את דמויות הכדורגל; קראו את טבלת הגובה בדוח לפני החיבור.

## הרצה מקומית

1. משורש הריפו להפעיל שרת קבצים מקומי:

   ```sh
   python3 -m http.server 8765 --bind 127.0.0.1
   ```

2. לפתוח [את התצוגה המקומית](http://127.0.0.1:8765/workout/island/design/camera-director-v1/preview.html).
3. לבחור משחק וכיוון. שתי התמונות קוראות אותו פריים. כפתור הניקוד מגיע לאירוע הבא ומציג
   חזרה קצרה; בצד הקיים ממשיך חוק המעקב החי על אותו פריים חוזר. יש השהיה, סרגל ובחירת 50 זרעים.
   גופי ההשוואה סטטיים; זו ביקורת מצלמה ולא הדגמת אנימציות המשחק.

## שחזור בדיקות ללא התקנות

משורש הריפו, לפי הסדר:

```sh
node workout/island/design/camera-director-v1/tools/build-baseline.mjs
node workout/island/design/camera-director-v1/tools/record.mjs
node workout/island/design/camera-director-v1/tools/measure.mjs
node workout/island/design/camera-director-v1/tools/check-engine-60hz.mjs
node --test workout/island/design/camera-director-v1/tools/verify.mjs
```

כלי ההקלטה והמדידה משתמשים ב־Node ובספרייה התקנית בלבד. `profiles.mjs` מפעיל במפורש את
הגדרות דף הכדורגל הנוכחי, כולל 11 מול 11, v23, v249, v250 ומצלמת קריאות השחקנים.
אין שינוי במנוע או בקובץ ההגדרות. כלי ההקלטה כותב מחדש רק את תוצריו בתיקייה זו.

צילום דפדפן משתמש ב־Chromium וב־Playwright שכבר מותקנים; הכלי אינו מתקין או מוריד דבר.
אפשר להגדיר `CHROMIUM_PATH` ו־`PLAYWRIGHT_MODULE` לנתיבים מקומיים. כל בקשות הבדיקה
מסופקות מקבצי הריפו, במצב offline וללא שרת חיצוני:

```sh
node workout/island/design/camera-director-v1/tools/capture.mjs
NODE_OPTIONS=--test-reporter=tap npm test
```

`verification/recordings.bin.gz` כולל את כל מיקומי הכדור והשחקנים ב־5 הרץ.
`recordings.json.gz` כולל אינדקס, אירועים, תוצאות ו־SHA-256. הדחיסה היא gzip מקומית של
דלתות סנטימטריות, בלי מפענח WASM. `recordings.mjs` מתעד את הפורמט ומספק פענוח ואינטרפולציה.
מדידה ב־60 הרץ משחזרת את ההקלטות; בדיקת מנוע נפרדת ב־60 הרץ נמצאת ב־`engine-60hz.json`.

לרענון הדוח והמלאי עם תוצאות הרצה חדשות, לשמור את פלט הבדיקות המקומי ואז להפעיל:

```sh
node --test workout/island/design/camera-director-v1/tools/verify.mjs > /tmp/camera-tests.log 2>&1
NODE_OPTIONS=--test-reporter=tap npm test > /tmp/camera-repository-tests.log 2>&1
node workout/island/design/camera-director-v1/tools/finalize.mjs
```

הכלי מסרב להשלים דוח אם יש כישלון בדיקות, שגיאת דפדפן, חריגת תקציב או שינוי מחוץ לתיקייה.
