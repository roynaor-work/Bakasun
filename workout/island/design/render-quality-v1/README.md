# ערכת איכות ציור 1

ענף `codex/render-quality-v1`, בסיס `54a94b1c17751b88581f8c91a0cc8697e1498e49`, גרסה `island-v2-20261107-34`.

חבילה עצמאית לתאורה משותפת לדמות ולסביבה, צל מגע, PCF קטן, גימורי עור ובד, פרקט, רמזי עומק בדשא, שפה כהה ובהירה, MSAA/FXAA ובקר רזולוציה. אין חיבור למשחק. Claude מחבר לאחר ביקורת מאחורי `?renderQ=1`, ברמות low/mid/high.

יעד ניגודיות 3:1 מלא לא הושג, ובברירת המחדל לא נמדד שיפור חדש של גבולות הגוף ביחס ל־MSAA הקיים. אלה שערי איכות שלא עברו, גם אם תקציב הציור עובר במדגם. אין לראות בחבילה אישור איכות מלא או אישור FPS בטלפון.

| מסמך | תוכן |
|---|---|
| [REPORT.md](REPORT.md) | מדידות, ספים, תמונות ומה לא נבדק |
| [INTEGRATION.md](INTEGRATION.md) | נקודות חיבור מדויקות בקומיט הבסיס, דגלים ומחזור חיים |
| [LICENSES.md](LICENSES.md) | מקור כל רכיב והנכסים הפרוצדורליים החדשים |
| [verification/index.html](verification/index.html) | 12 זוגות צילום, שישה לכל משחק, באותו טיק ומצלמה |
| [verification/summary.json](verification/summary.json) | מדדים מחושבים והגדרות השיטות |
| [verification/measurements.json](verification/measurements.json) | שליחת פקודות ראשונית, AA מסונכרן, בקשות וגיבובי גוף |
| [verification/repeated-frames.json](verification/repeated-frames.json) | זמני ציור עם השלמת GPU באמצעות קריאת פיקסל מסונכרנת |
| [verification/provenance.json](verification/provenance.json) | תשעת הדוחות הקודמים שנקראו, קומיטים וחתימות |

לא שונו גוף, שלד, משקולות, תנועות, שמירות או גרסה. המדים, גאומטריית המגרש, האפקטים ופתרונות מגע הרגליים מהגלים הקודמים אינם נבנים שוב. three.js ומנגנון קו המתאר נקראים מקומית מהמאגר. אין WASM, CDN, הורדת נכסים, פרסומות, הרשאות קלט או איסוף מידע בחבילה. פעולות Git אל GitHub הן הבאת הבסיס ודחיפות הענף שהתבקשו.

## שחזור

להריץ משורש הריפו. נדרשים Node, Chromium מקומי, Playwright מותקן, Python עם Pillow ו־NumPy. הכלים אינם מתקינים דבר.

```sh
node workout/island/design/render-quality-v1/tools/verify.mjs
node workout/island/design/render-quality-v1/tools/repeat-frames.mjs
node workout/island/design/render-quality-v1/tools/verify-tiers.mjs
node workout/island/design/render-quality-v1/tools/verify-aa.mjs
node workout/island/design/render-quality-v1/tools/aa-color.mjs
python3 workout/island/design/render-quality-v1/tools/analyze.py
node --test workout/island/design/render-quality-v1/tools/governor.test.mjs
node workout/island/design/render-quality-v1/tools/check-governor.mjs
python3 workout/island/design/render-quality-v1/tools/report.py
python3 workout/island/design/render-quality-v1/tools/audit.py
```

הכלי מפעיל שרת loopback זמני, חוסם בקשות חיצוניות ומבטל WebAssembly. כדי להימנע מזירות הדורשות WASM, תגובת hoops-view מותאמת בזיכרון לשימוש באולם הפרוצדורלי הקיים. בכדורגל נשמר מגרש soccer-pitch-v1 הקיים ומוסתר משטח הגיבוי החופף. פעולות אלה חלות בשתי גרסאות הצילום ואינן כותבות בקוד המשחק. חומרי מקור ותנועות נשארים מהבסיס. PNG זמניים ומסכות המדידה נשמרים ב־`/tmp/render-quality-v1`; בחבילה נשמרים צילומי WebP ללא אובדן וחתימות של ה־PNG.

המדידה הקובעת היא עלות ציור סצנה קפואה ב־SwiftShader עד לקריאת פיקסל מסונכרנת, כולל זמן הקריאה. נמצא ש־gl.finish לבדו אינו מחייב השלמה בסביבה זו; המדידות הראשונות שלו נשמרו כזמן שליחת פקודות בלבד ואינן הוכחת תקציב GPU. אין כאן מדידת FPS במשחק חי בטלפון. בקר הרזולוציה נבדק בנפרד על רצפי זמני פריים סינתטיים. לתוצאות ולמגבלות יש לקרוא את הדוח לפני חיבור.

| סשן | קריטריון סיום | מסירה |
|---|---|---|
| איכות ציור כדורסל וכדורגל | ערכה מבודדת, שלוש רמות, 12 זוגות צילום, מדידות SwiftShader והוראות חיבור | קומיט יצירה `2786e997` נדחף לפני הבדיקות; תיקונים והוכחות בקומיט ההמשך |

`CLAUDE.md` ו־`ops/CONTROL.md` נקראו לפני תחילת המימוש. רישום הסשן נשמר כאן בהתאם להוראה המפורשת שקבצים קיימים לא ייערכו.
