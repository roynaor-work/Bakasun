# טיוטות הצהרה לחנויות

> טיוטת מילוי לפי מקור ועותק הווב הארוז. מסמך זה אינו ייעוץ משפטי.

היקף ההצהרות הוא יישום Capacitor שמיועד להגשה. הקוד שומר פרטים מקומיים, לרבות גיל לבחירת רמת למידה ושמות פרטיים אופציונליים. ההצעה ״לא״ מתייחסת לאיסוף או שיתוף מחוץ למכשיר לפי הטפסים. כל תשובות התווית עבור הבינרים החתומים עדיין **לא אומת**. ראו [ספי ההגשה](BLOCKERS.md) ו[תוצאות בדיקות העותק](REPORT.md).

## Google Play · Data safety

| שדה או שאלה | תשובה מוצעת | שורת ראיה או בדיקה מחייבת |
|---|---|---|
| Does your app collect or share any of the required user data types | No | העוטף אורז את `www` ללא כתובת שרת, והמנוע כותב את השמירה ל־`localStorage`. יש לאמת את כלל הרכיבים בבינר. [C1] [C2] |
| Data collected | None | שמירת מנוע מקומית, בלי מסלול העלאה בפעולות השמירה והיצוא שנבדקו. [C2] [C3] |
| Data shared with third parties | None | יצוא נבחר לקובץ או ללוח, התאמת הקול לקול מקומי, CSP מגביל חיבור למקור המקומי ו־`blob:`. יש לבדוק בורר קבצים, שיתוף מערכת וגיבוי. [C3] [C4] [C5] |
| Encrypted in transit | לא חל על המידע המוצהר בטיוטת אפס איסוף. אם הממשק מציג שאלה מחייבת, לא אומת | תצורת העוטף כוללת מקור מקומי בלבד, ובקשות הבנייה מביאות קבצים ארוזים. אין ראיה להצפנת נתוני משחק במעבר. [C1] [C6] |
| Users can request data deletion | לא חל על איסוף בגרסה המתוארת. אפשרות מחיקה במערכת או איפוס מקומי, בכפוף לאימות. דרישת הטופס בפועל — לא אומת | איפוס מקומי ונתיב קובץ נפרד. אין מסלול לבקשת מחיקת חשבון בזרימת הכניסה. [C3] [C7] |
| Account creation or account deletion | No account creation. Account deletion N/A | בפתיחה בוחרים דמות מתוך אפשרויות ועוברים לעיר. [C7] |
| Ephemeral processing, purpose, required or optional, linked data | לא חל כשכל סוגי האיסוף ריקים | בחירת גיל, תוצאות ושמות אופציונליים נשארים במסלולי אחסון מקומיים שנמצאו. [C2] [C8] [C9] |
| Independent security review or badges | לא אומת. להשאיר ללא סימון | דוח היישום מתאר בניית ווב, APK לא חתום להפצה וסריקת רישיונות. [C10] |
| Privacy policy URL | לא אומת | טיוטות המדיניות והנחיית פרסום קיימות במקור. נדרשת כתובת ציבורית מאושרת. [C11] |

### קטגוריות נתונים ב־Google Play

בכל שורה ההצעה היא להשאיר את הסוג ריק גם ב־Collected וגם ב־Shared. הקטגוריות מכסות את תתי־הסוגים שלהן. שורות המבוססות על היעדר ממשק, תלות או הרשאה מתייחסות לסריקת המקור [C19].

| סוג | שורת ראיה |
|---|---|
| Location | אין הרשאת מיקום במניפסט המקור. מפת העיר מציגה קואורדינטות של הדמות בתוך המשחק. [C12] [C13] |
| Personal info | גיל למידה ושם שחקן אופציונלי נכתבים למצב מקומי. יצירת הדמות מתחילה מתוך רשימת בחירה. לא נמצא ממשק לחשבון, פרטי קשר או כתובת. [C2] [C7] [C8] [C9] |
| Financial info | שדרוגים משתמשים ביתרת המשחק. תלות בחיוב לא הוצהרה. [C14] [C15] |
| Health and fitness | שאלות הלמידה וסימון אימון כדורגל משנים התקדמות מקומית. לא נמצא חיבור לנתוני בריאות במעטפת. [C8] [C9] [C15] |
| Messages | אין ממשק הודעות שנמצא במקור. העתקת שמירה כותבת ללוח המערכת. [C3] [C15] [C19] |
| Photos and videos | אין הרשאות צילום במקור. בורר הקובץ מוגדר לקריאת שמירת JSON. [C3] [C12] |
| Audio files | מנוע ההקראה בוחר קול מקומי. אין בקשת הקלטה במניפסט המקור או בפרטי iOS. [C4] [C12] |
| Files and docs | היבוא קורא קובץ JSON שבחר המשתמש. היצוא מייצר Blob או כותב ללוח. [C3] |
| Calendar | לא נמצא קוד ללוח שנה או תלות מתאימה במעטפת. [C12] [C15] [C19] |
| Contacts | לא נמצאה גישה לספר הכתובות. שמות השחקנים מגיעים מרשימת דמות או מעריכת סגל מקומית. [C7] [C9] [C12] [C19] |
| App activity | אבחון משחק ואירועים, לרבות מזהה סיבוב פנימי, נשמרים בנתיבי המשחק המקומיים. [C2] [C16] |
| Web browsing | היישום אורז מסך ותוכן מקומיים ומנטרל עוגנים חיצוניים בתבניות HTML בהעתק הבנייה. [C1] [C6] |
| App info and performance | קוד סיווג המכשיר ודוחות טעינה נשמרים מקומית. ערוץ דיווח חיצוני לא נמצא בסריקה. [C16] [C19] |
| Device or other IDs | מזהה הסיבוב מחולל למשחק. במניפסט המקור אין `AD_ID`, ותלות פרסום לא הוצהרה. [C12] [C15] [C16] |

## Apple · App Privacy

| שדה | תשובה מוצעת | שורת ראיה או בדיקה מחייבת |
|---|---|---|
| Do you or your third-party partners collect data from this app | No, we do not collect data from this app | הוכחת המקור היא שמירה מקומית, עטיפה מקומית, תלות Capacitor וקול מקומי. לבדוק גם את הפלט של Xcode והתלויות. [C1] [C2] [C4] [C15] |
| Label | Data Not Collected | נגזר מתשובת האיסוף, לאחר אימות הבנייה המוגשת. [C2] [C6] [C15] |
| Data Used to Track You | None | אין SDK פרסום מוצהר ואין מפתח ATT ב־Info.plist במקור. מזהה סיבוב משמש לוח התקדמות מקומי. [C12] [C15] [C16] |
| Data Linked to You / Data Not Linked to You | לא חל. אין לבחור סוגי נתונים | נתוני המשחק נשארים בשמירה המקומית. אין חשבון בזרימת הפתיחה. [C2] [C7] |
| Purpose, including Third-Party Advertising, Developer's Advertising or Marketing, Analytics, Product Personalization, App Functionality, Other Purposes | לא חל על התווית המוצעת | התאמת משחק וגיל ודוחות פועלים עם מצב ואחסון מקומיים. [C2] [C8] [C16] |
| Privacy Policy URL / Privacy Choices URL | כתובת מדיניות — לא אומת. כתובת אפשרויות — לא אומת אם תפורסם | מדיניות קיימת כטיוטה. האפשרויות הקיימות הן מסך הורים ומחיקת אחסון במכשיר. [C3] [C11] |
| Privacy manifest and required-reason APIs | לא אומת. בדיקה נפרדת מהתווית | חבילת SPM מצהירה על Capacitor ו־Cordova. אין קובץ `PrivacyInfo.xcprivacy` תחת `store/` במקור הנבדק. לא נבדקו ארכיון Xcode ומניפסטים עקיפים. [C15] [C19] |

### קטגוריות נתונים ב־Apple

בכל שורה ההצעה היא להשאיר את הסוג ריק. גבול ההצהרה כולל את האפליקציה ושותפיה בגרסה המוגשת.

| סוג | שורת ראיה |
|---|---|
| Contact Info | רק שם סגל אופציונלי מקומי ובחירת דמות, בלי מסלול חשבון שנמצא. [C2] [C7] [C9] |
| Health & Fitness | קוד האימון בכדורגל מעדכן נקודות מקומיות, בלי תלות בריאות מוצהרת. [C9] [C15] |
| Financial Info | השדרוגים משתמשים ביתרת המשחק, ותלות תשלום לא הוצהרה. [C14] [C15] |
| Location | מפה פנימית, בלי מפתח דרישת מיקום ב־Info.plist שנבדק. [C12] [C13] |
| Sensitive Info | מאפייני הדמות הם בחירות מקומיות. מסלול העלאה לא נמצא בקוד השמירה. [C2] [C7] |
| Contacts | שמות הכדורגל נקלטים ידנית ומקומית. ממשק אנשי קשר לא נמצא. [C9] [C12] [C19] |
| User Content | הרשימה, השמירה ופרטי שחקן מקומיים. קובץ או לוח נוצרים לבקשת משתמש. הקראה מקומית. [C2] [C3] [C4] [C9] |
| Browsing History | העטיפה משתמשת בתוכן הארוז. עוגני HTML חיצוניים עוברים הסבה בטקסט הבנייה. [C1] [C6] |
| Search History | בחירת משחק מתבצעת בספריית כרטיסים. לא נמצא מנגנון שליחת חיפוש. [C17] [C19] |
| Identifiers | מזהה פנימי לסיבוב, בלי SDK פרסום מוכר במקור המוצהר. [C15] [C16] |
| Purchases | רכישות ציוד הן פעולות מצב מקומיות עם מטבע משחק. הגדרות App Store Connect — לא אומת. [C14] |
| Usage Data | לוח התקדמות ודוחות משחק מקומיים. [C16] |
| Diagnostics | דוחות טעינה ופרופיל איכות מקומיים. דוחות מערכת ותפקוד SDK בבינר — לא אומת. [C16] |
| Surroundings | לא נמצאה בקשת מצלמה או חיישני מיפוי במקור העוטף. [C12] [C15] [C19] |
| Body | לא נמצאה גישה לנתוני גוף או זיהוי גוף בקוד האי שנבדק. [C12] [C15] [C19] |
| Other Data | מקורות האתחול, השמירה ותלויות העוטף נסרקו. בדיקת התנהגות תלויות חיצונית בבינר — לא אומת. [C1] [C2] [C15] [C19] |

## ראיות בקומיט הבסיס

| מזהה | קוד |
|---|---|
| C1 | `store/capacitor.config.json:1–11`, `store/scripts/build-web.mjs:200–211` |
| C2 | `workout/island/app.mjs:58–83,154–160`, `workout/island/engine/persistence.mjs:225–244` |
| C3 | `workout/island/ui/interface.mjs:855–914` |
| C4 | `workout/island/learning/voice.mjs:2–28`, `workout/island/kid-ux.mjs:37–59`, `store/flag-policy.json:52–58` |
| C5 | `workout/island/index.html:11` |
| C6 | `store/scripts/build-web.mjs:24–55,72–82,200–211`, `store/flag-policy.json:5–28`, `workout/island/app.mjs:128–136`, `workout/island/boot-rescue.js:13–35` |
| C7 | `workout/island/ui/interface.mjs:125,805–851` |
| C8 | `workout/island/assets/learning-v2/src/integration.mjs:52–69`, `workout/island/assets/learning-v2/src/integration-runtime.mjs:30–67` |
| C9 | `workout/island/ui/activity.mjs:124–131`, `workout/island/activity/soccer-roster.mjs:1–10,38–50`, `workout/island/engine/engine.mjs:422` |
| C10 | `store/README.md:32–42` |
| C11 | `store/README.md:70–74`, `store/privacy/privacy-he.md`, `store/privacy/privacy-en.md` |
| C12 | `store/android/app/src/main/AndroidManifest.xml:1–40`, `store/ios/App/App/Info.plist:4–67` |
| C13 | `workout/island/ui/city-access.mjs:63–75` |
| C14 | `workout/island/ui/activity.mjs:194–211`, `workout/island/activity/equipment.mjs:23–42`, `workout/island/activity/runtime.mjs` בפונקציה `upgrade` |
| C15 | `store/package.json:14–21`, `store/ios/App/CapApp-SPM/Package.swift:13–23`, `store/android/app/build.gradle:37–45` |
| C16 | `workout/island/app.mjs:103–108`, `workout/island/ui/activity.mjs:453–469`, `workout/island/assets/progress-board-v1/src/integration.mjs`, `workout/island/ui/device-tier.mjs:19–36,85–89`, `workout/island/ui/load-report.mjs:8–40`, `workout/island/minigames/soccer-telemetry.mjs:1–40` |
| C17 | `workout/island/ui/activity.mjs:154–167` |
| C19 | [דוח הבדיקה](REPORT.md) ו[תוצאות גולמיות](verification/) |

מקור הקוד לטווחי השורות [קומיט הבסיס](https://github.com/roynaor-work/Bakasun/tree/589b632ee2de36de772a72ce31e38a1010d3abf5).

נוסחי השאלות והקטגוריות הם מיפוי עבודה. הצגתן בחשבונות ההגשה ביום השחרור — לא אומת. [Google Play Data safety](https://support.google.com/googleplay/android-developer/answer/10787469) · [Apple App Privacy Details](https://developer.apple.com/app-store/app-privacy-details/).
