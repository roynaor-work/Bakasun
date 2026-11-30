# גוף אתלט v5

חבילת עיצוב עצמאית לכדורגל, לשוער ולשלושה תפקידי כדורסל. הגופים נגזרו מ־v4 ושומרים על השלד הקנוני בן 18 העצמות, חתכי השוק והקרסול, שמונה התסרוקות, שלושת המורפים ושתי רמות הפירוט. כף היד היא מעטפת רציפה, עם כפפה בעלת צללית זהה לשוער.

[דוח המדידות](REPORT.md) · [גיליונות צילום לפני ואחרי](verification/index.html) · [רישוי](LICENSES.md)

## צפייה מקומית

משורש המאגר, עם קלט v4 זמין במאגר הגיט המקומי, הפעילו את שרת ההשוואה.

```sh
node workout/island/design/athlete-body-v5/tools/capture.mjs --serve
```

[תצוגת ההשוואה המקומית](http://127.0.0.1:8791/workout/island/design/athlete-body-v5/preview.html)

בחרו תפקיד, קליפ וזווית. כפתור הניגון וסרגל הזמן מפעילים את שני הצדדים באותו זמן. מצב ברך ונעל מקרב את המצלמה, ובחירת 48, 65 או 85 פיקסלים מציבה את שתי הגרסאות באותו קנה מידה. v4 בצד שמאל ו־v5 בצד ימין.

## מבנה החבילה

- `runtime/*.glb` מכילים חמישה תפקידים וקובץ שיער. בכל גוף יש רשת מלאה ורשת מופחתת על אותו שלד. בתצוגת GLB כללית בוחרים רשת גוף אחת בכל פעם.
- `runtime/athlete.mjs` טוען ומרכיב את הגוף, מתגי המדים, המספר, השיער ורמת הפירוט.
- `runtime/contact-motion.mjs` מפעיל את תנועת v5 על משטח אופקי. הוא קורא את נקודות התמיכה שמוגדרות ב־GLB ומחזיר פוזה מתוקנת בזמן המבוקש. זהו הנתיב שנמדד וצולם.
- [מפרט הנכסים](body-manifest.json) כולל גבהים, תקציבי משולשים וגיבובי SHA-256.

את הגוף מקימים בעזרת `loadAthleteV5` ו־`createAthleteV5Instance`, עם טוען ה־GLB ו־`SkeletonUtils.clone` המקומיים. בהדגמה עצמאית `createContactMotion(THREE, actor).pose(clip, seconds)` מחליף את דגימת המיקסר לאותו גוף. בונים מופע תנועה אחד לכל גוף. משתמשים בקליפ קנוני עם 18 ערוצי סיבוב וערוץ מיקום ל־`Hips`. אחרי שינוי מיקום או סיבוב הבמה, מנקים את תכנית הקליפ עם `invalidate(clip)` לפני דגימה נוספת.

## שחזור

נדרשים Node.js, Python עם NumPy ו־Pillow, ו־Chromium ו־Playwright מותקנים מראש. `ISLAND_PLAYWRIGHT` מצביע אל `index.mjs` המקומי של Playwright ו־`CHROMIUM_PATH` אל הדפדפן במידת הצורך. בנייה ואימות קוראים את הקלט המקומי בלבד. הבודקים ההיסטוריים יוצרים עותקי עבודה זמניים, ומשאירים את הראיות ב־`verification/`.

```sh
python3 workout/island/design/athlete-body-v5/tools/build.py
python3 workout/island/design/athlete-body-v5/tools/geometry-check.py
node workout/island/design/athlete-body-v5/tools/motion-check.mjs
node workout/island/design/athlete-body-v5/tools/legacy.mjs
node workout/island/design/athlete-body-v5/tools/capture.mjs
```

קלט הגיט המוצמד לבנייה ולבדיקה הוא v4 בקומיט `acc90c1da8485b26e8f7ef94063be3d97a4bfba4` ובודק v3 בקומיט `f69ec55ab6d05e2f78c49d587022016b31e40b1c`.
