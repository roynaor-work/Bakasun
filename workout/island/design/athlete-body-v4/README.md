# משפחת אתלטים v4

חמש דמויות בדיוניות מקוריות ב־CC0-1.0, על השלד הקנוני הקיים של 18 עצמות. החבילה נבנתה מעל `main` בקומיט `6806a715a5507a62b6e07193e89c91b2519187be`, בענף `codex/athlete-body-v4`. כל קובצי התוצר נמצאים בתיקייה זו; שילוב קבוע במשחק לא בוצע.

זו חבילת ביקורת עם שיפור מדוד בחתכי הגפיים, ולא אישור שכל תנאי הקבלה הושלמו. בדיקות התנועה עדיין מצאו חדירות לרצפה והחלקת מגע הקיימות גם ב־v3; אצבעות בודדות אינן נפרדות באופן אמין במרחק המשחק. הפרטים, ההשוואות והצילומים ב־[REPORT.md](REPORT.md).

## תכולה

| תפקיד וקובץ | גובה במטרים | מבנה ברירת מחדל | מרב משולשים מלא / LOD, עם שיער |
|---|---:|---|---:|
| `runtime/soccer.glb` | 1.80 | רגיל | 4,570 / 2,438 |
| `runtime/goalkeeper.glb` | 1.90 | רגיל, כפפות מעוצבות | 4,570 / 2,438 |
| `runtime/guard.glb` | 1.84 | דק, `slim=.75` | 4,324 / 2,264 |
| `runtime/wing.glb` | 1.98 | רגיל | 4,324 / 2,264 |
| `runtime/center.glb` | 2.12 | רחב, `broad=.75` | 4,324 / 2,264 |

כל GLB מכיל גוף מלא `AthleteFull` ו־LOD נפרד `AthleteLOD` על אותו שלד. ה־API מציג אחד מהם בכל רגע; בצופה GLB גולמי יש להסתיר ידנית את הרמה האחרת, אחרת יוצגו שני גופים חופפים ותקציב הרינדור יהיה שונה. `runtime/hair.glb` מכיל שמונה תסרוקות בשתי רמות: מגולח, קצוץ, שביל צד, בלורית, תלתלים, אפרו, מסורק לאחור ואסוף. `body-manifest.json` מתעד עצמות, גבהים, תקציבים וגיבובי נכסים.

מורפי `slim`, `broad` ו־`athletic` מאפשרים שינוי רציף של המבנה. המספרים 0–99 הם גאומטריה בחזה ובגב; צבעי המדים, העור והשיער משתנים לכל שחקן. לכדורגל גרביים ונעלי פקקים, לכדורסל שוק חשופה ונעלי כדורסל. אין סמלי מותג, טקסטורות או מפענחים.

## בנייה וצפייה

מהשורש של המאגר, עם Python ו־NumPy מותקנים:

```sh
python3 workout/island/design/athlete-body-v4/tools/build.py
```

הבנייה משתמשת בכלי עזר CC0 קיימים מ־v3 לקריאה בלבד וכותבת רק לחבילה זו. אין הורדות, התקנות, Draco, Meshopt, KTX2 או WASM.

```sh
python3 -m http.server 8791 --bind 127.0.0.1
```

פתחו [תצוגה מקומית](http://127.0.0.1:8791/workout/island/design/athlete-body-v4/preview.html). ניתן להשוות v3/v4 באותו קליפ ובאותה מצלמה, לבחור גובה שחקן של 48, 65 או 85 פיקסלים, לסובב לארבע זוויות ולבדוק פנים, יד, רגל ומספר בתקריב נפרד. קליפי המקור נקראים מהמיקום הקיים במאגר ללא שינוי.

## שימוש במנוע הקיים

`runtime/athlete.mjs` מייצא `loadAthleteV4`, `createAthleteV4Instance`, `decorateAthleteV4`, `V4_BODIES`, `V4_HAIR` ו־`V4_MAP`. העבירו לטוען פונקציית `GLTFLoader.loadAsync`, ולהקמת שחקן את `THREE` ואת `SkeletonUtils.clone` המקומיים, כפי שמדגים [preview.mjs](preview.mjs). המיפוי לעצמות הוא זהות; לא נדרש שינוי בקליפים.

האובייקט שנוצר מספק `setLod`, `setHair`, `setMorphs`, `setAppearance`, `paint` ו־`dispose`; בקר `instance.v4` מספק `setNumber` ו־`setGloves`. יש להעביר `number` בהקמה או לקרוא `setNumber`: ברירת המחדל `null` מסתירה את המספר. להגדרת שוער בחרו `bodyId: 'goalkeeper'`, או טענו את משפחת הכדורגל והקימו שחקן עם `gloves: true`. הדגם הייעודי כולל גאומטריית כפפות, ללא הוספת עצמות אצבע.

## שחזור בדיקות

לאחר הפעלת השרת המקומי:

```sh
python3 workout/island/design/athlete-body-v4/tools/audit.py
python3 workout/island/design/athlete-body-v4/tools/measure.py
```

```sh
ISLAND_PLAYWRIGHT=/absolute/path/to/playwright/index.mjs PREVIEW_ORIGIN=http://127.0.0.1:8791 node workout/island/design/athlete-body-v4/tools/runtime-check.mjs
ISLAND_PLAYWRIGHT=/absolute/path/to/playwright/index.mjs PREVIEW_ORIGIN=http://127.0.0.1:8791 node workout/island/design/athlete-body-v4/tools/verify.mjs
ISLAND_PLAYWRIGHT=/absolute/path/to/playwright/index.mjs PREVIEW_ORIGIN=http://127.0.0.1:8791 node workout/island/design/athlete-body-v4/tools/capture.mjs all
ISLAND_PLAYWRIGHT=/absolute/path/to/playwright/index.mjs PREVIEW_ORIGIN=http://127.0.0.1:8791 node workout/island/design/athlete-body-v4/tools/capture.mjs details
```

הכלים משתמשים ב־Chromium מקומי, וניתן להגדיר `CHROMIUM_PATH`. הצילום מחייב גם Pillow ופונט DejaVu Sans מותקנים. בודקי v2 המקוריים נכשלים עקב הנחות על גאומטריה ומאפיינים מקוריים; הם אינם מסומנים כעוברים. כלים אלה שומרים תוצאות ב־`verification/` ואינם משנים את חבילות v2/v3.

רישוי ומקור: [LICENSES.md](LICENSES.md).
