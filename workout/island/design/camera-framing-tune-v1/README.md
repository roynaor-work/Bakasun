# כוונון מסגור המצלמה בכדורגל ובכדורסל

חבילת תכנון ובדיקה עצמאית עבור `island-v2-20261107-35`. יעד המדידה במסך 844×390 הוא 66 פיקסלים לשחקן הפעיל בכדורסל ו־36 בכדורגל, תוך שמירת הכדור והשחקן בפריים. 390×844 נבדק בנפרד.

מקור התנועה הוא הקלטות כלי המדידה ב־`codex/camera-director-v1`. נקודת ההשוואה לחיבור היא `claude/wire-frame-camera-v25-12`. ההתקנה במשחק מיועדת ל־Claude באמצעות הוראות החיבור בחבילה.

- [דוח מדידה](REPORT.md) עם תוצאות ההקלטות, תוצאות הדפדפן וגבולות האימות.
- [הוראות חיבור](INTEGRATION.md) עם דגלי ניסוי וחזרה, ושני קובצי patch לענף החיבור.
- [מקורות ורישיונות](verification/SOURCES.md).

## שחזור מקומי

הפקודות מניחות ששלושת הקומיטים ב־[מקורות הבדיקה](verification/SOURCES.md) זמינים ב־Git המקומי. צילום הדפדפן דורש Chromium, ‏Python עם Playwright ו־Pillow. המדידה המספרית דורשת Node. כל הקלט מגיע מהמאגר המקומי או מתוצרי כלי הבדיקה. דפי הבדיקה מסופקים ביירוט בקשות של Playwright כאשר הדפדפן במצב offline.

```bash
pkg=workout/island/design/camera-framing-tune-v1
node --test "$pkg/tools/framing.test.mjs"
node "$pkg/tools/measure.mjs" > /tmp/camera-tune-recordings.json
python "$pkg/tools/browser.py" --mode shadow --out /tmp/camera-tune-shadow
python "$pkg/tools/browser.py" --mode framing --out /tmp/camera-tune-framing
```

הכלי `measure.mjs` מחשב את כל 100 המשחקים כברירת מחדל. `CAMERA_TUNE_GAMES=3` מגביל לשלושה זרעים מכל משחק לצורך אבחון קצר. אפשר להגדיר `CAMERA_TUNE_STRATEGY=events,tuned-no-hold` לצורך השוואת השהיית המסגור הרחב באותו פותר.
