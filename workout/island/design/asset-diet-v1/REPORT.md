# דוח הקטנת נכסי המשחקים

בסיס הבנייה הוא `ceaa18c850e59c47f887f6ba773a388264b10590` ב־`main`, גרסה `island-v2-20261107-38`. קומיט הפתיחה בענף `codex/asset-diet-v1` הוא `dbf22f3`. מתוך 30 הנתיבים הכבדים, 22 מועמדים לחיבור חוסכים **18,210,220 בתים** בהשוואת הקבצים. במדידה מקומית מול אותם מקורות כשהם כבר דחוסים ב־gzip ברמה 9, היתרון הוא **1,383,216 בתים**. המדידה נערכה במחשב, בלי טלפון.

| חבילה | חבילה מלאה בבסיס | נכסים לחיבור | משקל המקורות המוחלפים | משקל המועמדים | חיסכון בקבצים | משקל חבילה מחושב לאחר חיבור | חיסכון מול מקור ב־gzip |
|---|---:|---:|---:|---:|---:|---:|---:|
| כדורגל | 25,842,673 | 9 | 13,026,778 | 1,808,816 | 11,217,962 | 14,624,711 | 257,624 |
| כדורסל | 28,803,711 | 10 | 7,779,129 | 2,546,436 | 5,232,693 | 23,571,018 | 1,073,781 |
| מרוצים | 11,023,737 | 3 | 1,895,964 | 136,399 | 1,759,565 | 9,264,172 | 51,811 |
| איחוד נתיבים ייחודיים | 62,971,062 | 22 | 22,701,871 | 4,491,651 | 18,210,220 | 44,760,842 | 1,383,216 |

הטבלה מחשבת החלפה אחת לכל נתיב, כולל בסיסי ההפרשים. המפענח והאינדקס מוסיפים 7,386 בתים משותפים. לאחר חיובם פעם אחת, ההפרש באיחוד הוא 18,202,834 בתים לפני תקורה של קוד החיבור העתידי. תוכן שהשרת כבר דוחס, מטמון חם ונכסים שמופיעים רק בגיבוי משנים את החיסכון בביקור מסוים. ארבע ספריות התנועה שכדורגל מבקש יחד בפתיחת תצוגת התלת־ממד אחראיות ל־6,709,136 בתים מהפער. המשחק הפעיל עדיין משתמש בנתיבים המקוריים.

## 1. שלושים הנכסים הכבדים

קראנו את סעיפים 1 ו־2 בדוח הטלפון בענף `codex/phone-perf-v1` בקומיט `ae6cff7b769f7d2eb97d79f96d9b0e44e2b6de42`. המלאי להלן חושב מחדש מאיחוד הרשימות `games.hoops`, `games.soccer`, `games.racing` במניפסט גרסה 38, כולל נתוני תנועה. לכל מקור אומתו מספר הבתים וקידומת SHA-256 מהמניפסט. נתיב משותף נספר פעם אחת. שלושה אנשי צוות שווים בגודלם במקום האחרון. במיון נתיבים עולה נכללו שני הקדמיים. איש הצוות `wheel_rear_right.glb` הוא הבא בתור. הקופה `assets/racing/sport-coupe.glb` מופיעה במלאי הדיסק הישן ומחוץ לחבילת המרוצים המוגדרת. [דוח הטלפון](https://github.com/roynaor-work/Bakasun/blob/ae6cff7b769f7d2eb97d79f96d9b0e44e2b6de42/workout/island/design/phone-perf-v1/REPORT.md) · [מניפסט הבסיס](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/offline-manifest.json)

העמודה האחרונה מתארת בקשת ריצה לפי קוד גרסה 38. בהורדה המנוהלת המלאה של משחק, כל הנתיבים המשויכים לאותה חבילה נכללים גם אם המצב שלהם עוד לא נפתח.

| דירוג | נתיב יחסי לאי | בתים | סוג | חבילה | נקודת טעינה | מתי מבקשים אותו |
|---:|---|---:|---|---|---|---|
| 1 | `design/motion2/soccer/tackles-reactions.json` | 3,061,561 | תנועה JSON | כדורגל | [minigames/soccer-restart-motion.mjs:10](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/soccer-restart-motion.mjs#L10) | בכל פתיחת תצוגת הכדורגל התלת־ממדית. ארבע הספריות מתבקשות יחד ומטמון ההבטחה משותף. |
| 2 | `design/motion2/soccer/kicks-locomotion.json` | 1,997,908 | תנועה JSON | כדורגל | [minigames/soccer-restart-motion.mjs:10](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/soccer-restart-motion.mjs#L10) | בכל פתיחת תצוגת הכדורגל התלת־ממדית. ארבע הספריות מתבקשות יחד ומטמון ההבטחה משותף. |
| 3 | `assets/soccer-v12/clips.json` | 1,954,891 | תנועה JSON | כדורגל | [minigames/soccer-design-character.mjs:678](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/soccer-design-character.mjs#L678) | במסלול ספריות התנועה כאשר v12 פעיל ולפחות אחת מדרישות v9, v10 או soccerFeel מתקיימת. |
| 4 | `assets/kid-full.glb` | 1,473,368 | מודל GLB | כדורגל | [minigames/soccer-view.mjs:224](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/soccer-view.mjs#L224) | בחירה מפורשת ב־kid או גיבוי בכדורגל. גם האווטאר באי משתמש באותו URL, ב־view/avatar.mjs:34. |
| 5 | `design/motion2/soccer/throws-receives.json` | 1,312,448 | תנועה JSON | כדורגל | [minigames/soccer-restart-motion.mjs:10](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/soccer-restart-motion.mjs#L10) | בכל פתיחת תצוגת הכדורגל התלת־ממדית. ארבע הספריות מתבקשות יחד ומטמון ההבטחה משותף. |
| 6 | `assets/athlete/athlete.glb` | 1,280,272 | מודל GLB | כדורסל, כדורגל | [minigames/hoops-athlete.mjs:116](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-athlete.mjs#L116) | בכדורסל כשהגופים החדשים אינם זמינים. בכדורגל במסלול הישן או בגיבוי, soccer-view.mjs:225 וגם soccer-design-character.mjs:700. |
| 7 | `assets/soccer-v11/clips.json` | 1,089,455 | תנועה JSON | כדורגל | [minigames/soccer-design-character.mjs:676](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/soccer-design-character.mjs#L676) | רק עם soccerKeeperV11=1 ובמסלול שטוען ספריות תנועה. ברירת המחדל כבויה. |
| 8 | `design/hoops-v5/models/crowd.glb` | 1,029,776 | מודל GLB | כדורסל | [minigames/hoops-v5-venue.mjs:103](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-v5-venue.mjs#L103) | בטעינת אולם v5 אחרי בחירת מסלול האולם, כפוף לאיכות ולדגלים. אולם v8 מקבל קדימות, hoops-view.mjs:74–79. |
| 9 | `assets/hoops-v7/sf.glb` | 997,104 | מודל GLB | כדורסל | [minigames/hoops-v7.mjs:215](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-v7.mjs#L215) | רק במסלול הסגל v7. אחרי בחירת המסלול כל חמש העמדות מתבקשות יחד, hoops-players.mjs:34. |
| 10 | `assets/hoops-v7/sg.glb` | 989,664 | מודל GLB | כדורסל | [minigames/hoops-v7.mjs:215](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-v7.mjs#L215) | רק במסלול הסגל v7. אחרי בחירת המסלול כל חמש העמדות מתבקשות יחד, hoops-players.mjs:34. |
| 11 | `assets/hoops-tall/motion-v12.json` | 977,466 | תנועה JSON | כדורסל | [minigames/hoops-athlete.mjs:96](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-athlete.mjs#L96) | בספריית הגופים הגבוהים על גוף הספורטאי, כברירת מחדל. hoopsMotion=v9 בוחר בספרייה הישנה. |
| 12 | `assets/hoops-v7/pf.glb` | 975,308 | מודל GLB | כדורסל | [minigames/hoops-v7.mjs:215](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-v7.mjs#L215) | רק במסלול הסגל v7. אחרי בחירת המסלול כל חמש העמדות מתבקשות יחד, hoops-players.mjs:34. |
| 13 | `assets/hoops-v7/pg.glb` | 972,668 | מודל GLB | כדורסל | [minigames/hoops-v7.mjs:215](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-v7.mjs#L215) | רק במסלול הסגל v7. אחרי בחירת המסלול כל חמש העמדות מתבקשות יחד, hoops-players.mjs:34. |
| 14 | `assets/hoops-v7/c.glb` | 970,800 | מודל GLB | כדורסל | [minigames/hoops-v7.mjs:215](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-v7.mjs#L215) | רק במסלול הסגל v7. אחרי בחירת המסלול כל חמש העמדות מתבקשות יחד, hoops-players.mjs:34. |
| 15 | `design/motion/soccer.json` | 945,091 | תנועה JSON | כדורגל | [minigames/soccer-restart-motion.mjs:10](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/soccer-restart-motion.mjs#L10) | בכל פתיחת תצוגת הכדורגל התלת־ממדית. ארבע הספריות מתבקשות יחד ומטמון ההבטחה משותף. |
| 16 | `design/motion/hoops.json` | 928,274 | תנועה JSON | כדורסל | [minigames/hoops-players.mjs:77](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-players.mjs#L77) | רק בנתיב characterVersion=2. משמש בסיס לפני קליפי ההרחבה. |
| 17 | `assets/hoops-tall/motion.json` | 907,961 | תנועה JSON | כדורסל | [minigames/hoops-tall.mjs:243](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-tall.mjs#L243) | בכל כניסה למסלול הגופים הגבוהים הישן. גם במסלול הספורטאי עם hoopsMotion=v9 או לאחר כשל v12, hoops-athlete.mjs:97. |
| 18 | `assets/racing-pit-seq-v2/pit-actions.glb` | 825,412 | מודל GLB | מרוצים | [minigames/racing-pit-seq.mjs:38](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/racing-pit-seq.mjs#L38) | שלב פורמולה עם טיפולים, רכב מתאים, איכות מעל lite וסדרת v2 פעילה. מתחיל ברקע לפני כניסה לטיפול, racing-view.mjs:271–276. |
| 19 | `assets/hoops-tall/guard.glb` | 699,620 | מודל GLB | כדורסל | [minigames/hoops-tall.mjs:246](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-tall.mjs#L246) | במסלול הגופים הגבוהים הישן, אחרי בחירה ב־tall או נפילת מסלול הספורטאי. שלושת הגופים מתבקשים יחד. |
| 20 | `assets/hoops-tall/wing.glb` | 699,616 | מודל GLB | כדורסל | [minigames/hoops-tall.mjs:246](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-tall.mjs#L246) | במסלול הגופים הגבוהים הישן, אחרי בחירה ב־tall או נפילת מסלול הספורטאי. שלושת הגופים מתבקשים יחד. |
| 21 | `assets/hoops-tall/center.glb` | 699,612 | מודל GLB | כדורסל | [minigames/hoops-tall.mjs:246](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-tall.mjs#L246) | במסלול הגופים הגבוהים הישן, אחרי בחירה ב־tall או נפילת מסלול הספורטאי. שלושת הגופים מתבקשים יחד. |
| 22 | `assets/hoops-v241/body/models/wing.glb` | 612,272 | מודל GLB | כדורסל | [minigames/hoops-body-v2.mjs:29](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-body-v2.mjs#L29) | במסלול גוף כדורסל v2 לאחר בחירת מקור הגוף, hoops-athlete.mjs:109. בבקשת הסגל נטענים שלושת הגופים. |
| 23 | `assets/hoops-v241/body/models/center.glb` | 612,268 | מודל GLB | כדורסל | [minigames/hoops-body-v2.mjs:29](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-body-v2.mjs#L29) | במסלול גוף כדורסל v2 לאחר בחירת מקור הגוף, hoops-athlete.mjs:109. בבקשת הסגל נטענים שלושת הגופים. |
| 24 | `assets/soccer-v24/body/models/soccer.glb` | 612,268 | מודל GLB | כדורגל | [minigames/athlete-body-v2.mjs:119](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/athlete-body-v2.mjs#L119) | רק כשנבחר גוף כדורגל v2 או לאחר נפילת גוף מאוחר יותר, soccer-design-character.mjs:717–726. |
| 25 | `assets/hoops-v241/body/models/guard.glb` | 612,264 | מודל GLB | כדורסל | [minigames/hoops-body-v2.mjs:29](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-body-v2.mjs#L29) | במסלול גוף כדורסל v2 לאחר בחירת מקור הגוף, hoops-athlete.mjs:109. בבקשת הסגל נטענים שלושת הגופים. |
| 26 | `design/hoops/lod-v4/hoops-v4-arena-lod.glb` | 601,672 | מודל GLB | כדורסל | [minigames/hoops-view.mjs:82](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-view.mjs#L82) | אולם v4 כשהענף המתאים מופעל ואולם קודם לא נבחר או נכשל. |
| 27 | `assets/soccer-v241/referee/referee.glb` | 579,788 | מודל GLB | כדורגל | [minigames/soccer-referee.mjs:8](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/soccer-referee.mjs#L8) | בתצוגה המלאה כאשר שופט הכדורגל פעיל, soccer-view.mjs:175–176. |
| 28 | `assets/hoops-v241/referee/referee.glb` | 562,524 | מודל GLB | כדורסל | [minigames/hoops-referee.mjs:67](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/hoops-referee.mjs#L67) | באיכות 1 ומעלה וכאשר שופט הכדורסל פעיל, hoops-view.mjs:120–123. |
| 29 | `assets/racing-pit-v1/models/wheel_front_left.glb` | 535,276 | מודל GLB | מרוצים | [minigames/racing-pit-seq.mjs:38](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/racing-pit-seq.mjs#L38) | בצוות הטיפול במסלול פורמולה עם עצירות ומעל lite. גם בצוות v1 כשהוא מופעל, racing-pit-crew.mjs:19–21. |
| 30 | `assets/racing-pit-v1/models/wheel_front_right.glb` | 535,276 | מודל GLB | מרוצים | [minigames/racing-pit-seq.mjs:38](https://github.com/roynaor-work/Bakasun/blob/ceaa18c850e59c47f887f6ba773a388264b10590/workout/island/minigames/racing-pit-seq.mjs#L38) | בצוות הטיפול במסלול פורמולה עם עצירות ומעל lite. גם בצוות v1 כשהוא מופעל, racing-pit-crew.mjs:19–21. |

## 2. חלופות וחיסכון לפי נכס

סדר השורות הוא לפי החיסכון שניתן לזקוף לחיבור. האומדן לכל הורדה מלאה הוא מקור פחות המועמד שנבנה ונמדד בפועל. אחוז הפער מחושב ביחס למקור, גם עבור ניסיון שנפסל. שורה עם חיסכון 0 נשארת במקור. דחייה של בקשת גיבוי יכולה להזיז עומס בין מסכים והחיסכון שלה לא נכלל בסכום. [הגדלים והחלופות שנמדדו, לרבות gzip פשוט](verification/sizes.json)

| נכס לפי דירוג | לפני | מועמד שנמדד | פער באחוזים | חיסכון לחיבור בבתים | שינוי מוצע והכרעה | סיכון חזותי |
|---:|---:|---:|---:|---:|---|---|
| 1 · `tackles-reactions.json` | 3,061,561 | 234,912 | 92.3% | 2,826,649 | לארוז את ה־JSON לפי הבית הקודם. לשמר כל זמן, אירוע וקואטרניון. | נמוך |
| 2 · `kicks-locomotion.json` | 1,997,908 | 171,278 | 91.4% | 1,826,630 | לארוז את ה־JSON לפי הבית הקודם. לשמר כל זמן, אירוע וקואטרניון. | נמוך |
| 3 · `clips.json` | 1,954,891 | 259,287 | 86.7% | 1,695,604 | לארוז את ספריות התיקון יחד. להשאיר בחירת קליפים וזמני מגע במטעין. | נמוך |
| 5 · `throws-receives.json` | 1,312,448 | 91,318 | 93.0% | 1,221,130 | לארוז את ה־JSON לפי הבית הקודם. לשמר כל זמן, אירוע וקואטרניון. | נמוך |
| 7 · `clips.json` | 1,089,455 | 106,428 | 90.2% | 983,027 | לארוז את נתוני השוער רק למסלול v11. לשמור קצות קליפ ומגע בכדור. | נמוך |
| 4 · `kid-full.glb` | 1,473,368 | 494,508 | 66.4% | 978,860 | לקבץ את הבתים לפי מיקומם במילה בינארית. לשתף את התגובה המפוענחת עם האווטאר. | נמוך |
| 15 · `soccer.json` | 945,091 | 110,364 | 88.3% | 834,727 | לארוז את ה־JSON לפי הבית הקודם. לשמר כל זמן, אירוע וקואטרניון. | נמוך |
| 16 · `hoops.json` | 928,274 | 109,640 | 88.2% | 818,634 | לארוז את טקסט התנועה לפי הבית הקודם, כולל אירועי הירי והמעברים. | נמוך |
| 18 · `pit-actions.glb` | 825,412 | 71,918 | 91.3% | 753,494 | לארוז את 16 הקליפים. להשאיר את התזמון הקיים עד למדידה של הכניסה הראשונה לטיפול. | נמוך |
| 20 · `wing.glb` | 699,616 | 69,434 | 90.1% | 630,182 | לשמור guard כבסיס עצמאי. בשני הגופים האחרים לארוז את ההפרשים מולו, כולל האטלס המשותף. | נמוך. נדרש בסיס תואם |
| 21 · `center.glb` | 699,612 | 71,423 | 89.8% | 628,189 | לשמור guard כבסיס עצמאי. בשני הגופים האחרים לארוז את ההפרשים מולו, כולל האטלס המשותף. | נמוך. נדרש בסיס תואם |
| 17 · `motion.json` | 907,961 | 298,687 | 67.1% | 609,274 | לארוז את החבילה בנפרד מ־v12. להשתמש בה כשמבקשים את התנועה הישנה. | נמוך |
| 11 · `motion-v12.json` | 977,466 | 404,871 | 58.6% | 572,595 | לשמור את דגימות ה־int16 ואת קצב 30Hz ולארוז את הקובץ השלם. | נמוך |
| 23 · `center.glb` | 612,268 | 56,197 | 90.8% | 556,071 | לשמור wing כבסיס עצמאי. לשאר הגופים לארוז הפרש בינארי ולשמר את ההפניה לאטלס v22. | נמוך. נדרש בסיס תואם |
| 25 · `guard.glb` | 612,264 | 56,316 | 90.8% | 555,948 | לשמור wing כבסיס עצמאי. לשאר הגופים לארוז הפרש בינארי ולשמר את ההפניה לאטלס v22. | נמוך. נדרש בסיס תואם |
| 30 · `wheel_front_right.glb` | 535,276 | 6,319 | 98.8% | 528,957 | לטעון את איש הצוות השמאלי כבסיס ואת השינויים לימני כהפרש. שני התפקידים נדרשים לצוות. | נמוך. נדרש בסיס תואם |
| 24 · `soccer.glb` | 612,268 | 121,635 | 80.1% | 490,633 | לארוז את גוף הכדורגל באופן עצמאי כדי שיוכל להיטען בלי חבילת כדורסל. לשמור את אטלס v22. | נמוך |
| 22 · `wing.glb` | 612,272 | 121,726 | 80.1% | 490,546 | לשמור wing כבסיס עצמאי. לשאר הגופים לארוז הפרש בינארי ולשמר את ההפניה לאטלס v22. | נמוך. נדרש בסיס תואם |
| 29 · `wheel_front_left.glb` | 535,276 | 58,162 | 89.1% | 477,114 | לטעון את איש הצוות השמאלי כבסיס ואת השינויים לימני כהפרש. שני התפקידים נדרשים לצוות. | נמוך. נדרש בסיס תואם |
| 27 · `referee.glb` | 579,788 | 219,086 | 62.2% | 360,702 | לארוז בטורים של ארבעה בתים, כולל שמונת הקליפים, הכרטיסים והמשרוקית. | נמוך |
| 8 · `crowd.glb` | 1,029,776 | 824,673 | 19.9% | 205,103 | לפרוס Draco בזמן הבנייה, לשמור את אטלס הקהל ושתי מטרות המורף ולארוז בארבעה טורים. | בינוני. שקיפות, צבע ותנועת קהל |
| 19 · `guard.glb` | 699,620 | 533,469 | 23.7% | 166,151 | לשמור guard כבסיס עצמאי. בשני הגופים האחרים לארוז את ההפרשים מולו, כולל האטלס המשותף. | נמוך. נדרש בסיס תואם |
| 6 · `athlete.glb` | 1,280,272 | 625,100 | 51.2% | 0 | להשאיר את המקור במסלולים המותנים. להימנע מהורדה שנייה באותו ביקור אם כבר נשמר. **לא לדחוס. תנועות CMU.** | נמוך חזותית. רישיון מעורב |
| 9 · `sf.glb` | 997,104 | 757,658 | 24.0% | 0 | להשאיר את המקור. דחיית עמדה בודדת דורשת לוודא שהיא מחוץ לסגל שנראה בתחילת משחק. **לא לדחוס. מפענחים ומקור חלקי.** | בינוני. שחקן חסר בזמן החלפה |
| 10 · `sg.glb` | 989,664 | 750,909 | 24.1% | 0 | להשאיר את המקור. דחיית עמדה בודדת דורשת לוודא שהיא מחוץ לסגל שנראה בתחילת משחק. **לא לדחוס. מפענחים ומקור חלקי.** | בינוני. שחקן חסר בזמן החלפה |
| 12 · `pf.glb` | 975,308 | 735,558 | 24.6% | 0 | להשאיר את המקור. דחיית עמדה בודדת דורשת לוודא שהיא מחוץ לסגל שנראה בתחילת משחק. **לא לדחוס. מפענחים ומקור חלקי.** | בינוני. שחקן חסר בזמן החלפה |
| 13 · `pg.glb` | 972,668 | 731,878 | 24.8% | 0 | להשאיר את המקור. דחיית עמדה בודדת דורשת לוודא שהיא מחוץ לסגל שנראה בתחילת משחק. **לא לדחוס. מפענחים ומקור חלקי.** | בינוני. שחקן חסר בזמן החלפה |
| 14 · `c.glb` | 970,800 | 730,317 | 24.8% | 0 | להשאיר את המקור. דחיית עמדה בודדת דורשת לוודא שהיא מחוץ לסגל שנראה בתחילת משחק. **לא לדחוס. מפענחים ומקור חלקי.** | בינוני. שחקן חסר בזמן החלפה |
| 26 · `hoops-v4-arena-lod.glb` | 601,672 | 1,169,908 | -94.4% | 0 | למדוד GLB בלי Draco מול המקור. להשאיר את האולם המקורי בענף הגיבוי אם המשקל גדל. **לא לדחוס. קובץ גדול יותר.** | בינוני. צבעי המושבים וקווי המגרש |
| 28 · `referee.glb` | 562,524 | 359,467 | 36.1% | 0 | להשאיר את המודל המקורי מותנה באיכות ובדגל השופט. **לא לדחוס. מקור חלקי.** | נמוך חזותית. מקור חלקי |

במודלים העצמאיים הושוו gzip ישיר וסידור המידע הבינארי בטורים של 2, 4, 8, 12 ו־16 בתים לפני gzip. ב־JSON הושווה גם מיון הפיך של הבתים לפי הבית שקדם להם. בחמשת הדגמים שממילא נטענים עם דגם בסיס נבדקה גם אריזה של הפרש XOR מתחילת חלק ה־BIN של שני הקבצים. זו הסיבה שהצוות הימני יורד ל־6,319 בתים ושהשמאלי נשאר 58,162 בתים. שתי המידות כבר כוללות את כותרת החבילה. המקורות הקיימים נשארים בכתובותיהם.

בקהל v5 ובאולם v4 פרסנו את הגאומטריה בזמן הבנייה בספרייה מקומית של Blender. שמרנו אינדקסים, סוגי רכיבים, חומרים, מורפים ותמונות. הקהל מתקבל כ־GLB רגיל של 1,383,248 בתים אחרי פענוח, לעומת 824,673 בתים בקובץ הטעינה. קובץ המקור של הקהל ב־gzip פשוט קטן מהמועמד ב־2,060 בתים. באולם, הגאומטריה הפרוסה שוקלת 10,260,348 בתים והמועמד הארוז גדול מהמקור ב־568,236 בתים. הוא מצורף לשחזור הניסוי בלבד. [תוצאות המידות](verification/sizes.json)

## 3. בדיקת תמונה בגודל מלא

לכל נכס יצרנו שתי סצנות נפרדות ב־Blender 5.2 עם אותה מצלמה ותאורה. משמאל מקור, מימין פענוח של המועמד שנכתב לדיסק. כל צד מוצג בגודלו המקורי, 512×640 לדמויות ולתנועה או 800×512 לאולם ולקהל. לזוגות נשמר WebP ללא אובדן ואומת שכל ערך RGB שרד את השמירה. בדקנו בעין את כל 30 הזוגות בגודל המלא והשווינו את כל הפיקסלים בכל זוג. [מדדים וגיבובי RGB](verification/pixels.json)

במודלים צולם הגוף בתנוחת המנוחה. בספורטאי המשותף צולמה רמת הפירוט הראשית. לספריות תנועה נדגמה תנוחה מתוך קליפ בשמו, על אותו גוף ביקורת בעל 18 עצמות. תנוחה זו בודקת את המידע החזותי שהקובץ מייצר. שאר הדגימות, האירועים וסדר השדות בספריות אומתו בשחזור זהה של כל הבתים. הפריימים מציגים את הנכס במבודד. [קליפים, שלבים יחסיים והגדרת המצלמה](tools/render.py)

| זוג מקורי בגודל מלא | ציון | פיקסלים שונים | מה נראה בהשוואה |
|---:|---|---:|---|
| [01](verification/01.webp) | דומה | 0 | גלישה הצדה, ברך כפופה וכף יד סמוך לקרקע |
| [02](verification/02.webp) | דומה | 0 | בעיטה חזקה, הברך הקדמית ושתי הזרועות |
| [03](verification/03.webp) | דומה | 0 | זינוק שוער שמאלה, שתי כפות הידיים |
| [04](verification/04.webp) | דומה | 0 | שולי השיער, עיניים, מספר 10 ושרוכים |
| [05](verification/05.webp) | דומה | 0 | שחרור חוץ, מרווח בין כפות הידיים |
| [06](verification/06.webp) | דומה | 31 | חולצה אדומה, פסים ורודים ונעליים. 31 פיקסלים בהפרש מרבי 1 מתוך 255 |
| [07](verification/07.webp) | דומה | 0 | בעיטת יעף, גובה הנעל והיד הפתוחה |
| [08](verification/08.webp) | דומה | 0 | הרווחים השקופים בין הצופים והשורה הקדמית |
| [09](verification/09.webp) | דומה | 0 | מספר 24, שרוול כהה ונעליים |
| [10](verification/10.webp) | דומה | 0 | מספר 12 והשרוול ביד הנגדית |
| [11](verification/11.webp) | דומה | 0 | חסימה בשתי ידיים, מרווח בין כפות הידיים |
| [12](verification/12.webp) | דומה | 0 | מספר 35, קו השיער והשרוול |
| [13](verification/13.webp) | דומה | 0 | מספר 07, שפת המדים וקו הצמה |
| [14](verification/14.webp) | דומה | 0 | מספר 44 וקווי הזרוע החשופה |
| [15](verification/15.webp) | דומה | 0 | ברך מורמת, הנעל הקדמית והאצבעות הפרושות |
| [16](verification/16.webp) | דומה | 0 | זריקה, מרפקים ושתי ידיים מעל הראש |
| [17](verification/17.webp) | דומה | 0 | חיתוך שמאלה, מיקום הידיים והברך |
| [18](verification/18.webp) | דומה | 0 | קסדה, פס החזה ומגני הברכיים |
| [19](verification/19.webp) | דומה | 0 | גוף הרכז, פסי המכנסיים וקצות הנעליים |
| [20](verification/20.webp) | דומה | 0 | גובה הכתפיים, קו הגופייה ואצבעות הידיים |
| [21](verification/21.webp) | דומה | 0 | רוחב הגוף, שתי הידיים ושולי המכנסיים |
| [22](verification/22.webp) | דומה | 0 | צווארון בהיר, שרוול ומסמרי הנעל |
| [23](verification/23.webp) | דומה | 0 | פרופיל הסנטר, גרביים ושולי הצווארון |
| [24](verification/24.webp) | דומה | 0 | זרועות, אטלס הביגוד וסוליות |
| [25](verification/25.webp) | דומה | 0 | רוחב הגוף ושולי המכנסיים |
| [26](verification/26.webp) | דומה | 0 | קווי הפרקט, לוח התוצאות ושורות המושבים |
| [27](verification/27.webp) | דומה | 0 | כיסי החולצה הצהובה וקו השיער |
| [28](verification/28.webp) | דומה | 0 | הפסים והכתפיים המרובעות מופיעים בשני הצילומים |
| [29](verification/29.webp) | דומה | 0 | קסדה ותפסי החגורה של איש הצוות השמאלי |
| [30](verification/30.webp) | דומה | 0 | קסדה ותפסי החגורה של איש הצוות הימני |

בכל 22 המועמדים לחיבור נמדדו 0 פיקסלים שונים. בשחקן המשותף, נכס 6, המועמד שוחזר לאותו SHA-256 ממש, ובשני הרינדורים נמדדה סטייה של דרגת צבע אחת ב־31 פיקסלים. הוא נשאר מחוץ לחיבור בשל מקור התנועה. בחלק מתנוחות הביקורת אפשר לראות חיתוכים בחולצה או בברך בשני הצדדים.

## מקור הנכסים

- **1, 2, 5, 15, 16** — תנועה מקורית של הפרויקט, CC0 בשדה `authorship.license` של כל מקור. [מסמך התנועה](../../design/motion/README.md)
- **3, 7, 11, 17** — תנועות שחוברו ותוקנו בחבילות Codex והומרו לספריות הריצה. סקריפטי המקור מציינים חבילה, טווחי ליבה ודרך המרה. [כדורגל v12](../../tools/soccer-v12-clips.mjs) · [כדורגל v11](../../tools/soccer-v11-clips.mjs) · [כדורסל v12](../../tools/hoops-tall-v12.mjs) · [כדורסל גבוה](../../tools/hoops-tall-build.mjs)
- **4** — יצירה פנימית המתועדת ברישום הנכסים ובגיבובי מקורות הראש, הגוף והידיים. [רישום](../../ASSETS.md) · [מניפסט מקורות](../../../../codex-lab/kid-full/source-manifest.json)
- **6** — גוף ליבה של MakeHuman ותנועות CMU ברישיון עצמאי. המועמד המספרי נבנה מקומית בלבד. צילום הביקורת מציג תנוחת מנוחה. [מקור](../../assets/athlete/README.md)
- **8, 26** — קהל ואולמות שנוצרו לפרויקט. אטלס v5 הוא עיבוד של רינדור הקהל המקומי. [מקורות v5](../hoops-v5/LICENSES.md) · [מקורות v4](../hoops-v4/LICENSES.md) · [רישום האולם המצומצם](../../ASSETS.md)
- **9, 10, 12, 13, 14, 28** — ביגוד ותנועה מקוריים עם חלקי MakeHuman שלגביהם הרישום מציין הסתייגות מפורשת לשיער ולנעליים. נשמרו צילומי הביקורת. המודלים הארוזים לא מופצים. [סגל v7](../hoops-v7/characters/LICENSES.md) · [שופט כדורסל](../../assets/hoops-v241/referee/LICENSES.md)
- **19, 20, 21** — מטא־נתוני ה־GLB מייחסים את האנטומיה לליבת CC0 ואת בגדי הספורט ליצירה מקורית. [מתכון המודלים](../../tools/hoops-tall-build.mjs)
- **22, 23, 24, 25** — גופי v2 והאטלס המשותף מבוססי CC0. [תיעוד החבילה](../athlete-body-v2/LICENSES.md) · [עותקי הכדורסל](../../assets/hoops-v241/body/LICENSES.md)
- **27** — השופט מסומן CC0-1.0 במטא־נתוני GLB עם מקור MakeHuman hm08. [המודל המקורי](../../assets/soccer-v241/referee/referee.glb)
- **18, 29, 30** — גאומטריה, תלבושות וכוריאוגרפיה מקוריות של צוות הטיפולים תחת CC0. [צוות](../../assets/racing-pit-v1/LICENSES.md) · [סדרת פעולות](../../assets/racing-pit-seq-v2/LICENSES.md)

## היקף הבדיקה

Chrome 158 במחשב פענח את כל 22 המועמדים לחיבור, קרא כל JSON וטען כל GLB במטעין המקומי של המשחק. שלושת מודלי הבסיס התבקשו פעם אחת גם בבקשות מקבילות. דפדפן הבדיקה פעל במצב לא מקוון, ללא WebAssembly, עם משאבים מקומיים שהוזנו ישירות ועם אפס בקשות חיצוניות. קובץ קטוע, גיבוב שגוי ומודל בסיס שגוי נדחו. [פלט הדפדפן](verification/browser.json)

הבדיקה בוצעה **בלי טלפון**. זמני פתיחה, צריכת זיכרון, FPS, מהירות פענוח בטלפון ותעבורה משרת הייצור לא נמדדו. תרחיש משחק שלם, תאורת המשחק, המצלמה בתנועה, תזמון עצירת הטיפול, בגדי הסגל בפועל והמעבר בין רמות פירוט לא הורצו כאן. ההכרעה החזותית מתייחסת לפריימים שנבדקו. הוראות החיבור והבדיקות בעקבותיו נמצאות ב־[INTEGRATION.md](INTEGRATION.md).
