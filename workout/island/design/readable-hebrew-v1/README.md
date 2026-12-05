# עברית קריאה באי

שכבת תצוגה ונוסח לילדים בני שבע, בבסיס גרסה `island-v2-20261107-37`. שני הדגלים עצמאיים וכבויים כברירת מחדל.

- [דוח הקריאות](REPORT.md) מתעד את המסכים, המדדים, הליקויים והכיסוי.
- [נקודות החיבור](INTEGRATION.md) מתארות את החיבור העתידי למוצר.
- [אימות](verification/) מכיל נתונים וצילומים מההרצה המקומית.

## שחזור הבדיקה

מתוך הריפו, עם Node.js 22 ומעלה ו־Edge או Chromium מקומי

```powershell
$dir = 'workout/island/design/readable-hebrew-v1'
node --test "$dir/tools/runtime.test.mjs"
node "$dir/tools/audit.mjs" 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
node "$dir/tools/report.mjs"
```

השרת מאזין לכתובת לולאה מקומית. הדפדפן מקבל פרופיל זמני נפרד וחיבור חיצוני חסום. הבדיקה מסרבת להגיש קובצי WASM ומשתמשת בקובצי קומיט הבסיס שכבר זמינים מקומית.
