# שיקוף כיווני v1

בסיס הבדיקה: `6806a715a5507a62b6e07193e89c91b2519187be`. הקוד לא שונה.

| מקום בקוד הקיים | המשמעות |
|---|---|
| `minigames/tennis-motion.mjs:18–26`, `jointWorld` | מחשב FK בצירים הקנוניים. `assets/tennis-motion-v1/core.json` ממקם LeftUpLeg ב־X=+0.1, ואת RightUpLeg ב־X=−0.1. אין כאן שיקוף. |
| `minigames/tennis-motion.mjs:30–34`, `segmentDirections` | מחזיר הפרש מיקומים מנורמל, במערכת שבה X החיובי הוא שמאל אנטומי. |
| `minigames/tennis-view.mjs:136`, `LEG_MAP` | LeftUpLeg → UpperLeg_L, LeftLeg → LowerLeg_L, RightUpLeg → UpperLeg_R, RightLeg → LowerLeg_R. שמות הגפיים תקינים. |
| `minigames/tennis-view.mjs:146–148` | `ch.flipX` נמדד ממיקום UpperLeg_L ביחס לשורש, אך רק כאשר motion3 נטען. דמות המשחק `assets/kid-full.glb` משתמשת בסימן X ההפוך מהקליפים. |
| `minigames/tennis-view.mjs:163` | בתוך `if(use3)` מופעל `d[0] = -d[0]` כאשר flipX שלילי. |
| `minigames/tennis-view.mjs:164` | מסלול `else` של v1 קורא `segmentDirections` בלי אותו תיקון. כאן כיווני הירך והשוק נשארים בסימן הצדדי השגוי. |
| `minigames/tennis-view.mjs:175–183` | `m.shown[key]` עובר ישירות לכיוון היעד, ואז דרך rootQ והופכי סיבוב ההורה. שינוי מערכת הסיבוב אינו מתקן את סימן X החסר. |

התוצאה: ברכיב של כיוון קטע `[x,y,z]`, מסלול v1 מזין לדמות `[x,y,z]` במקום `[-x,y,z]`. רכיבי Y ו־Z נשמרים. פשיקת ירך ותנועת ברך הצידה מתהפכות; שמות רגל שמאל וימין עצמם אינם צריכים להתחלף. גם כיווני Spine ו־Chest מגיעים דרך אותה רשימה, ולכן תיקון אחיד צריך לכלול אותם כשיש להם רכיב X.

התיקון המוצע, ללא עריכת קוד במשימה זו:

1. למדוד את סימן מיקום UpperLeg_L במערכת השורש לאחר טעינת הדמות, גם כש־v3 כבוי או נכשל בטעינה.
2. לחשב כיוונים ב־v1 או ב־v3, כולל שיקוף חבטה אם הצרכן הישן עדיין דורש אותו.
3. להמיר פעם אחת לצירי דמות היעד: `target = [sign * x, y, z]`, כאשר `sign = leftHipLocalX >= 0 ? 1 : -1`.
4. לבצע את ההמרה לפני שמירת `m.dirs` ולפני גישור `m.from → dirs`, כך ששני צדדי הגשר יהיו באותה מערכת.
5. לא להשאיר במקביל גם את התיקון הפנימי של use3. לא להחליף Left/Right, לא להפוך Z, ולא לתת scale שלילי לדמות.

`runtime/integration.mjs` מספק `directionsForCharacter` כדוגמה נקייה לצרכן. זוהי המרת מוסכמת צירים של וקטורים בלבד. לשיקוף כוריאוגרפיה נדרשים גם החלפת גפיים וגם שינוי סימן X; הערכה החדשה אינה מבצעת שיקוף כזה.

בחירת run_left/run_right ב־`tennis-motion.mjs:45–48` ממירה נכון את מהירות העולם לצד השחקן. אין להפוך אותה כדי לפצות על הפגם בריטרגוט. לשחקן 0 פונים ב־Y=π ולשחקן 1 ב־Y=0; אלה סיבובים עם determinant=+1.

אין בבסיס תיקיית `design/tennis-motion-v1`. הבדיקה מסתמכת על עותק הריצה הקיים ועל הקוד הצורך אותו. `tools/tennis-motion-core.mjs` מראה שמקור עותק v1 הוא הקליפים המתוקנים של motion-fix-v12.

אימות בדפדפן על `assets/kid-full.glb`: מיקום UpperLeg_L במערכת השורש הוא X=−0.165 מ׳, ומיקום UpperLeg_R הוא X=+0.165 מ׳. בשלד הקליפים LeftUpLeg הוא X=+0.100 מ׳ ו־RightUpLeg הוא X=−0.100 מ׳. המדידה ותוצאת `axisSign=-1` שמורות תחת `mirror` ב־[browser.json](verification/browser.json). זו עדות לסימן ההפוך של דמות היעד, בנוסף למעקב הקוד.
