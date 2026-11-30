# דוח חבילת המראה

קומיט בסיס `6806a715a5507a62b6e07193e89c91b2519187be` מתוך `main`. רפרנס מראה לענף האייקונים `codex/game-icons-v1` בקומיט `cd6b7470e5bc6d4cd32389772c97908d83b6876e`, ובפרט האייקונים `missile.svg` ו־`ship.svg` בעובי 2 יחידות על גריד 24×24, דיו `#14243b` וקצוות מעוגלים.

## צילומי המקור

הצילומים הופקו במעטפת האי דרך Playwright ו־Chromium 151.0.7922.173 עם WebGL ב־SwiftShader, פורמט נוף 844×390, יחס פיקסלים 1 וקלט מגע מדומה. כל משחק הופעל מעותק מקומי של קומיט הבסיס. חוסם הבקשות רשם אפס בקשות חיצוניות בכל שלושת המשחקים. סף המעבר האוטומטי לרינדור חלופי הוגדל בזמן הלכידה כדי לשמר את מודלי התלת־ממד ב־SwiftShader. בהרצה החוזרת של החלליות והספינות זוהתה בקשה למפענח Draco המקומי, שכבר נכלל במנוע המשחק ומשמש לטעינת דגמי ה־GLB. התצוגה העצמאית משתמשת בצילומים ובווקטורים במקומו.

| משחק | מצב בפריים | צילום |
|---|---|---|
| חלליות | שלב 1, גל 1, 3.057 שניות במשחק. חללית שחקן ו־12 צלחות בשתי שורות. נמדדה טעינה של שישה מודלים בתצוגת תלת־הממד | [מקור](verification/aliens/baseline.png) |
| ספינות | שלב 3, כיוון, 1.552 שניות במשחק. ספינת שחקן ושלוש ספינות פעילות בקו המים. נמדדה טעינה של שני מודלים בתצוגת תלת־הממד | [מקור](verification/naval-battle/baseline.png) |
| הגנת החווה | גל 1 במעטפת האי, 2.034 שניות מהתחלת הקרב. הוצבו שלושה אויבים בעזרת נקודת הבדיקה הקיימת של המשחק כדי להציג אויבים במרחקים שונים. הממשק והזירה רונדרו במשחק עצמו | [מקור](verification/boar-island/baseline.png) |

## חולשות בפריימים שנבדקו

| משחק | רקע | צבעים | אפקטים | קריאות דמויות ואויבים | עומק |
|---|---|---|---|---|---|
| חלליות | ערפילית רכה ממלאת שטח גדול, וכוכב הלכת חתוך בשוליים השמאליים | גווני כחול־ירוק מופיעים ברקע, בזנב החללית ובהדגשות הצלחות | בפריים נראה זנב מנוע צר בתחתית. מצבי ירי, איסוף ופגיעה אינם מוצגים בו | לשחקן צללית משולשת מובחנת. הצלחות הקטנות דומות זו לזו ובכולן חופה בהירה וקו טורקיז דק | הערפילית והכוכבים נמצאים ברובם בעומק חזותי אחד. מעט צורות חופפות יוצרות תחושת מרחק |
| ספינות | השתקפויות חדות ורבות ממלאות כמעט את כל נתיב הלחימה | כחול־אפור של ספינת השחקן קרוב לכחול של המים בחרטום, והספינות האויבות חולקות חלודה דומה | השובל קריא סביב השחקן. סביב ספינות האויב, פסי המים הבהירים דומים לקצף שובל. פגיעת פגז אינה מופיעה בפריים | האויבים קטנים, ברצף אלכסוני צפוף. מדדי החיים והמנעול בולטים יותר מפרטי הסיפון | הפרספקטיבה קיימת והאיים ממסגרים את המעבר. ההשתקפות במרחק דומה בעצמתה להשתקפות הקרובה |
| הגנת החווה | קצף ורשת קווי מים מאחורי החזירים. עננים בהירים משוכים על פני מרבית השמיים | החזיר הכבד ושריון השחקן כחולים־אפורים ליד מים כחולים. חזירי החוף בגוני חום קרובים לחול | בפריים נראים קצף וכוונת דקה. אפקטי ירי ופגיעה אינם מופיעים בו | החזיר הכבד מובחן לפי גוף רחב, ושני האויבים בחזית קטנים ומופרדים בכמה עשרות פיקסלים. העיניים והחוטם תופסים פיקסלים בודדים | החול והשמים ממסגרים את שדה הקרב. רצף המרחק בין המים הקרובים והאיים המרוחקים דל בשכבות ביניים |

## מה מדמה התצוגה

צילומי המקור קובעים מצלמה, מיקום שחקן ואויבים ומיקום ממשק. מתוך כל צילום נגזרו שכבות שקופות לפי קווי מתאר מקומיים. הנכסים החדשים הונחו סביב שכבות אלה. האפקטים הם דוגמאות מיקום בפריים קפוא, והם אינם תיעוד של אירוע משחק. ההשוואה בדף מציגה גם את פריים המקור המלא.

## צילומי ההדמיות

כל כיוון רונדר ב־Chromium, וצולם מתוך דף התצוגה בגודל סצנה 844×390. עברתי על שלושת הצילומים המקוריים ועל תשעת צילומי ההדמיות. בעקבות הבדיקה הראשונית ניקיתי את שטח הכפתורים השקופים של נעילת יעד בספינות והיכולת המושבתת בהגנת החווה, וצמצמתי את הניגודיות של דוגמת הטקסטורה בחלל.

| משחק | כיוון ראשון | כיוון שני | כיוון שלישי |
|---|---|---|---|
| חלליות | [מסלול קרח](verification/aliens/ice-orbit.png) | [ליקוי נחושת](verification/aliens/copper-eclipse.png) | [זוהר קוטבי](verification/aliens/polar-aurora.png) |
| ספינות | [תעלת שונית](verification/naval-battle/reef-channel.png) | [משמר ירח](verification/naval-battle/moon-watch.png) | [מיצר ענבר](verification/naval-battle/amber-strait.png) |
| הגנת החווה | [חוף הקציר](verification/boar-island/harvest-shore.png) | [ערפל קנים](verification/boar-island/reed-mist.png) | [סוללת פנסים](verification/boar-island/lantern-bank.png) |

ב־Playwright עברו בחירה במקלדת בתשעת הכיוונים, מעבר לצילום המקור וחזרה, וטעינת כל שכבות ההדמיה. תוכן הסצנה במצב ״צילום המקור״ היה זהה פיקסל לפיקסל במלבן הפנימי. הגלריה הוצגה גם בחלונות 844×390 ו־390×844 ללא גלילה אופקית. סביבת הבדיקה המנוהלת חסמה פתיחת קבצים ישירה, ולכן הבדיקה בוצעה מול שרת מקומי, עם חסימת בקשות חיצוניות וביטול הממשק של WebAssembly. נרשמו אפס בקשות חיצוניות ואפס שגיאות דפדפן בתצוגה. [תוצאות הבדיקה](verification/browser.json)

בנייה חוזרת של 27 הווקטורים ושלוש שכבות החיתוך הניבה קבצים זהים ברמת הבתים. זמני הפריימים בצילום חוזר של המשחקים עשויים להשתנות, ולכן שכבות החיתוך מותאמות לקובצי המקור המצורפים.

בדיקות הריפו הכלליות העלו 4,868 בדיקות שעברו, 121 שדולגו וכשל יחיד בבדיקת מצלמת האימון. בדיקת המצלמה חיפשה פלט בפורמט TAP בעוד Node 24 דיווח בפורמט Spec. בהרצה חוזרת של קובץ הבדיקות עם מדווח TAP, כל 16 הבדיקות בו עברו.

## מדידות

המדידה משתמשת בבתים בפועל, בתקרה של 1,500,000 בתים לכל משחק ובתקרה כוללת של 10,000,000 בתים ו־80 קבצים. תקציב המשחק כולל את נכסי הווקטור וצילומי הבדיקה שלו.

<!-- measurements:start -->

| קבצים בחבילה | משקל החבילה בבתים |
|---:|---:|
| 54 | 2,651,077 |

| משחק | 9 קובצי SVG | צילום מקור וחיתוך | שלוש הדמיות | סה״כ בבתים |
|---|---:|---:|---:|---:|
| חלליות | 41,243 | 296,216 | 456,691 | 794,150 |
| ספינות | 42,106 | 355,837 | 337,583 | 735,526 |
| הגנת החווה | 52,388 | 507,843 | 480,400 | 1,040,631 |

| נכס או צילום | בתים |
|---|---:|
| `assets/aliens/copper-eclipse/background.svg` | 9,621 |
| `assets/aliens/copper-eclipse/effects.svg` | 1,346 |
| `assets/aliens/copper-eclipse/texture.svg` | 2,569 |
| `assets/aliens/ice-orbit/background.svg` | 10,743 |
| `assets/aliens/ice-orbit/effects.svg` | 1,336 |
| `assets/aliens/ice-orbit/texture.svg` | 2,562 |
| `assets/aliens/polar-aurora/background.svg` | 9,200 |
| `assets/aliens/polar-aurora/effects.svg` | 1,309 |
| `assets/aliens/polar-aurora/texture.svg` | 2,557 |
| `assets/boar-island/harvest-shore/background.svg` | 13,944 |
| `assets/boar-island/harvest-shore/effects.svg` | 1,182 |
| `assets/boar-island/harvest-shore/texture.svg` | 2,687 |
| `assets/boar-island/lantern-bank/background.svg` | 13,086 |
| `assets/boar-island/lantern-bank/effects.svg` | 1,162 |
| `assets/boar-island/lantern-bank/texture.svg` | 2,682 |
| `assets/boar-island/reed-mist/background.svg` | 13,771 |
| `assets/boar-island/reed-mist/effects.svg` | 1,180 |
| `assets/boar-island/reed-mist/texture.svg` | 2,694 |
| `assets/naval-battle/amber-strait/background.svg` | 9,629 |
| `assets/naval-battle/amber-strait/effects.svg` | 1,190 |
| `assets/naval-battle/amber-strait/texture.svg` | 2,505 |
| `assets/naval-battle/moon-watch/background.svg` | 10,530 |
| `assets/naval-battle/moon-watch/effects.svg` | 1,178 |
| `assets/naval-battle/moon-watch/texture.svg` | 2,518 |
| `assets/naval-battle/reef-channel/background.svg` | 10,879 |
| `assets/naval-battle/reef-channel/effects.svg` | 1,165 |
| `assets/naval-battle/reef-channel/texture.svg` | 2,512 |
| `verification/aliens/baseline.png` | 209,458 |
| `verification/aliens/copper-eclipse.png` | 159,878 |
| `verification/aliens/foreground.png` | 86,758 |
| `verification/aliens/ice-orbit.png` | 146,063 |
| `verification/aliens/polar-aurora.png` | 150,750 |
| `verification/boar-island/baseline.png` | 375,176 |
| `verification/boar-island/foreground.png` | 132,667 |
| `verification/boar-island/harvest-shore.png` | 158,898 |
| `verification/boar-island/lantern-bank.png` | 156,889 |
| `verification/boar-island/reed-mist.png` | 164,613 |
| `verification/naval-battle/amber-strait.png` | 111,294 |
| `verification/naval-battle/baseline.png` | 290,897 |
| `verification/naval-battle/foreground.png` | 64,940 |
| `verification/naval-battle/moon-watch.png` | 112,757 |
| `verification/naval-battle/reef-channel.png` | 113,532 |

<!-- measurements:end -->

## מגבלות

החבילה מיועדת לבחירת מראה. לא נבדקו תנועה או תזמון אפקטים במשחק, קריאות בגלים אחרים, מצלמות אחרות, ביצועי משחק על טלפון פיזי או שמע.
