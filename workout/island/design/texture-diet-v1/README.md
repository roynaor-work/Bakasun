# בדיקת צמצום טקסטורות v1

בסיס: `54a94b1c17751b88581f8c91a0cc8697e1498e49`, גרסה `island-v2-20261107-34`. ענף: `codex/texture-diet-v1`.

התוצאות ב־[REPORT.md](REPORT.md), כולל סכומים בבתים ובאחוזים, קבצים בעלי החיסכון הגדול ביותר, כיסוי ומגבלות. [inventory.csv](verification/inventory.csv) מכיל שורה לכל תמונה, לרבות טקסטורות GLB; [trials.csv](verification/trials.csv) מתעד את כל החלופות שנבדקו והפסילות. סף האיכות הוא SSIM≥0.98, מול רזולוציית המקור. מפות נתונים נשמרות ללא אובדן בלבד.

הקומיט הראשון נדחף מיד אחרי יצירת README וכלי הגילוי. הקומיט הבא כולל מדידות, אימות ותיקונים. מוכן כאשר כל שורות המלאי מתועדות, הסכומים מאומתים, עשר התמונות הגדולות נצפו בצילומים וכל התוצרים בתוך 40 קבצים ו־30,000,000 בתים.

## שימוש מקומי ללא רשת

יש להריץ משורש הריפו. נדרשים Python 3 עם Pillow, NumPy ו־SciPy שכבר מותקנים. צילום ההשוואה דורש גם Playwright ו־Chromium מקומיים. אין פקודת התקנה, הורדת דפדפן או תלות רשת. אין WASM.

1. הפקת כל קובצי ההחלפה מן המדידות והמטענים המצורפים, בתוך `replacements.zip` בתיקייה זו:

```sh
PYTHONDONTWRITEBYTECODE=1 python3 workout/island/design/texture-diet-v1/tools/materialize.py
```

2. אימות מחדש של חתימות, SSIM, גודלי התמונות והנתונים שאינם תמונה במודלים:

```sh
PYTHONDONTWRITEBYTECODE=1 python3 workout/island/design/texture-diet-v1/tools/verify.py
```

3. סריקה וקידוד מחדש של כל תחום המדידה. הפעולה עשויה להימשך זמן רב; מטמון מקומי זמני מאפשר המשך אחרי עצירה, ונמחק בסיום מוצלח. הקבצים המקוריים אינם משתנים:

```sh
PYTHONDONTWRITEBYTECODE=1 python3 workout/island/design/texture-diet-v1/tools/audit.py
```

4. יצירת צילומים ודוח מן התוצאות:

```sh
PYTHONDONTWRITEBYTECODE=1 python3 workout/island/design/texture-diet-v1/tools/capture.py
PYTHONDONTWRITEBYTECODE=1 python3 workout/island/design/texture-diet-v1/tools/provenance.py
PYTHONDONTWRITEBYTECODE=1 python3 workout/island/design/texture-diet-v1/tools/report.py
```

בדיקות הכלים:

```sh
PYTHONDONTWRITEBYTECODE=1 python3 workout/island/design/texture-diet-v1/tools/test_audit.py
```

הארכיונים מרכזים מטענים וקובצי החלפה כדי לשמור על תקרת הקבצים בריפו. אין לפרוס אותם מעל נכסי האפליקציה. שינויי סיומת, ממדים ו־EXT_texture_webp דורשים בדיקת החיבור אצל Claude. הפקת הקבצים אינה חיבור שלהם.

## תחום העבודה

כל תוצרי העבודה נמצאים בתיקייה זו. ההנחיה המפורשת לקבצים חדשים בלבד גוברת על עדכון `ops/CONTROL.md`; נושא הסשן וקריטריון הסיום מתועדים כאן. לא נערכו קבצים שהיו קיימים בקומיט הבסיס. אין שינוי מניפסט או לוגיקה. החיבור מאחורי דגל ובדיקת המכשירים הם באחריות Claude.

תוצאות בדיקה: 9 בדיקות כלים עברו; כל 300 התמונות שנבחרו אומתו שוב, ו־86 מודלים עברו בדיקת שימור נתונים. ב־npm הכללי עברו 4,918, נכשל 1 ודולגו 123: הכשל הוא זיהוי פורמט סיכום במעטפת מצלמה קיימת. הרצה ממוקדת עם TAP עברה 16/16. פירוט ב־`verification/test-results.json` ובדוח.
