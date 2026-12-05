מסירה חלקית.

# מגע קרקע במשחקי האי

החבילה ממפה את המשחקים בגרסה `island-v2-20261107-37` ומבודדת את תיקוני מגע הקרקע בשביל Claude. קומיט הבסיס הוא `0a5f30dfc3375d7570a61f2c550cd281435b8bc2`.

- [תוצאות, מיפוי והיקף הבדיקה](REPORT.md)
- [נקודות חיבור ובדיקות לקראת שילוב](INTEGRATION.md)
- [קובצי מדידה וצילומים](verification/)

## שחזור מקומי

נדרשים Node.js, דפדפן Chromium ו־Playwright שכבר מותקנים. אם החבילה מותקנת מחוץ לריפו, אפשר להגדיר `GAIT_PLAYWRIGHT` לנתיב הכניסה לקובץ ESM ולהגדיר `GAIT_CHROME` לקובץ ההפעלה של Chromium. בריצות הבאות עדיף לשמור פלט זמני מחוץ לעץ Git. `--root` מקבל את נתיב ה־checkout אם הכלי רץ ממיקום אחר.

```powershell
$tool = 'workout/island/design/ball-sports-grounding-v1/tools/browser.mjs'
node $tool --game=hoops --variants=before,base-on,after --seeds=50 --out=grounding-raw
node $tool --game=soccer --variants=before,base-on,after --seeds=50 --out=grounding-raw
node $tool --game=tennis --variants=before,after --seeds=50 --out=grounding-raw
node $tool --game=catch --variants=before,after --seeds=50 --out=grounding-raw
node $tool --game=alpine --variants=before --seeds=50 --out=grounding-raw
node $tool --game=fire --variants=before,after --seeds=50 --out=grounding-raw
node --test workout/island/design/ball-sports-grounding-v1/tools/grounding.test.mjs
```

הדפדפן מקבל תשובות מהדיסק, חוסם כתובות חיצוניות ומריץ ללא WASM וללא CDN. הוא דוגם את הפוזה בקצב קבוע ומצייר רק בעת לכידת תמונה. הזמנים הם זמני סימולציה. הצילומים ומדדי השלד בוצעו ב־SwiftShader. מכשיר טלפון לא נבדק.

צילומי ההשוואה מופקים עם `--seeds=0` ועם `--capture=seed,actor,firstFrame`. בכדורגל הרצף המוצג משתמש ב־`--capture-mode=fixture --capture=4242,0,3.2`. [כלי האיסוף](tools/collect.py) מקבל את תיקיית הפלט ותיקיית היעד. הוא דורש Python עם Pillow ומוודא את רצף הזרעים ואת חתימות הסימולציה.

## מקור הנכסים

הכלים ותיקוני התנועה הם מקוריים לחבילה. הצילומים מתעדים דגמים מתוך קומיט הבסיס. מקור ורישיון לדגמים נשארים בקטלוג הנכסים הקיים `workout/island/ASSETS.md`. החבילה כוללת פלט אימות בלבד לצד קוד ותיעוד.
