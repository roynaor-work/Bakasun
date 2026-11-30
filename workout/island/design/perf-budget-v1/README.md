# תקציבי ביצועים לאי

הבדיקה מיועדת לקומיט 6806a715a5507a62b6e07193e89c91b2519187be. אפשר להשתמש בהתקנות מקומיות קיימות של Node.js, Chromium ו־Playwright.

    node workout/island/design/perf-budget-v1/tools/measure.mjs
    node workout/island/design/perf-budget-v1/tools/assets.mjs

אפשר להגדיר PLAYWRIGHT_MODULE ו־CHROMIUM_PATH. תוצאות ברירת המחדל נשמרות ב־verification. דפדפן המדידה קורא קבצים מקומיים דרך יירוט בקשות, ללא שרת או CDN. הרצת WASM מושבתת.
