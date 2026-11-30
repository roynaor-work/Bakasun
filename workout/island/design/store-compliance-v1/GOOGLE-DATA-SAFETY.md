# Google Play · Data safety

טיוטה למילוי Console לפי הגדרות Google. איסוף הוא העברה אל מחוץ למכשיר, לרבות באמצעות ספריות ושירותים שבשימוש האפליקציה. עיבוד זמני מחוץ למכשיר עדיין דורש תשובה לשאלת האיסוף. שיתוף הוא העברה לצד שלישי בכפוף לחריגים הרלוונטיים, למשל פעולה יזומה וצפויה של המשתמש. אין לבחור חריג בלי לבדוק שהזרימה בפועל עומדת בתנאיו.

## תשובות למסך הראשי

| שדה | תשובה לטיוטה | נימוק או תנאי |
| --- | --- | --- |
| Does your app collect or share any of the required user data types? | No, טיוטה לבניית החנות | נתוני משחק, גיל וביצועים נשמרים מקומית, ויש ייצוא יזום, הקראה מקומית וטעינת משאבים יחסית. לאמת את הבנייה החתומה ואת הגיבוי לפני הבחירה. S01–S12, N01–N05, M02 ב[מפת הנתונים](DATA-FLOWS.md). |
| Is all user data collected by your app encrypted in transit? | לא חל אם נבחר No. אחרת צריך החלטה | לבדוק כל יעד בגרסה החתומה, לרבות שירות מערכת וכתובת מרוחקת אם קיימים. |
| Which methods of account creation are supported? | My app does not allow users to create an account, בכפוף לאימות הבנייה | יצירת דמות מקומית אינה פתיחת חשבון. S02 ו־N04. ראו [מפת הנתונים](DATA-FLOWS.md). |
| Can users log in to accounts created outside the app? | לא, בכפוף לאימות הבנייה | לבדוק ששום כניסה, SDK או קישור כניסה נוספו להפצה. ראו [מפת הנתונים](DATA-FLOWS.md). |
| Account deletion URL, והאם אפשר למחוק חשבון ונתוניו | לא חל אם אין יצירת חשבונות | איפוס מקומי הוא פעולה נפרדת. אין להציגו כמחיקה של חשבון. |
| Can users request deletion of some or all collected data without deleting an account? | לא חל בתרחיש ללא איסוף. אם מוצג גם אז, לבחור רק את האפשרות שמתארת במדויק את הגרסה | איפוס מקומי ומחיקת הורדה אינם מנגנון לפנייה למחיקת נתוני איסוף. |
| Independent security review | לא להצהיר על סקירה מוסמכת | סקירת המקור הזו אינה הסמכת MASA או ראיה להערכה עצמאית. |
| Privacy policy URL | ממתין לכתובת ציבורית שבבעלות המפרסם | [טיוטת עברית](PRIVACY.he.md), [טיוטת אנגלית](PRIVACY.en.md) ו[החלטות בעלים](OWNER-DECISIONS.md). |

## סוגי מידע

מזהי הראיה בשורות מפנים ל[מפת הנתונים](DATA-FLOWS.md).

התשובה המוצעת לכל סוג מידע בטבלה היא Collected: No ו־Shared: No במהדורת החנות, בכפוף לאימות N01–N05. בטבלת סוגי המידע של המסוף משאירים את הסוגים הללו ללא סימון. המיפוי שומר גם את הסוגים שנשמרים מקומית, כדי שלא יושמטו אם יתווסף ייצוא לשרת או שירות חיצוני.

| קטגוריה | סוגים לבדיקה | ראיות ונימוק |
| --- | --- | --- |
| Location | Approximate location, Precise location | M01, N01–N05. המקור חסר שימוש במיקום. כתובת IP דורשת בירור אם יימצא יעד מרוחק. |
| Personal info | Name, Email address, User IDs, Address, Phone number, Race and ethnicity, Political or religious beliefs, Sexual orientation, Other info | S02–S04, N04. גיל, שם דמות, שדה שם מיובא ולשון פנייה נשמרים מקומית. לבדוק מידע שיגיע לערוץ תמיכה לאחר שייקבע. |
| Financial info | User payment info, Purchase history, Credit score, Other financial info | S01, N04. מטבעות ותוצאות הם מידע מתוך המשחק. לבדוק מודל הפצה ורכישות לפני הגשה. |
| Health and fitness | Health info, Fitness info | M01, N05. אפליקציית האימון נפרדת. אין שימוש בנתוני פעילות גופנית שנמצא במוצר זה. |
| Messages | Emails, SMS or MMS, Other in-app messages | S12, N04. אין צ׳אט במקור. קובץ ולוח לפי פעולה מקומית של המשתמש. |
| Photos and videos | Photos, Videos | S12, M01. הבורר מיועד לקובץ JSON. אין צילום או בחירה יישומית של וידאו או תמונה. |
| Audio files | Voice or sound recordings, Music files, Other audio files | M01–M03. ניגון והקראה הם פלט. אין קלט שמע או קובצי שמע של המשתמש במסלולים שנסקרו. |
| Files and docs | Files and docs | S12. בחירה מקומית של קובץ וייצוא לפי בחירה, ללא נתיב העלאה בקוד שנבדק. |
| Calendar | Calendar events | N05, M01. אין ממשק יומן שנמצא. תאריכי משחק מקומיים שייכים להתקדמות. S01. |
| Contacts | Contacts | N05, M01. אין אתר גישה לאנשי קשר שנמצא. |
| App activity | App interactions, In-app search history, Installed apps, Other user-generated content, Other actions | S01–S08, S12. שימוש, התקדמות ושיאים מקומיים. אם נגיש PWA מרוחק, בחירת חבילות לפי התקדמות נבדקת בנפרד. N02. |
| Web browsing | Web browsing history | N01–N04. טעינת נכסי משחק מקומיים, ללא דפדפן חופשי או יומן גלישה מזוהה. |
| App info and performance | Crash logs, Diagnostics, Other app performance data | S08, S12, N03–N05. דוחות טעינה ומדדי משחק מקומיים וניתנים להעתקה. לבדוק דיווח מערכת או חנות לפי גישת המפרסם. |
| Device or other IDs | Device or other IDs | S04, N01–N05. מזהה אירוע מקומי, ללא מזהה פרסום שנמצא. יש לאמת תלויות ומניפסט ממוזג. |

אם סוג מידע נאסף או משותף לאחר אימות, יש לענות באותו סוג גם האם הוא נאסף, משותף, מעובד זמנית, נדרש או אופציונלי. יש לבחור לכל אחד את המטרות המתאימות מבין תפקוד אפליקציה, אנליטיקה, תקשורת מפתח, פרסום או שיווק, מניעת הונאה ואבטחה וציות, התאמה אישית וניהול חשבון. בתרחיש ללא איסוף או שיתוף שדות המשנה אינם חלים. ראו [מסמכי החנויות](README.md).
