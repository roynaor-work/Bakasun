# צילומי מסך ואימות מקומי

| קובץ | מה מופיע |
| --- | --- |
| [01-village.webp](01-village.webp) | כפר קטן |
| [02-town.webp](02-town.webp) | עיירה |
| [03-city.webp](03-city.webp) | עיר |
| [04-large-city.webp](04-large-city.webp) | עיר גדולה |
| [05-metropolis.webp](05-metropolis.webp) | מטרופולין |
| [06-transition-glow.webp](06-transition-glow.webp) | הבזק במגרש המיועד להיכל התרבות, 100 מ״ש מתחילת המעבר |
| [07-transition-build.webp](07-transition-build.webp) | היכל התרבות במהלך החשיפה, 240 מ״ש מתחילת שלב הבנייה |
| [08-metropolis-390x844.webp](08-metropolis-390x844.webp) | תצוגה ברוחב 390 פיקסלים עם העדפת תנועה מופחתת |
| [measurements.json](measurements.json) | מידות, משקל ו־SHA-256 לכל נכס, תוצאות דפדפן וזמני האנימציות |

להרצה מתוך תיקיית החבילה נדרשים Python, Pillow, Playwright ו־Chromium מותקנים מקומית. הסקריפט טוען קבצים מהדיסק באמצעות יירוט הבקשות לפני יציאה לרשת ומייצא מחדש את הצילומים ואת קובץ המדידות. אפשר להגדיר נתיב לדפדפן בעזרת `CITY_CHROMIUM`.

```sh
python3 tools/verify.py
```
