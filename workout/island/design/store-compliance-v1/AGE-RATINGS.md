# דירוג גיל · IARC ו־Apple

טיוטות לקונסולה לפי משחקי החנות בבניית ברירת המחדל. דירוג תוכן, גיל יעד וקטגוריית Kids הם שדות שונים. דירוג מספרי סופי מתקבל בחנויות לפי השוק והתשובות. את התדירות ועוצמת ההמחשה יש לקבוע לפי כל המסלולים של הבנייה שנשלחת, לרבות שלבים מתקדמים. בוצעה סקירת קוד. ראו [דוח](REPORT.md).

## תכולת משחקים שמשפיעה על התשובות

| ראיה | מה נמצא | השלכה |
| --- | --- | --- |
| A01 | דגלי האי מאפשרים הגנת חייזרים, כיבוי אש, קרב ימי, הגנת החווה ומרדף אחר פושע | לכלול את חמשת המצבים בבדיקת דירוג ותאימות קהל. `workout/island/data/featureFlags.json:10–29`, `workout/island/data/extensions.json:69–92`, `workout/island/data/extensions.json:125–140` |
| A02 | בקרב ימי, פגזים וטורפדו גורעים נקודות חיים, גורמים פיצוץ ומטביעים כלי שיט. במשחק החייזרים קיימים ירי, יכולות פגיעה ונזק לכלי אויב | קרב פנטזיה או קרב בכלי רכב. יש לדווח ולבדוק כמה מציאותיים המראה והצליל. `workout/island/minigames/naval.mjs:293–320`, `workout/island/minigames/naval.mjs:373–392`, `workout/island/minigames/alien-v25.mjs:5–38`, `workout/island/minigames/alien-v25-arsenal.mjs:27–40` |
| A03 | בהגנת החווה יש פגיעה באויבים, נזק לשחקן, פיצוצים, ירי ובחירת יתרון אקראי אחרי ניצחון | קרב פנטזיה חוזר. לבדוק גם סיווג אלימות כלפי יצורים דמויי בעלי חיים. בחירת יתרון אחרי ניצחון דורשת הבחנה מהימור ורכישת פריט אקראי. `workout/island/minigames/boar-island/game.js:491–526`, `workout/island/minigames/boar-island/game.js:643–664`, `workout/island/minigames/boar-island/game.js:1074–1084` |
| A04 | מרדף משטרתי כולל כלי תקיפה, נזק לרכב, התנגשויות, מרדף ולכידה של דמות | יש לכל הפחות אלימות מוצגת או משתמעת. לבדוק בסיווג IARC אנשים לעומת דמויות פנטזיה או כלי רכב, וב־Apple אלימות מצוירת לעומת מציאותית ונשק, לרבות תצוגת השלבים המתקדמים. `workout/island/minigames/catch-chase6.mjs:257–292`, `workout/island/minigames/catch-weapons.mjs:5–21`, `workout/island/minigames/catch-engine.mjs:245–269` |
| A05 | שריפות, נזק והתלקחות חוזרת מופיעים במשחק כיבוי. מירוצים מדמים התנגשויות | לבדוק מתח או פחד וכן סיכונים או פעולות מסוכנות, לפי השאלות המוצגות וההמחשה בפועל. `workout/island/minigames/fire.mjs:84–94`, `workout/island/minigames/racing-session.mjs:124–127` |

## Google Play · IARC

| שאלה או משפחת שאלות | תשובה מוצעת | נימוק או המשך |
| --- | --- | --- |
| Email address, category | [כתובת קשר שאושרה] · Game | רועי מספק כתובת. משחקי האי רשומים ב־A01. |
| Violence | כן | A01–A04. קרב וירי הם ליבת כמה משחקונים, גם אם המשחקון עצמו נבחר מרצון. |
| Depicted or implied violence, targets and context | מוצגת פגיעה בכלי רכב ובאויבי פנטזיה. לכלול דמות אנושית בהקשר לכידה כשהטופס שואל על אלימות או איום כלפיה | A02–A04. לסמן נכון את היעדים בכל ענף. אם השאלה מבדילה אנשים, יצורי פנטזיה ובעלי חיים, לסווג כל אחד לפי הליהוק וההמחשה בגרסה המוגשת. |
| Realistic violence, intensity, injury, blood, gore and graphic detail | צריך החלטה לאחר צפייה בבנייה. תשובת פתיחה לגבי דם וגור היא לא, בכפוף לסקירת נכסים | אין בסיס בקוד לקבוע שאין ייצוג נשק מציאותי או שפגיעה תמיד קלה. בדוק A02–A05, אנימציות פגיעה, עשן, פיצוצים וסצנות קצה. |
| Fear, horror or threatening content | פחד או מתח קל אפשריים. אימה מובהקת לא זוהתה בסקירת המקור. לאשר לפי השאלות בפועל | A02–A05, בפרט סירנות, אש, אויבי ענק ופתיחת קרב. |
| Sexual content, nudity, language, controlled substances, alcohol and tobacco | לא, טיוטה לאחר מעבר תוכן סופי | מקור טקסט ותוכן ראשיים מקומיים. לא נבדק כל פריים או תמליל שמע. `workout/island/app.mjs:30–38`, `workout/island/engine/load-data.mjs:16–39` |
| Gambling or simulated gambling | לא לפי נתיבי המשחק שנבדקו | מטבעות למשחק, פרסים על ביצוע ובחירת יתרון אחרי ניצחון. לא נמצא מנגנון הימור בכסף או ממשק קזינו. לבדוק מול המסוף, ובפרט אם תוכן נוסף. A03 ו־S01 ב[מפת הנתונים](DATA-FLOWS.md). |
| Purchases, randomized paid items or digital goods | לא, בתנאי שהמהדורה ללא רכישות | בחירות ושדרוגים בכסף משחק. A03, N04 ב[מפת הנתונים](DATA-FLOWS.md). |
| User interaction / content sharing, chat, public UGC and online play | לא לגבי תקשורת עם משתמשים במשחק. קיים ייצוא או העתקת קובץ מקומיים לפי בחירה | S02, S12, N04 ב[מפת הנתונים](DATA-FLOWS.md). אם מופיעה שאלה רחבה על שיתוף מידע בכל דרך, להתאים לנוסח המדויק ולבחון גם יציאה לבורר קבצים. |
| Does the app share precise location | לא לפי מקור העטיפה ונתיבי הריצה | M01, N05 ב[מפת הנתונים](DATA-FLOWS.md). |
| Internet access, external web pages or access to unrated content | לא לגבי גלישה חופשית. יש נתיבי טעינת משאבים יחסיים | N01–N04 ב[מפת הנתונים](DATA-FLOWS.md). לבדוק אם נשאר קישור נגיש בבנייה החתומה. |
| Additional regional or storefront follow-ups | לספק אותה ראיית משחק לפי נוסח השאלה, בתדירות ובעוצמה שנבדקו | תשובות IARC יכולות להניב דירוגים שונים לפי אזור. שמור את אישור השאלון ואת התוצאות לפי חנות. |

## Apple · Age Rating

סולם התדירות ב־App Store Connect יכול לכלול None, Infrequent ו־Frequent. הטבלה משתמשת בתשובה המוצעת המחמירה במקום שבו הקרב הוא ליבת משחקון, ובסיווג שמותנה בצפייה כשהמקור אינו מכריע.

| שדה | תשובה מוצעת | נימוק או המשך |
| --- | --- | --- |
| Parental Controls | No | לחיצה רצופה פותחת מסך גיבוי ואיפוס. היא אינה בקרת הורים החוסמת שימוש, מגבילה תכנים או מנהלת זמן. S12 ב[מפת הנתונים](DATA-FLOWS.md). |
| Age Assurance | No | גיל לימודי המוזן בהגדרה מתאים רמה ואינו מאומת. S03–S04 ב[מפת הנתונים](DATA-FLOWS.md). |
| Unrestricted Web Access | No, בכפוף לבדיקת ניווט | אין מסך גלישה לפי הסקירה. N01–N04 ב[מפת הנתונים](DATA-FLOWS.md). |
| User-Generated Content | No לגבי תוכן שמופץ למשתמשים אחרים | שמירת דמות וייבוא מקומי אינם פיד או תוכן ציבורי. S02, S12 ב[מפת הנתונים](DATA-FLOWS.md). |
| Messaging and Chat | No | מסך ההורים ורכיבי המשחק שנסקרו חסרים ערוץ הודעות. S12, N04 ב[מפת הנתונים](DATA-FLOWS.md). |
| Advertising | No | N04 ב[מפת הנתונים](DATA-FLOWS.md). |
| Profanity or Crude Humor | None, לאחר מעבר טקסטים | קובצי הטקסט והתוכן ב־A01 ובמקור הטעינה. `workout/island/app.mjs:30–38` |
| Horror or Fear Themes | Infrequent לטיוטה, צריך החלטה | A02–A05. לבחון אם סצנות מתח חוזרות או אם יש לסמן None. |
| Alcohol, Tobacco or Drug Use or References | None, לאחר מעבר תוכן | לא נמצא מכניזם או תוכן כזה בנתיבים שנסקרו. `workout/island/engine/load-data.mjs:16–39` |
| Mature or Suggestive Themes, Sexual Content or Nudity, Graphic Sexual Content and Nudity | None בכל שדה, לאחר מעבר נכסים | לא נמצאו בנתיבי תוכן בסיסיים שנבדקו. A01 ו־`workout/island/ui/interface.mjs:817–847`. |
| Medical or Treatment Information, Health or Wellness Topics | None | כיבוי וחילוץ הם משחק, לא מידע טיפולי בנתיב שנסקר. A05. |
| Cartoon or Fantasy Violence | Frequent לטיוטה | לחימה חוזרת במשחקוני A02–A03. |
| Realistic Violence | צריך החלטה. אם ההמחשה מסוגננת בכל השלבים, None. אם מתוארת אלימות מציאותית, לדווח תדירות | A02 ו־A04. נזק לרכב וירי לבדם אינם מספיקים לקביעת רמת ההמחשה. |
| Prolonged Graphic or Sadistic Realistic Violence | None בכפוף לסקירת רצפי פגיעה | לא נתמך על ידי מכניקת הנזק שנבדקה. A02–A04. |
| Guns or Other Weapons | Frequent לטיוטה | תותחים, טורפדו וכלי תקיפה הם פעולות חוזרות. A02–A04. |
| Gambling, Simulated Gambling, Contests and Loot Boxes | Gambling, Simulated Gambling ו־Loot Boxes: None לפי המקור. Contests: None לגבי תחרויות בין משתמשים, לאמת לפי השדה | תחרות מקומית מול משחק ופרס אחרי ניצחון. A03 ו־N04 ב[מפת הנתונים](DATA-FLOWS.md). |
| Rating Override, Made for Kids, age band | צריך החלטה אחרי תוצאת השאלון | אי אפשר לבחור קהל משוער במקום תשובת תוכן. בדוק זכאות Kids עם דירוג המשחק, קבוצת גיל אחת וקטגוריית החנות. |

## קהל יעד

| חנות | התאמה ליעד 7 עד 12 |
| --- | --- |
| Google Play | טיוטה לסימון 6–8 ו־9–12, אם הגרסה אכן מתאימה לכל קבוצות הגיל המסומנות. הכללת הקבוצה הראשונה מכסה גם גיל 6 במסוף. לא לסמן גילאים נוספים ללא התאמת המוצר. |
| Apple Kids | קבוצות Kids של Apple הן 5 ומטה, 6–8 או 9–11. אין קבוצה אחת של 7 עד 12 וגיל 12 מחוץ לקבוצות Kids. לבחור קבוצה ראשית מתאימה אם המוצר והדירוג זכאים, או לברר הגשה בקטגוריית Games עם גיל מתאים. החלטת קטגוריה משנה גם כללי שער הורים והמטא־דאטה. |
| בתוך המשחק | בחירת גיל לימודי 4 עד 12 וקבוצת גיל בלוח הן התאמה מקומית. הן אינן הצהרת גיל לחנות או אימות גיל. S03 ו־S04 ב[מפת הנתונים](DATA-FLOWS.md). |

[מסמכי דירוג רשמיים](README.md) · [החלטות בעלים](OWNER-DECISIONS.md)
