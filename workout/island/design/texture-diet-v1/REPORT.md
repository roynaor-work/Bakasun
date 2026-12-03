# דוח מדידת צמצום טקסטורות

בסיס: `54a94b1c17751b88581f8c91a0cc8697e1498e49` מתוך `main`. גרסה: `island-v2-20261107-34`. תאריך: 02.12.2026.
ענף: `codex/texture-diet-v1`. כל השינויים הם קבצים חדשים בחבילה זו. אין חיבור לאפליקציה.

## תוצאה נמדדת

נוצרו 258 קובצי החלפה, ללא שינוי מקור. הסכום כולל קובצי GLB שנארזו בפועל עם תמונות חלופיות; אינו מחבר שוב את התמונות המוטמעות לסכום המכולות.

| מדידה | בתים | אחוז מבסיס המדידה |
|---|---|---|
| כל הקבצים הייחודיים שבמניפסט | 117,494,555 | 100% |
| מדד assetsMb הרשמי, איחוד games בלבד | 101,683,460 | 96.973 MiB מול תקרה 98 |
| אותו מדד אחרי ההחלפות שנוצרו, לפני חיבור | 94,708,425 | 90.321 MiB, חישוב מתוך הקבצים |
| מתוכם נכסים תחת assets ו־design | 106,772,541 | 100% מהנכסים |
| תמונות רסטר, נפרדות ומוטמעות | 27,540,195 | בתים של מטעני תמונה בלבד |
| חיסכון בתמונות נפרדות | 2,365,604 | נכלל בסכום הכולל |
| חיסכון בקובצי GLB שלמים | 4,642,980 | נכלל בסכום הכולל |
| חיסכון כולל בקבצים שנוצרו | 7,008,584 | 5.965% מכל החבילה; 6.564% מהנכסים |
| גודל מניפסט לאחר החלפות, אילו יחוברו | 110,485,971 | חישוב מן הבתים שנמדדו |

החיסכון הוא הפרש קובצי המקור מול התוצרים, לפני ZIP/HTTP. פירוט נפרד של שינוי במטען התמונה, BIN ו־JSON/מטא־דאטה נמצא ב־`verification/containers.json`. אריזת JSON מחדש עשויה לצמצם רווחים או להוסיף תקורת `EXT_texture_webp`; הסכום הכולל כולל את ההפרש הסופי בפועל. אלו אינם נתוני הורדה, RAM, FPS או זמן טעינה. MB = מיליון בתים; MiB = 1,048,576 בתים. החבילה הקיימת נמדדה כ־112.052 MiB. מדד `assetsMb<98` ב־`tests/island-offline.test.mjs` הוא איחוד רשימות `games` בלבד, ללא `core`/`shell`, ביחידות MiB. הוא שונה מסך נתיבי assets/design. השורה החזויה משתמשת בדיוק באותו איחוד ובגדלי התוצרים, ועדיין צריך להריץ את כלי התקציב אחרי החיבור; לא הוחלף כאן מניפסט ולא נמדדה חבילת חנות.

## כיסוי

- 814 שורות במלאי: 450 תמונות רסטר מופצות, 217 קובצי SVG מופצים, והיתר קבצי assets שאינם במניפסט או תלות חיצונית למניפסט.
- הסריקה עוברת על כל התמונות וקובצי המודלים ב־`assets/`, ועל תמונות ומודלים ב־`design/` שמחוברים דרך `core`, `shell` ו־`games`. מפענחת תמונות GLB מ־bufferView, הפניות מקומיות ו־data URI. מודלים ללא תמונות נסרקו ואינם מוסיפים שורת תמונה.
- הפניות חוזרות לקובץ תמונה נפרד נספרות פעם אחת. תמונה שמוטמעת בכמה GLB נספרת בכל מכולה, כי הבתים אכן חוזרים בחבילת הריצה.
- ארבע הפניות מילוליות לאטלס חסר מנותבות בקוד הקיים אל `assets/athlete-body-v22/textures/athlete-atlas.png`. הניתוב זוהה מתוך `hoops-body-v2.mjs` ו־`athlete-body-v2.mjs`; אינו ממצא של קובץ חסר בזמן ריצה.
- עשר תמונות של `assets/athlete/athlete.glb` נמצאות בדיסק אך אינן במניפסט. הן מופיעות במלאי ואינן נכללות בחיסכון. לא אומת שימוש בהן במשחק.

## שיטת איכות

Pillow 12.3.0, NumPy 2.3.5, SciPy 1.17.0; ספריות native: {"webp": "1.6.0", "jpg": "6.2", "zlib": "1.3.1"}. לא הותקנו כלים ולא הורדו נכסים. ריצת ההפקה האחרונה השתמשה ב־373 תוצאות מטמון וביצעה 0 חיפושי קידוד חדשים; הציונים במטמון נמדדו בריצות המקומיות הקודמות. האימות החוזר מפענח ומשווה שוב את כל ההמלצות ללא שימוש במטמון ציוני SSIM. המדידה והיצירה אינן משתמשות ברשת או ב־WASM.

SSIM נמדד בפועל מול התמונה המקורית, בחלון אחיד 7×7, שונות וקווריאנס של מדגם, טווח נתונים 255, K1=0.01, K2=0.03. נחתכים 3 פיקסלים בגבולות החישוב. הערך הקובע הוא מינימום ממוצעי ערוצי RGBA, ובתמונה שקופה גם RGB לאחר הרכבה על שחור ולבן. כך ערוץ פגוע אינו נבלע בממוצע הערוצים. בדיקה נפרדת משווה את המימוש לחישוב ישיר של חלונות. זהו SSIM מרחבי של הפיקסלים, ללא הדמיית חומר או תפיסה במשחק.

חלופות הקטנה ל־75% ול־50% מוגדלות בחזרה לממדי המקור ב־Lanczos ורק אז נמדדות. אין מדידה שמקטינה גם את המקור ומסתירה אובדן פרטים. נבדקו WebP ללא אובדן, PNG ממוטב, WebP באיכויות 100/95/85 ברזולוציה מלאה ו־95 בהקטנות, ו־JPEG באיכות 95 ללא תת־דגימת צבע. JPEG נבחן ברזולוציה מלאה ורק כשהאלפא אטום. איכות WebP ללא אובדן היא 60 לצורך מאמץ המקודד בלבד, עם `exact=True`; אין אובדן פיקסלים.

מפות נורמל, חספוס, מתכת, חסימה ומסכות נשמרות באותה רזולוציה ובפיקסלים זהים. התפקיד מזוהה גם מחומרי glTF, ונורמל שמוטמע תחת שם כללי אינו מטופל כתמונת צבע. כל צרכן של אותו מטען תמונה יורש את המדיניות המחמירה. ICC נשמר; תמונות עם EXIF או אנימציה נשארות כפי שהן.

נמדדו 3,352 חלופות על 373 מטענים ייחודיים. ציון שנמדד משמש גם מופעים זהים ב־SHA-256 ובאותה מדיניות חומר. הטבלה מכילה 4,040 שורות חלופה לפי כל מופעי התמונות; 1,746 נפסלו בגלל SSIM נמוך מ־0.98. 300 מופעים קיבלו חלופה קטנה יותר. SSIM הקטן ביותר מבין ההמלצות שנבחרו: **0.980037178**. ערך מתחת ל־0.98 אינו נבחר גם אם החיסכון גדול. לחלופה שנפסלת אפשר לעצור אחרי ערוץ שנמדד מתחת לסף, כי המינימום בהכרח נמוך ממנו. במקרה כזה `ssim_is_exact=False` בטבלת הניסויים והציון הוא גבול עליון נמדד לערך המינימום, לא ערכו המדויק. כל ציון של חלופה מאושרת מחושב על כל הערוצים. התוצרים והציונים נבדקים שוב ב־`tools/verify.py`.

PNG, JPEG ו־WebP הם הפורמטים המוצעים; שלושתם נתמכים ב־Safari של iOS 15 ומעלה. לא מוצעים AVIF, KTX2, Basis או JPEG XL. החלפת תמונה מוטמעת ב־WebP מעדכנת גם `EXT_texture_webp` ב־GLB. נתמך במטען המקומי; טעינה של המכולות החלופיות ב־Safari אמיתי לא נבדקה.

## הקבצים בעלי החיסכון הגדול ביותר

הטבלה הבאה היא לפי מטען תמונה. לחיבור יש לבדוק גם את גודל המכולה בטבלה שאחריה. `#image=N` הוא האינדקס בתוך GLB, ואינו נתיב לקובץ נפרד.

| תמונה | בתים במקור | בתים בתוצר | חיסכון | הצעה | SSIM |
|---|---|---|---|---|---|
| `design/hoops-v5/models/crowd.glb#image=0` | 683,028 | 211,238 | 471,790 | webp_95_s1 | 0.990928 |
| `assets/athlete-body-v22/textures/athlete-atlas.png` | 474,663 | 84,532 | 390,131 | webp_95_s1 | 0.984589 |
| `assets/hoops-tall/center.glb#image=0` | 402,004 | 105,192 | 296,812 | webp_95_s1 | 0.988730 |
| `assets/hoops-tall/guard.glb#image=0` | 402,004 | 105,192 | 296,812 | webp_95_s1 | 0.988730 |
| `assets/hoops-tall/wing.glb#image=0` | 402,004 | 105,192 | 296,812 | webp_95_s1 | 0.988730 |
| `assets/alpine-v7/characters/ski-male-lod1.glb#image=0` | 299,226 | 5,536 | 293,690 | webp_85_s1 | 0.989062 |
| `assets/alpine-v7/characters/ski-male-lod2.glb#image=0` | 299,226 | 5,536 | 293,690 | webp_85_s1 | 0.989062 |
| `assets/alpine-v7/characters/ski-male.glb#image=0` | 299,226 | 5,536 | 293,690 | webp_85_s1 | 0.989062 |
| `assets/hoops-v241/referee/referee.glb#image=0` | 308,284 | 52,086 | 256,198 | webp_95_s1 | 0.982164 |
| `assets/soccer-v24/pitch/atlas.png` | 398,211 | 173,612 | 224,599 | webp_lossless_s1 | 1.000000 |
| `assets/game-naval/fx/sonar-ring.png` | 253,132 | 63,244 | 189,888 | webp_lossless_s1 | 1.000000 |
| `assets/game-naval/fx/underwater-explosion.png` | 388,121 | 275,832 | 112,289 | webp_lossless_s1 | 1.000000 |
| `assets/game-naval/fx/bubble-trail.png` | 163,306 | 64,930 | 98,376 | webp_lossless_s1 | 1.000000 |
| `assets/game-naval/models/naval_atlas_1024.png` | 102,891 | 5,104 | 97,787 | webp_95_s0.5 | 0.982443 |
| `assets/hoops-v7/c.glb#image=1` | 214,782 | 138,704 | 76,078 | webp_lossless_s1 | 1.000000 |
| `assets/hoops-v7/pf.glb#image=1` | 214,782 | 138,704 | 76,078 | webp_lossless_s1 | 1.000000 |
| `assets/hoops-v7/pg.glb#image=1` | 214,782 | 138,704 | 76,078 | webp_lossless_s1 | 1.000000 |
| `assets/hoops-v7/sf.glb#image=1` | 214,782 | 138,704 | 76,078 | webp_lossless_s1 | 1.000000 |
| `assets/hoops-v7/sg.glb#image=1` | 214,782 | 138,704 | 76,078 | webp_lossless_s1 | 1.000000 |
| `assets/fire-v7/particles/steam-256.png` | 86,101 | 19,154 | 66,947 | webp_95_s1 | 0.990114 |

### קובצי GLB בעלי החיסכון הגדול ביותר

| קובץ | מקור | תוצר | חיסכון |
|---|---|---|---|
| `design/hoops-v5/models/crowd.glb` | 1,029,776 | 558,060 | 471,716 |
| `assets/hoops-tall/center.glb` | 699,612 | 402,800 | 296,812 |
| `assets/hoops-tall/guard.glb` | 699,620 | 402,808 | 296,812 |
| `assets/hoops-tall/wing.glb` | 699,616 | 402,804 | 296,812 |
| `assets/alpine-v7/characters/ski-male-lod1.glb` | 753,016 | 459,420 | 293,596 |
| `assets/alpine-v7/characters/ski-male-lod2.glb` | 722,028 | 428,432 | 293,596 |
| `assets/alpine-v7/characters/ski-male.glb` | 794,424 | 500,828 | 293,596 |
| `assets/hoops-v241/referee/referee.glb` | 562,524 | 306,432 | 256,092 |
| `assets/hoops-v7/c.glb` | 970,800 | 894,756 | 76,044 |
| `assets/hoops-v7/pf.glb` | 975,308 | 899,264 | 76,044 |
| `assets/hoops-v7/pg.glb` | 972,668 | 896,624 | 76,044 |
| `assets/hoops-v7/sf.glb` | 997,104 | 921,060 | 76,044 |
| `assets/hoops-v7/sg.glb` | 989,664 | 913,624 | 76,040 |
| `assets/fire-v7/models/apartment-burning-lod.glb` | 87,852 | 37,180 | 50,672 |
| `assets/fire-v7/models/apartment-burning.glb` | 106,408 | 55,736 | 50,672 |

## כפילויות, בנפרד מסכום החיסכון

זוהו 20 קבוצות של תמונות בעלות תוכן RGBA ופרופיל ICC זהים ובאותם ממדים, וכן SVG זהים בבתים אם יש כאלה. `pixel_sha256` כולל ממדים, פיקסלים מפוענחים ופרופיל ICC זהה; `sha256` מתעד גם זהות של קובץ מקודד. אין זיהוי עמום של תמונות דומות.

סך מטעני התמונות שאפשר עקרונית להימנע מלשכפל **לאחר** הדחיסה הוא 1,888,850 בתים. מספר זה הוא גבול עליון מחושב מתוך מדידות, ואינו חיסכון ממומש או תוספת לסכום הכולל. שיתוף טקסטורה בין GLB דורש שינוי הפניות, המניפסט והמטען, ומוסיף תקורת נתיב ומכולה. הוא עשוי גם לשנות מאפייני טעינה ומטמון. כלי ההפקה שומר כל GLB עצמאי ואינו מממש שיתוף.

הקבוצות המלאות: `verification/duplicates.json`. דוגמאות גדולות:

| מקור משותף אפשרי | מספר מופעים | גבול עליון נוסף אחרי דחיסה |
|---|---|---|
| `assets/hoops-v7/c.glb#image=1` | 5 | 554,816 |
| `assets/fire-v7/models/apartment-burning-lod.glb#image=0` | 23 | 515,262 |
| `assets/hoops-tall/center.glb#image=0` | 3 | 210,384 |
| `design/hoops/lod/hoops-big-lod.glb#image=4` | 4 | 147,738 |
| `assets/models/adult-man-512.glb#image=0` | 2 | 102,457 |
| `assets/models/adult-woman-512.glb#image=0` | 2 | 88,305 |
| `design/hoops/lod-v4/hoops-v4-c-lod.glb#image=4` | 5 | 52,448 |
| `design/hoops/lod-v4/hoops-v4-c-lod.glb#image=0` | 2 | 31,668 |
| `design/hoops/lod-v4/hoops-v4-c-lod.glb#image=2` | 5 | 27,544 |
| `assets/soccer-v7/goalkeeper-far.glb#image=0` | 2 | 26,316 |## תוצאות אימות

- בדיקות הכלים: 9 עברו, 0 נכשלו.
- פענוח והשוואה חוזרים: 300 תמונות, 228 זוגות ייחודיים; SSIM מינימלי 0.980037178.
- 86 קובצי GLB נבנו מחדש. 1724 מקטעי bufferView שאינם תמונה ו־15 זרמי meshopt נשארו זהים בבתים. אינדקסי התמונות וה־samplers של הטקסטורות נשמרו. לא נעשה פענוח גאומטריה.
- שני גיליונות: 40 מופעי תמונה פוענחו; אין שגיאות JavaScript ואין בקשות חיצוניות. עשר הדוגמאות נצפו, והתצפיות ב־`verification/VISUAL.md`.
- `npm test` ב־Node v24.19.0: 4,918 עברו, 1 נכשל, 123 דולגו. הריצה הכללית אינה ירוקה בברירת המחדל של הסביבה. הכשל ב־`tests/workout-camera-v1.test.mjs:208` הוא ציפייה ל־`# pass 140` מול פלט reporter שמכיל `ℹ pass 140`; כל 140 הבדיקות הפנימיות עברו. קובץ הבדיקה זהה לבסיס, blob `9e391f05e7256dc4b23196b423bac15051211671`.
- אותה מעטפת, בהרצה ממוקדת עם `NODE_OPTIONS=--test-reporter=tap`: 16 עברו, 0 נכשלו. לא נערך קובץ קיים. לא בוצעה ריצה מלאה נוספת עם שינוי ה־reporter.

היומנים ו־`verification/test-results.json` מצורפים. בדיקת תחום השינויים אישרה תוספות בלבד בתיקיית החבילה.



## בדיקה חזותית וצילומים

`verification/gallery.html` מכיל את עשר תמונות הרסטר הגדולות ביותר שבמניפסט, לפי מספר בתים של התמונה עצמה, כולל כפילויות. לכל אחת מוצגים מקור ותוצר, ותקריב מרכז ברזולוציית המקור. תמונה שההמלצה עבורה היא לשמור על המקור מוצגת בשני הצדדים. נוצרו שני צילומי Chromium מקומיים עם חמישה זוגות בכל צילום. הצילומים מתעדים דוגמאות של טקסטורות, ולא סצנות משחק.

- [דוגמאות 1–5](verification/top10-1.png)
- [דוגמאות 6–10](verification/top10-2.png)

תיעוד התצפיות לאחר פתיחת הצילומים: `verification/VISUAL.md`. אין הסקת איכות חזותית אוטומטית מערך SSIM. שדות `captures.json` מתעדים פענוח מוצלח, גרסת הדפדפן, שגיאות ובקשות חיצוניות.

## נמדד מול הערכה ומה לא נבדק

| נמדד בפועל | אינו נמדד או דורש חיבור |
|---|---|
| בתים, ממדים, פורמט, אלפא, חתימות ופיקסלים | קצב פריימים, RAM וזמן פענוח במכשיר חלש |
| SSIM לכל חלופה שנבדקה ולכל המלצה נבחרת | הערכת מראה של חומר, תאורה, mipmaps ו־UV לאחר שינוי |
| גודל GLB שנוצר ופענוח תמונותיו | פענוח גאומטריית Draco/meshopt או הרצת GLB במשחק |
| זהות זרמי גאומטריה, אנימציה ונתונים שאינם תמונה | Safari ב־iPhone, מסכי Retina ומכשירי Android חלשים |
| השוואות מצולמות של עשר התמונות הגדולות | בחינה חזותית של כל יתר התמונות |
| רשומות סטטיות מתוך offline-manifest | תמונות שנוצרות בקנבס בזמן ריצה, קלט משתמש, קבצים מחוץ לאי או design שאינו מחובר |
| כפילות תוכן מדויקת | חיסכון ממומש משיתוף בין מודלים או דחיסת ZIP של חבילת חנות |

קובצי SVG נשארים וקטוריים; אנימציות, טקסט, סגנונות ותלויות פנימיות שלהם לא שונו. לא חושב עבורם SSIM מרוסטר. קבצים שאינם במניפסט סומנו `outside_offline_set` ולא קיבלו הצעת דחיסה. מקורות ורישיונות קיימים מתועדים ב־`LICENSES.md` וב־`verification/provenance.csv`; לא בוצעה בדיקת רישיונות מול האינטרנט.

## מסירה לחיבור

הפקת עותקים: `tools/materialize.py` יוצרת `replacements.zip` בתוך החבילה, ובתוכה נתיבי הקבצים החלופיים. זו תצורת מסירה קומפקטית שמונעת מאות קבצים נפרדים בתיקיית הבדיקה. `candidates.zip` שומר מטעני תמונה ייחודיים; כל תוכן ניתן לאימות מול חתימות ותוכנית המדידה. שני הארכיונים אינם נטענים באפליקציה. מספר חברי ארכיון אינו מספר קובצי החבילה בריפו.

Claude יחבר אחרי בדיקה מאחורי דגל: להחיל רק חלופות מאושרות; לעדכן הפניות לפורמטים ולממדים החדשים; לבדוק שפה ו־UV; לבנות מחדש מניפסט וגיבובים; להריץ תקציב נכסים, בדיקות אופליין ובדיקת iOS 15 ומכשיר חלש. לא למחוק מקורות במסגרת החבילה הזו.

## טבלת מדידה מלאה

קובץ המכונה המלא: `verification/inventory.csv`. כל החלופות, גם אלה שנפסלו: `verification/trials.csv`. להלן כל שורות המלאי; `לא נבדק` פירושו שהקובץ אינו בתחום המופץ, ו־`וקטור` מציין SVG שלא רוסטר.

| קובץ או תמונה מוטמעת | מופץ | בתים | ממדים | פורמט | הצעה | תוצר | חיסכון | SSIM |
|---|---|---|---|---|---|---|---|---|
| `assets/alien-look-v1/copper-eclipse-background.svg` | כן | 9,621 | 844×390 | SVG | keep_vector | 9,621 | 0 | וקטור |
| `assets/alien-look-v1/copper-eclipse-texture.svg` | כן | 2,569 | 160×96 | SVG | keep_vector | 2,569 | 0 | וקטור |
| `assets/alien-v24/pickup-burst.png` | כן | 56,484 | 768×128 | PNG | webp_95_s1 | 25,884 | 30,600 | 0.984450 |
| `assets/alien-v24/vulcan-magazine.png` | כן | 9,909 | 96×96 | PNG | webp_lossless_s1 | 8,628 | 1,281 | 1.000000 |
| `assets/alien-v25/impact-256.png` | כן | 44,149 | 256×256 | PNG | webp_lossless_s1 | 37,102 | 7,047 | 1.000000 |
| `assets/alien-v25/muzzle-256.png` | כן | 28,196 | 256×256 | PNG | keep_original | 28,196 | 0 | 1.000000 |
| `assets/alien-v25/plasma-256.png` | כן | 20,207 | 256×256 | PNG | webp_lossless_s0.75 | 11,942 | 8,265 | 0.981225 |
| `assets/alien-v25/steam-256.png` | כן | 11,101 | 256×256 | PNG | webp_85_s1 | 5,008 | 6,093 | 0.989526 |
| `assets/alpine-runner-themes-v2/aurora/parallax/foothills.webp` | כן | 26,518 | 1536×512 | WEBP | webp_85_s1 | 23,786 | 2,732 | 0.995931 |
| `assets/alpine-runner-themes-v2/aurora/parallax/ridges.webp` | כן | 25,936 | 1536×512 | WEBP | webp_85_s1 | 23,252 | 2,684 | 0.995362 |
| `assets/alpine-runner-themes-v2/aurora/parallax/sky.webp` | כן | 8,550 | 1536×512 | WEBP | webp_95_s0.5 | 6,648 | 1,902 | 0.985875 |
| `assets/alpine-runner-themes-v2/forest/parallax/foothills.webp` | כן | 40,454 | 1536×512 | WEBP | webp_85_s1 | 37,060 | 3,394 | 0.997101 |
| `assets/alpine-runner-themes-v2/forest/parallax/ridges.webp` | כן | 28,874 | 1536×512 | WEBP | webp_85_s1 | 26,464 | 2,410 | 0.995860 |
| `assets/alpine-runner-themes-v2/forest/parallax/sky.webp` | כן | 6,266 | 1536×512 | WEBP | webp_95_s0.5 | 4,472 | 1,794 | 0.989280 |
| `assets/alpine-runner-themes-v2/frozen-lava/parallax/foothills.webp` | כן | 22,302 | 1536×512 | WEBP | webp_85_s1 | 19,656 | 2,646 | 0.995230 |
| `assets/alpine-runner-themes-v2/frozen-lava/parallax/ridges.webp` | כן | 30,074 | 1536×512 | WEBP | webp_85_s1 | 26,752 | 3,322 | 0.990948 |
| `assets/alpine-runner-themes-v2/frozen-lava/parallax/sky.webp` | כן | 6,816 | 1536×512 | WEBP | webp_95_s0.5 | 5,134 | 1,682 | 0.989682 |
| `assets/alpine-runner-themes-v2/ice/parallax/foothills.webp` | כן | 22,210 | 1536×512 | WEBP | webp_85_s1 | 19,148 | 3,062 | 0.995398 |
| `assets/alpine-runner-themes-v2/ice/parallax/ridges.webp` | כן | 32,050 | 1536×512 | WEBP | webp_85_s1 | 28,302 | 3,748 | 0.992485 |
| `assets/alpine-runner-themes-v2/ice/parallax/sky.webp` | כן | 5,892 | 1536×512 | WEBP | webp_95_s0.5 | 4,400 | 1,492 | 0.991073 |
| `assets/alpine-runner-themes-v2/summit/parallax/foothills.webp` | כן | 23,140 | 1536×512 | WEBP | webp_85_s1 | 20,406 | 2,734 | 0.995208 |
| `assets/alpine-runner-themes-v2/summit/parallax/ridges.webp` | כן | 32,134 | 1536×512 | WEBP | webp_85_s1 | 28,620 | 3,514 | 0.992738 |
| `assets/alpine-runner-themes-v2/summit/parallax/sky.webp` | כן | 6,218 | 1536×512 | WEBP | webp_95_s0.5 | 4,452 | 1,766 | 0.989915 |
| `assets/alpine-runner-themes-v2/village/parallax/foothills.webp` | כן | 29,118 | 1536×512 | WEBP | webp_85_s1 | 25,448 | 3,670 | 0.994534 |
| `assets/alpine-runner-themes-v2/village/parallax/ridges.webp` | כן | 29,044 | 1536×512 | WEBP | webp_85_s1 | 26,164 | 2,880 | 0.992794 |
| `assets/alpine-runner-themes-v2/village/parallax/sky.webp` | כן | 6,040 | 1536×512 | WEBP | webp_95_s0.5 | 4,656 | 1,384 | 0.989123 |
| `assets/alpine-runner/content/effects/powder-particle.png` | כן | 1,370 | 64×64 | PNG | webp_lossless_s1 | 734 | 636 | 1.000000 |
| `assets/alpine-runner/themes/01-pine/textures/sky.png` | כן | 33,648 | 2048×1024 | PNG | webp_lossless_s1 | 13,394 | 20,254 | 1.000000 |
| `assets/alpine-runner/themes/02-ice/textures/sky.png` | כן | 37,827 | 2048×1024 | PNG | webp_lossless_s1 | 16,362 | 21,465 | 1.000000 |
| `assets/alpine-runner/themes/03-volcano/textures/sky.png` | כן | 29,980 | 2048×1024 | PNG | webp_lossless_s1 | 10,574 | 19,406 | 1.000000 |
| `assets/alpine-runner/themes/04-aurora/textures/sky.png` | כן | 41,408 | 2048×1024 | PNG | webp_lossless_s1 | 17,594 | 23,814 | 1.000000 |
| `assets/alpine-runner/themes/05-village/textures/sky.png` | כן | 32,912 | 2048×1024 | PNG | webp_lossless_s1 | 13,128 | 19,784 | 1.000000 |
| `assets/alpine-runner/themes/06-summit/textures/sky.png` | כן | 33,354 | 2048×1024 | PNG | webp_lossless_s1 | 11,430 | 21,924 | 1.000000 |
| `assets/alpine-rush/alpine-dusk-v5.webp` | לא | 313,734 | 2172×724 | WEBP | outside_offline_set | 313,734 | 0 | לא נבדק |
| `assets/alpine-rush/alpine-panorama.webp` | לא | 326,326 | 2172×724 | WEBP | outside_offline_set | 326,326 | 0 | לא נבדק |
| `assets/alpine-rush/athlete.glb#image=0` | לא | 365,808 | 1024×1024 | JPEG | outside_offline_set | 365,808 | 0 | לא נבדק |
| `assets/alpine-rush/athlete.glb#image=1` | לא | 296,774 | 1024×1024 | JPEG | outside_offline_set | 296,774 | 0 | לא נבדק |
| `assets/alpine-rush/granite-v5.webp` | כן | 443,746 | 1024×1024 | WEBP | keep_original | 443,746 | 0 | 1.000000 |
| `assets/alpine-rush/qa-gameplay-20261031/ski-390x844.png` | לא | 313,134 | 390×844 | PNG | outside_offline_set | 313,134 | 0 | לא נבדק |
| `assets/alpine-rush/qa-gameplay-20261031/ski-844x390.png` | לא | 386,556 | 844×390 | PNG | outside_offline_set | 386,556 | 0 | לא נבדק |
| `assets/alpine-rush/qa-integration-20261030/stage1-390x844.png` | לא | 274,860 | 390×844 | PNG | outside_offline_set | 274,860 | 0 | לא נבדק |
| `assets/alpine-rush/qa-integration-20261030/stage1-844x390.png` | לא | 365,389 | 844×390 | PNG | outside_offline_set | 365,389 | 0 | לא נבדק |
| `assets/alpine-rush/qa-integration-20261030/stage2-390x844.png` | לא | 346,120 | 390×844 | PNG | outside_offline_set | 346,120 | 0 | לא נבדק |
| `assets/alpine-rush/qa-integration-20261030/stage2-844x390.png` | לא | 447,436 | 844×390 | PNG | outside_offline_set | 447,436 | 0 | לא נבדק |
| `assets/alpine-rush/qa-integration-20261030/stage3-390x844.png` | לא | 349,086 | 390×844 | PNG | outside_offline_set | 349,086 | 0 | לא נבדק |
| `assets/alpine-rush/qa-integration-20261030/stage3-844x390.png` | לא | 449,674 | 844×390 | PNG | outside_offline_set | 449,674 | 0 | לא נבדק |
| `assets/alpine-rush/qa-integration-20261030/stage4-390x844.png` | לא | 346,089 | 390×844 | PNG | outside_offline_set | 346,089 | 0 | לא נבדק |
| `assets/alpine-rush/qa-integration-20261030/stage4-844x390.png` | לא | 446,565 | 844×390 | PNG | outside_offline_set | 446,565 | 0 | לא נבדק |
| `assets/alpine-rush/qa-integration-20261030/stage5-390x844.png` | לא | 332,698 | 390×844 | PNG | outside_offline_set | 332,698 | 0 | לא נבדק |
| `assets/alpine-rush/qa-integration-20261030/stage5-844x390.png` | לא | 414,113 | 844×390 | PNG | outside_offline_set | 414,113 | 0 | לא נבדק |
| `assets/alpine-rush/qa-integration-20261030/stage5-intro-390x844.png` | לא | 124,474 | 390×844 | PNG | outside_offline_set | 124,474 | 0 | לא נבדק |
| `assets/alpine-rush/qa-integration-20261030/stage5-intro-844x390.png` | לא | 201,007 | 844×390 | PNG | outside_offline_set | 201,007 | 0 | לא נבדק |
| `assets/alpine-rush/snow-fir.webp` | לא | 516,162 | 1024×1536 | WEBP | outside_offline_set | 516,162 | 0 | לא נבדק |
| `assets/alpine-themes-v23/aurora/ground.webp` | כן | 5,648 | 1024×1024 | WEBP | webp_95_s0.5 | 4,676 | 972 | 0.995732 |
| `assets/alpine-themes-v23/aurora/sky.webp` | כן | 49,142 | 2048×1024 | WEBP | webp_95_s0.5 | 31,506 | 17,636 | 0.980657 |
| `assets/alpine-themes-v23/aurora/snow.webp` | כן | 2,858 | 1024×1024 | WEBP | webp_95_s0.5 | 1,834 | 1,024 | 0.999974 |
| `assets/alpine-themes-v23/ice/ground.webp` | כן | 5,912 | 1024×1024 | WEBP | webp_95_s0.5 | 5,228 | 684 | 0.995960 |
| `assets/alpine-themes-v23/ice/sky.webp` | כן | 43,904 | 2048×1024 | WEBP | webp_95_s0.5 | 26,386 | 17,518 | 0.983821 |
| `assets/alpine-themes-v23/ice/snow.webp` | כן | 2,860 | 1024×1024 | WEBP | webp_95_s0.5 | 1,808 | 1,052 | 0.999983 |
| `assets/alpine-themes-v23/ice/sparkle.png` | כן | 896 | 256×256 | PNG | webp_lossless_s1 | 360 | 536 | 1.000000 |
| `assets/alpine-themes-v23/lava/ground.webp` | כן | 5,050 | 1024×1024 | WEBP | webp_95_s0.5 | 3,856 | 1,194 | 0.996611 |
| `assets/alpine-themes-v23/lava/sky.webp` | כן | 29,832 | 2048×1024 | WEBP | webp_95_s0.5 | 18,804 | 11,028 | 0.988084 |
| `assets/alpine-themes-v23/lava/snow.webp` | כן | 2,580 | 1024×1024 | WEBP | webp_lossless_s0.5 | 1,174 | 1,406 | 1.000000 |
| `assets/alpine-themes-v23/peak/ground.webp` | כן | 4,864 | 1024×1024 | WEBP | webp_95_s0.5 | 4,214 | 650 | 0.996817 |
| `assets/alpine-themes-v23/peak/sky.webp` | כן | 34,404 | 2048×1024 | WEBP | webp_95_s0.5 | 21,456 | 12,948 | 0.983523 |
| `assets/alpine-themes-v23/peak/snow.webp` | כן | 2,388 | 1024×1024 | WEBP | webp_lossless_s0.5 | 1,054 | 1,334 | 1.000000 |
| `assets/alpine-themes-v23/pine/ground.webp` | כן | 4,680 | 1024×1024 | WEBP | keep_original | 4,680 | 0 | 1.000000 |
| `assets/alpine-themes-v23/pine/sky.webp` | כן | 34,446 | 2048×1024 | WEBP | webp_95_s0.5 | 21,218 | 13,228 | 0.986417 |
| `assets/alpine-themes-v23/pine/snow.webp` | כן | 2,864 | 1024×1024 | WEBP | webp_lossless_s0.5 | 1,946 | 918 | 1.000000 |
| `assets/alpine-themes-v23/village/ground.webp` | כן | 3,398 | 1024×1024 | WEBP | webp_95_s0.5 | 2,544 | 854 | 0.998785 |
| `assets/alpine-themes-v23/village/sky.webp` | כן | 33,676 | 2048×1024 | WEBP | webp_95_s0.5 | 21,372 | 12,304 | 0.987499 |
| `assets/alpine-themes-v23/village/snow.webp` | כן | 3,654 | 1024×1024 | WEBP | webp_95_s0.5 | 2,858 | 796 | 0.997730 |
| `assets/alpine-v7/characters/ski-male-lod1.glb#image=0` | כן | 299,226 | 1024×1024 | PNG | webp_85_s1 | 5,536 | 293,690 | 0.989062 |
| `assets/alpine-v7/characters/ski-male-lod2.glb#image=0` | כן | 299,226 | 1024×1024 | PNG | webp_85_s1 | 5,536 | 293,690 | 0.989062 |
| `assets/alpine-v7/characters/ski-male.glb#image=0` | כן | 299,226 | 1024×1024 | PNG | webp_85_s1 | 5,536 | 293,690 | 0.989062 |
| `assets/athlete-body-v22/textures/athlete-atlas.png` | כן | 474,663 | 1024×1024 | PNG | webp_95_s1 | 84,532 | 390,131 | 0.984589 |
| `assets/athlete/textures/skin-albedo.jpg` | לא | 148,130 | 2048×2048 | JPEG | outside_offline_set | 148,130 | 0 | לא נבדק |
| `assets/athlete/textures/skin-orm.jpg` | לא | 210,180 | 1024×1024 | JPEG | outside_offline_set | 210,180 | 0 | לא נבדק |
| `assets/athlete/textures/skin-normal.jpg` | לא | 164,342 | 1024×1024 | JPEG | outside_offline_set | 164,342 | 0 | לא נבדק |
| `assets/athlete/textures/skin-mask.png` | לא | 101,122 | 1024×1024 | PNG | outside_offline_set | 101,122 | 0 | לא נבדק |
| `assets/athlete/textures/kit-detail.png` | לא | 471,737 | 2048×2048 | PNG | outside_offline_set | 471,737 | 0 | לא נבדק |
| `assets/athlete/textures/kit-orm.jpg` | לא | 68,721 | 1024×1024 | JPEG | outside_offline_set | 68,721 | 0 | לא נבדק |
| `assets/athlete/textures/kit-normal.jpg` | לא | 90,808 | 1024×1024 | JPEG | outside_offline_set | 90,808 | 0 | לא נבדק |
| `assets/athlete/textures/kit-mask.png` | לא | 37,444 | 1024×1024 | PNG | outside_offline_set | 37,444 | 0 | לא נבדק |
| `assets/athlete/textures/ball-albedo.jpg` | לא | 47,579 | 1024×512 | JPEG | outside_offline_set | 47,579 | 0 | לא נבדק |
| `assets/athlete/textures/ball-normal.png` | לא | 63,265 | 1024×512 | PNG | outside_offline_set | 63,265 | 0 | לא נבדק |
| `assets/boars-levels-v1/icons/brass-fuse.svg` | כן | 1,775 | 96×96 | SVG | keep_vector | 1,775 | 0 | וקטור |
| `assets/boars-levels-v1/icons/bronze-core.svg` | כן | 1,715 | 96×96 | SVG | keep_vector | 1,715 | 0 | וקטור |
| `assets/boars-levels-v1/icons/double-tray.svg` | כן | 1,749 | 96×96 | SVG | keep_vector | 1,749 | 0 | וקטור |
| `assets/boars-levels-v1/icons/ember-pellet.svg` | כן | 1,762 | 96×96 | SVG | keep_vector | 1,762 | 0 | וקטור |
| `assets/boars-levels-v1/icons/mortar-elevator.svg` | כן | 1,725 | 96×96 | SVG | keep_vector | 1,725 | 0 | וקטור |
| `assets/boars-levels-v1/icons/needle-fan.svg` | כן | 1,710 | 96×96 | SVG | keep_vector | 1,710 | 0 | וקטור |
| `assets/boars-levels-v1/icons/quick-latch.svg` | כן | 1,749 | 96×96 | SVG | keep_vector | 1,749 | 0 | וקטור |
| `assets/boars-levels-v1/icons/reef-choke.svg` | כן | 1,718 | 96×96 | SVG | keep_vector | 1,718 | 0 | וקטור |
| `assets/boars-levels-v1/icons/return-spring.svg` | כן | 1,738 | 96×96 | SVG | keep_vector | 1,738 | 0 | וקטור |
| `assets/boars-levels-v1/icons/silk-slide.svg` | כן | 1,713 | 96×96 | SVG | keep_vector | 1,713 | 0 | וקטור |
| `assets/boars-levels-v1/icons/twin-cradle.svg` | כן | 1,741 | 96×96 | SVG | keep_vector | 1,741 | 0 | וקטור |
| `assets/boars-levels-v1/icons/wide-halo.svg` | כן | 1,790 | 96×96 | SVG | keep_vector | 1,790 | 0 | וקטור |
| `assets/boars-levels-v1/weather/fog-light.webp` | כן | 28,904 | 1688×780 | WEBP | keep_original | 28,904 | 0 | 1.000000 |
| `assets/boars-levels-v1/weather/fog-texture.webp` | כן | 97,984 | 1688×780 | WEBP | keep_original | 97,984 | 0 | 1.000000 |
| `assets/boars-levels-v1/weather/night-light.webp` | כן | 61,306 | 1688×780 | WEBP | webp_95_s0.5 | 36,406 | 24,900 | 0.989244 |
| `assets/boars-levels-v1/weather/night-texture.webp` | כן | 4,460 | 1688×780 | WEBP | webp_lossless_s0.5 | 2,166 | 2,294 | 0.989923 |
| `assets/boars-levels-v1/weather/rain-light.webp` | כן | 40,026 | 1688×780 | WEBP | webp_95_s0.5 | 28,210 | 11,816 | 0.988510 |
| `assets/boars-levels-v1/weather/rain-texture.webp` | כן | 54,926 | 1688×780 | WEBP | webp_85_s1 | 44,500 | 10,426 | 0.993778 |
| `assets/boars-levels-v1/weather/snow-light.webp` | כן | 23,382 | 1688×780 | WEBP | webp_95_s0.5 | 18,110 | 5,272 | 0.991927 |
| `assets/boars-levels-v1/weather/snow-texture.webp` | כן | 74,698 | 1688×780 | WEBP | keep_original | 74,698 | 0 | 1.000000 |
| `assets/boars-levels-v1/weather/storm-light.webp` | כן | 108,552 | 1688×780 | WEBP | webp_95_s0.5 | 52,966 | 55,586 | 0.987929 |
| `assets/boars-levels-v1/weather/storm-texture.webp` | כן | 107,324 | 1688×780 | WEBP | webp_85_s1 | 94,826 | 12,498 | 0.991934 |
| `assets/boars-levels-v1/weather/sunset-light.webp` | כן | 81,776 | 1688×780 | WEBP | webp_85_s1 | 80,004 | 1,772 | 0.986531 |
| `assets/boars-levels-v1/weather/sunset-texture.webp` | כן | 47,442 | 1688×780 | WEBP | webp_85_s1 | 47,184 | 258 | 0.996499 |
| `assets/catch-v7/models/civilian-hatchback.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/civilian-sedan.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/construction-barrier.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/guardrail.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/jump-bridge.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/motorcycle.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/nitro-bottle.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/oil-slick-a.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/oil-slick-b.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/police-barrel.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/police-barrier.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/police-helicopter.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/puddle-a.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/puddle-b.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/short-ramp.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/taxi.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/traffic-cone.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/catch-v7/models/warning-sign.glb#image=0` | כן | 11,270 | 1024×1024 | PNG | webp_lossless_s1 | 632 | 10,638 | 1.000000 |
| `assets/fire-levels-v1/rescue/icons/carry-arms.svg` | כן | 1,705 | 96×96 | SVG | keep_vector | 1,705 | 0 | וקטור |
| `assets/fire-levels-v1/rescue/icons/clear-path.svg` | כן | 1,018 | 96×96 | SVG | keep_vector | 1,018 | 0 | וקטור |
| `assets/fire-levels-v1/rescue/icons/lift-cat.svg` | כן | 1,252 | 96×96 | SVG | keep_vector | 1,252 | 0 | וקטור |
| `assets/fire-levels-v1/rescue/icons/lift-child.svg` | כן | 1,618 | 96×96 | SVG | keep_vector | 1,618 | 0 | וקטור |
| `assets/fire-levels-v1/rescue/icons/set-down.svg` | כן | 1,071 | 96×96 | SVG | keep_vector | 1,071 | 0 | וקטור |
| `assets/fire-v23/crew-0.webp` | כן | 1,042 | 60×26 | WEBP | keep_original | 1,042 | 0 | 1.000000 |
| `assets/fire-v23/crew-1.webp` | כן | 1,112 | 65×27 | WEBP | keep_original | 1,112 | 0 | 1.000000 |
| `assets/fire-v23/crew-2.webp` | כן | 1,088 | 66×27 | WEBP | keep_original | 1,088 | 0 | 1.000000 |
| `assets/fire-v23/crew-3.webp` | כן | 1,098 | 64×27 | WEBP | keep_original | 1,098 | 0 | 1.000000 |
| `assets/fire-v23/crew-4.webp` | כן | 1,078 | 65×26 | WEBP | keep_original | 1,078 | 0 | 1.000000 |
| `assets/fire-v23/friend-bedroom-rescued.webp` | כן | 49,562 | 1470×349 | WEBP | webp_85_s1 | 40,716 | 8,846 | 0.985798 |
| `assets/fire-v23/friend-bedroom-scared.webp` | כן | 41,022 | 1014×223 | WEBP | keep_original | 41,022 | 0 | 1.000000 |
| `assets/fire-v23/friend-bedroom-walkout.webp` | כן | 57,474 | 1183×360 | WEBP | webp_85_s1 | 46,746 | 10,728 | 0.981226 |
| `assets/fire-v23/friend-kitchen-rescued.webp` | כן | 39,324 | 876×257 | WEBP | keep_original | 39,324 | 0 | 1.000000 |
| `assets/fire-v23/friend-kitchen-scared.webp` | כן | 38,768 | 840×242 | WEBP | keep_original | 38,768 | 0 | 1.000000 |
| `assets/fire-v23/friend-kitchen-walkout.webp` | כן | 43,650 | 1008×305 | WEBP | webp_85_s1 | 35,076 | 8,574 | 0.981520 |
| `assets/fire-v23/friend-living-rescued.webp` | כן | 38,698 | 1002×236 | WEBP | keep_original | 38,698 | 0 | 1.000000 |
| `assets/fire-v23/friend-living-scared.webp` | כן | 38,246 | 990×221 | WEBP | keep_original | 38,246 | 0 | 1.000000 |
| `assets/fire-v23/friend-living-walkout.webp` | כן | 41,836 | 1148×284 | WEBP | webp_85_s1 | 34,332 | 7,504 | 0.983049 |
| `assets/fire-v23/fx/flame-extinguish.png` | כן | 14,221 | 512×512 | PNG | webp_lossless_s1 | 13,130 | 1,091 | 1.000000 |
| `assets/fire-v23/fx/flame-large.png` | כן | 30,397 | 512×512 | PNG | webp_lossless_s1 | 29,002 | 1,395 | 1.000000 |
| `assets/fire-v23/fx/flame-medium.png` | כן | 21,273 | 512×512 | PNG | webp_lossless_s1 | 19,542 | 1,731 | 1.000000 |
| `assets/fire-v23/fx/flame-small.png` | כן | 13,745 | 512×512 | PNG | webp_lossless_s1 | 12,898 | 847 | 1.000000 |
| `assets/fire-v23/fx/foam-bubbles.png` | כן | 19,753 | 384×256 | PNG | webp_lossless_s1 | 18,620 | 1,133 | 1.000000 |
| `assets/fire-v23/fx/smoke-black.png` | כן | 27,948 | 512×512 | PNG | webp_lossless_s1 | 26,128 | 1,820 | 1.000000 |
| `assets/fire-v23/fx/sparks.png` | כן | 22,702 | 512×512 | PNG | webp_lossless_s1 | 20,798 | 1,904 | 1.000000 |
| `assets/fire-v23/fx/steam-white.png` | כן | 28,002 | 512×512 | PNG | webp_lossless_s1 | 24,628 | 3,374 | 1.000000 |
| `assets/fire-v23/fx/water-droplets.png` | כן | 4,231 | 512×256 | PNG | webp_lossless_s1 | 3,414 | 817 | 1.000000 |
| `assets/fire-v23/fx/water-impact.png` | כן | 7,853 | 384×256 | PNG | webp_lossless_s1 | 6,830 | 1,023 | 1.000000 |
| `assets/fire-v23/fx/water-jet.png` | כן | 12,595 | 1024×256 | PNG | webp_lossless_s1 | 10,926 | 1,669 | 1.000000 |
| `assets/fire-v23/fx/water-puddle.png` | כן | 4,358 | 256×128 | PNG | webp_lossless_s1 | 3,588 | 770 | 1.000000 |
| `assets/fire-v23/room-bedroom-burnt-curtain_left.webp` | כן | 2,634 | 102×360 | WEBP | webp_85_s1 | 2,334 | 300 | 0.980724 |
| `assets/fire-v23/room-bedroom-burnt-mattress.webp` | כן | 2,020 | 344×188 | WEBP | webp_85_s1 | 1,716 | 304 | 0.988358 |
| `assets/fire-v23/room-bedroom-burnt-wardrobe.webp` | כן | 2,294 | 249×495 | WEBP | webp_85_s1 | 2,112 | 182 | 0.992006 |
| `assets/fire-v23/room-bedroom.webp` | כן | 23,880 | 1600×1200 | WEBP | keep_original | 23,880 | 0 | 1.000000 |
| `assets/fire-v23/room-kitchen-burnt-kitchen_table.webp` | כן | 2,236 | 348×224 | WEBP | webp_85_s1 | 1,992 | 244 | 0.992076 |
| `assets/fire-v23/room-kitchen-burnt-oil_pot.webp` | כן | 2,076 | 146×76 | WEBP | keep_original | 2,076 | 0 | 1.000000 |
| `assets/fire-v23/room-kitchen-burnt-power_strip.webp` | כן | 3,556 | 250×240 | WEBP | webp_85_s1 | 2,876 | 680 | 0.997075 |
| `assets/fire-v23/room-kitchen.webp` | כן | 25,470 | 1600×1200 | WEBP | webp_85_s1 | 25,320 | 150 | 0.994443 |
| `assets/fire-v23/room-living-burnt-rug.webp` | כן | 3,116 | 697×155 | WEBP | webp_85_s1 | 2,762 | 354 | 0.987752 |
| `assets/fire-v23/room-living-burnt-sofa.webp` | כן | 6,944 | 536×306 | WEBP | webp_85_s1 | 5,784 | 1,160 | 0.987291 |
| `assets/fire-v23/room-living-burnt-television.webp` | כן | 3,086 | 251×197 | WEBP | webp_85_s1 | 2,550 | 536 | 0.986917 |
| `assets/fire-v23/room-living.webp` | כן | 25,888 | 1600×1200 | WEBP | keep_original | 25,888 | 0 | 1.000000 |
| `assets/fire-v23/street-burnt-win-1.webp` | כן | 3,062 | 102×126 | WEBP | keep_original | 3,062 | 0 | 1.000000 |
| `assets/fire-v23/street-burnt-win-2.webp` | כן | 2,900 | 103×126 | WEBP | keep_original | 2,900 | 0 | 1.000000 |
| `assets/fire-v23/street-burnt-win-3.webp` | כן | 2,506 | 101×125 | WEBP | keep_original | 2,506 | 0 | 1.000000 |
| `assets/fire-v23/street-burnt-win-4.webp` | כן | 2,992 | 104×118 | WEBP | webp_85_s1 | 2,466 | 526 | 0.980666 |
| `assets/fire-v23/street-burnt-win-5.webp` | כן | 2,454 | 99×118 | WEBP | keep_original | 2,454 | 0 | 1.000000 |
| `assets/fire-v23/street-burnt-win-6.webp` | כן | 2,536 | 98×116 | WEBP | webp_85_s1 | 2,118 | 418 | 0.980037 |
| `assets/fire-v23/street-burnt-win-7.webp` | כן | 2,574 | 101×104 | WEBP | keep_original | 2,574 | 0 | 1.000000 |
| `assets/fire-v23/street-burnt-win-8.webp` | כן | 2,136 | 98×104 | WEBP | keep_original | 2,136 | 0 | 1.000000 |
| `assets/fire-v23/street-burnt-win-9.webp` | כן | 2,812 | 97×104 | WEBP | keep_original | 2,812 | 0 | 1.000000 |
| `assets/fire-v23/street-door-open.webp` | כן | 1,586 | 68×132 | WEBP | webp_85_s1 | 1,404 | 182 | 0.984058 |
| `assets/fire-v23/street.webp` | כן | 126,624 | 2000×900 | WEBP | keep_original | 126,624 | 0 | 1.000000 |
| `assets/fire-v23/target-barrel.webp` | כן | 1,634 | 46×60 | WEBP | keep_original | 1,634 | 0 | 1.000000 |
| `assets/fire-v23/target-bin-ash.webp` | כן | 1,240 | 50×67 | WEBP | keep_original | 1,240 | 0 | 1.000000 |
| `assets/fire-v23/target-bin-green.webp` | כן | 1,354 | 47×67 | WEBP | keep_original | 1,354 | 0 | 1.000000 |
| `assets/fire-v23/target-crate-small.webp` | כן | 1,278 | 36×36 | WEBP | keep_original | 1,278 | 0 | 1.000000 |
| `assets/fire-v23/target-crate.webp` | כן | 1,690 | 50×51 | WEBP | keep_original | 1,690 | 0 | 1.000000 |
| `assets/fire-v23/tool-blanket.png` | כן | 6,235 | 418×186 | PNG | webp_lossless_s1 | 6,182 | 53 | 1.000000 |
| `assets/fire-v23/tool-extinguisher.png` | כן | 10,823 | 246×413 | PNG | webp_lossless_s1 | 7,882 | 2,941 | 1.000000 |
| `assets/fire-v23/tool-hose.png` | כן | 18,551 | 392×222 | PNG | webp_lossless_s1 | 15,404 | 3,147 | 1.000000 |
| `assets/fire-v23/truck.webp` | כן | 24,806 | 461×349 | WEBP | keep_original | 24,806 | 0 | 1.000000 |
| `assets/fire-v23/victory-cat.webp` | כן | 14,696 | 414×96 | WEBP | webp_85_s1 | 12,304 | 2,392 | 0.980071 |
| `assets/fire-v23/victory-crew.webp` | כן | 3,580 | 49×151 | WEBP | keep_original | 3,580 | 0 | 1.000000 |
| `assets/fire-v23/victory-dog.webp` | כן | 12,816 | 402×89 | WEBP | webp_85_s1 | 10,420 | 2,396 | 0.980718 |
| `assets/fire-v23/victory-girl.webp` | כן | 11,740 | 420×86 | WEBP | webp_85_s1 | 9,738 | 2,002 | 0.980495 |
| `assets/fire-v24/rooms/palette-1024.png` | כן | 2,127 | 1024×1024 | PNG | webp_lossless_s1 | 638 | 1,489 | 1.000000 |
| `assets/fire-v7/models/apartment-burning-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/apartment-burning.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/apartment-intact-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/apartment-scorched-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/bystander-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/bystander.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/corner-store-burning-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/corner-store-burning.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/corner-store-intact-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/corner-store-scorched-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/crew-nozzle.glb#image=0` | כן | 73,444 | 512×512 | PNG | jpeg_95_s1 | 22,944 | 50,500 | 0.989805 |
| `assets/fire-v7/models/engine-pumper.glb#image=0` | כן | 73,945 | 512×512 | PNG | jpeg_95_s1 | 23,946 | 49,999 | 0.989330 |
| `assets/fire-v7/models/hydrant.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/row-house-burning-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/row-house-burning.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/row-house-intact-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/row-house-scorched-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/warehouse-burning-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/warehouse-burning.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/warehouse-intact-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/warehouse-scorched-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/workshop-burning-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/workshop-burning.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/workshop-intact-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/models/workshop-scorched-lod.glb#image=0` | כן | 74,094 | 512×512 | PNG | jpeg_95_s1 | 23,421 | 50,673 | 0.989532 |
| `assets/fire-v7/particles/ember-256.png` | כן | 4,469 | 256×256 | PNG | webp_lossless_s1 | 854 | 3,615 | 1.000000 |
| `assets/fire-v7/particles/flame-256.png` | כן | 53,470 | 256×256 | PNG | webp_lossless_s1 | 35,100 | 18,370 | 1.000000 |
| `assets/fire-v7/particles/smoke-256.png` | כן | 80,731 | 256×256 | PNG | webp_95_s1 | 18,926 | 61,805 | 0.990447 |
| `assets/fire-v7/particles/steam-256.png` | כן | 86,101 | 256×256 | PNG | webp_95_s1 | 19,154 | 66,947 | 0.990114 |
| `assets/fire-v7/particles/water-256.png` | כן | 6,246 | 256×256 | PNG | webp_100_s1 | 1,028 | 5,218 | 0.999925 |
| `assets/game-catch/models/apartment.glb#image=0` | כן | 124,284 | 1024×1024 | WEBP | keep_original | 124,284 | 0 | 1.000000 |
| `assets/game-catch/models/bus.glb#image=0` | כן | 88,166 | 768×768 | WEBP | keep_original | 88,166 | 0 | 1.000000 |
| `assets/game-catch/models/bush.glb#image=0` | כן | 37,608 | 512×512 | WEBP | keep_original | 37,608 | 0 | 1.000000 |
| `assets/game-catch/models/cafe.glb#image=0` | כן | 104,396 | 1024×1024 | WEBP | keep_original | 104,396 | 0 | 1.000000 |
| `assets/game-catch/models/house.glb#image=0` | כן | 117,938 | 1024×1024 | WEBP | keep_original | 117,938 | 0 | 1.000000 |
| `assets/game-catch/models/lamp.glb#image=0` | כן | 33,572 | 512×512 | WEBP | keep_original | 33,572 | 0 | 1.000000 |
| `assets/game-catch/models/police-station.glb#image=0` | כן | 117,560 | 1024×1024 | WEBP | keep_original | 117,560 | 0 | 1.000000 |
| `assets/game-catch/models/shop.glb#image=0` | כן | 132,960 | 1024×1024 | WEBP | keep_original | 132,960 | 0 | 1.000000 |
| `assets/game-catch/models/taxi.glb#image=0` | כן | 101,042 | 768×768 | WEBP | keep_original | 101,042 | 0 | 1.000000 |
| `assets/game-catch/models/tree.glb#image=0` | כן | 110,952 | 1024×1024 | WEBP | keep_original | 110,952 | 0 | 1.000000 |
| `assets/game-catch/models/truck.glb#image=0` | כן | 54,292 | 768×768 | WEBP | keep_original | 54,292 | 0 | 1.000000 |
| `assets/game-naval/fx/bubble-trail.png` | כן | 163,306 | 1024×512 | PNG | webp_lossless_s1 | 64,930 | 98,376 | 1.000000 |
| `assets/game-naval/fx/enemy-warning-line.png` | כן | 832 | 256×64 | PNG | webp_lossless_s1 | 456 | 376 | 1.000000 |
| `assets/game-naval/fx/launch-flash.png` | כן | 75,950 | 1024×512 | PNG | webp_lossless_s1 | 31,832 | 44,118 | 1.000000 |
| `assets/game-naval/fx/sonar-ring.png` | כן | 253,132 | 1024×768 | PNG | webp_lossless_s1 | 63,244 | 189,888 | 1.000000 |
| `assets/game-naval/fx/submarine-shadow.png` | כן | 14,262 | 256×512 | PNG | webp_95_s0.5 | 2,904 | 11,358 | 0.992446 |
| `assets/game-naval/fx/underwater-explosion.png` | כן | 388,121 | 1024×1024 | PNG | webp_lossless_s1 | 275,832 | 112,289 | 1.000000 |
| `assets/game-naval/fx/water-target.png` | כן | 82,765 | 1024×128 | PNG | webp_lossless_s1 | 65,584 | 17,181 | 1.000000 |
| `assets/game-naval/models/naval_atlas_1024.png` | כן | 102,891 | 1024×1024 | PNG | webp_95_s0.5 + הסרת אלפא אטום | 5,104 | 97,787 | 0.982443 |
| `assets/hoops-tall/center.glb#image=0` | כן | 402,004 | 1024×1024 | WEBP | webp_95_s1 | 105,192 | 296,812 | 0.988730 |
| `assets/hoops-tall/guard.glb#image=0` | כן | 402,004 | 1024×1024 | WEBP | webp_95_s1 | 105,192 | 296,812 | 0.988730 |
| `assets/hoops-tall/wing.glb#image=0` | כן | 402,004 | 1024×1024 | WEBP | webp_95_s1 | 105,192 | 296,812 | 0.988730 |
| `assets/hoops-v241/referee/referee.glb#image=0` | כן | 308,284 | 512×512 | PNG | webp_95_s1 | 52,086 | 256,198 | 0.982164 |
| `assets/hoops-v7/c.glb#image=0` | כן | 143,024 | 1024×1024 | WEBP | keep_original | 143,024 | 0 | 1.000000 |
| `assets/hoops-v7/c.glb#image=1` | כן | 214,782 | 1024×1024 | PNG | webp_lossless_s1 | 138,704 | 76,078 | 1.000000 |
| `assets/hoops-v7/pf.glb#image=0` | כן | 143,634 | 1024×1024 | WEBP | keep_original | 143,634 | 0 | 1.000000 |
| `assets/hoops-v7/pf.glb#image=1` | כן | 214,782 | 1024×1024 | PNG | webp_lossless_s1 | 138,704 | 76,078 | 1.000000 |
| `assets/hoops-v7/pg.glb#image=0` | כן | 140,174 | 1024×1024 | WEBP | keep_original | 140,174 | 0 | 1.000000 |
| `assets/hoops-v7/pg.glb#image=1` | כן | 214,782 | 1024×1024 | PNG | webp_lossless_s1 | 138,704 | 76,078 | 1.000000 |
| `assets/hoops-v7/sf.glb#image=0` | כן | 162,546 | 1024×1024 | WEBP | keep_original | 162,546 | 0 | 1.000000 |
| `assets/hoops-v7/sf.glb#image=1` | כן | 214,782 | 1024×1024 | PNG | webp_lossless_s1 | 138,704 | 76,078 | 1.000000 |
| `assets/hoops-v7/sg.glb#image=0` | כן | 156,432 | 1024×1024 | WEBP | keep_original | 156,432 | 0 | 1.000000 |
| `assets/hoops-v7/sg.glb#image=1` | כן | 214,782 | 1024×1024 | PNG | webp_lossless_s1 | 138,704 | 76,078 | 1.000000 |
| `assets/hoops-v8/arena/ceiling.webp` | כן | 21,554 | 384×512 | WEBP | webp_95_s1 | 9,238 | 12,316 | 0.981096 |
| `assets/hoops-v8/arena/crowd.webp` | כן | 84,508 | 1024×512 | WEBP | keep_original | 84,508 | 0 | 1.000000 |
| `assets/hoops-v8/arena/parquet-normal.webp` | כן | 100,448 | 512×512 | WEBP | keep_original | 100,448 | 0 | 1.000000 |
| `assets/hoops-v8/arena/parquet-orm.webp` | כן | 397,678 | 1024×640 | WEBP | keep_original | 397,678 | 0 | 1.000000 |
| `assets/hoops-v8/arena/parquet.webp` | כן | 53,596 | 1024×640 | WEBP | webp_85_s1 | 30,356 | 23,240 | 0.985614 |
| `assets/how-to-v1/alien-boss.svg` | כן | 7,334 | 320×180 | SVG | keep_vector | 7,334 | 0 | וקטור |
| `assets/how-to-v1/alien-fire.svg` | כן | 8,232 | 320×180 | SVG | keep_vector | 8,232 | 0 | וקטור |
| `assets/how-to-v1/alien-missile.svg` | כן | 8,985 | 320×180 | SVG | keep_vector | 8,985 | 0 | וקטור |
| `assets/how-to-v1/alien-move.svg` | כן | 5,883 | 320×180 | SVG | keep_vector | 5,883 | 0 | וקטור |
| `assets/how-to-v1/alien-vulcan.svg` | כן | 10,738 | 320×180 | SVG | keep_vector | 10,738 | 0 | וקטור |
| `assets/how-to-v1/boar-aim.svg` | כן | 4,211 | 320×180 | SVG | keep_vector | 4,211 | 0 | וקטור |
| `assets/how-to-v1/boar-boss.svg` | כן | 5,803 | 320×180 | SVG | keep_vector | 5,803 | 0 | וקטור |
| `assets/how-to-v1/boar-fire.svg` | כן | 5,404 | 320×180 | SVG | keep_vector | 5,404 | 0 | וקטור |
| `assets/how-to-v1/boar-garage.svg` | כן | 5,503 | 320×180 | SVG | keep_vector | 5,503 | 0 | וקטור |
| `assets/how-to-v1/fire-approach.svg` | כן | 5,121 | 320×180 | SVG | keep_vector | 5,121 | 0 | וקטור |
| `assets/how-to-v1/fire-ladder.svg` | כן | 6,270 | 320×180 | SVG | keep_vector | 6,270 | 0 | וקטור |
| `assets/how-to-v1/fire-moving.svg` | כן | 6,403 | 320×180 | SVG | keep_vector | 6,403 | 0 | וקטור |
| `assets/how-to-v1/fire-refill.svg` | כן | 5,875 | 320×180 | SVG | keep_vector | 5,875 | 0 | וקטור |
| `assets/how-to-v1/fire-sequence.svg` | כן | 9,294 | 320×180 | SVG | keep_vector | 9,294 | 0 | וקטור |
| `assets/how-to-v1/fire-spray.svg` | כן | 6,134 | 320×180 | SVG | keep_vector | 6,134 | 0 | וקטור |
| `assets/how-to-v1/fire-wind.svg` | כן | 6,787 | 320×180 | SVG | keep_vector | 6,787 | 0 | וקטור |
| `assets/how-to-v1/hoops-block.svg` | כן | 7,319 | 320×180 | SVG | keep_vector | 7,319 | 0 | וקטור |
| `assets/how-to-v1/hoops-pass.svg` | כן | 6,868 | 320×180 | SVG | keep_vector | 6,868 | 0 | וקטור |
| `assets/how-to-v1/hoops-shoot.svg` | כן | 8,681 | 320×180 | SVG | keep_vector | 8,681 | 0 | וקטור |
| `assets/how-to-v1/naval-aim.svg` | כן | 5,739 | 320×180 | SVG | keep_vector | 5,739 | 0 | וקטור |
| `assets/how-to-v1/naval-air.svg` | כן | 4,873 | 320×180 | SVG | keep_vector | 4,873 | 0 | וקטור |
| `assets/how-to-v1/naval-base.svg` | כן | 5,667 | 320×180 | SVG | keep_vector | 5,667 | 0 | וקטור |
| `assets/how-to-v1/naval-lock.svg` | כן | 7,081 | 320×180 | SVG | keep_vector | 7,081 | 0 | וקטור |
| `assets/how-to-v1/naval-steer.svg` | כן | 4,174 | 320×180 | SVG | keep_vector | 4,174 | 0 | וקטור |
| `assets/how-to-v1/naval-torpedo.svg` | כן | 5,514 | 320×180 | SVG | keep_vector | 5,514 | 0 | וקטור |
| `assets/how-to-v1/racing-brake.svg` | כן | 5,116 | 320×180 | SVG | keep_vector | 5,116 | 0 | וקטור |
| `assets/how-to-v1/racing-nitro.svg` | כן | 5,009 | 320×180 | SVG | keep_vector | 5,009 | 0 | וקטור |
| `assets/how-to-v1/racing-pit.svg` | כן | 5,513 | 320×180 | SVG | keep_vector | 5,513 | 0 | וקטור |
| `assets/how-to-v1/racing-steer.svg` | כן | 4,759 | 320×180 | SVG | keep_vector | 4,759 | 0 | וקטור |
| `assets/how-to-v1/ski-duck.svg` | כן | 4,503 | 320×180 | SVG | keep_vector | 4,503 | 0 | וקטור |
| `assets/how-to-v1/ski-jump.svg` | כן | 3,821 | 320×180 | SVG | keep_vector | 3,821 | 0 | וקטור |
| `assets/how-to-v1/ski-lane.svg` | כן | 3,773 | 320×180 | SVG | keep_vector | 3,773 | 0 | וקטור |
| `assets/how-to-v1/ski-league-boost.svg` | כן | 4,776 | 320×180 | SVG | keep_vector | 4,776 | 0 | וקטור |
| `assets/how-to-v1/ski-league-steer.svg` | כן | 4,526 | 320×180 | SVG | keep_vector | 4,526 | 0 | וקטור |
| `assets/how-to-v1/ski-league-trick.svg` | כן | 5,418 | 320×180 | SVG | keep_vector | 5,418 | 0 | וקטור |
| `assets/how-to-v1/soccer-move.svg` | כן | 5,067 | 320×180 | SVG | keep_vector | 5,067 | 0 | וקטור |
| `assets/how-to-v1/soccer-pass.svg` | כן | 6,687 | 320×180 | SVG | keep_vector | 6,687 | 0 | וקטור |
| `assets/how-to-v1/soccer-shoot.svg` | כן | 7,153 | 320×180 | SVG | keep_vector | 7,153 | 0 | וקטור |
| `assets/how-to-v1/soccer-slide.svg` | כן | 7,250 | 320×180 | SVG | keep_vector | 7,250 | 0 | וקטור |
| `assets/how-to-v1/tennis-drop.svg` | כן | 6,678 | 320×180 | SVG | keep_vector | 6,678 | 0 | וקטור |
| `assets/how-to-v1/tennis-hit.svg` | כן | 7,728 | 320×180 | SVG | keep_vector | 7,728 | 0 | וקטור |
| `assets/how-to-v1/tennis-lob.svg` | כן | 6,652 | 320×180 | SVG | keep_vector | 6,652 | 0 | וקטור |
| `assets/how-to-v1/tennis-serve.svg` | כן | 8,233 | 320×180 | SVG | keep_vector | 8,233 | 0 | וקטור |
| `assets/icons/apple-touch-icon.png` | כן | 8,283 | 180×180 | PNG | keep_original | 8,283 | 0 | 1.000000 |
| `assets/icons/island-192.png` | כן | 9,001 | 192×192 | PNG | keep_original | 9,001 | 0 | 1.000000 |
| `assets/icons/island-512.png` | כן | 24,993 | 512×512 | PNG | webp_lossless_s0.5 | 16,462 | 8,531 | 0.983416 |
| `assets/icons/island-maskable-512.png` | לא | 59,588 | 512×512 | PNG | outside_offline_set | 59,588 | 0 | לא נבדק |
| `assets/icons/island.svg` | כן | 2,228 | 512×512 | SVG | keep_vector | 2,228 | 0 | וקטור |
| `assets/icons/shell-share.svg` | לא | 353 | 112×64 | SVG | outside_offline_set | 353 | 0 | וקטור |
| `assets/kid-full.glb#image=0` | כן | 11,168 | 512×512 | PNG | webp_lossless_s1 | 1,376 | 9,792 | 1.000000 |
| `assets/models/adult-man-512.glb#image=0` | כן | 102,457 | 512×512 | JPEG | keep_original | 102,457 | 0 | 1.000000 |
| `assets/models/adult-man-rigged-512.glb#image=0` | כן | 102,457 | 512×512 | JPEG | keep_original | 102,457 | 0 | 1.000000 |
| `assets/models/adult-woman-512.glb#image=0` | כן | 88,305 | 512×512 | JPEG | keep_original | 88,305 | 0 | 1.000000 |
| `assets/models/adult-woman-rigged-512.glb#image=0` | כן | 88,305 | 512×512 | JPEG | keep_original | 88,305 | 0 | 1.000000 |
| `assets/models/alien-a.glb#image=0` | לא | 116,236 | 1024×1024 | JPEG | outside_offline_set | 116,236 | 0 | לא נבדק |
| `assets/models/alien-b.glb#image=0` | לא | 150,108 | 1024×1024 | JPEG | outside_offline_set | 150,108 | 0 | לא נבדק |
| `assets/models/alien-c.glb#image=0` | לא | 143,411 | 1024×1024 | JPEG | outside_offline_set | 143,411 | 0 | לא נבדק |
| `assets/models/alien-d-512.glb#image=0` | לא | 53,757 | 512×512 | JPEG | outside_offline_set | 53,757 | 0 | לא נבדק |
| `assets/models/apartment-block-512.glb#image=0` | כן | 117,666 | 512×512 | JPEG | keep_original | 117,666 | 0 | 1.000000 |
| `assets/models/boat-patrol-512.glb#image=0` | לא | 62,780 | 512×512 | JPEG | outside_offline_set | 62,780 | 0 | לא נבדק |
| `assets/models/boss-ship-512.glb#image=0` | לא | 111,364 | 512×512 | JPEG | outside_offline_set | 111,364 | 0 | לא נבדק |
| `assets/models/boss.glb#image=0` | לא | 113,065 | 1024×1024 | JPEG | outside_offline_set | 113,065 | 0 | לא נבדק |
| `assets/models/cafe-512.glb#image=0` | לא | 103,815 | 512×512 | JPEG | outside_offline_set | 103,815 | 0 | לא נבדק |
| `assets/models/car-a-512.glb#image=0` | כן | 108,893 | 512×512 | JPEG | keep_original | 108,893 | 0 | 1.000000 |
| `assets/models/city/01-small-house-red-roof.glb#image=0` | כן | 80,132 | 512×512 | JPEG | keep_original | 80,132 | 0 | 1.000000 |
| `assets/models/city/02-small-suburban-house-blue-roof.glb#image=0` | לא | 71,140 | 512×512 | JPEG | outside_offline_set | 71,140 | 0 | לא נבדק |
| `assets/models/city/03-townhouses-row.glb#image=0` | לא | 80,159 | 512×512 | JPEG | outside_offline_set | 80,159 | 0 | לא נבדק |
| `assets/models/city/04-duplex-house.glb#image=0` | כן | 72,155 | 512×512 | JPEG | keep_original | 72,155 | 0 | 1.000000 |
| `assets/models/city/05-apartment-4-floors.glb#image=0` | כן | 75,037 | 512×512 | JPEG | webp_85_s1 | 66,570 | 8,467 | 0.986200 |
| `assets/models/city/06-apartment-8-floors.glb#image=0` | לא | 84,358 | 512×512 | JPEG | outside_offline_set | 84,358 | 0 | לא נבדק |
| `assets/models/city/07-residential-tower.glb#image=0` | כן | 77,335 | 512×512 | JPEG | webp_85_s1 | 67,652 | 9,683 | 0.981361 |
| `assets/models/city/08-villa-with-pool.glb#image=0` | לא | 69,053 | 512×512 | JPEG | outside_offline_set | 69,053 | 0 | לא נבדק |
| `assets/models/city/09-corner-shop.glb#image=0` | כן | 81,943 | 512×512 | JPEG | keep_original | 81,943 | 0 | 1.000000 |
| `assets/models/city/10-supermarket.glb#image=0` | לא | 63,221 | 512×512 | JPEG | outside_offline_set | 63,221 | 0 | לא נבדק |
| `assets/models/city/11-cafe.glb#image=0` | לא | 65,487 | 512×512 | JPEG | outside_offline_set | 65,487 | 0 | לא נבדק |
| `assets/models/city/12-restaurant.glb#image=0` | לא | 78,745 | 512×512 | JPEG | outside_offline_set | 78,745 | 0 | לא נבדק |
| `assets/models/city/13-shopping-mall.glb#image=0` | לא | 75,512 | 512×512 | JPEG | outside_offline_set | 75,512 | 0 | לא נבדק |
| `assets/models/city/14-office-6-floors.glb#image=0` | לא | 80,057 | 512×512 | JPEG | outside_offline_set | 80,057 | 0 | לא נבדק |
| `assets/models/city/15-glass-skyscraper.glb#image=0` | לא | 81,161 | 512×512 | JPEG | outside_offline_set | 81,161 | 0 | לא נבדק |
| `assets/models/city/16-hotel.glb#image=0` | לא | 85,173 | 512×512 | JPEG | outside_offline_set | 85,173 | 0 | לא נבדק |
| `assets/models/city/17-gas-station.glb#image=0` | לא | 63,685 | 512×512 | JPEG | outside_offline_set | 63,685 | 0 | לא נבדק |
| `assets/models/city/18-bank-building.glb#image=0` | לא | 75,810 | 512×512 | JPEG | outside_offline_set | 75,810 | 0 | לא נבדק |
| `assets/models/city/19-factory-with-chimney.glb#image=0` | כן | 80,914 | 512×512 | JPEG | keep_original | 80,914 | 0 | 1.000000 |
| `assets/models/city/20-warehouse.glb#image=0` | כן | 71,218 | 512×512 | JPEG | keep_original | 71,218 | 0 | 1.000000 |
| `assets/models/city/21-industrial-silos.glb#image=0` | כן | 61,127 | 512×512 | JPEG | keep_original | 61,127 | 0 | 1.000000 |
| `assets/models/city/22-power-plant.glb#image=0` | כן | 65,841 | 512×512 | JPEG | keep_original | 65,841 | 0 | 1.000000 |
| `assets/models/city/23-solar-panel-field.glb#image=0` | לא | 92,106 | 512×512 | JPEG | outside_offline_set | 92,106 | 0 | לא נבדק |
| `assets/models/city/24-wind-turbine.glb#image=0` | לא | 72,422 | 512×512 | JPEG | outside_offline_set | 72,422 | 0 | לא נבדק |
| `assets/models/city/25-water-tower.glb#image=0` | כן | 67,485 | 512×512 | JPEG | keep_original | 67,485 | 0 | 1.000000 |
| `assets/models/city/26-water-treatment-plant.glb#image=0` | לא | 66,807 | 512×512 | JPEG | outside_offline_set | 66,807 | 0 | לא נבדק |
| `assets/models/city/27-recycling-center.glb#image=0` | לא | 77,715 | 512×512 | JPEG | outside_offline_set | 77,715 | 0 | לא נבדק |
| `assets/models/city/28-fire-station.glb#image=0` | כן | 68,558 | 512×512 | JPEG | keep_original | 68,558 | 0 | 1.000000 |
| `assets/models/city/29-police-station.glb#image=0` | כן | 72,232 | 512×512 | JPEG | keep_original | 72,232 | 0 | 1.000000 |
| `assets/models/city/30-hospital.glb#image=0` | כן | 69,971 | 512×512 | JPEG | keep_original | 69,971 | 0 | 1.000000 |
| `assets/models/city/31-school-building.glb#image=0` | כן | 75,368 | 512×512 | JPEG | webp_85_s1 | 66,418 | 8,950 | 0.987791 |
| `assets/models/city/32-university-building.glb#image=0` | כן | 74,111 | 512×512 | JPEG | webp_85_s1 | 65,094 | 9,017 | 0.981524 |
| `assets/models/city/33-library.glb#image=0` | כן | 72,321 | 512×512 | JPEG | keep_original | 72,321 | 0 | 1.000000 |
| `assets/models/city/34-town-hall.glb#image=0` | כן | 64,871 | 512×512 | JPEG | webp_85_s1 | 54,400 | 10,471 | 0.980250 |
| `assets/models/city/35-small-stadium.glb#image=0` | כן | 63,526 | 512×512 | JPEG | webp_85_s1 | 54,186 | 9,340 | 0.983025 |
| `assets/models/city/36-train-station.glb#image=0` | לא | 59,701 | 512×512 | JPEG | outside_offline_set | 59,701 | 0 | לא נבדק |
| `assets/models/city/37-bus-stop-shelter.glb#image=0` | לא | 65,216 | 512×512 | JPEG | outside_offline_set | 65,216 | 0 | לא נבדק |
| `assets/models/city/38-cinema.glb#image=0` | לא | 72,508 | 512×512 | JPEG | outside_offline_set | 72,508 | 0 | לא נבדק |
| `assets/models/city/39-park-with-fountain.glb#image=0` | כן | 62,641 | 512×512 | JPEG | keep_original | 62,641 | 0 | 1.000000 |
| `assets/models/city/40-playground.glb#image=0` | כן | 77,660 | 512×512 | JPEG | keep_original | 77,660 | 0 | 1.000000 |
| `assets/models/city/41-pine-tree.glb#image=0` | לא | 63,575 | 512×512 | JPEG | outside_offline_set | 63,575 | 0 | לא נבדק |
| `assets/models/city/42-round-leafy-tree.glb#image=0` | לא | 68,663 | 512×512 | JPEG | outside_offline_set | 68,663 | 0 | לא נבדק |
| `assets/models/city/43-palm-tree.glb#image=0` | לא | 64,128 | 512×512 | JPEG | outside_offline_set | 64,128 | 0 | לא נבדק |
| `assets/models/city/44-bush.glb#image=0` | לא | 57,661 | 512×512 | JPEG | outside_offline_set | 57,661 | 0 | לא נבדק |
| `assets/models/city/45-rock-cluster.glb#image=0` | לא | 57,366 | 512×512 | JPEG | outside_offline_set | 57,366 | 0 | לא נבדק |
| `assets/models/city/46-city-bus.glb#image=0` | לא | 75,995 | 512×512 | JPEG | outside_offline_set | 75,995 | 0 | לא נבדק |
| `assets/models/city/47-sedan-car.glb#image=0` | כן | 60,819 | 512×512 | JPEG | keep_original | 60,819 | 0 | 1.000000 |
| `assets/models/city/48-delivery-truck.glb#image=0` | לא | 58,548 | 512×512 | JPEG | outside_offline_set | 58,548 | 0 | לא נבדק |
| `assets/models/city/49-fire-truck.glb#image=0` | כן | 58,853 | 512×512 | JPEG | keep_original | 58,853 | 0 | 1.000000 |
| `assets/models/city/50-police-car.glb#image=0` | כן | 71,795 | 512×512 | JPEG | keep_original | 71,795 | 0 | 1.000000 |
| `assets/models/city/51-ambulance.glb#image=0` | כן | 49,544 | 512×512 | JPEG | keep_original | 49,544 | 0 | 1.000000 |
| `assets/models/city/52-taxi.glb#image=0` | כן | 85,558 | 512×512 | JPEG | keep_original | 85,558 | 0 | 1.000000 |
| `assets/models/city/53-small-bridge.glb#image=0` | לא | 64,168 | 512×512 | JPEG | outside_offline_set | 64,168 | 0 | לא נבדק |
| `assets/models/city/54-street-lamp.glb#image=0` | לא | 56,027 | 512×512 | JPEG | outside_offline_set | 56,027 | 0 | לא נבדק |
| `assets/models/city/55-traffic-light.glb#image=0` | לא | 59,320 | 512×512 | JPEG | outside_offline_set | 59,320 | 0 | לא נבדק |
| `assets/models/city/56-getaway-sports-car.glb#image=0` | לא | 22,364 | 512×512 | JPEG | outside_offline_set | 22,364 | 0 | לא נבדק |
| `assets/models/city/57-police-roadblock.glb#image=0` | לא | 82,812 | 512×512 | JPEG | outside_offline_set | 82,812 | 0 | לא נבדק |
| `assets/models/city/58-armored-cash-transport-van.glb#image=0` | לא | 57,809 | 512×512 | JPEG | outside_offline_set | 57,809 | 0 | לא נבדק |
| `assets/models/city/lod/01-small-house-red-roof.glb#image=0` | לא | 23,852 | 256×256 | JPEG | outside_offline_set | 23,852 | 0 | לא נבדק |
| `assets/models/city/lod/04-duplex-house.glb#image=0` | לא | 21,283 | 256×256 | JPEG | outside_offline_set | 21,283 | 0 | לא נבדק |
| `assets/models/city/lod/05-apartment-4-floors.glb#image=0` | לא | 21,631 | 256×256 | JPEG | outside_offline_set | 21,631 | 0 | לא נבדק |
| `assets/models/city/lod/07-residential-tower.glb#image=0` | לא | 22,118 | 256×256 | JPEG | outside_offline_set | 22,118 | 0 | לא נבדק |
| `assets/models/city/lod/09-corner-shop.glb#image=0` | לא | 23,434 | 256×256 | JPEG | outside_offline_set | 23,434 | 0 | לא נבדק |
| `assets/models/city/lod/13-shopping-mall.glb#image=0` | לא | 22,366 | 256×256 | JPEG | outside_offline_set | 22,366 | 0 | לא נבדק |
| `assets/models/city/lod/14-office-6-floors.glb#image=0` | לא | 22,247 | 256×256 | JPEG | outside_offline_set | 22,247 | 0 | לא נבדק |
| `assets/models/city/lod/15-glass-skyscraper.glb#image=0` | לא | 22,264 | 256×256 | JPEG | outside_offline_set | 22,264 | 0 | לא נבדק |
| `assets/models/city/lod/16-hotel.glb#image=0` | לא | 24,525 | 256×256 | JPEG | outside_offline_set | 24,525 | 0 | לא נבדק |
| `assets/models/city/lod/19-factory-with-chimney.glb#image=0` | לא | 22,111 | 256×256 | JPEG | outside_offline_set | 22,111 | 0 | לא נבדק |
| `assets/models/city/lod/20-warehouse.glb#image=0` | לא | 20,007 | 256×256 | JPEG | outside_offline_set | 20,007 | 0 | לא נבדק |
| `assets/models/city/lod/21-industrial-silos.glb#image=0` | לא | 17,388 | 256×256 | JPEG | outside_offline_set | 17,388 | 0 | לא נבדק |
| `assets/models/city/lod/22-power-plant.glb#image=0` | לא | 19,407 | 256×256 | JPEG | outside_offline_set | 19,407 | 0 | לא נבדק |
| `assets/models/city/lod/25-water-tower.glb#image=0` | לא | 19,719 | 256×256 | JPEG | outside_offline_set | 19,719 | 0 | לא נבדק |
| `assets/models/city/lod/28-fire-station.glb#image=0` | לא | 19,526 | 256×256 | JPEG | outside_offline_set | 19,526 | 0 | לא נבדק |
| `assets/models/city/lod/29-police-station.glb#image=0` | לא | 20,673 | 256×256 | JPEG | outside_offline_set | 20,673 | 0 | לא נבדק |
| `assets/models/city/lod/30-hospital.glb#image=0` | לא | 20,343 | 256×256 | JPEG | outside_offline_set | 20,343 | 0 | לא נבדק |
| `assets/models/city/lod/31-school-building.glb#image=0` | לא | 21,182 | 256×256 | JPEG | outside_offline_set | 21,182 | 0 | לא נבדק |
| `assets/models/city/lod/32-university-building.glb#image=0` | לא | 20,657 | 256×256 | JPEG | outside_offline_set | 20,657 | 0 | לא נבדק |
| `assets/models/city/lod/33-library.glb#image=0` | לא | 20,664 | 256×256 | JPEG | outside_offline_set | 20,664 | 0 | לא נבדק |
| `assets/models/city/lod/34-town-hall.glb#image=0` | לא | 18,557 | 256×256 | JPEG | outside_offline_set | 18,557 | 0 | לא נבדק |
| `assets/models/city/lod/35-small-stadium.glb#image=0` | לא | 17,893 | 256×256 | JPEG | outside_offline_set | 17,893 | 0 | לא נבדק |
| `assets/models/city/lod/38-cinema.glb#image=0` | לא | 21,203 | 256×256 | JPEG | outside_offline_set | 21,203 | 0 | לא נבדק |
| `assets/models/city/lod/39-park-with-fountain.glb#image=0` | לא | 18,277 | 256×256 | JPEG | outside_offline_set | 18,277 | 0 | לא נבדק |
| `assets/models/city/lod/40-playground.glb#image=0` | לא | 22,459 | 256×256 | JPEG | outside_offline_set | 22,459 | 0 | לא נבדק |
| `assets/models/city/lod/41-pine-tree.glb#image=0` | לא | 18,438 | 256×256 | JPEG | outside_offline_set | 18,438 | 0 | לא נבדק |
| `assets/models/city/lod/42-round-leafy-tree.glb#image=0` | לא | 18,483 | 256×256 | JPEG | outside_offline_set | 18,483 | 0 | לא נבדק |
| `assets/models/city/lod/44-bush.glb#image=0` | לא | 16,235 | 256×256 | JPEG | outside_offline_set | 16,235 | 0 | לא נבדק |
| `assets/models/city/lod/45-rock-cluster.glb#image=0` | לא | 14,984 | 256×256 | JPEG | outside_offline_set | 14,984 | 0 | לא נבדק |
| `assets/models/city/lod/46-city-bus.glb#image=0` | לא | 21,570 | 256×256 | JPEG | outside_offline_set | 21,570 | 0 | לא נבדק |
| `assets/models/city/lod/47-sedan-car.glb#image=0` | לא | 18,781 | 256×256 | JPEG | outside_offline_set | 18,781 | 0 | לא נבדק |
| `assets/models/city/lod/48-delivery-truck.glb#image=0` | לא | 18,300 | 256×256 | JPEG | outside_offline_set | 18,300 | 0 | לא נבדק |
| `assets/models/city/lod/49-fire-truck.glb#image=0` | לא | 16,790 | 256×256 | JPEG | outside_offline_set | 16,790 | 0 | לא נבדק |
| `assets/models/city/lod/50-police-car.glb#image=0` | לא | 21,490 | 256×256 | JPEG | outside_offline_set | 21,490 | 0 | לא נבדק |
| `assets/models/city/lod/51-ambulance.glb#image=0` | לא | 16,441 | 256×256 | JPEG | outside_offline_set | 16,441 | 0 | לא נבדק |
| `assets/models/city/lod/52-taxi.glb#image=0` | לא | 24,628 | 256×256 | JPEG | outside_offline_set | 24,628 | 0 | לא נבדק |
| `assets/models/city/lod/53-small-bridge.glb#image=0` | לא | 18,229 | 256×256 | JPEG | outside_offline_set | 18,229 | 0 | לא נבדק |
| `assets/models/city/lod/55-traffic-light.glb#image=0` | לא | 17,452 | 256×256 | JPEG | outside_offline_set | 17,452 | 0 | לא נבדק |
| `assets/models/city/lod/palm-tree-lod.glb#image=0` | לא | 81,239 | 512×512 | JPEG | outside_offline_set | 81,239 | 0 | לא נבדק |
| `assets/models/enemy-gunboat-512.glb#image=0` | לא | 53,079 | 512×512 | JPEG | outside_offline_set | 53,079 | 0 | לא נבדק |
| `assets/models/enemy-ship-b-512.glb#image=0` | לא | 79,595 | 512×512 | JPEG | outside_offline_set | 79,595 | 0 | לא נבדק |
| `assets/models/fire-station-512.glb#image=0` | כן | 94,447 | 512×512 | JPEG | keep_original | 94,447 | 0 | 1.000000 |
| `assets/models/fire-truck-512.glb#image=0` | כן | 88,204 | 512×512 | JPEG | keep_original | 88,204 | 0 | 1.000000 |
| `assets/models/firefighter-rigged-512.glb#image=0` | כן | 101,461 | 512×512 | JPEG | keep_original | 101,461 | 0 | 1.000000 |
| `assets/models/hoops-big.glb#image=0` | לא | 53,834 | 512×512 | PNG | outside_offline_set | 53,834 | 0 | לא נבדק |
| `assets/models/hoops-big.glb#image=1` | לא | 4,889 | 256×256 | PNG | outside_offline_set | 4,889 | 0 | לא נבדק |
| `assets/models/hoops-big.glb#image=2` | לא | 8,564 | 256×256 | PNG | outside_offline_set | 8,564 | 0 | לא נבדק |
| `assets/models/hoops-big.glb#image=3` | לא | 5,631 | 256×256 | JPEG | outside_offline_set | 5,631 | 0 | לא נבדק |
| `assets/models/hoops-big.glb#image=4` | לא | 57,280 | 512×512 | JPEG | outside_offline_set | 57,280 | 0 | לא נבדק |
| `assets/models/hoops-big.glb#image=5` | לא | 56,616 | 1024×1024 | JPEG | outside_offline_set | 56,616 | 0 | לא נבדק |
| `assets/models/hoops-forward.glb#image=0` | לא | 668 | 256×256 | JPEG | outside_offline_set | 668 | 0 | לא נבדק |
| `assets/models/hoops-forward.glb#image=1` | לא | 8,564 | 256×256 | PNG | outside_offline_set | 8,564 | 0 | לא נבדק |
| `assets/models/hoops-forward.glb#image=2` | לא | 5,631 | 256×256 | JPEG | outside_offline_set | 5,631 | 0 | לא נבדק |
| `assets/models/hoops-forward.glb#image=3` | לא | 57,280 | 512×512 | JPEG | outside_offline_set | 57,280 | 0 | לא נבדק |
| `assets/models/hoops-forward.glb#image=4` | לא | 57,419 | 512×512 | PNG | outside_offline_set | 57,419 | 0 | לא נבדק |
| `assets/models/hoops-forward.glb#image=5` | לא | 69,897 | 1024×1024 | JPEG | outside_offline_set | 69,897 | 0 | לא נבדק |
| `assets/models/hoops-guard.glb#image=0` | לא | 4,732 | 256×256 | PNG | outside_offline_set | 4,732 | 0 | לא נבדק |
| `assets/models/hoops-guard.glb#image=1` | לא | 8,564 | 256×256 | PNG | outside_offline_set | 8,564 | 0 | לא נבדק |
| `assets/models/hoops-guard.glb#image=2` | לא | 5,631 | 256×256 | JPEG | outside_offline_set | 5,631 | 0 | לא נבדק |
| `assets/models/hoops-guard.glb#image=3` | לא | 57,280 | 512×512 | JPEG | outside_offline_set | 57,280 | 0 | לא נבדק |
| `assets/models/hoops-guard.glb#image=4` | לא | 47,409 | 512×512 | PNG | outside_offline_set | 47,409 | 0 | לא נבדק |
| `assets/models/hoops-guard.glb#image=5` | לא | 57,820 | 1024×1024 | JPEG | outside_offline_set | 57,820 | 0 | לא נבדק |
| `assets/models/hoops-wing.glb#image=0` | לא | 4,585 | 256×256 | PNG | outside_offline_set | 4,585 | 0 | לא נבדק |
| `assets/models/hoops-wing.glb#image=1` | לא | 8,564 | 256×256 | PNG | outside_offline_set | 8,564 | 0 | לא נבדק |
| `assets/models/hoops-wing.glb#image=2` | לא | 5,631 | 256×256 | JPEG | outside_offline_set | 5,631 | 0 | לא נבדק |
| `assets/models/hoops-wing.glb#image=3` | לא | 57,280 | 512×512 | JPEG | outside_offline_set | 57,280 | 0 | לא נבדק |
| `assets/models/hoops-wing.glb#image=4` | לא | 44,647 | 512×512 | PNG | outside_offline_set | 44,647 | 0 | לא נבדק |
| `assets/models/hoops-wing.glb#image=5` | לא | 73,493 | 1024×1024 | JPEG | outside_offline_set | 73,493 | 0 | לא נבדק |
| `assets/models/hospital-512.glb#image=0` | כן | 70,231 | 512×512 | JPEG | keep_original | 70,231 | 0 | 1.000000 |
| `assets/models/house-a-512.glb#image=0` | כן | 123,140 | 512×512 | JPEG | keep_original | 123,140 | 0 | 1.000000 |
| `assets/models/hydrant-512.glb#image=0` | לא | 44,498 | 512×512 | JPEG | outside_offline_set | 44,498 | 0 | לא נבדק |
| `assets/models/palm-tree-512.glb#image=0` | כן | 81,239 | 512×512 | JPEG | keep_original | 81,239 | 0 | 1.000000 |
| `assets/models/ship-player.glb#image=0` | לא | 170,443 | 1024×1024 | JPEG | outside_offline_set | 170,443 | 0 | לא נבדק |
| `assets/models/shop-corner-512.glb#image=0` | כן | 100,047 | 512×512 | JPEG | keep_original | 100,047 | 0 | 1.000000 |
| `assets/naval-v7/textures/fleet-tide-1024.png` | כן | 171,882 | 1024×1024 | PNG | webp_lossless_s1 | 162,020 | 9,862 | 1.000000 |
| `assets/naval-v7/textures/blank-1.png` | כן | 70 | 1×1 | PNG | webp_lossless_s1 + הסרת אלפא אטום | 38 | 32 | 1.000000 |
| `assets/naval-v7/textures/fleet-ember-1024.png` | כן | 173,696 | 1024×1024 | PNG | webp_lossless_s1 | 163,930 | 9,766 | 1.000000 |
| `assets/progress-board-v1/art/badges/city-helper.svg` | כן | 1,839 | 128×128 | SVG | keep_vector | 1,839 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/explorer.svg` | כן | 1,881 | 128×128 | SVG | keep_vector | 1,881 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/first-step.svg` | כן | 1,920 | 128×128 | SVG | keep_vector | 1,920 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/game-progress.svg` | כן | 1,809 | 128×128 | SVG | keep_vector | 1,809 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/game-specialist.svg` | כן | 1,947 | 128×128 | SVG | keep_vector | 1,947 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/honest-voice.svg` | כן | 1,833 | 128×128 | SVG | keep_vector | 1,833 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/keep-trying.svg` | כן | 1,741 | 128×128 | SVG | keep_vector | 1,741 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/many-paths.svg` | כן | 1,876 | 128×128 | SVG | keep_vector | 1,876 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/new-game.svg` | כן | 1,964 | 128×128 | SVG | keep_vector | 1,964 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/new-workout.svg` | כן | 1,819 | 128×128 | SVG | keep_vector | 1,819 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/personal-step.svg` | כן | 1,759 | 128×128 | SVG | keep_vector | 1,759 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/practice-progress.svg` | כן | 1,831 | 128×128 | SVG | keep_vector | 1,831 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/rescue-hand.svg` | כן | 1,817 | 128×128 | SVG | keep_vector | 1,817 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/rescue-team.svg` | כן | 1,843 | 128×128 | SVG | keep_vector | 1,843 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/seven-in-row.svg` | כן | 2,099 | 128×128 | SVG | keep_vector | 2,099 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/stage-collection.svg` | כן | 1,883 | 128×128 | SVG | keep_vector | 1,883 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/three-days.svg` | כן | 1,892 | 128×128 | SVG | keep_vector | 1,892 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/three-in-row.svg` | כן | 1,800 | 128×128 | SVG | keep_vector | 1,800 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/three-stars.svg` | כן | 2,055 | 128×128 | SVG | keep_vector | 2,055 | 0 | וקטור |
| `assets/progress-board-v1/art/badges/try-again.svg` | כן | 1,865 | 128×128 | SVG | keep_vector | 1,865 | 0 | וקטור |
| `assets/progress-board-v1/art/praise-ribbon.svg` | כן | 872 | 88×64 | SVG | keep_vector | 872 | 0 | וקטור |
| `assets/progress-board-v1/art/unlock/01.svg` | כן | 912 | 128×128 | SVG | keep_vector | 912 | 0 | וקטור |
| `assets/progress-board-v1/art/unlock/02.svg` | כן | 912 | 128×128 | SVG | keep_vector | 912 | 0 | וקטור |
| `assets/progress-board-v1/art/unlock/03.svg` | כן | 912 | 128×128 | SVG | keep_vector | 912 | 0 | וקטור |
| `assets/progress-board-v1/art/unlock/04.svg` | כן | 915 | 128×128 | SVG | keep_vector | 915 | 0 | וקטור |
| `assets/progress-board-v1/art/unlock/05.svg` | כן | 925 | 128×128 | SVG | keep_vector | 925 | 0 | וקטור |
| `assets/progress-board-v1/art/unlock/06.svg` | כן | 930 | 128×128 | SVG | keep_vector | 930 | 0 | וקטור |
| `assets/progress-board-v1/art/unlock/07.svg` | כן | 924 | 128×128 | SVG | keep_vector | 924 | 0 | וקטור |
| `assets/progress-board-v1/art/unlock/08.svg` | כן | 931 | 128×128 | SVG | keep_vector | 931 | 0 | וקטור |
| `assets/racing-broadcast-v1/card-frame.svg` | כן | 572 | 48×48 | SVG | keep_vector | 572 | 0 | וקטור |
| `assets/racing-broadcast-v1/leaderboard-strip.svg` | כן | 659 | 150×12 | SVG | keep_vector | 659 | 0 | וקטור |
| `assets/racing-broadcast-v1/podium.webp` | כן | 67,404 | 844×390 | WEBP | keep_original | 67,404 | 0 | 1.000000 |
| `assets/racing-broadcast-v1/teams/cloud.svg` | כן | 764 | 64×64 | SVG | keep_vector | 764 | 0 | וקטור |
| `assets/racing-broadcast-v1/teams/flame.svg` | כן | 801 | 64×64 | SVG | keep_vector | 801 | 0 | וקטור |
| `assets/racing-broadcast-v1/teams/forest.svg` | כן | 667 | 64×64 | SVG | keep_vector | 667 | 0 | וקטור |
| `assets/racing-broadcast-v1/teams/night.svg` | כן | 770 | 64×64 | SVG | keep_vector | 770 | 0 | וקטור |
| `assets/racing-broadcast-v1/teams/purple.svg` | כן | 746 | 64×64 | SVG | keep_vector | 746 | 0 | וקטור |
| `assets/racing-broadcast-v1/teams/rock.svg` | כן | 787 | 64×64 | SVG | keep_vector | 787 | 0 | וקטור |
| `assets/racing-broadcast-v1/teams/sand.svg` | כן | 798 | 64×64 | SVG | keep_vector | 798 | 0 | וקטור |
| `assets/racing-broadcast-v1/teams/sea.svg` | כן | 782 | 64×64 | SVG | keep_vector | 782 | 0 | וקטור |
| `assets/racing-broadcast-v1/teams/silver.svg` | כן | 802 | 64×64 | SVG | keep_vector | 802 | 0 | וקטור |
| `assets/racing-broadcast-v1/teams/sun.svg` | כן | 786 | 64×64 | SVG | keep_vector | 786 | 0 | וקטור |
| `assets/racing-broadcast-v1/teams/sunset.svg` | כן | 773 | 64×64 | SVG | keep_vector | 773 | 0 | וקטור |
| `assets/racing-broadcast-v1/teams/wave.svg` | כן | 792 | 64×64 | SVG | keep_vector | 792 | 0 | וקטור |
| `assets/racing-crash-fx-v1/formula-tire.glb#image=0` | כן | 8,275 | 128×128 | PNG | webp_95_s1 + הסרת אלפא אטום | 1,084 | 7,191 | 0.985258 |
| `assets/racing-crash-fx-v1/smoke-dust-atlas.png` | כן | 34,722 | 256×256 | PNG | webp_85_s1 | 9,248 | 25,474 | 0.980865 |
| `assets/racing-crash-fx-v1/sparks-atlas.png` | כן | 13,068 | 256×256 | PNG | webp_lossless_s1 | 9,538 | 3,530 | 1.000000 |
| `assets/racing-league-v1/backgrounds/podium.webp` | כן | 21,572 | 844×390 | WEBP | webp_85_s1 | 16,746 | 4,826 | 0.981293 |
| `assets/racing-league-v1/backgrounds/season.webp` | כן | 10,746 | 580×240 | WEBP | keep_original | 10,746 | 0 | 1.000000 |
| `assets/racing-league-v1/medals/bronze.svg` | כן | 1,020 | 64×64 | SVG | keep_vector | 1,020 | 0 | וקטור |
| `assets/racing-league-v1/medals/gold.svg` | כן | 1,020 | 64×64 | SVG | keep_vector | 1,020 | 0 | וקטור |
| `assets/racing-league-v1/medals/silver.svg` | כן | 1,020 | 64×64 | SVG | keep_vector | 1,020 | 0 | וקטור |
| `assets/racing-league-v1/teams/flame.svg` | כן | 443 | 96×96 | SVG | keep_vector | 443 | 0 | וקטור |
| `assets/racing-league-v1/teams/forest.svg` | כן | 394 | 96×96 | SVG | keep_vector | 394 | 0 | וקטור |
| `assets/racing-league-v1/teams/gold.svg` | כן | 455 | 96×96 | SVG | keep_vector | 455 | 0 | וקטור |
| `assets/racing-league-v1/teams/night.svg` | כן | 396 | 96×96 | SVG | keep_vector | 396 | 0 | וקטור |
| `assets/racing-league-v1/teams/ocean.svg` | כן | 478 | 96×96 | SVG | keep_vector | 478 | 0 | וקטור |
| `assets/racing-league-v1/teams/silver.svg` | כן | 423 | 96×96 | SVG | keep_vector | 423 | 0 | וקטור |
| `assets/racing-league-v1/trophies/driver-champion.svg` | כן | 1,556 | 160×200 | SVG | keep_vector | 1,556 | 0 | וקטור |
| `assets/racing-league-v1/trophies/team-champion.svg` | כן | 1,431 | 160×200 | SVG | keep_vector | 1,431 | 0 | וקטור |
| `assets/racing-pit-v1/icons/pit_entry.svg` | כן | 342 | 96×96 | SVG | keep_vector | 342 | 0 | וקטור |
| `assets/racing-pit-v1/icons/tire_wear_0.svg` | כן | 881 | 96×96 | SVG | keep_vector | 881 | 0 | וקטור |
| `assets/racing-pit-v1/icons/tire_wear_1.svg` | כן | 809 | 96×96 | SVG | keep_vector | 809 | 0 | וקטור |
| `assets/racing-pit-v1/icons/tire_wear_2.svg` | כן | 790 | 96×96 | SVG | keep_vector | 790 | 0 | וקטור |
| `assets/racing-pit-v1/icons/tire_wear_3.svg` | כן | 719 | 96×96 | SVG | keep_vector | 719 | 0 | וקטור |
| `assets/racing-pit-v1/icons/wheel_change.svg` | כן | 438 | 96×96 | SVG | keep_vector | 438 | 0 | וקטור |
| `assets/racing-tracks-v3/skies/cedar-bend.webp` | כן | 22,434 | 1536×768 | WEBP | webp_95_s0.5 | 18,284 | 4,150 | 0.983145 |
| `assets/racing-tracks-v3/skies/cloud-pass.webp` | כן | 25,974 | 1536×768 | WEBP | webp_95_s0.5 | 19,628 | 6,346 | 0.981848 |
| `assets/racing-tracks-v3/skies/frostline.webp` | כן | 23,464 | 1536×768 | WEBP | webp_95_s0.5 | 19,074 | 4,390 | 0.984895 |
| `assets/racing-tracks-v3/skies/neon-quay.webp` | כן | 14,220 | 1536×768 | WEBP | webp_95_s0.5 | 9,568 | 4,652 | 0.982086 |
| `assets/racing-tracks-v3/skies/red-mesa.webp` | כן | 15,352 | 1536×768 | WEBP | webp_95_s0.5 | 12,396 | 2,956 | 0.985791 |
| `assets/racing-tracks-v3/skies/saltwater-bay.webp` | כן | 25,792 | 1536×768 | WEBP | webp_95_s0.5 | 20,832 | 4,960 | 0.980692 |
| `assets/racing-v7/crowd/spectator.glb#image=0` | כן | 621 | 256×256 | PNG | webp_lossless_s1 | 124 | 497 | 1.000000 |
| `assets/racing-v7/textures/asphalt-color.webp` | כן | 245,406 | 1024×1024 | WEBP | keep_original | 245,406 | 0 | 1.000000 |
| `assets/racing-v7/textures/asphalt-normal.png` | כן | 236,472 | 512×512 | PNG | webp_lossless_s1 | 173,570 | 62,902 | 1.000000 |
| `assets/racing-v7/textures/asphalt-orm.webp` | כן | 13,478 | 1024×1024 | WEBP | keep_original | 13,478 | 0 | 1.000000 |
| `assets/racing-v7/textures/tire-smoke.png` | כן | 2,691 | 64×64 | PNG | webp_lossless_s1 | 1,790 | 901 | 1.000000 |
| `assets/racing/sport-coupe-low.glb#image=0` | לא | 68,436 | 512×512 | WEBP | outside_offline_set | 68,436 | 0 | לא נבדק |
| `assets/racing/sport-coupe-low.glb#image=1` | לא | 7,754 | 128×128 | WEBP | outside_offline_set | 7,754 | 0 | לא נבדק |
| `assets/racing/sport-coupe-low.glb#image=2` | לא | 27,974 | 512×512 | WEBP | outside_offline_set | 27,974 | 0 | לא נבדק |
| `assets/racing/sport-coupe.glb#image=0` | לא | 68,436 | 512×512 | WEBP | outside_offline_set | 68,436 | 0 | לא נבדק |
| `assets/racing/sport-coupe.glb#image=1` | לא | 7,754 | 128×128 | WEBP | outside_offline_set | 7,754 | 0 | לא נבדק |
| `assets/racing/sport-coupe.glb#image=2` | לא | 27,974 | 512×512 | WEBP | outside_offline_set | 27,974 | 0 | לא נבדק |
| `assets/soccer-realism/turf-albedo-1k.jpg` | כן | 356,383 | 1024×1024 | JPEG | keep_original | 356,383 | 0 | 1.000000 |
| `assets/soccer-realism/turf-normal-gl-1k.jpg` | כן | 478,627 | 1024×1024 | JPEG | keep_original | 478,627 | 0 | 1.000000 |
| `assets/soccer-v24/fx/sprites/ball-trail.png` | כן | 1,819 | 256×32 | PNG | webp_lossless_s1 | 1,732 | 87 | 1.000000 |
| `assets/soccer-v24/fx/sprites/click-ring.png` | כן | 14,670 | 512×64 | PNG | webp_lossless_s1 | 7,480 | 7,190 | 1.000000 |
| `assets/soccer-v24/fx/sprites/goal-confetti.png` | כן | 68,314 | 512×256 | PNG | webp_lossless_s1 | 48,330 | 19,984 | 1.000000 |
| `assets/soccer-v24/fx/sprites/goal-net-ripple.png` | כן | 46,887 | 1024×128 | PNG | webp_lossless_s1 | 10,956 | 35,931 | 1.000000 |
| `assets/soccer-v24/fx/sprites/landing-turf.png` | כן | 19,352 | 256×256 | PNG | webp_lossless_s1 | 12,058 | 7,294 | 1.000000 |
| `assets/soccer-v24/fx/sprites/power-kick.png` | כן | 23,873 | 768×128 | PNG | webp_lossless_s1 | 14,198 | 9,675 | 1.000000 |
| `assets/soccer-v24/fx/sprites/selected-player-ring.png` | כן | 21,210 | 512×64 | PNG | webp_lossless_s1 | 7,764 | 13,446 | 1.000000 |
| `assets/soccer-v24/fx/sprites/slide-turf.png` | כן | 19,111 | 256×256 | PNG | webp_lossless_s1 | 11,914 | 7,197 | 1.000000 |
| `assets/soccer-v24/pitch/atlas.png` | כן | 398,211 | 1024×1024 | PNG | webp_lossless_s1 | 173,612 | 224,599 | 1.000000 |
| `assets/soccer-v241/referee/referee.glb#image=0` | כן | 161,765 | 512×512 | PNG | webp_lossless_s1 | 111,554 | 50,211 | 1.000000 |
| `assets/soccer-v4/turf-color-512.jpg` | כן | 45,591 | 512×512 | JPEG | keep_original | 45,591 | 0 | 1.000000 |
| `assets/soccer-v4/turf-normal-512.jpg` | כן | 68,274 | 512×512 | JPEG | keep_original | 68,274 | 0 | 1.000000 |
| `assets/soccer-v7/goalkeeper-far.glb#image=0` | כן | 26,316 | 1024×1024 | WEBP | keep_original | 26,316 | 0 | 1.000000 |
| `assets/soccer-v7/goalkeeper-near.glb#image=0` | כן | 137,478 | 1024×1024 | WEBP | webp_95_s1 | 123,772 | 13,706 | 0.990394 |
| `assets/soccer-v7/goalkeeper-near.glb#image=1` | כן | 188,488 | 1024×1024 | WEBP | keep_original | 188,488 | 0 | 1.000000 |
| `assets/soccer-v7/goalkeeper-near.glb#image=2` | כן | 26,316 | 1024×1024 | WEBP | keep_original | 26,316 | 0 | 1.000000 |
| `assets/soccer-v7/player-01-far.glb#image=0` | כן | 25,666 | 1024×1024 | WEBP | keep_original | 25,666 | 0 | 1.000000 |
| `assets/soccer-v7/player-01-near.glb#image=0` | כן | 121,600 | 1024×1024 | WEBP | webp_95_s1 | 110,986 | 10,614 | 0.992758 |
| `assets/soccer-v7/player-01-near.glb#image=1` | כן | 196,342 | 1024×1024 | WEBP | keep_original | 196,342 | 0 | 1.000000 |
| `assets/soccer-v7/player-01-near.glb#image=2` | כן | 25,666 | 1024×1024 | WEBP | keep_original | 25,666 | 0 | 1.000000 |
| `assets/soccer-v7/player-04-far.glb#image=0` | כן | 25,634 | 1024×1024 | WEBP | keep_original | 25,634 | 0 | 1.000000 |
| `assets/soccer-v7/player-04-near.glb#image=0` | כן | 160,098 | 1024×1024 | WEBP | webp_95_s1 | 133,848 | 26,250 | 0.987399 |
| `assets/soccer-v7/player-04-near.glb#image=1` | כן | 196,866 | 1024×1024 | WEBP | keep_original | 196,866 | 0 | 1.000000 |
| `assets/soccer-v7/player-04-near.glb#image=2` | כן | 25,634 | 1024×1024 | WEBP | keep_original | 25,634 | 0 | 1.000000 |
| `assets/soccer-v8/crowd-atlas.webp` | כן | 98,080 | 1024×1024 | WEBP | keep_original | 98,080 | 0 | 1.000000 |
| `assets/soccer-v8/crowd-bed.webp` | כן | 3,292 | 512×64 | WEBP | keep_original | 3,292 | 0 | 1.000000 |
| `assets/soccer-v8/crowd-distant.webp` | כן | 47,414 | 512×256 | WEBP | keep_original | 47,414 | 0 | 1.000000 |
| `assets/soccer-v8/evening-sky.webp` | כן | 3,916 | 1024×512 | WEBP | webp_95_s0.5 | 2,512 | 1,404 | 0.992792 |
| `assets/soccer-v8/goal-net.webp` | כן | 1,154 | 256×256 | WEBP | webp_lossless_s1 | 962 | 192 | 1.000000 |
| `assets/soccer-v8/goal-shadow.webp` | כן | 4,696 | 256×256 | WEBP | keep_original | 4,696 | 0 | 1.000000 |
| `assets/soccer-v8/lamp-glow.webp` | כן | 1,150 | 128×128 | WEBP | keep_original | 1,150 | 0 | 1.000000 |
| `assets/soccer-v8/perimeter-led.webp` | כן | 14,388 | 1024×128 | WEBP | keep_original | 14,388 | 0 | 1.000000 |
| `assets/soccer-v8/pitch.webp` | כן | 75,252 | 1024×1024 | WEBP | webp_95_s1 | 71,914 | 3,338 | 0.996509 |
| `assets/tennis-callouts-v1/net-club.svg` | כן | 1,330 | 256×256 | SVG | keep_vector | 1,330 | 0 | וקטור |
| `assets/tennis-callouts-v1/out-club.svg` | כן | 1,317 | 256×256 | SVG | keep_vector | 1,317 | 0 | וקטור |
| `assets/tennis-stadium-v1/crowd-atlas.webp` | כן | 63,120 | 1024×512 | WEBP | keep_original | 63,120 | 0 | 1.000000 |
| `assets/tennis-stadium-v1/evening-city.png` | כן | 4,902 | 1024×512 | PNG | webp_lossless_s1 | 3,614 | 1,288 | 1.000000 |
| `assets/tennis-stadium-v1/score-display.png` | כן | 596 | 512×256 | PNG | webp_lossless_s1 | 364 | 232 | 1.000000 |
| `assets/tennis-ui-fx-v1/out-cross.png` | כן | 2,002 | 256×256 | PNG | webp_lossless_s1 | 1,586 | 416 | 1.000000 |
| `assets/tennis-ui-fx-v1/serve-arrow-center.png` | כן | 3,705 | 256×256 | PNG | webp_lossless_s1 | 2,330 | 1,375 | 1.000000 |
| `assets/tennis-ui-fx-v1/serve-arrow-left.png` | כן | 3,623 | 256×256 | PNG | webp_lossless_s1 | 2,346 | 1,277 | 1.000000 |
| `assets/tennis-ui-fx-v1/serve-arrow-right.png` | כן | 3,615 | 256×256 | PNG | webp_lossless_s1 | 2,338 | 1,277 | 1.000000 |
| `assets/tennis-ui-fx-v1/sign-out.png` | כן | 1,297 | 256×256 | PNG | webp_lossless_s1 | 944 | 353 | 1.000000 |
| `assets/tennis-ui-v2/button-drop-idle.svg` | כן | 847 | 128×128 | SVG | keep_vector | 847 | 0 | וקטור |
| `assets/tennis-ui-v2/button-drop-pressed.svg` | כן | 894 | 128×128 | SVG | keep_vector | 894 | 0 | וקטור |
| `assets/tennis-ui-v2/button-lob-idle.svg` | כן | 731 | 128×128 | SVG | keep_vector | 731 | 0 | וקטור |
| `assets/tennis-ui-v2/button-lob-pressed.svg` | כן | 731 | 128×128 | SVG | keep_vector | 731 | 0 | וקטור |
| `assets/tennis-ui-v2/button-serve-idle.svg` | כן | 971 | 128×128 | SVG | keep_vector | 971 | 0 | וקטור |
| `assets/tennis-ui-v2/button-serve-pressed.svg` | כן | 1,018 | 128×128 | SVG | keep_vector | 1,018 | 0 | וקטור |
| `assets/tennis-ui-v2/button-smash-idle.svg` | כן | 643 | 128×128 | SVG | keep_vector | 643 | 0 | וקטור |
| `assets/tennis-ui-v2/button-smash-pressed.svg` | כן | 690 | 128×128 | SVG | keep_vector | 690 | 0 | וקטור |
| `assets/tennis-ui-v2/fx-net.svg` | כן | 789 | 256×256 | SVG | keep_vector | 789 | 0 | וקטור |
| `assets/tennis-ui-v2/fx-out.svg` | כן | 437 | 256×256 | SVG | keep_vector | 437 | 0 | וקטור |
| `assets/tennis-v7/court-clay.glb#image=0` | כן | 197,736 | 1024×1024 | JPEG | keep_original | 197,736 | 0 | 1.000000 |
| `assets/tennis-v7/court-clay.glb#image=1` | כן | 31,806 | 512×512 | JPEG | keep_original | 31,806 | 0 | 1.000000 |
| `assets/tennis-v7/court-grass.glb#image=0` | כן | 163,399 | 1024×1024 | JPEG | keep_original | 163,399 | 0 | 1.000000 |
| `assets/tennis-v7/court-grass.glb#image=1` | כן | 38,617 | 512×512 | JPEG | keep_original | 38,617 | 0 | 1.000000 |
| `assets/tennis-v7/court-hard.glb#image=0` | כן | 121,347 | 1024×1024 | JPEG | keep_original | 121,347 | 0 | 1.000000 |
| `assets/tennis-v7/court-hard.glb#image=1` | כן | 5,351 | 512×512 | JPEG | keep_original | 5,351 | 0 | 1.000000 |
| `assets/textures/city-asphalt.jpg` | כן | 266,017 | 1024×1024 | JPEG | keep_original | 266,017 | 0 | 1.000000 |
| `assets/textures/city-pavers.jpg` | כן | 182,900 | 1024×1024 | JPEG | keep_original | 182,900 | 0 | 1.000000 |
| `assets/textures/coastal-grass.jpg` | כן | 150,468 | 1024×1024 | JPEG | keep_original | 150,468 | 0 | 1.000000 |
| `assets/textures/coastal-sand.jpg` | כן | 71,525 | 1024×1024 | JPEG | keep_original | 71,525 | 0 | 1.000000 |
| `assets/textures/hoops-crowd.webp` | כן | 116,946 | 1024×1152 | WEBP | keep_original | 116,946 | 0 | 1.000000 |
| `assets/textures/naval-waternormals.jpg` | כן | 248,813 | 1024×1024 | JPEG | keep_animation_or_exif | 248,813 | 0 | 1.000000 |
| `assets/ui-icons-v2/normal/coin.svg` | כן | 384 | 96×96 | SVG | keep_vector | 384 | 0 | וקטור |
| `assets/ui-icons-v2/normal/mute.svg` | כן | 322 | 96×96 | SVG | keep_vector | 322 | 0 | וקטור |
| `assets/ui-icons-v2/normal/pause.svg` | כן | 274 | 96×96 | SVG | keep_vector | 274 | 0 | וקטור |
| `assets/ui-icons-v2/normal/resume.svg` | כן | 266 | 96×96 | SVG | keep_vector | 266 | 0 | וקטור |
| `assets/ui-icons-v2/normal/sound.svg` | כן | 330 | 96×96 | SVG | keep_vector | 330 | 0 | וקטור |
| `assets/ui-icons-v2/pressed/coin.svg` | כן | 426 | 96×96 | SVG | keep_vector | 426 | 0 | וקטור |
| `assets/ui-icons-v2/pressed/mute.svg` | כן | 364 | 96×96 | SVG | keep_vector | 364 | 0 | וקטור |
| `assets/ui-icons-v2/pressed/pause.svg` | כן | 316 | 96×96 | SVG | keep_vector | 316 | 0 | וקטור |
| `assets/ui-icons-v2/pressed/resume.svg` | כן | 308 | 96×96 | SVG | keep_vector | 308 | 0 | וקטור |
| `assets/ui-icons-v2/pressed/sound.svg` | כן | 372 | 96×96 | SVG | keep_vector | 372 | 0 | וקטור |
| `assets/ultra-fire/tree-a-512.glb#image=0` | לא | 69,096 | 512×512 | JPEG | outside_offline_set | 69,096 | 0 | לא נבדק |
| `assets/ultra-hub/alpine.webp` | כן | 87,554 | 960×600 | WEBP | webp_85_s1 | 84,916 | 2,638 | 0.989844 |
| `assets/ultra-hub/boars.webp` | כן | 53,644 | 844×390 | WEBP | webp_85_s1 | 50,926 | 2,718 | 0.983825 |
| `assets/ultra-hub/catch.webp` | כן | 46,114 | 960×600 | WEBP | webp_85_s1 | 46,000 | 114 | 0.980110 |
| `assets/ultra-hub/fire.webp` | כן | 39,974 | 960×600 | WEBP | webp_85_s1 | 32,602 | 7,372 | 0.985111 |
| `assets/ultra-hub/football.webp` | כן | 66,696 | 960×600 | WEBP | webp_85_s1 | 59,008 | 7,688 | 0.985087 |
| `assets/ultra-hub/hoops.webp` | כן | 65,966 | 960×600 | WEBP | keep_original | 65,966 | 0 | 1.000000 |
| `assets/ultra-hub/island.webp` | לא | 84,470 | 960×600 | WEBP | outside_offline_set | 84,470 | 0 | לא נבדק |
| `assets/ultra-hub/naval.webp` | כן | 46,920 | 960×600 | WEBP | keep_original | 46,920 | 0 | 1.000000 |
| `assets/ultra-hub/racing.webp` | כן | 59,534 | 960×600 | WEBP | keep_original | 59,534 | 0 | 1.000000 |
| `assets/ultra-hub/space.webp` | כן | 26,868 | 960×600 | WEBP | webp_85_s1 | 22,380 | 4,488 | 0.983516 |
| `assets/ultra-hub/tennis.webp` | כן | 92,088 | 960×600 | WEBP | keep_original | 92,088 | 0 | 1.000000 |
| `assets/upgrade-offer/icons/accuracy.svg` | כן | 503 | 48×48 | SVG | keep_vector | 503 | 0 | וקטור |
| `assets/upgrade-offer/icons/aerodynamics.svg` | כן | 535 | 48×48 | SVG | keep_vector | 535 | 0 | וקטור |
| `assets/upgrade-offer/icons/armor.svg` | כן | 532 | 48×48 | SVG | keep_vector | 532 | 0 | וקטור |
| `assets/upgrade-offer/icons/arrow-up.svg` | כן | 480 | 48×48 | SVG | keep_vector | 480 | 0 | וקטור |
| `assets/upgrade-offer/icons/brakes.svg` | כן | 586 | 48×48 | SVG | keep_vector | 586 | 0 | וקטור |
| `assets/upgrade-offer/icons/cannon.svg` | כן | 532 | 48×48 | SVG | keep_vector | 532 | 0 | וקטור |
| `assets/upgrade-offer/icons/coin.svg` | כן | 522 | 48×48 | SVG | keep_vector | 522 | 0 | וקטור |
| `assets/upgrade-offer/icons/defense.svg` | כן | 519 | 48×48 | SVG | keep_vector | 519 | 0 | וקטור |
| `assets/upgrade-offer/icons/engine.svg` | כן | 541 | 48×48 | SVG | keep_vector | 541 | 0 | וקטור |
| `assets/upgrade-offer/icons/goalkeeper.svg` | כן | 546 | 48×48 | SVG | keep_vector | 546 | 0 | וקטור |
| `assets/upgrade-offer/icons/jump.svg` | כן | 513 | 48×48 | SVG | keep_vector | 513 | 0 | וקטור |
| `assets/upgrade-offer/icons/kick.svg` | כן | 553 | 48×48 | SVG | keep_vector | 553 | 0 | וקטור |
| `assets/upgrade-offer/icons/lock.svg` | כן | 526 | 48×48 | SVG | keep_vector | 526 | 0 | וקטור |
| `assets/upgrade-offer/icons/nitro.svg` | כן | 544 | 48×48 | SVG | keep_vector | 544 | 0 | וקטור |
| `assets/upgrade-offer/icons/racket.svg` | כן | 565 | 48×48 | SVG | keep_vector | 565 | 0 | וקטור |
| `assets/upgrade-offer/icons/shield.svg` | כן | 498 | 48×48 | SVG | keep_vector | 498 | 0 | וקטור |
| `assets/upgrade-offer/icons/speed.svg` | כן | 518 | 48×48 | SVG | keep_vector | 518 | 0 | וקטור |
| `assets/upgrade-offer/icons/star.svg` | כן | 520 | 48×48 | SVG | keep_vector | 520 | 0 | וקטור |
| `assets/upgrade-offer/icons/tennis-power.svg` | כן | 518 | 48×48 | SVG | keep_vector | 518 | 0 | וקטור |
| `assets/upgrade-offer/icons/throw-power.svg` | כן | 559 | 48×48 | SVG | keep_vector | 559 | 0 | וקטור |
| `assets/upgrade-offer/icons/tires.svg` | כן | 585 | 48×48 | SVG | keep_vector | 585 | 0 | וקטור |
| `assets/upgrade-offer/icons/upgrade.svg` | כן | 506 | 48×48 | SVG | keep_vector | 506 | 0 | וקטור |
| `design/alpine-track/textures/groomed-normal.webp` | כן | 28,636 | 128×128 | WEBP | png_lossless_s1 | 17,457 | 11,179 | 1.000000 |
| `design/alpine-track/textures/groomed-snow.webp` | כן | 79,646 | 256×256 | WEBP | webp_lossless_s1 | 79,466 | 180 | 1.000000 |
| `design/alpine-track/textures/snow-ripples.webp` | כן | 61,444 | 256×256 | WEBP | webp_lossless_s0.75 | 35,054 | 26,390 | 0.983290 |
| `design/alpine-v5/atlases/landing-cloud.png` | כן | 23,178 | 512×512 | PNG | webp_100_s1 | 12,418 | 10,760 | 1.000000 |
| `design/alpine-v5/atlases/powder-spray.png` | כן | 25,611 | 512×512 | PNG | webp_100_s1 | 12,378 | 13,233 | 1.000000 |
| `design/alpine-v5/atlases/snow-flecks.png` | כן | 11,600 | 256×256 | PNG | webp_lossless_s1 | 6,466 | 5,134 | 1.000000 |
| `design/alpine-v5/backgrounds/fog-landscape.webp` | כן | 117,206 | 1536×864 | WEBP | webp_85_s1 | 103,968 | 13,238 | 0.981580 |
| `design/alpine-v5/backgrounds/fog-portrait.webp` | כן | 63,348 | 720×1280 | WEBP | webp_85_s1 | 56,170 | 7,178 | 0.983169 |
| `design/alpine-v5/backgrounds/night-floodlit-landscape.webp` | כן | 125,752 | 1536×864 | WEBP | webp_85_s1 | 109,768 | 15,984 | 0.981694 |
| `design/alpine-v5/backgrounds/night-floodlit-portrait.webp` | כן | 66,452 | 720×1280 | WEBP | webp_85_s1 | 58,090 | 8,362 | 0.983984 |
| `design/alpine-v5/backgrounds/sunset-landscape.webp` | כן | 138,576 | 1536×864 | WEBP | keep_original | 138,576 | 0 | 1.000000 |
| `design/alpine-v5/backgrounds/sunset-portrait.webp` | כן | 75,298 | 720×1280 | WEBP | keep_original | 75,298 | 0 | 1.000000 |
| `design/alpine-v5/decals/route-and-snow.png` | כן | 37,845 | 512×512 | PNG | webp_100_s1 | 19,446 | 18,399 | 0.991860 |
| `design/alpine-v5/effects/fog-ribbon.png` | כן | 6,962 | 512×128 | PNG | webp_lossless_s1 | 4,568 | 2,394 | 1.000000 |
| `design/alpine-v5/effects/light-cone.png` | כן | 4,490 | 128×256 | PNG | webp_100_s1 | 3,038 | 1,452 | 1.000000 |
| `design/alpine-v5/effects/light-pool.png` | כן | 8,154 | 256×256 | PNG | webp_lossless_s1 | 4,912 | 3,242 | 1.000000 |
| `design/alpine-v5/textures/snow-normal.webp` | כן | 50,344 | 256×256 | WEBP | webp_lossless_s1 | 49,468 | 876 | 1.000000 |
| `design/alpine-v5/textures/snow-roughness.webp` | כן | 6,116 | 256×256 | WEBP | webp_lossless_s1 | 6,108 | 8 | 1.000000 |
| `design/alpine-world/models/snow-powder.glb#image=0` | כן | 15,811 | 384×384 | PNG | webp_lossless_s1 | 8,986 | 6,825 | 1.000000 |
| `design/athlete-lod-v1/textures/number-23-mask.png` | כן | 358 | 128×128 | PNG | webp_lossless_s1 | 98 | 260 | 1.000000 |
| `design/baked/basketball-arena-ao.webp` | כן | 45,000 | 512×512 | WEBP | keep_original | 45,000 | 0 | 1.000000 |
| `design/baked/basketball-arena-light.webp` | כן | 14,244 | 256×256 | WEBP | webp_85_s1 | 8,684 | 5,560 | 0.991272 |
| `design/environment/backgrounds/ski-mountains-landscape.webp` | כן | 114,008 | 1280×720 | WEBP | keep_original | 114,008 | 0 | 1.000000 |
| `design/environment/backgrounds/ski-mountains-portrait.webp` | כן | 72,564 | 720×1280 | WEBP | keep_original | 72,564 | 0 | 1.000000 |
| `design/environment/backgrounds/stadium-day-landscape.webp` | כן | 48,784 | 1280×720 | WEBP | keep_original | 48,784 | 0 | 1.000000 |
| `design/environment/backgrounds/stadium-day-portrait.webp` | כן | 34,282 | 720×1280 | WEBP | webp_85_s1 | 32,946 | 1,336 | 0.985793 |
| `design/environment/textures/crowd-dots.webp` | כן | 142,986 | 512×512 | WEBP | keep_original | 142,986 | 0 | 1.000000 |
| `design/environment/textures/grass-mown.webp` | כן | 159,586 | 512×512 | WEBP | keep_original | 159,586 | 0 | 1.000000 |
| `design/environment/textures/parquet.webp` | כן | 72,056 | 512×512 | WEBP | webp_lossless_s1 | 71,998 | 58 | 1.000000 |
| `design/environment/textures/snow.webp` | כן | 124,254 | 512×512 | WEBP | keep_original | 124,254 | 0 | 1.000000 |
| `design/environment/textures/stand-concrete.webp` | כן | 115,602 | 512×512 | WEBP | webp_95_s1 | 110,526 | 5,076 | 0.990432 |
| `design/hoops-v5/models/arena.glb#image=0` | כן | 3,502 | 1024×128 | PNG | webp_lossless_s1 | 1,128 | 2,374 | 1.000000 |
| `design/hoops-v5/models/arena.glb#image=1` | כן | 23,506 | 1024×512 | PNG | webp_lossless_s1 | 9,600 | 13,906 | 1.000000 |
| `design/hoops-v5/models/ball.glb#image=0` | כן | 46,217 | 1024×512 | PNG | webp_lossless_s1 | 27,466 | 18,751 | 1.000000 |
| `design/hoops-v5/models/ball.glb#image=1` | כן | 153,745 | 1024×512 | JPEG | keep_original | 153,745 | 0 | 1.000000 |
| `design/hoops-v5/models/court.glb#image=0` | כן | 18,487 | 512×512 | PNG | webp_lossless_s1 | 11,782 | 6,705 | 1.000000 |
| `design/hoops-v5/models/court.glb#image=1` | כן | 143,676 | 1024×1024 | JPEG | jpeg_95_s1 | 140,229 | 3,447 | 0.997565 |
| `design/hoops-v5/models/court.glb#image=2` | כן | 119,618 | 512×512 | PNG | keep_animation_or_exif | 119,618 | 0 | 1.000000 |
| `design/hoops-v5/models/crowd.glb#image=0` | כן | 683,028 | 1024×1024 | PNG | webp_95_s1 | 211,238 | 471,790 | 0.990928 |
| `design/hoops-v5/models/hoops.glb#image=0` | כן | 2,661 | 256×128 | PNG | webp_lossless_s1 | 954 | 1,707 | 1.000000 |
| `design/hoops/lod-v4/hoops-v4-c-lod.glb#image=0` | כן | 31,688 | 256×256 | WEBP | webp_85_s1 | 31,668 | 20 | 0.989676 |
| `design/hoops/lod-v4/hoops-v4-c-lod.glb#image=1` | כן | 5,632 | 256×256 | WEBP | webp_85_s1 | 5,594 | 38 | 0.993024 |
| `design/hoops/lod-v4/hoops-v4-c-lod.glb#image=2` | כן | 6,892 | 256×256 | WEBP | webp_85_s1 | 6,886 | 6 | 0.995044 |
| `design/hoops/lod-v4/hoops-v4-c-lod.glb#image=3` | כן | 2,476 | 256×256 | WEBP | webp_85_s1 | 2,460 | 16 | 0.990709 |
| `design/hoops/lod-v4/hoops-v4-c-lod.glb#image=4` | כן | 13,116 | 256×256 | WEBP | webp_85_s1 | 13,112 | 4 | 0.995337 |
| `design/hoops/lod-v4/hoops-v4-c-lod.glb#image=5` | כן | 9,996 | 512×512 | WEBP | webp_85_s1 | 9,816 | 180 | 0.992461 |
| `design/hoops/lod-v4/hoops-v4-pf-lod.glb#image=0` | כן | 31,688 | 256×256 | WEBP | webp_85_s1 | 31,668 | 20 | 0.989676 |
| `design/hoops/lod-v4/hoops-v4-pf-lod.glb#image=1` | כן | 5,632 | 256×256 | WEBP | webp_85_s1 | 5,594 | 38 | 0.993024 |
| `design/hoops/lod-v4/hoops-v4-pf-lod.glb#image=2` | כן | 6,892 | 256×256 | WEBP | webp_85_s1 | 6,886 | 6 | 0.995044 |
| `design/hoops/lod-v4/hoops-v4-pf-lod.glb#image=3` | כן | 2,476 | 256×256 | WEBP | webp_85_s1 | 2,460 | 16 | 0.990709 |
| `design/hoops/lod-v4/hoops-v4-pf-lod.glb#image=4` | כן | 13,116 | 256×256 | WEBP | webp_85_s1 | 13,112 | 4 | 0.995337 |
| `design/hoops/lod-v4/hoops-v4-pf-lod.glb#image=5` | כן | 9,996 | 512×512 | WEBP | webp_85_s1 | 9,816 | 180 | 0.992461 |
| `design/hoops/lod-v4/hoops-v4-pg-lod.glb#image=0` | כן | 5,158 | 256×256 | WEBP | webp_85_s1 | 5,124 | 34 | 0.993155 |
| `design/hoops/lod-v4/hoops-v4-pg-lod.glb#image=1` | כן | 6,892 | 256×256 | WEBP | webp_85_s1 | 6,886 | 6 | 0.995044 |
| `design/hoops/lod-v4/hoops-v4-pg-lod.glb#image=2` | כן | 2,476 | 256×256 | WEBP | webp_85_s1 | 2,460 | 16 | 0.990709 |
| `design/hoops/lod-v4/hoops-v4-pg-lod.glb#image=3` | כן | 13,116 | 256×256 | WEBP | webp_85_s1 | 13,112 | 4 | 0.995337 |
| `design/hoops/lod-v4/hoops-v4-pg-lod.glb#image=4` | כן | 21,088 | 256×256 | WEBP | webp_85_s1 | 21,010 | 78 | 0.994716 |
| `design/hoops/lod-v4/hoops-v4-pg-lod.glb#image=5` | כן | 10,924 | 512×512 | WEBP | webp_85_s1 | 10,788 | 136 | 0.991798 |
| `design/hoops/lod-v4/hoops-v4-sf-lod.glb#image=0` | כן | 6,892 | 256×256 | WEBP | webp_85_s1 | 6,886 | 6 | 0.995044 |
| `design/hoops/lod-v4/hoops-v4-sf-lod.glb#image=1` | כן | 2,476 | 256×256 | WEBP | webp_85_s1 | 2,460 | 16 | 0.990709 |
| `design/hoops/lod-v4/hoops-v4-sf-lod.glb#image=2` | כן | 13,116 | 256×256 | WEBP | webp_85_s1 | 13,112 | 4 | 0.995337 |
| `design/hoops/lod-v4/hoops-v4-sf-lod.glb#image=3` | כן | 36,312 | 256×256 | WEBP | webp_85_s1 | 36,238 | 74 | 0.995092 |
| `design/hoops/lod-v4/hoops-v4-sf-lod.glb#image=4` | כן | 12,300 | 512×512 | WEBP | webp_85_s1 | 11,980 | 320 | 0.990501 |
| `design/hoops/lod-v4/hoops-v4-sg-lod.glb#image=0` | כן | 5,150 | 256×256 | WEBP | webp_85_s1 | 5,106 | 44 | 0.993755 |
| `design/hoops/lod-v4/hoops-v4-sg-lod.glb#image=1` | כן | 6,892 | 256×256 | WEBP | webp_85_s1 | 6,886 | 6 | 0.995044 |
| `design/hoops/lod-v4/hoops-v4-sg-lod.glb#image=2` | כן | 2,476 | 256×256 | WEBP | webp_85_s1 | 2,460 | 16 | 0.990709 |
| `design/hoops/lod-v4/hoops-v4-sg-lod.glb#image=3` | כן | 13,116 | 256×256 | WEBP | webp_85_s1 | 13,112 | 4 | 0.995337 |
| `design/hoops/lod-v4/hoops-v4-sg-lod.glb#image=4` | כן | 12,068 | 256×256 | WEBP | webp_85_s1 | 11,954 | 114 | 0.993850 |
| `design/hoops/lod-v4/hoops-v4-sg-lod.glb#image=5` | כן | 12,818 | 512×512 | WEBP | webp_85_s1 | 12,692 | 126 | 0.991910 |
| `design/hoops/lod/hoops-big-lod.glb#image=0` | כן | 53,834 | 512×512 | PNG | webp_lossless_s1 | 48,266 | 5,568 | 1.000000 |
| `design/hoops/lod/hoops-big-lod.glb#image=1` | כן | 4,889 | 256×256 | PNG | webp_lossless_s1 | 4,382 | 507 | 1.000000 |
| `design/hoops/lod/hoops-big-lod.glb#image=2` | כן | 8,564 | 256×256 | PNG | webp_lossless_s1 | 6,412 | 2,152 | 1.000000 |
| `design/hoops/lod/hoops-big-lod.glb#image=3` | כן | 5,631 | 256×256 | JPEG | webp_95_s0.75 | 4,340 | 1,291 | 0.982959 |
| `design/hoops/lod/hoops-big-lod.glb#image=4` | כן | 57,280 | 512×512 | JPEG | webp_85_s1 | 49,246 | 8,034 | 0.981206 |
| `design/hoops/lod/hoops-big-lod.glb#image=5` | כן | 56,616 | 1024×1024 | JPEG | keep_original | 56,616 | 0 | 1.000000 |
| `design/hoops/lod/hoops-forward-lod.glb#image=0` | כן | 668 | 256×256 | JPEG | webp_lossless_s1 | 42 | 626 | 1.000000 |
| `design/hoops/lod/hoops-forward-lod.glb#image=1` | כן | 8,564 | 256×256 | PNG | webp_lossless_s1 | 6,412 | 2,152 | 1.000000 |
| `design/hoops/lod/hoops-forward-lod.glb#image=2` | כן | 5,631 | 256×256 | JPEG | webp_95_s0.75 | 4,340 | 1,291 | 0.982959 |
| `design/hoops/lod/hoops-forward-lod.glb#image=3` | כן | 57,280 | 512×512 | JPEG | webp_85_s1 | 49,246 | 8,034 | 0.981206 |
| `design/hoops/lod/hoops-forward-lod.glb#image=4` | כן | 57,419 | 512×512 | PNG | webp_lossless_s1 | 52,110 | 5,309 | 1.000000 |
| `design/hoops/lod/hoops-forward-lod.glb#image=5` | כן | 69,897 | 1024×1024 | JPEG | keep_original | 69,897 | 0 | 1.000000 |
| `design/hoops/lod/hoops-guard-lod.glb#image=0` | כן | 4,732 | 256×256 | PNG | webp_lossless_s1 | 4,084 | 648 | 1.000000 |
| `design/hoops/lod/hoops-guard-lod.glb#image=1` | כן | 8,564 | 256×256 | PNG | webp_lossless_s1 | 6,412 | 2,152 | 1.000000 |
| `design/hoops/lod/hoops-guard-lod.glb#image=2` | כן | 5,631 | 256×256 | JPEG | webp_95_s0.75 | 4,340 | 1,291 | 0.982959 |
| `design/hoops/lod/hoops-guard-lod.glb#image=3` | כן | 57,280 | 512×512 | JPEG | webp_85_s1 | 49,246 | 8,034 | 0.981206 |
| `design/hoops/lod/hoops-guard-lod.glb#image=4` | כן | 47,409 | 512×512 | PNG | webp_lossless_s1 | 41,332 | 6,077 | 1.000000 |
| `design/hoops/lod/hoops-guard-lod.glb#image=5` | כן | 57,820 | 1024×1024 | JPEG | keep_original | 57,820 | 0 | 1.000000 |
| `design/hoops/lod/hoops-wing-lod.glb#image=0` | כן | 4,585 | 256×256 | PNG | webp_lossless_s1 | 4,090 | 495 | 1.000000 |
| `design/hoops/lod/hoops-wing-lod.glb#image=1` | כן | 8,564 | 256×256 | PNG | webp_lossless_s1 | 6,412 | 2,152 | 1.000000 |
| `design/hoops/lod/hoops-wing-lod.glb#image=2` | כן | 5,631 | 256×256 | JPEG | webp_95_s0.75 | 4,340 | 1,291 | 0.982959 |
| `design/hoops/lod/hoops-wing-lod.glb#image=3` | כן | 57,280 | 512×512 | JPEG | webp_85_s1 | 49,246 | 8,034 | 0.981206 |
| `design/hoops/lod/hoops-wing-lod.glb#image=4` | כן | 44,647 | 512×512 | PNG | webp_lossless_s1 | 39,568 | 5,079 | 1.000000 |
| `design/hoops/lod/hoops-wing-lod.glb#image=5` | כן | 73,493 | 1024×1024 | JPEG | keep_original | 73,493 | 0 | 1.000000 |
| `design/racing-environment-v2/runtime/grandstand.glb#image=0` | כן | 18,237 | 512×256 | PNG | webp_lossless_s1 | 8,646 | 9,591 | 1.000000 |
| `design/racing-environment-v2/runtime/sponsor-board.glb#image=0` | כן | 2,365 | 512×256 | PNG | webp_lossless_s1 | 1,290 | 1,075 | 1.000000 |
| `design/racing-environment-v2/runtime/start-gantry.glb#image=0` | כן | 2,365 | 512×256 | PNG | webp_lossless_s1 | 1,290 | 1,075 | 1.000000 |
| `design/racing-environment-v2/textures/asphalt-pits.webp` | כן | 25,244 | 256×256 | WEBP | webp_100_s1 | 10,498 | 14,746 | 0.982409 |
| `design/racing-environment-v2/textures/asphalt-skid.webp` | כן | 23,770 | 256×256 | WEBP | webp_95_s1 | 12,134 | 11,636 | 0.981860 |
| `design/racing-environment-v2/textures/gravel-runoff.webp` | כן | 21,912 | 256×256 | WEBP | webp_lossless_s1 | 21,826 | 86 | 1.000000 |
| `design/screens/intro/alpine.svg` | כן | 2,572 | 512×512 | SVG | keep_vector | 2,572 | 0 | וקטור |
| `design/screens/intro/hoops.svg` | כן | 2,807 | 512×512 | SVG | keep_vector | 2,807 | 0 | וקטור |
| `design/screens/kits/hoops/01-shirt.svg` | כן | 860 | 256×256 | SVG | keep_vector | 860 | 0 | וקטור |
| `design/screens/kits/hoops/01-shorts.svg` | כן | 802 | 256×256 | SVG | keep_vector | 802 | 0 | וקטור |
| `design/screens/kits/hoops/02-shirt.svg` | כן | 892 | 256×256 | SVG | keep_vector | 892 | 0 | וקטור |
| `design/screens/kits/hoops/02-shorts.svg` | כן | 834 | 256×256 | SVG | keep_vector | 834 | 0 | וקטור |
| `design/screens/kits/hoops/03-shirt.svg` | כן | 897 | 256×256 | SVG | keep_vector | 897 | 0 | וקטור |
| `design/screens/kits/hoops/03-shorts.svg` | כן | 839 | 256×256 | SVG | keep_vector | 839 | 0 | וקטור |
| `design/screens/kits/hoops/04-shirt.svg` | כן | 1,179 | 256×256 | SVG | keep_vector | 1,179 | 0 | וקטור |
| `design/screens/kits/hoops/04-shorts.svg` | כן | 1,121 | 256×256 | SVG | keep_vector | 1,121 | 0 | וקטור |
| `design/screens/kits/hoops/05-shirt.svg` | כן | 821 | 256×256 | SVG | keep_vector | 821 | 0 | וקטור |
| `design/screens/kits/hoops/05-shorts.svg` | כן | 763 | 256×256 | SVG | keep_vector | 763 | 0 | וקטור |
| `design/screens/kits/hoops/06-shirt.svg` | כן | 916 | 256×256 | SVG | keep_vector | 916 | 0 | וקטור |
| `design/screens/kits/hoops/06-shorts.svg` | כן | 858 | 256×256 | SVG | keep_vector | 858 | 0 | וקטור |
| `design/ui-kit-v2/buttons/icon-default.svg` | כן | 362 | 64×64 | SVG | keep_vector | 362 | 0 | וקטור |
| `design/ui-kit-v2/buttons/icon-disabled.svg` | כן | 362 | 64×64 | SVG | keep_vector | 362 | 0 | וקטור |
| `design/ui-kit-v2/buttons/icon-hover.svg` | כן | 362 | 64×64 | SVG | keep_vector | 362 | 0 | וקטור |
| `design/ui-kit-v2/buttons/icon-pressed.svg` | כן | 362 | 64×64 | SVG | keep_vector | 362 | 0 | וקטור |
| `design/ui-kit-v2/buttons/primary-default.svg` | כן | 367 | 288×64 | SVG | keep_vector | 367 | 0 | וקטור |
| `design/ui-kit-v2/buttons/primary-disabled.svg` | כן | 367 | 288×64 | SVG | keep_vector | 367 | 0 | וקטור |
| `design/ui-kit-v2/buttons/primary-hover.svg` | כן | 367 | 288×64 | SVG | keep_vector | 367 | 0 | וקטור |
| `design/ui-kit-v2/buttons/primary-pressed.svg` | כן | 367 | 288×64 | SVG | keep_vector | 367 | 0 | וקטור |
| `design/ui-kit-v2/buttons/secondary-default.svg` | כן | 367 | 288×64 | SVG | keep_vector | 367 | 0 | וקטור |
| `design/ui-kit-v2/buttons/secondary-disabled.svg` | כן | 367 | 288×64 | SVG | keep_vector | 367 | 0 | וקטור |
| `design/ui-kit-v2/buttons/secondary-hover.svg` | כן | 367 | 288×64 | SVG | keep_vector | 367 | 0 | וקטור |
| `design/ui-kit-v2/buttons/secondary-pressed.svg` | כן | 367 | 288×64 | SVG | keep_vector | 367 | 0 | וקטור |
| `design/ui-kit-v2/icons/games/alienDefense.svg` | כן | 444 | 64×64 | SVG | keep_vector | 444 | 0 | וקטור |
| `design/ui-kit-v2/icons/games/alpineRush.svg` | כן | 454 | 64×64 | SVG | keep_vector | 454 | 0 | וקטור |
| `design/ui-kit-v2/icons/games/boarDefense.svg` | כן | 480 | 64×64 | SVG | keep_vector | 480 | 0 | וקטור |
| `design/ui-kit-v2/icons/games/fireRescue.svg` | כן | 372 | 64×64 | SVG | keep_vector | 372 | 0 | וקטור |
| `design/ui-kit-v2/icons/games/islandRacing.svg` | כן | 393 | 64×64 | SVG | keep_vector | 393 | 0 | וקטור |
| `design/ui-kit-v2/icons/games/navalDuel.svg` | כן | 377 | 64×64 | SVG | keep_vector | 377 | 0 | וקטור |
| `design/ui-kit-v2/icons/games/soccer.svg` | כן | 374 | 64×64 | SVG | keep_vector | 374 | 0 | וקטור |
| `design/ui-kit-v2/icons/games/streetSlam.svg` | כן | 293 | 64×64 | SVG | keep_vector | 293 | 0 | וקטור |
| `design/ui-kit-v2/icons/games/tennis.svg` | כן | 502 | 64×64 | SVG | keep_vector | 502 | 0 | וקטור |
| `design/ui-kit-v2/icons/menu/check.svg` | כן | 213 | 64×64 | SVG | keep_vector | 213 | 0 | וקטור |
| `design/ui-kit-v2/icons/menu/lock.svg` | כן | 282 | 64×64 | SVG | keep_vector | 282 | 0 | וקטור |
| `design/ui-kit-v2/intro/alienDefense.svg` | כן | 2,170 | 720×450 | SVG | keep_vector | 2,170 | 0 | וקטור |
| `design/ui-kit-v2/intro/alpineRush.svg` | כן | 1,810 | 720×450 | SVG | keep_vector | 1,810 | 0 | וקטור |
| `design/ui-kit-v2/intro/boarDefense.svg` | כן | 1,952 | 720×450 | SVG | keep_vector | 1,952 | 0 | וקטור |
| `design/ui-kit-v2/intro/fireRescue.svg` | כן | 1,942 | 720×450 | SVG | keep_vector | 1,942 | 0 | וקטור |
| `design/ui-kit-v2/intro/islandRacing.svg` | כן | 1,900 | 720×450 | SVG | keep_vector | 1,900 | 0 | וקטור |
| `design/ui-kit-v2/intro/navalDuel.svg` | כן | 1,746 | 720×450 | SVG | keep_vector | 1,746 | 0 | וקטור |
| `design/ui-kit-v2/intro/soccer.svg` | כן | 1,955 | 720×450 | SVG | keep_vector | 1,955 | 0 | וקטור |
| `design/ui-kit-v2/intro/streetSlam.svg` | כן | 2,080 | 720×450 | SVG | keep_vector | 2,080 | 0 | וקטור |
| `design/ui-kit-v2/intro/tennis.svg` | כן | 1,950 | 720×450 | SVG | keep_vector | 1,950 | 0 | וקטור |
| `design/ui-kit-v2/rewards/star-empty.svg` | כן | 302 | 64×64 | SVG | keep_vector | 302 | 0 | וקטור |
| `design/ui-kit-v2/rewards/star-filled.svg` | כן | 399 | 64×64 | SVG | keep_vector | 399 | 0 | וקטור |
| `design/ui-kit-v2/rewards/trophy.svg` | כן | 982 | 288×256 | SVG | keep_vector | 982 | 0 | וקטור |
| `design/ui-kit-v2/surfaces/result-panel.svg` | כן | 361 | 640×400 | SVG | keep_vector | 361 | 0 | וקטור |
| `design/vfx/atlases/burning-ball-glow.webp` | כן | 120,744 | 512×512 | WEBP | keep_original | 120,744 | 0 | 1.000000 |
| `design/vfx/atlases/confetti.webp` | כן | 90,786 | 512×512 | WEBP | keep_original | 90,786 | 0 | 1.000000 |
| `design/vfx/atlases/goal-burst.webp` | כן | 110,040 | 512×512 | WEBP | keep_original | 110,040 | 0 | 1.000000 |
| `design/vfx/atlases/landing-dust.webp` | כן | 85,306 | 512×512 | WEBP | keep_original | 85,306 | 0 | 1.000000 |
| `design/vfx/atlases/net-spark.webp` | כן | 50,834 | 512×512 | WEBP | keep_original | 50,834 | 0 | 1.000000 |
| `design/vfx/atlases/ski-scrape.webp` | כן | 93,372 | 512×512 | WEBP | keep_original | 93,372 | 0 | 1.000000 |
| `design/vfx/atlases/snow-dust.webp` | כן | 120,988 | 512×512 | WEBP | keep_original | 120,988 | 0 | 1.000000 |
| `design/vfx/atlases/speed-lines.webp` | כן | 71,104 | 512×512 | WEBP | keep_original | 71,104 | 0 | 1.000000 |
