# שומר עדכון v25.9: מדידה לפני ואחרי

הכלים של Codex מ-`codex/offline-robustness-v1` (server, browser, scenarios), עם שלושה שינויים: הקומיטים מגיעים ממשתני סביבה, `measure.mjs` מודד את התוצאה בלי להניח מראש שהתרחיש נכשל, ו-`EXTRA_QUERY` מוסיף דגל לכתובת (`updateGuard=0`).

| קובץ | מה |
|---|---|
| `before.json` | main ‏(c9a1264, ‏-32) מול אותו עץ עם תג ‎-33 |
| `after.json` | הענף עם השומר (-32) מול אותו עץ עם תג ‎-33 |
| `flagoff.json` | הענף עם `?updateGuard=0` |

הגרסה ‎-33 נוצרת ב-`tools/bump.mjs` (קומיט זמני בלי ענף: כל קובץ טקסט שמזכיר את התג מקבל את ‎-33, והגיבובים במניפסט מתעדכנים).

```sh
node workout/island/verification/update-guard-v25-9/tools/bump.mjs "$PWD" <commit> island-v2-20261107-33
REPO=$PWD OLDER_VERSION=island-v2-20261107-32 CURRENT_VERSION=island-v2-20261107-33 OLDER_COMMIT=<commit> CURRENT_COMMIT=<bumped> \
  CHROMIUM_PATH=<chrome> OFFLINE_RESULTS=/tmp/out.json node workout/island/verification/update-guard-v25-9/tools/run.mjs
node workout/island/verification/update-guard-v25-9/tools/show.mjs /tmp/out.json
```

`tools/fp.mjs` משווה את טביעת האצבע של המטמון (מפתחות וגיבוב כל גוף) בין שלוש ההרצות.
