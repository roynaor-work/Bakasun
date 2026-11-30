# מקור ורישיונות

הציורים, המרקמים, הספרות הגיאומטריות, העיצוב, הקוד והתיעוד המקוריים בתיקייה זו מוקדשים לנחלת הכלל תחת **CC0-1.0**. במידה המותרת בחוק, מחבריהם מוותרים על זכויות יוצרים וזכויות נלוות בתוכן המקורי. נוסח הרישיון: [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode). הקישור הוא תיעוד רישוי בלבד; אין צורך לפתוח אותו בבנייה או בתצוגה.

| תוצר | מקור | רישיון |
|---|---|---|
| `textures/kit-*.png`, `.webp` | ציור פרוצדורלי מקורי ב־`tools/build_textures.py`: בד, פאנלים ופסים | CC0-1.0 |
| `textures/numbers.*`, `scoreboard.*` | ספרות גיאומטריות מקוריות; אין פונט מוטבע או פונט שנקרא בזמן ההפקה | CC0-1.0 |
| `textures/shoes.*`, `socks.*`, `skin-tones.*`, `hair-detail.*`, `fabric-normal.*` | צבעים, קווים ודוגמאות אנליטיות מקוריים באותו כלי | CC0-1.0 |
| `textures/parquet-*.png`, `.webp`, `court-markings.*` | סיבי עץ, קרשים וסימונים מקוריים; מידות הסימונים נקראו מהגדרות המגרש הקיים | CC0-1.0 |
| `textures/crowd.*`, `net.*` | 16 דמויות מאוירות מקוריות ורשת יהלומים גיאומטרית מקורית | CC0-1.0 |
| `tools/idle-pose.json` | עותק מדויק של `guard/close_guard` מתוך ספריית CC0 המתועדת `design/athlete-body-v2/runtime/hoops-v11.json`; כולל SHA-256 של המקור | CC0-1.0, נגזרת של המקור הקיים |
| `preview.*`, `tools/*.py`, `tools/*.mjs`, התיעוד ודוחות האימות | נוצרו במשימה זו | CC0-1.0 |
| `verification/*-front.png`, `*-back.png` | צילומי Chromium של המרקמים המקוריים על גופי CC0 קיימים | CC0-1.0 לתוכן הגרפי |

## תלויות שנקראות מהמאגר

קומיט המקור לכל התלויות: `6806a715a5507a62b6e07193e89c91b2519187be`. התלויות אינן מועתקות לתיקייה זו ואינן משתנות. SHA-256 שלהן נמדד ב־`verification/package.json`.

| קלט | תנאים ומקור מתועד |
|---|---|
| `assets/hoops-v241/body/models/{guard,wing,center}.glb` | עותקי הריצה של גוף CC0, ראו [athlete-body-v2/LICENSES.md](../athlete-body-v2/LICENSES.md). שם מתועדת שרשרת המקור ל־athlete-body-v1 ולגוף הקנוני. אין שינוי במיקומים, בשלד או במשקולות. |
| `assets/athlete-body-v22/hair/*.glb` | שמונת כובעי השיער הקיימים, CC0; שיתוף הכובעים ושרשרת המקור לגוף הקודם מתועדים ב־[athlete-body-v2/LICENSES.md](../athlete-body-v2/LICENSES.md). חיבור קשיח ל־Head הקיים. |
| `design/athlete-body-v2/runtime/hoops-v11.json` | מכיל `license: CC0-1.0` ו־sourceSha256 לכל קליפ. רישוי ושרשרת התנועה מתועדים ב־[athlete-body-v2/LICENSES.md](../athlete-body-v2/LICENSES.md), סעיף מקורות התנועה. נבחרה רק פוזת הגנה, ללא תיקון או המצאת תנועה. |
| `design/athlete-body-v2/runtime/motion.mjs` | כלי קריאת תנועה CC0 של חבילת הגוף, ללא שינוי |
| `minigames/athlete-body*.mjs`, `hoops-look-v249.mjs` | עזרי המאגר הקיימים ליצירה, שלד וסילוק משולשי עור מכוסים; נקראים כפי שהם. אין הקצאת רישיון חדשה לקובצי קוד קיימים. |
| `vendor/three.module.js`, `GLTFLoader.js`, `SkeletonUtils.js`, `BufferGeometryUtils.js` | Three.js, רישיון MIT הקיים במאגר; לא מועתקים או נארזים מחדש |

אין בחבילה תמונת מלאי, צילום אדם, נכס חיצוני שהורד, סימן מסחרי, שם מועדון, שם ליגה או לוגו. המספרים והצבעים בדויים וכלליים. הסוליות והפאנלים בנעליים מצוירים כצורות גיאומטריות כלליות. NumPy, Pillow, Playwright ו־Chromium הם כלי הפקה ובדיקה מותקנים, ואינם מופצים בחבילה.
