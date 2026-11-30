# ביקורת נגישות למשחקי האי

בדיקה לגילי 7–12 במסך טלפון אופקי של 844×390 פיקסלי CSS. בסיס הביקורת הוא קומיט `6806a715a5507a62b6e07193e89c91b2519187be`.

- [דוח לפי משחק](REPORT.md)
- [מקור ורישוי](LICENSES.md)
- [הצעות תיקון לפי קובץ ושורה](patches.json)
- [ראיות והוראות קריאה](verification/README.md)

## הרצה מקומית

נדרשים Python, Playwright ל־Python, Chromium, Pillow ו־NumPy שמותקנים מראש. מריצים משורש המאגר בעותק שבו קוד המשחק תואם לקומיט הבסיס. תוצרי הביניים נשמרים מחוץ לתיקיית המשחק.

```sh
AUDIT=workout/island/design/accessibility-kids-v1
RAW=$(mktemp -d)
OUT=$(mktemp -d)
python "$AUDIT/tools/capture.py" --repo "$PWD" --output "$RAW"
python "$AUDIT/tools/measure.py" "$RAW" "$OUT"
```

הדפדפן מקבל את הקבצים מניתוב פנימי שקורא מהדיסק. הביקורת אינה פותחת שרת מקומי, אינה מתקינה חבילות ואינה מפעילה WebAssembly. קובץ הטלאי מתאר שינויים מוצעים בלבד.
