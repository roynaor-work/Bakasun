# ביקורת אחידות ממשק המשחקים

בסיס: `54a94b1c17751b88581f8c91a0cc8697e1498e49`, גרסה `island-v2-20261107-34`.
ענף: `codex/hud-consistency-v1`.

מסירה ל־Claude: מדידות, צילומי מסך והצעות JSON בלבד. החיבור לקוד ייעשה בנפרד מאחורי דגל לאחר בדיקה. קבצים שהיו קיימים בבסיס אינם משתנים.

קריטריון סיום: צילום תחילה, משחק פעיל וסיום בכל משחק שנבדק, מדידת רכיבי HUD, טבלאות ערכים וסטיות, מפרט קצר, טלאים והפרדה מפורשת בין מדידה להערכה. תקרה: 50 קבצים ו־15MB.

המסגרת נדחפה בקומיט `5f5c9ef6` לפני הבדיקות, לפי הבקשה. תוצאות הביקורת והתיקונים מצורפים בקומיט נוסף. נבדקו כל עשרת המשחקים הרשומים בבסיס, לפי ההבהרה בשיחה, לקהל בגילי 7–13.

נקרא דוח `codex/accessibility-kids-v1` בקומיט `cb29ee4e11c2e40722a19da83f7df71709c691d3` בקריאה בלבד. הדוח הקודם נבנה על בסיס אחר ולכן נתוניו אינם מדידה של הבסיס הנוכחי.

רישום הסשן נשמר כאן: הנחיית המשתמש לקבצים חדשים בתיקייה זו בלבד גוברת על הנוהל לעדכון `ops/CONTROL.md`.

## שחזור ללא התקנה או הורדות

נדרשים Chromium, Node, Playwright ו־Sharp מותקנים מקומית; ליצירת טבלאות וגיליונות נדרשים Python ו־Pillow. לפענוח מודלים קיימים נדרשת ספריית Assimp מקומית. הכלים אינם מתקינים תלות ואינם מורידים נכסים. `PLAYWRIGHT_MODULE` ו־`CHROMIUM_PATH` מאפשרים לבחור התקנות מקומיות אחרות. נתיב ברירת המחדל מתאים לסביבת המשימה.

מהשורש של הריפו, על בסיס הבדיקה המדויק:

```sh
HUD_NATIVE_GLTF=1 node workout/island/design/hud-consistency-v1/tools/capture.mjs
python3 workout/island/design/hud-consistency-v1/tools/summarize.py
python3 workout/island/design/hud-consistency-v1/tools/propose.py
python3 workout/island/design/hud-consistency-v1/tools/gallery.py
python3 workout/island/design/hud-consistency-v1/tools/verify.py
```

אפשר למסור לכלי הצילום מזהי משחקים כארגומנטים כדי לשחזר משחק אחד. הפענוח המשלים כותב רק קבצי ביניים ב־`/tmp`, והראיות נשמרות תחת `verification/`. WebAssembly מושבת במפורש בכל מסגרת. בקשות חיצוניות, WebSocket וקובצי WASM נחסמים. מקור הרשת הווירטואלי ממופה ישירות לקבצים מקומיים, ללא שרת חיצוני.

`patches.json` הוא תיאור הצעה סגור כברירת מחדל. הוא אינו נטען מהאפליקציה. אין כאן חיבור לקוד, איסוף נתוני ילדים או תוספת פרסומות. דוח המסירה הסופי הוא `REPORT.md`; נתונים מלאים ב־`verification/measurements.json` ו־`verification/analysis.json`.
