# ביקורת פתיחה ראשונה לגילי 6–8

[הדוח והממצאים](REPORT.md) · [נקודות החיבור להצעות](INTEGRATION.md) · [מדידות גולמיות](verification/screens.csv)

## שחזור

1. מתוך שורש הריפו בגרסה 41 הפעילו את שרת Python. ב־Windows השתמשו בפקודה `python` אם הכינוי `python3` אינו זמין.

```powershell
python -m http.server 8768 --bind 127.0.0.1 --protocol HTTP/1.1
```

2. הפעילו Chromium עם פרופיל חדש ויציאת אבחון מקומית. התאימו את נתיב הקובץ הבינרי לפי ההתקנה. בדוגמה שלהלן משתמשים ב־Chrome של Windows.

```powershell
& 'C:/Program Files/Google/Chrome/Application/chrome.exe' --headless=new --remote-debugging-port=9317 --user-data-dir="$env:TEMP/island-audit-chrome" --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader about:blank
```

3. מִתיקיית הביקורת הריצו את התרחיש ב־Node עם תמיכה מובנית ב־WebSocket. כל הרצה יוצרת הקשר גלישה חדש ומפעילה הקשות וגלילות מדומות. הצילומים והנתונים נכתבים ל־`verification/` כברירת מחדל. אפשר לקבוע יעד חדש עם `ISLAND_AUDIT_OUTPUT`.

```powershell
foreach ($view in 'landscape','portrait') {
  foreach ($route in 'common','soccer','streetSlam','tennis','alpineRush') {
    node tools/run.mjs $view $route
  }
}
node tools/summarize.mjs
```

הפקודות פונות ל־`http://127.0.0.1:8768/workout/island/`. אפשר להגדיר כתובת ויציאת אבחון דרך `ISLAND_AUDIT_URL` ו־`ISLAND_CHROME_PORT`.
