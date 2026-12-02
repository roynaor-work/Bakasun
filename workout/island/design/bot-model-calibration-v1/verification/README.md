# חומרי אימות

| קובץ | תוכן |
| --- | --- |
| `browser-fit.json` | תוצאות Chromium בתאי הכיול, לפי משחק, שלב, גיל וזרע |
| `browser-holdout.json` | תוצאות Chromium בתאים ובזרעים ששמורים לאימות |
| `model-hoops.json`, `model-tennis.json`, `model-fire.json` | תוצאות Node לפני הכיול ואחריו לפי אותו מפתח |
| `policy.sha256` | גיבוב קובצי המדיניות והמטריצה לפני קריאת תוצאות האימות של כל משחק. הנתיבים יחסיים לשורש הריפו |
| `calibration.test.mjs` | בדיקות Node לבניית סשנים, ציוד, שעון, החזרה למודל הקודם והערכת הפער |

רשומת דפדפן מכילה את תוצאת המנוע, שניות מדומות, שדות עזר וראיות לכך שהסשן נטען עם WebAssembly כבוי. בסוף כל קובץ נמצאת ביקורת נתיבי המשאבים לפי הקשר דפדפן. רשומות Node כוללות ערכי `before` ו־`after`, וזמן מחשוב מקומי `wallMs`. זמן המחשוב הושפע מריצות מקבילות ושמור לצורכי שחזור בלבד.

```sh
p=workout/island/design/bot-model-calibration-v1
sha256sum -c "$p/verification/policy.sha256"
node "$p/tools/compare.mjs" \
  --browser "$p/verification/browser-fit.json" --browser "$p/verification/browser-holdout.json" \
  --model "$p/verification/model-hoops.json" --model "$p/verification/model-tennis.json" \
  --model "$p/verification/model-fire.json"
```
