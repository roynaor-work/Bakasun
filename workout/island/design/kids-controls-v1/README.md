# שליטת מגע לילדים בכדורסל ובכדורגל

חבילת ניסוי מקומית לגרסת `island-v2-20261107-34` בקומיט `54a94b1c17751b88581f8c91a0cc8697e1498e49`. ההצעה כוללת רפידה וכפתורים גדולים יותר, סף גרירה מותאם, חלונות קלט רחבים יותר וסיוע כיוון מדורג. הסימן לרפידה מצויר ב־CSS מקורי עם תוכן ריק. כל קובצי המסירה נמצאים בתיקייה זו.

| קובץ | שימוש |
|---|---|
| [REPORT.md](REPORT.md) | תוצאות מדידה, אומדנים ומגבלות |
| [INTEGRATION.md](INTEGRATION.md) | עוגנים לחיבור עתידי וכתובות הבדיקה |
| [controls.mjs](controls.mjs) | פרופיל גיל, מטרות מגע, חלונות וסיוע כיוון |
| [tools/overlay.mjs](tools/overlay.mjs) | הרכבת עותק הסשנים והמנועים בתיקייה זמנית |
| [verification/](verification/) | נתונים סינתטיים, צילומי מסך ובדיקות |

## שחזור מקומי

נדרשים Node.js, Python עם Playwright, Chromium ו־`libassimp.so.5` מותקנים מראש. הבדיקה קוראת את נכסי הריפו באמצעות יירוט הבקשות, ובמידת הצורך פורסת Draco עם ספריית המערכת. אין שרת רשת בהפעלה. הקבצים והתיקיות תחת `/tmp` הם פלט בדיקה.

```sh
p=workout/island/design/kids-controls-v1
node --test "$p/verification/controls.test.mjs"
node "$p/tools/bots.mjs" /tmp/kids-bots.json
python "$p/tools/browser.py" --out /tmp/kids-browser.json --shots /tmp/kids-screens
python "$p/tools/summarize-browser.py" /tmp/kids-browser.json
```

אפשר לבחור משחק אחד דרך `--games hoops` או `--games soccer`, ולהגביל את סימולציית הבוטים עם הארגומנט השלישי `tune` או `holdout`. לשימוש בדפדפן מותקן בנתיב אחר מציינים `CHROMIUM_PATH`.

קוד [הפענוח המקומי](tools/decode-draco.py) מקורו בענף הבוטים של אותו ריפו, בקומיט `c58394eb488221e6cf9a06a142ec0153b5ac5a71`. הצילומים הם תיעוד של הנכסים שכבר נטענים מהמשחק במצב בדיקה. הגרפיקה החדשה היא גבול וצל עדין ב־CSS.
