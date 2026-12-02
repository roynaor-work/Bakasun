# מעברי משחק באי

חבילת ממשק עצמאית לגרסה `island-v2-20261107-34`, בסיס `54a94b1c17751b88581f8c91a0cc8697e1498e49`. שער המצפן מקשר את אייקון המשחק במפת העיר לטעינה עם שחפית, לספירת 3–2–1 ולכוכבים ופרס.

## תצוגה מקומית

משורש הריפו הרץ שרת לולאה מקומית ופתח את דף התצוגה בדפדפן. בחר משחק ואז מעבר יחיד, או לחץ על ״כל הרצף״. לחיצה על סמל במפה מציגה את הרצף של אותו משחק.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

```text
http://127.0.0.1:8765/workout/island/design/game-transitions-v1/preview.html
```

`?gameTransitions=0` מציג את אותו דף עם החלפת סצנות ישירה. `prefers-reduced-motion: reduce` מכבה את המעברים המונפשים ומציג טעינה ותגמול באופן סטטי. המילוי בהדגמה מקבל ערכים מדומים והחבילה עצמה מקבלת התקדמות ממי שמפעיל אותה. שכבות המשחק הן איורים בלבד. תוויות עברית מופיעות במסגרות הבחירה וקריאת המסך.

## צילום ואימות

משורש הריפו, עם Chromium, מודול Python Playwright ו־FFmpeg שמותקנים מראש. כלי האימות פותחים שרת לולאה מקומית, ומונעים מהדפדפן לצאת לכתובת חיצונית. ההדגמה עצמה משתמשת בקבצים מקומיים ובממשקי דפדפן מובנים בלבד.

```sh
PYTHONDONTWRITEBYTECODE=1 python3 workout/island/design/game-transitions-v1/tools/capture.py /tmp/island-transition-clips --interval-ms 40
```

התיקייה שתבחר תקבל 5 סרטוני MP4 אילמים ותיקיית פריימים נפרדת לכל מעבר. ברירת המחדל היא דגימה לפי ציר הזמן של ה־CSS כל 40 מ״ש, בגודל דפדפן 844×660. ניתן לשנות את המידות באמצעות `--size 390 844`. צילום הטעינה כולל המתנה מדומה כדי להראות את מילוי הפס.

```sh
PYTHONDONTWRITEBYTECODE=1 python3 workout/island/design/game-transitions-v1/tools/measure.py /tmp/island-transitions-perf.json
PYTHONDONTWRITEBYTECODE=1 python3 workout/island/design/game-transitions-v1/tools/flow.py /tmp/island-transitions-flow.json
PYTHONDONTWRITEBYTECODE=1 python3 workout/island/design/game-transitions-v1/tools/verify-preview.py /tmp/island-preview-checks
```

- [תיעוד נקודות חיבור ודגל חזרה](INTEGRATION.md)
- [דוח מדידות ומגבלות](REPORT.md)
- [מקור הנכסים](LICENSE.md)
- [רצועת פריימים](verification/storyboard.webp)
- סרטונים קצרים לפי מעבר. [עיר למשחק](verification/enter.mp4), [טעינה](verification/load.mp4), [ספירה](verification/count.mp4), [סיום ופרס](verification/reward.mp4), [חזרה לעיר](verification/back.mp4).
