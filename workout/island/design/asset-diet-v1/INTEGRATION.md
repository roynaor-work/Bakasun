# חיבור מאחורי דגל עבור Claude

בסיס ההפניות הוא `ceaa18c850e59c47f887f6ba773a388264b10590`. הענף מכיל נכסי סקירה וכלי אימות בלבד. רשימת החיבור המפורשת כוללת 22 נתיבים. כל אחד מהם נפתח ב־Chrome במצב לא מקוון עם WASM מושבת. [רשימת החיבור](assets/index.json) · [תוצאות הדפדפן](verification/browser.json)

## בחירת הנתיב

1. לקרוא את הפרמטר פעם אחת לכל עמוד. ברירת המחדל כבויה. לבדוק גם זמינות של `DecompressionStream` ו־`crypto.subtle`. רק אחרי הבחירה לייבא את המפענח ולטעון את האינדקס המקומי.
2. לפרסם בזמן החיבור עותקי ריצה של האינדקס ושל הקבצים המופיעים בשדה `file` שלו תחת `assets/asset-diet-v1/`. להעביר את [המפענח שנבדק](tools/decode.mjs) למודול ריצה מקומי. קובץ האולם 26, קובצי המקור של הכלים וצילומי הביקורת מיועדים לסקירה. סקריפט הפריסה בגרסה 38 כולל תיקיות עיצוב רבות ומסנן לפי שם וסיומת. לסמן בו את חבילת הסקירה כמוחרגת כשמפרסמים את עותקי הריצה. [כלל הפריסה](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/.github/scripts/stage-pages.py#L71) · [בחירת הקבצים](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/.github/scripts/stage-pages.py#L110)
3. להתאים URL לנתיב יחסי מדויק בשורש האי, באותו מקור, אחרי הסרת מחרוזת השאילתה לצורך החיפוש בלבד. כאשר הדגל כבוי, היכולת חסרה או אין רשומה, לקרוא למטעין הקיים עם ה־URL המקורי על כל הפרמטרים שלו.
4. בשורת התאמה לקרוא את ה־BIN המקומי כ־ArrayBuffer. להעביר ל־`decodeAsset(bytes, entry, getVerifiedSource)`. ל־JSON לבצע `TextDecoder` ואז `JSON.parse`. ל־GLB להעביר את ה־ArrayBuffer ל־`loader.parseAsync` עם **תיקיית המקור** ועם אותו LoadingManager. כך מיפויי האטלסים והמשאבים היחסיים נשמרים. מטעין הכדורסל כבר מפריד בין הקריאה לפענוח. [נקודת החיבור המשותפת](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-gltf.mjs#L23)
5. להחזיק במטמון הבטחות לפי גרסת האינדקס ונתיב המקור. `getVerifiedSource` מחזיר את בתי ה־GLB המפוענח של הבסיס, אחרי בדיקת הגיבוב. לשחרר אותו כשמסתיימת טעינת הסגל או הצוות. אם קורא חיצוני מעביר את ה־ArrayBuffer לבעלות Worker, למסור לו עותק כדי שלבסיס יישאר חוצץ תקף. בכשל, להסיר הבטחה שנדחתה ולתת למטעין הקיים ניסיון עם המקור הזמין. ביטול טעינה עם יציאה ממשחק צריך לסיים אותה גם בנתיב הדגל.

```js
const useAssetDiet =
  new URLSearchParams(location.search).get('assetDiet') === '1' &&
  typeof DecompressionStream === 'function' &&
  Boolean(globalThis.crypto?.subtle)
```

לקובץ הארוז יש כותרת ADI1 ואחריה זרם gzip. יש להגיש אותו כ־`application/octet-stream`. המפענח מטפל בזרם הפנימי. שדה `candidateBytes` מתייחס לקובץ הארוז אחרי הסרת קידוד HTTP חיצוני, ו־`decodedSha256` מתייחס לפלט שחוזר למטעין. בקהל v5 הגיבוב של ה־GLB הפרוס שונה מגיבוב ה־GLB המקורי עם Draco. המפענח בודק אורך וגיבוב לפני מסירת הפלט. [קוד המפענח](tools/decode.mjs)

## נקודות חיבור לפי קובץ ושורה

| מסלול | דירוגים בדוח | מקום בגרסה 38 | שינוי |
|---|---|---|---|
| ספריות הבסיס בכדורגל | 1, 2, 5, 15 | [minigames/soccer-restart-motion.mjs:10](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/soccer-restart-motion.mjs#L10) | להשתמש בקריאת JSON מותנית באותה לולאת Promise.all. לשמר את ההבטחה המשותפת ואת האיפוס בכשל. |
| תיקוני תנועה בכדורגל | 3, 7 | [minigames/soccer-design-character.mjs:676](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/soccer-design-character.mjs#L676) | להעביר דרך אותה קריאת JSON את v11 בשורה 676 ואת v12 בשורה 678, לאחר בדיקת הדגל הקיים לכל אחת. |
| דמות הילד | 4 | [minigames/soccer-view.mjs:224](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/soccer-view.mjs#L224) | לטפל גם בטעינות הילד בשורות 225–226 ובאווטאר האי ב־view/avatar.mjs:34, כדי שמטמון הגוף ישרת את שתי הכניסות. |
| קהל v5 | 8 | [minigames/hoops-v5-venue.mjs:103](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-v5-venue.mjs#L103) | להחליף רק את הבקשה לקהל. המועמד משחזר GLB רגיל, כולל אנימציית הקהל. לשמר את בדיקת crowd-cards בשורה 108. קבצים אחרים באולם v5 עדיין מפעילים את המטעין המקורי שלהם. |
| ספריות תנועה בכדורסל | 11, 16, 17 | [minigames/hoops-athlete.mjs:96](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-athlete.mjs#L96) | להחליף את קריאות v12 ו־v9 בשורות 96–97, את נתיב tall ב־hoops-tall.mjs:243 ואת ספריית הדור השני ב־hoops-players.mjs:77. |
| שלושת הגופים הגבוהים | 19, 20, 21 | [minigames/hoops-tall.mjs:246](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-tall.mjs#L246) | לשתף הבטחה אחת ל־guard בין שלושת מופעי הטעינה המקבילים. לכל שחקן יישארו שלד ומצב אנימציה נפרדים. |
| גופי סגל v2 | 22, 23, 25 | [minigames/hoops-body-v2.mjs:29](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-body-v2.mjs#L29) | לשתף את wing בבקשת הסגל. לשמר את מיפוי האטלס בשורות 18–20. |
| גוף כדורגל v2 | 24 | [minigames/athlete-body-v2.mjs:119](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/athlete-body-v2.mjs#L119) | להעביר את הקריאה לגוף דרך המפענח עם ה־LoadingManager הקיים ועם תיקיית מודל המקור. האטלס פונה ל־athlete-body-v22. |
| שופט כדורגל | 27 | [minigames/soccer-referee.mjs:8](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/soccer-referee.mjs#L8) | להפעיל רק לאחר בחירת השופט בתצוגה המלאה. לקשור את הקליפים לרשת שחזרה מהמטעין. |
| טיפולים במרוצים | 18, 29, 30 | [minigames/racing-pit-seq.mjs:38](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/racing-pit-seq.mjs#L38) | לשמר את המסלול האסינכרוני ואת תנאי הפורמולה ב־racing-view.mjs:271–277. בנתיב הצוות הישן לחבר גם racing-pit-crew.mjs:20. שני הקדמיים חולקים בסיס שמאלי. |

## מטמון והורדה מנוהלת

- ליצור למצב הדגל רשימות משחקים עם החלפה של כל נתיב מאושר בקובץ הארוז שלו, פעם אחת, ולהוסיף גם את האינדקס, מודול הפענוח וכל בסיס שההפרשים שלו נדרשים. לחשב לקובץ הארוז גודל וגיבוב משלו. לשמור את הגרסה ואת מצב הדגל במפתח המטמון. בדיקת גיבוב של קובץ בזמן הורדה משתמשת בגיבוב הקובץ הארוז, נוסף על אימות הפלט לאחר פענוח. [יצירת רשימת הגיבובים](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/tools/offline-shell.mjs#L59) · [בחירת נתיבים](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/ui/offline.mjs#L77) · [הורדת אוסף](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/ui/offline.mjs#L226)
- להרחיב את בדיקת הנתיב המנוהל ל־BIN תחת תיקיית עותקי הריצה המדויקת, גם בעמוד וגם בשירות המטמון. כיום הסיומות המנוהלות שם אינן כוללות BIN. העובד משותף ללשוניות. בחירת העמוד תקבע באיזו כתובת הוא מבקש את הנכס, והעובד יטפל בכתובות הארוזות במפורש. לשמר את משמעות `ignoreSearch` בנתיב המקורי ולהשתמש בכתובות נפרדות לגרסאות הארוזות. [מסנן העמוד](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/ui/offline.mjs#L19) · [מסנן העובד](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/offline-sw.js#L24) · [הגשה מהמטמון](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/offline-sw.js#L112)
- לשמור במטמון הקבוע את הקובץ הארוז. לפרוס לפי צורך בזיכרון. דפדפן שיש בו רק המטמון הישן יוכל להשתמש במקור השמור. בהורדה חדשה במצב הדגל, חוסר בקובץ או בבסיס יסומן כהורדה חלקית. להפעיל את מנגנון הניסיון החוזר הקיים. אתחול במצב לא מקוון יושלם מהעותקים המקומיים באותו מטמון.

## חיסכון בפועל בקובצי הנכס

| משחק | בתים שנחסכים בהחלפה מלאה | יתרון מול אותם מקורות ב־gzip ברמה 9 |
|---|---:|---:|
| כדורגל | 11,217,962 | 257,624 |
| כדורסל | 5,232,693 | 1,073,781 |
| מרוצים | 1,759,565 | 51,811 |
| יחד | **18,210,220** | **1,383,216** |

החישוב מבוסס על 22,701,871 בתי מקור ועל 4,491,651 בתים ב־22 תוצרי הריצה. הוא כולל את שלושת מודלי הבסיס. האינדקס שוקל 4,743 בתים והמפענח 2,643 בתים. אחרי חיוב שניהם פעם אחת החיסכון באיחוד הוא 18,202,834 בתים, לפני קוד החיבור העתידי. המספרים מתייחסים לתוכן הקבצים. החיסכון שנפרס במשחק עד לחיבור הוא 0 בתים. [פירוט לכל קובץ](REPORT.md)

## לא לדחוס

| נכסים | החלטה |
|---|---|
| 6 · הספורטאי המשותף | הקובץ כולל תנועות CMU. הושווה מקומית ונשאר מחוץ לחבילת הריצה. |
| 9, 10, 12, 13, 14 · חמש עמדות v7 | המטעין הקיים דורש Draco ו־Meshopt, ותיעוד המקור חלקי לשיער ולנעליים. לשמר את שרשרת הגיבוי הקיימת. |
| 26 · אולם v4 | הניסיון ללא Draco מוסיף 568,236 בתים. הבינארי נמצא תחת assets לצורך שחזור ואינו באינדקס הריצה. |
| 28 · שופט כדורסל | הרישום אינו מאמת בנפרד את מקורות השיער והנעליים. ממשיכים עם המקור הקיים במסלול השופט. |

## בדיקות לאחר החיבור

להשוות באותה גרסה פתיחה רגילה לפתיחה עם `?assetDiet=1`, פעם במטמון ריק ופעם אחרי הורדת חבילה וניתוק. לבדוק כניסה חוזרת, שתי לשוניות עם ערכי דגל שונים וחזרה לברירת המחדל. לספור בקשות ובתים לפי URL, לרבות בסיסים, אינדקס, מפענח ומקור שהתבקש בגיבוי. לנסות גם קובץ קטוע, בסיס חסר ושחרור משחק באמצע הטעינה.

בכדורגל לבדוק בעיטת פתיחה, שוער, בעיטה והוצאת חוץ. בכדורסל לבדוק סגל רגיל, שלושת פרופילי הגובה, אולם v5, קהל ושופט. במרוצים לבדוק מסלול בלי טיפולים, מסלול פורמולה עם טיפולים והעצירה הראשונה. למדוד גם זמן עד שאפשר לשחק ושיא זיכרון בטלפון. חבילת הסקירה נמדדה במחשב בלבד.
