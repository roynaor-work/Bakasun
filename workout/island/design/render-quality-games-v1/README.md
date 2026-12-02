# ערכת איכות ציור לשמונה משחקי האי

הבסיס הוא `54a94b1c17751b88581f8c91a0cc8697e1498e49`, גרסה `island-v2-20261107-34`. החבילה מיועדת לחיבור בידי Claude מאחורי `?renderQ=1`.

| קובץ | שימוש |
|---|---|
| [REPORT.md](REPORT.md) | ממצאים, שיטת מדידה, חריגות וכיסוי |
| [INTEGRATION.md](INTEGRATION.md) | נקודות חיבור למארחים ודגל חזרה |
| [LICENSES.md](LICENSES.md) | מקורות ורישוי של התצלומים והנכסים הקיימים |
| [profiles.mjs](profiles.mjs) | שלוש רמות לכל משחק, רזולוציה, תאורה, צל וקו מתאר |
| [device-thresholds.mjs](device-thresholds.mjs) | בחירת תקרה ורזולוציה דינמית מזמני פריים בזיכרון |
| [quality-menu.mjs](quality-menu.mjs) | שלושה כפתורים מספריים להטמעה מחוץ לאזור המשחק |
| [verification/index.html](verification/index.html) | זוגות הצילום מהמשחקים ותצוגת הכפתורים |
| [verification/tables.md](verification/tables.md) | זמן ציור, שגיאת קצוות וניגודיות בכל פריים |

## שחזור מקומי

מהשורש של הריפו, נדרשים Chromium עם SwiftShader, Node מודרני, Playwright שמותקן מקומית ו־Pillow עם תמיכת WebP לפלט. אם Playwright אינו בנתיב הייבוא של הריפו, מסור את הנתיב המקומי דרך `ISLAND_PLAYWRIGHT`. אפשר להחליף את בינארי הדפדפן דרך `CHROMIUM_PATH`.

```sh
cd workout/island/design/render-quality-games-v1
node --test tools/policy.test.mjs
OUT=/tmp/bakasun-render-quality node tools/run.mjs
python3 tools/package.py /tmp/bakasun-render-quality
node tools/check-menu.mjs
node tools/check-delivery.mjs
```

אפשר להעביר רשימת מזהי משחקים ל־`run.mjs`. `--smoke` כותב זוג אחד לכל משחק שנבחר ומדלג על זמני הציור. הפקודה המלאה מפיקה רישום נפרד לכל משחק, ותמונות PNG ל־before ול־mid. כלי האריזה מקבץ את ששת הזוגות בגליל WebP אחד לכל משחק ומשאיר את חתימות קובצי המקור במניפסט. גלריית הצילומים משחזרת את הסרגל המספרי. להצגה מקומית הגש את תיקיית החבילה בשרת loopback רגיל ופתח את `verification/index.html`.

כל נכסי הסצנות הגיעו מהבסיס המקומי של באקה סאן. קו המתאר משתמש בגאומטריית הדמויות הקיימת וב־`createPlayerOutlines` של המשחקים. קובצי הצילומים הם ראיות שנוצרו מההרצה. החבילה אינה מייבאת קבצי מודל, מאגר פונטים או תמונות ממקור חיצוני.
