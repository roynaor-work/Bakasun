# ביקורת הטקסטים בעברית באי

הביקורת מבוססת על `589b632ee2de36de772a72ce31e38a1010d3abf5`, גרסה `island-v2-20261107-35`. היא כוללת את ממשק העיר, המשחקים, אזור ההורים והלמידה, כולל מצבי תאימות שנמצאו בקוד.

| קובץ | תוכן |
|---|---|
| [REPORT.md](REPORT.md) | ממצאים, כללי כתיבה, מדידות והיקף הכיסוי |
| [INTEGRATION.md](INTEGRATION.md) | הוראות ל־Claude, נקודות החיבור והדגל שמחזיר את הנוסח הקודם |
| [findings.md](verification/findings.md) | טבלת טקסט קיים, בעיה והחלפה, עם קישורים לקובץ ולשורה |
| [inventory.tsv](verification/inventory.tsv) | מלאי מילונים ומופעי מקור, כולל מועמדים שחשיפתם תלויה במצב |
| [learning.tsv.gz](verification/learning.tsv.gz) | טבלת בנקי הלמידה. בכל שורה מזהה שאלה ונתיב בתוך הרשומה |
| [measurements.json](verification/measurements.json), [browser.json](verification/browser.json), [voice.json](verification/voice.json) | תוצאות האימות |

הקבצים הם טבלאות ביקורת וכלים מקומיים. ההטמעה באפליקציה נמסרת בנפרד ל־Claude. בטבלת ההחלפות, ⟦סימן קריאה⟧ מציין תו שנמצא במקור. המלאי שומר את המקור במדויק.

## שחזור הבדיקות

משורש המאגר, עם Python 3.12 ו־Node 24. הסורק משתמש במנתח JavaScript הכלול ב־Node עם `--expose-internals`. השחזור משווה תוכן בתים של ארבעת תוצרי הביקורת הבנויים מהמקור. `--write` מעדכן רק את ארבעת התוצרים בתיקייה זו.

```sh
audit=workout/island/design/hebrew-copy-audit-v1
python3 "$audit/tools/verify.py"
gzip -dc "$audit/verification/learning.tsv.gz" > /tmp/island-learning-copy.tsv
node "$audit/tools/voice.mjs"
node "$audit/tools/browser.mjs"
```

בדיקת הדפדפן דורשת Chromium ו־Playwright שכבר מותקנים. אפשר לציין `CHROMIUM_PATH` או `PLAYWRIGHT_MODULE` עבור התקנה קיימת. הסקריפט מגיש קבצים מקומיים ישירות ל־Chromium דרך ניתוב הבדיקה. מקור חיצוני ובקשת WASM נחסמים. מומלץ לפתוח את טבלאות ה־TSV בקידוד UTF-8 ולטעון אותן כטקסט.
