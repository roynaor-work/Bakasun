# טניס · ערכת תנועה v4

נבנה מ־main בקומיט `6806a715a5507a62b6e07193e89c91b2519187be`, בענף `codex/tennis-motion-v4`. כל השינויים הם קבצים חדשים בתיקייה זו. אין חיבור אוטומטי למשחק.

[תצוגה](preview.html) · [דוח](REPORT.md) · [תיקון צירים](MIRROR.md) · [חיבור](INTEGRATION.md) · [מקורות](LICENSES.md)

23 קליפים מקוריים: קבלה בשתי ידיים דומיננטיות, פיצול, מיקום בשני כיוונים, החלקה לשני הצדדים, חזרה למרכז משני הצדדים, הגשה ראשונה ושנייה, פורהנד ובקהנד ביד ימין וביד שמאל, סמאש, וולי נמוך וגבוה, חצי וולי, כדור קצר, הגנה לאחור, שמחה ואכזבה. ארבע החבטות בשתי הידיים נכתבו ככוריאוגרפיות נפרדות, ללא שיקוף. שני צדי המגרש משתמשים בסיבוב Y של 180 מעלות, ללא החלפת שמות הגפיים.

`runtime/motions.json` שומר בדיוק את מבנה soccer-clips-v13: `skeleton`, `nativeRate`, `clips[]`, ובכל פריים `time`, מיקום מוחלט של `hips` ו־`rotations` ב־xyzw. 18 עצמות, מטרים, 30 הרץ, Y למעלה, Z קדימה, X לשמאל הדמות. Root קבוע. אין להוסיף למיקום Hips את גובה המנוחה 0.86 פעם נוספת. `runtime/tennis-motion-v4.glb` מכיל את אותם ערוצים ב־float32 וב־LINEAR, ללא דחיסה. `Ball` הוא צומת עזר שאינו עצם. `runtime/catalog.json` מכיל זמני מגע, תמיכות, מסלול הטלה ונתיבי נכסים.

`runtime/player.glb` הוא דמות הבדיקה המקומית הקיימת ב־v2, עם מחבט קשיח. Three.js והטוען כלולים מקומית תחת `vendor/`. אין הורדות, התקנה, CDN, מפענחים או WASM. תנועות ההחלקה מסמנות במפורש חלונות skid, הנמדדים בנפרד מסוליה נטועה.

להפעלה משורש הריפו:

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

פתחו [תצוגה מקומית](http://127.0.0.1:8765/workout/island/design/tennis-motion-v4/preview.html). בחרו קליפ, ניגון, זווית, זמן או רגע מגע. כפתור הגיליון מציג 8 זמנים מארבע זוויות.

בנייה ואימות, ללא התקנות:

```sh
node workout/island/design/tennis-motion-v4/tools/build.mjs
node workout/island/design/tennis-motion-v4/tools/measure.mjs
node workout/island/design/tennis-motion-v4/tools/capture.mjs
node workout/island/design/tennis-motion-v4/tools/finish.mjs
```

הצילום דורש Playwright, ‏Chromium ו־Pillow מותקנים. `PLAYWRIGHT_MODULE`, ‏`CHROMIUM_PATH` ו־`PYTHON` מאפשרים לשנות את הנתיבים. השרת נפתח בלולאה המקומית בלבד. כל בקשה מחוץ לו נחסמת ומתועדת. כלי האימות כותבים רק לתיקייה זו. לפני finish יש להריץ את פקודת הרגרסיות הרשומה ב־verification/validation.json ולשמור את הפלט ב־verification/regression.txt. גשרי C1 כלולים ב־`runtime/player.mjs`; תנועת השחקן ומגע הכדור נשארים באחריות המנוע, לפי INTEGRATION.

כלל הגבלת המשימה חל ביחס לעץ קומיט הבסיס. אין לעדכן CONTROL, תגי גרסה, נכסי המשחק או קבצים קיימים מחוץ לתיקייה זו.
