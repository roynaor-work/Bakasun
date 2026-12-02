# קריאות דמויות באי

ערכת בדיקה עצמאית על `589b632ee2de36de772a72ce31e38a1010d3abf5`, גרסה `island-v2-20261107-35`. היא כוללת מתאם קו מתאר לדמות המוקד, השוואה לחמש שיטות וראיות מ־60 זוגות פריימים.

- [דוח המדידות והחריגים](REPORT.md)
- [גלריית לפני ואחרי](verification/index.html)
- [מדידות גולמיות](verification/measurements.json) · [מניפסט הצילומים](verification/manifest.json)
- [נקודות החיבור והדגל](INTEGRATION.md)

## שחזור מקומי

נדרשים Node, ‏Chromium ו־Playwright מקומיים. לאריזת הצילומים נדרשים Python 3 ו־Pillow מקומיים. מתוך שורש הריפו:

```sh
cd workout/island/design/character-readability-v1
node --test tools/policy.test.mjs
node tools/check-render.mjs
node tools/run.mjs
python3 tools/package.py /tmp/bakasun-character-readability
node tools/check-delivery.mjs
```

אפשר לציין `CHROMIUM_PATH`, נתיב מוחלט ל־`ISLAND_PLAYWRIGHT` ונתיב פלט מקומי דרך `OUT`. אפשר לבחור משחקים באמצעות המזהים ב־`verification/reference.json`. ‏`--smoke` מצלם נקודת בדיקה אחת למשחק בלי מדידת זמן. ‏`--visual` משמיט רק את מדידת הזמן. ‏`--polarity=light` ו־`--polarity=dark` מאפשרים לכייל פס חיצוני חלופי בתיקיית פלט נפרדת. הרצה מלאה נמשכת כמה דקות ב־SwiftShader.

השרת מאזין ל־loopback בלבד. ההרצה משתמשת בנכסים מקומיים, בלי CDN או WASM. האי משתמש בנתוני בדיקה זמניים בתוך הקשר הדפדפן. אין איסוף מידע או בקשות לשירות חיצוני. את הגלריה אפשר לפתוח ישירות מהדיסק.

## מקור הנכסים

הקו, התאורה המקומית והצל האנליטי נכתבו לערכה. הצילומים הם פלט מהסצנות והדמויות של הקומיט המצוין. הערכה שומרת על הרישוי הקיים של הנכסים, ואינה אורזת עותקים חדשים של מודלים או טקסטורות. שתי בחירות הצבע נלקחו מצמד 01 המקורי של kits-v1 ברישיון CC0. [ייחוס וחתימה](verification/reference.json) · [רישיון kits-v1](https://github.com/roynaor-work/Bakasun/blob/685e0a09d0f907bba16a24da3377171b2c593ee6/workout/island/design/kits-v1/LICENSES.md)
