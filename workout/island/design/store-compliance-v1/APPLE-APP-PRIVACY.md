# Apple · App Privacy

טיוטה ל־App Store Connect. לפי הגדרת Apple, המפתח או שותף צד שלישי אוספים מידע כאשר הוא נשלח מחוץ למכשיר וניתן לגשת אליו מעבר לזמן הנדרש לטיפול בבקשה בזמן אמת. מצב זמני אצל צד שלישי, שכבות מערכת, גיבוי ונתוני חנות דורשים בדיקה לפי ההגדרות והקשר ההפצה. ראו [מסמכי החנויות](README.md).

| שדה | תשובה לטיוטה | נימוק או תנאי |
| --- | --- | --- |
| Do you or your third-party partners collect data from this app? | No, לאחר אימות הנתיבים המותנים | אם קיים איסוף, יש לסמן Yes ולמלא את סוגי המידע בפועל. ראו [מפת הנתונים](DATA-FLOWS.md). |
| Data Used to Track You | אין סוג לסימון לפי ראיות המקור שבמפה | לאמת שאין SDK בגרסה החתומה שעוקב בין אפליקציות, אתרים או מוסרי נתונים. |
| Data Linked to You | לא חל אם אין נתונים מדווחים | אם יתווסף איסוף, לבדוק קשר לחשבון, מכשיר או פרט מזהה לפני בחירת התשובה. |
| Data Not Linked to You | לא חל אם אין נתונים מדווחים | הצהרה שנתונים נותקו מזיהוי טעונה אימות אם יתווסף איסוף. |
| Purpose for each collected data type | לא חל בתרחיש ללא איסוף | שדות Apple כוללים פרסום צד שלישי, פרסום המפתח, אנליטיקה, התאמה אישית, תפקוד האפליקציה ומטרות אחרות. |
| Privacy Policy URL | ממתין לכתובת ציבורית | [טיוטת עברית](PRIVACY.he.md) ו[טיוטת אנגלית](PRIVACY.en.md). |
| User Privacy Choices URL | צריך החלטה, שדה נתון לפי המסוף | אין להציג כתובת תרגול או כתובת עתידית. [החלטות בעלים](OWNER-DECISIONS.md). |

## מיפוי סוגי מידע

לכל סוג להלן תשובת הטיוטה היא No, לאחר אימות הבנייה. כאשר התשובה הראשית היא No, הסוגים נשארים ללא סימון. מזהי הראיות מפנים ל[מפת הנתונים](DATA-FLOWS.md).

הטבלה מיועדת למעבר על כל קטגוריות הטופס. הנתיבים שנמצאו, ומגבלות הראיה לגבי העדר נתיב, מתועדים ב[מפת הנתונים](DATA-FLOWS.md).

| קטגוריה | סוגים לבדיקה | מה בודקים במקור ובבנייה |
| --- | --- | --- |
| Contact Info | Name, Email Address, Phone Number, Physical Address, Other User Contact Info | S02, N04. שם דמות מקומי, כולל שם אופציונלי מגיבוי. איש קשר של משתמש אינו שדה משחק. |
| Health & Fitness | Health, Fitness | M01, N05. אימון הוא מוצר נפרד. אין ממשק בריאות או כושר שהתגלה בעטיפה. |
| Financial Info | Payment Info, Credit Info, Other Financial Info | S01, N04. מטבעות מקומיים במשחק. לא נמצא מסלול סליקה. |
| Location | Precise Location, Coarse Location | M01, N01–N05. אין אתר מיקום שזוהה. לאמת אם קיים יעד מרוחק. |
| Sensitive Info | Sensitive Info | S02–S04. גיל והעדפות נבחרים מקומית. אין מסלול איסוף או היסק רגיש שזוהה. |
| Contacts | Contacts | M01, N05. אין ממשק אנשי קשר שזוהה. |
| User Content | Emails or Text Messages, Photos or Videos, Audio Data, Gameplay Content, Customer Support, Other User Content | S01–S04, S12, M01–M03. תוכן משחק נשמר ומשותף לקובץ או ללוח בפעולה מקומית. תמיכה תלויה בהחלטת המפרסם. |
| Browsing History | Browsing History | N01–N05. אין ממשק גלישה שזוהה. |
| Search History | Search History | N01–N04. אין היסטוריית חיפוש שנשלחת בנתיבים שזוהו. |
| Identifiers | User ID, Device ID | S04, N04–N05. מזהה אירוע מקומי בלבד בזרימה שזוהתה, אין SDK מעקב שנמצא. |
| Purchases | Purchase History | S01, N04. אין IAP שנמצא. יש לאמת מודל הפצה ואילו נתונים זמינים למפרסם מהחנות. |
| Usage Data | Product Interaction, Advertising Data, Other Usage Data | S01, S04, S08, N02–N04. אינטראקציות ותוצאות מקומיות. |
| Diagnostics | Crash Data, Performance Data, Other Diagnostic Data | S08, S12, N03–N05. דוחות ביצועים וניטור מקומיים. לאמת גישה לדוחות מערכת וחנות. |
| Surroundings | Environment Scanning | M01, N05. לא נמצא אתר סריקה במקור. |
| Body | Hands, Head | M01, N05. דמות ומצלמת משחק וירטואליות. אין ממשק מעקב גוף שנמצא. |
| Other Data | Other Data Types | S03–S04, N05, M02. גיל והעדפות מקומיים, הקראה באמצעות קול מקומי. גיבוי תלוי בפלטפורמה. |

תווית הפרטיות ו־Privacy Manifest הם חלקים נפרדים של ההגשה. יש להתאים את התווית להתנהגות המוצר ולבחון בנפרד מניפסטים ושימושי Required Reason APIs של החבילה ושל התלויות. ראו [החלטות בעלים](OWNER-DECISIONS.md).
