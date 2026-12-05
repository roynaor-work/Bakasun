# ליטוש תנועת שחקנים

בדיקת תנועה מבודדת לכדורגל ולכדורסל בגרסה `island-v2-20261107-37`, על בסיס `0a5f30dfc3375d7570a61f2c550cd281435b8bc2`.

המטרה היא לשפר את רציפות הריצה, העברת המשקל והמעבר בין פעולות, בעקבות המשוב של רועי. שכבת התצוגה תשמש להשוואה מעל `gaitV2` באמצעות `?gaitV3=1`. החיבור למשחקים יבוצע בנפרד בידי Claude.

- [דוח אבחון ומדידה](REPORT.md)
- [נקודות החיבור והחזרה לגרסה הקודמת](INTEGRATION.md)
- [כלי האימות](tools/)
- [נתוני המדידה וצילומי הפריימים](verification/)

## שחזור מקומי

הרץ משורש עותק הקוד של גרסה 37 עם Node, Chromium, Playwright ו־Python עם Pillow המותקנים מראש. אפשר להגדיר `GAIT_CHROME` לנתיב לדפדפן ו־`GAIT_PLAYWRIGHT` לנתיב המודול `index.mjs` של Playwright. במידת הצורך העבר `--root=...` לנתיב עותק המקור המלא של קומיט הבסיס.

```powershell
$gait = 'workout/island/design/gait-polish-v2'
$gaitRaw = Join-Path $env:TEMP 'bakasun-gait-v3-raw'
node --test "$gait/tools/layer.test.mjs"
node "$gait/tools/browser.mjs" "--out=$gaitRaw" --seeds=50 --seconds=18
node "$gait/tools/summarize.mjs" "$gaitRaw" "$gait/verification"
python "$gait/tools/contact_sheets.py" (Join-Path $gaitRaw 'captures.json') "$gait/verification"
```

ברירת המחדל מריצה את שני המשחקים ואת מסלולי ההשוואה והכיבוי. `--review=1` פותח חלון צפייה ומנגן את הדגימות בזמן אמת. כלי הדפדפן קורא קבצים מהדיסק, מזין אותם לדפדפן בזיכרון וחוסם בקשות חיצוניות ו־WASM. הצילומים הם תוצרי הרצה שנוצרו למשימה מתוך דמויות, קליפים וסביבות קיימים של המאגר. קובצי נכסים של המשחק נשארים במיקומם המקורי. [תיעוד מקורות ורישיונות של נכסי המשחק](../../ASSETS.md)
