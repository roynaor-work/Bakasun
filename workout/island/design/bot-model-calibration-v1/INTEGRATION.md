# נקודות חיבור ל־Claude

החיבור מיועד לכלי המדידה. גרסת החבילה רצה מתוך `design` עם הייבואים היחסיים הנוכחיים. מתאמי הכיול קוראים קבצים באמצעות Node. דף סקירה יכול להעביר את פרמטרי הכתובת לכלי המדידה. ה־CLI של החבילה בוחר ב־v1 כברירת מחדל בשלושת המשחקים כדי להקל על סקירה.

1. ב־`workout/island/tools/kids-level-sim.mjs`, בתוך `measure`, בחר פעם אחת לפני לולאת הזרעים. בשלב החשיפה הראשוני, `?botModel=v1` בוחר ב־`modelGame(game, search)` מהעותק שב־`design/bot-model-calibration-v1/tools/kids-level-bots.mjs`. בכל מצב אחר השתמש ב־`GAMES[game]` הקיים בכלי המקורי. למקור ההגדרות המשך להשתמש ב־`loadConfig(kids)`.
2. העבר לאותו `play` את `config, stage, seed, profile, search, kids`. הוצא את `botModel` מתוך מחרוזת הפרמטרים שאתה מעביר למשחק ושמור את `kidsLevel` בנפרד. אפשר להשתמש בדגל בשורת הפקודה של החבילה עם `search=?botModel=legacy`. בקישור לכלי מדידה עתידי, `?botModel=legacy` מחזיר במפורש את הנתיב הקודם.
3. צרכנים שמייבאים את `GAMES` ישירות, למשל כלי השוואת דפדפן, צריכים לבחור באותה נקודה את המתאם ורק אז לקרוא ל־`play`. `GAMES` בעותק מכיל את המתאמים הקודמים לצורך החזרה ובדיקות השוואה. `calibrated.mjs` מחליף את `play` רק עבור `hoops`, `tennis`, `fire`.
4. השאר את הקריאה ל־`play` בפורמט הקיים. `win`, `seconds`, `failAt`, `errors`, `hazards` ו־`note` זמינים לשני הנתיבים. אומדן v1 מוסיף `outcome` ו־`details`. לצורך הצגת זמני ניצחון סנן לפי `outcome === 'win'` לפני חישוב החציון.

## נקודות התאמה מול המקור

| משחק | מקור שממנו משוחזרת בניית הסשן | פונקציה בעותק |
| --- | --- | --- |
| כדורסל | `minigames/hoops-session.mjs:startHoops` בונה באמצעות `matchTeams`, `createHoopsEngine`, `setAutoSub` ו־`setTacticsData`. תכנית המשחק נקראת מ־`design/tactics/basketball.json` | `calibrated.mjs:hoops`, `sports-policy.mjs:playHoops` |
| טניס | `minigames/tennis-session.mjs:startTennis`, עם רמת קושי מתוך `engine/engine.mjs:startMinigame` וציוד מתוך `activity/equipment.mjs:equipmentValues` | `calibrated.mjs:tennis`, `sports-policy.mjs:playTennis` |
| כיבוי אש | `minigames/fire.mjs:startFire`, `minigames/fire-v24-flow.mjs:startFireEntry` ו־`minigames/fire-v24-interior.mjs:createInteriorModel` | `calibrated.mjs:fire`, `calibrated.mjs:playRooms`, `fire-policy.mjs` |

הרצה מומלצת לבדיקת החיבור היא אותה קריאת `measure` עם שני ערכי הדגל ועם אותם זרעים. כאשר מחליפים גרסת מנוע, מודדים שוב מול הדפדפן לפני שימוש בתוצאות בקבלת החלטה על קושי. נתוני ציוד מתקדם, בונוסי עיר, קושי מותאם ופרמטרי משחק ניסיוניים מצריכים מטריצות נפרדות.

כל נתיבי המקור בטבלה יחסיים ל־`workout/island/`.
