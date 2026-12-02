# motion-blend-v1

ספריית מעברים מבודדת לכדורסל ולכדורגל, עבור שלד קנוני של 18 עצמות. בסיס: `54a94b1c17751b88581f8c91a0cc8697e1498e49`, גרסה `island-v2-20261107-34`. ענף: `codex/motion-blend-v1`.

[דוח ומגבלות](REPORT.md) · [טבלת 40 זוגות, כל השיטות](verification/metrics.md) · [בחירה לפי סוג וזוג](verification/selection.json) · [חוזה ונקודות חיבור](INTEGRATION.md) · [ביקורת מונפשת](preview.html) · [מקורות ורישוי](LICENSES.md)

הספרייה מספקת `crossfade` עם יישור שורש, `inertial` עם דעיכת הפרש פוזה ומהירות ללא fade בין קליפים, ו־`support` עם סנכרון פאזה ונעילות סוליה. המקור והיעד ממשיכים להתקדם. בדיקות הקצה נפרדות משינויי המהירות בתוך המעבר. `selection.json` הוא תוצאת דירוג הנדסי של תרחישים מוגדרים, ואינו אישור לחיבור אוטומטי. חריגות ומעברים שאין להם מועמד שעובר את השערים מפורטים בדוח.

```js
import {sampleBlend, createBlend} from './blend.mjs';

// from/to: {sample(seconds), time, duration, loop, supports, events}
const pose = sampleBlend(from, to, elapsedSeconds, {
  method: 'inertial', duration: 0.28,
});

// להכין פעם אחת כדי להשתמש באותם מהירויות, יישור ובחירת פאזה בכל פריים.
const prepared = createBlend(from, to, {
  method: 'support', duration: 0.28,
  phaseWindow: 0.2, allowEventShift: false,
});
const displayed = prepared.sample(elapsedSeconds);
```

הפוזה כוללת `hips` כמיקום מקומי מוחלט, 18 סיבובי `xyzw`, ו־`root:{position,yaw}`. יחידות: מטרים, שניות ורדיאנים. יש להחיל את השורש פעם אחת. היישור נשאר גם אחרי משך המעבר; הגוף הפיזיקלי ואירועי הכדור נשארים בבעלות המשחק. `floorY` מדווח חדירה ואינו מסתיר אותה בהרמת הגוף.

לשימוש בספרייה עצמה נדרשים `blend.mjs` ו־`math.mjs` בלבד. `data.mjs` הוא מתאם ביקורת לנתוני `sources.json`; הוא משתמש גם ב־`foot-contact-v1.mjs` הקפוא כדי להסיק תמיכות לשני קליפי ייחוס שאין להם חלונות מקוריים. תמיכות קטלוג תמיד קודמות להסקה. דף הביקורת משתמש ב־Three ובסקין CC0 קיימים בריפו, בנתיבים מקומיים.

פקודות משורש הריפו, ללא התקנה או הורדה:

```sh
node --test workout/island/design/motion-blend-v1/tools/*.test.mjs
node workout/island/design/motion-blend-v1/tools/measure.mjs
node workout/island/design/motion-blend-v1/tools/capture.mjs
node workout/island/design/motion-blend-v1/tools/audit.mjs
```

כלי הצילום דורש Playwright ו־Chromium שכבר מותקנים בסביבה. הוא מנתב את כל הבקשות לקבצים מקומיים, מפעיל מצב offline ומשבית WebAssembly. הדף אינו שירות שפורסם ואינו משחק מחובר. אפשר להגיש את הריפו בשרת קבצים מקומי ולפתוח את `preview.html`; אין טעינה מ־CDN או ממארח חיצוני. השרת המקומי אינו נדרש למדידת Node.

שחזור מקורות אופציונלי מתוך אובייקטי Git המקומיים שנמשכו:

```sh
python3 workout/island/design/motion-blend-v1/tools/extract-sources.py
```

[ריצה לעצירה](verification/sheet-hoops-run-stop.png) · [עצירה לזריקה](verification/sheet-hoops-stop-shot.png) · [בעיטה לריצה](verification/sheet-soccer-kick-run.png). בכל גיליון שמונה פריימים, ארבע זוויות וכל חמש השיטות; הטקסט בשולי דף הביקורת בלבד. הסקין זהה בשיטות ובשני ענפי הספורט כדי לבודד את התנועה, ואינו שדרוג מדים.

הקומיט הראשון `a28212d8` נדחף מיד אחרי יצירת שלושת מסמכי הפתיחה. מדידות, מימוש, תיקונים וצילומים נוספו אחריו. כל השינויים מול הבסיס הם קבצים חדשים בתיקייה זו. הוראת המשתמש גוברת על נוהל עדכון `ops/CONTROL.md`; רישום המסירה נשמר כאן. קריטריון הסיום: שלוש שיטות ESM, 25 זוגות לפחות, ארבעה מדדים מול שני baselines, טבלת בחירה, שלושה גיליונות, רישוי ודוח, ודחיפה נפרדת לאחר בדיקות. החיבור נשאר ל־Claude מאחורי דגל מוצע `?motionBlend=1`.
