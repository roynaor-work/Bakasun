# חיבור עתידי של פרופיל הביצועים

המסמך מיועד לחיבור בידי Claude. חבילת הניסוי נמצאת בתיקיית העיצוב ומופעלת דרך כלי המדידה המקומי.

## דגלים ונתיב חזרה

| כתובת | התנהגות מוצעת |
|---|---|
| `?autoQuality=1&quality=high` או `?autoQuality=1&quality=low` | כפיית איכות המכשיר מקבלת קדימות |
| ללא `autoQuality` או עם `?autoQuality=0` | ההתנהגות המקורית של הגרסה, כולל בקרי האיכות הקיימים |
| `?autoQuality=1` | הפעלת הבקר החדש כתקרה חזותית מעל רמת האיכות שהמשחק בחר |
| `?autoQuality=1&renderQ=…` | `renderQ` מקבל קדימות, עם הפענוח והערכים של הקוד שבו Claude מחבר אותו |

בקומיט `589b632e` חיפוש בקוד האי ובקובצי התצורה לא מצא קורא ל־`renderQ`. לכן בדיקת הדגל בניסוי שומרת לו קדימות על סמך נוכחות, גם כאשר הערך ריק, בלי להגדיר לו ערכים חדשים. בקומיט הזה `ui/device-tier.mjs` קורא את `?quality=high|low`, ו־`ui/activity.mjs` הופך איכות מכשיר נמוכה ל־`context.lite`. בדיקת הדגל מכבדת את כפיית איכות המכשיר. כבדו גם דגלי משחק ידניים כגון `soccerTier` בנקודת החיבור המקומית.

נתיב החזרה הוא טעינה מחדש עם `?autoQuality=0` ושמירת יתר הפרמטרים בכתובת. מצב הבקר נשאר בזיכרון של סשן המשחק. אין צורך באיפוס שמירה או מטמון.

## מקור הדגימות והשינוי החזותי

1. ב־`ui/activity.mjs`, בתוך `ActivityInterface.launch`, העבירו ל־`engine.startMinigame` הגדרות מקומיות לסשן אחרי קביעת `context.lite`. כשהדגל כבוי, השאירו את נתיב האתחול הקיים. העבירו לבקר את מרווח ה־rAF של פריים משחק שנצבע, לפני הגבלת `dt` של הסימולציה. המתינו ל־ready, סיום הספירה וכניסה למשחק פעיל.
2. ב־`ui/game-shell.mjs` השתמשו ב־`applyPause` כדי לקטוע חלון בעת השהיה, הסתרה, ספירה לפני משחק או חסימת סיבוב מסך. קטעו חלון גם בטעינת סצנה חדשה, באיבוד WebGL וביציאה לחדר המשחקים. אפסו את שעון הפריים בחידוש כדי שההפסקה לא תיחשב לפריים אחד.
3. רזולוציה נמוכה נקבעת לפי `min(1, 0.7 × DPR מקורי)`. זה יחס למאגר הרינדור שבו המשחק בחר וכ־49% מכמות הפיקסלים כשהתקרה אינה חותכת. גודל CSS, יחסי המצלמה, מיפוי מגע, HUD ו־dt נשארים בערכים שבחר המשחק. עדכנו את המאגר פעם אחת במעבר או ב־resize. אם בקר המשחק כבר בחר איכות נמוכה, החזרה למקור מחזירה את התקרה שלו באותו רגע.
4. צללי מפה כבויים באיכות נמוכה. השאירו צללי מגע אפויים וסימני עומק שעוזרים לקרוא את הזירה. תקציב חלקיקים חזותיים הוא 35% מהכמות המקורית. בניסוי נחתך ה־draw range של אצוות `Points` שנראות בפריים. בחיבור הגבילו את הפליטה והעדכון במקור עבור בריכות ידועות. סמני מסלול קליע, סימני פגיעה, מדדי כיוון ואפקטים שמסבירים פעולה נשארים חיוניים.
5. `antialias` נבחר בפתיחת WebGL. החילו `false` בעת יצירת ההקשר הבא אם בקר המשחק נשאר ב־low במעבר סיבוב עם בנייה מחדש ממילא. החזירו את ברירת המחדל בפתיחת הקשר במצב original. במהלך סיבוב החילו רזולוציה, צללים וחלקיקים בלבד. שמרו את דרגת האיכות בזיכרון עד סיום רצף הסיבובים של אותו משחק. במסלולי Canvas2D אין דגל MSAA מקביל. השאירו החלקת תמונות וציורי HUD בבחירת המשחק.

## נקודות חיבור לפי משחק

| משחק | סשן ומקום למדידה | רינדור ומאפיינים להחלה |
|---|---|---|
| כדורגל | `minigames/soccer-session.mjs`, `startSoccer → tick` והקריאה ל־`view.render` | `soccer-view.mjs`, `createSoccerView`, `resize`, `qualitySample/lowerQuality`; שלבו תקרה הפיכה מעל LOD והגדרות `soccer-lighting.mjs` והשתמשו ב־`designVfx.update` לאפקטים משניים |
| כדורסל | `hoops-session.mjs`, `startHoops → tick` אחרי שה־view מוכן | `hoops-view.mjs`, `createHoopsView → resize/render`; שמרו על מדרג הבנייה במסלול טעינת הנכסים. שקלו תקרה להשתקפות הרצפה בנפרד ממצב הצללים. `hoops-vfx.mjs` כולל אפקטים שאינם בריכת חלקיקים |
| סקי | `alpine-runner-session.mjs`, `runAlpineRunnerSession → tick` בפאזה `racing`; במסלול הליגה `alpine-session.mjs → tick` אחרי התחלה | בראנר `alpine-runner-view.mjs → setQuality` וספירת אבקת השלג ב־`syncSpray`. בליגה `alpine-view.mjs → setQuality/applyQuality` עם כמות השלג שמחושבת ב־`render`. לראנר AA כבר כבוי בבנייה |
| טניס | `tennis-session.mjs`, `startTennis → tick` | `tennis-view.mjs → createTennisView/resize/setQuality/observeFrame`; הגבילו פליטה ב־`burst`. `createTennisFallback` הוא נקודת החיבור למאגר Canvas2D |
| מרוצים | `racing-session.mjs`, `runRacingSession → tick` בפאזה `racing` | `racing-view.mjs → createRacingView/resize/observeFrame`; הגבילו בריכות ניצוצות וקישוטים ב־`racing-effects.mjs` |
| ספינות | `canvas-session.mjs → runCanvasGame → tick` ורק לאחר ההתאוששות מהספירה | `naval-view.mjs → createNavalView/resize/draw`, ובמאגר Canvas העליון `canvas-session.mjs → resize`. הגבילו נתזי נוי ב־`naval-scenery.mjs`, תוך שמירה על קשת הכוונת |
| כיבוי אש | `fire-session.mjs → runFireSession → tick` בחוץ, ובמסלול חדרים ב־`fire-v24-session.mjs → runFireV24Interior → tick` | `fire-view.mjs → createFireView/draw` וה־DPR ב־`fire-session.mjs → resize`. בחדרים `fire-v24-scene.mjs → createInteriorScene/resize/render`, ובגיבוי `fire-levels-canvas.mjs → resize`. שמרו על קריאות גבול זרם המים ועל סימון חילוץ |
| חלליות | `alien-session.mjs → runAlienSession → tick` | `alien-view.mjs → createAlienView/resize/draw`; הגבילו רק אפקטים דקורטיביים. עדכנו גם את מאגר Canvas2D ב־`alien-session.mjs` בלי לשנות את מיפוי הקלט |
| אי החזירים | `boar-session.mjs → runBoarSession` מעביר החלטת הפעלה דרך הכתובת ל־iframe מקומי, `boar-island/game.js → frame` ב־`battle` | `game.js → init/resize/adapt` ומכסות `emit/updateEffects`. הבקר נוצר ב־iframe ומשתמש ב־rAF שם. השאירו קנה מידה אחד סמכותי עבור צללים ו־DPR, כדי למנוע החלטות הפוכות עם `adapt` הוותיק |
| תפוס את הפושע | `catch-session6.mjs → runCatchSession6 → frame` | `catch-view6.mjs → createCatchView6/resize` לתצוגת המרדף. בדקו בנפרד את `catch-view.mjs` במעבר לתפיסה הרגלית |

בדגל החדש כבדו מגבלות בטיחות קיימות כמו גיבוי Canvas, בחירה ידנית ונתיב חילוץ מטעינה. תנו לבקר החדש סמכות על תקרת הרזולוציה, הצללים והחלקיקים בלבד. את ההפחתה המבנית של LOD ושל טעינת נכסים השאירו בדרגת המנוע הקיימת. החילו כל שינוי בגבול פריים, ושחזרו את הערכים שבחר ה־view כאשר התקרה מוסרת. בדקו מעברים בפועל ב־resize, יציאה וחזרה בשלבים, והשהיה עם מסך כבוי.

הפרופיל מוסיף קוד בקרה בלבד. החיבור יישאר מקומי, בלי נכסים או תלות חדשה, בלי מלל במשחק, ובלי שמירה או דיווח של דגימות משתמשים.
