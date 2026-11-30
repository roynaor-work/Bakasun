# העיר שלי · טיוטות להגשה בחנויות

החבילה מיועדת לבדיקת רועי לפני מילוי Google Play Console ו־App Store Connect. היא מבוססת על סקירת קוד ואינה ייעוץ משפטי. תשובות המסומנות כתלויות בבנייה או בהחלטה ממתינות לאימות מול החבילה החתומה.

| קובץ | מה לבדוק בו |
| --- | --- |
| [REPORT.md](REPORT.md) | בסיס הסקירה, נתונים שנמדדו, ממצאים, מגבלות ותוצאות בדיקה |
| [DATA-FLOWS.md](DATA-FLOWS.md) | מפת נתונים ידנית עם הפניות לקוד ומזהי ראיות לשאלונים |
| [GOOGLE-DATA-SAFETY.md](GOOGLE-DATA-SAFETY.md) | תשובות לשאלון ומיפוי סוגי הנתונים |
| [APPLE-APP-PRIVACY.md](APPLE-APP-PRIVACY.md) | תשובות לתוויות הפרטיות ומיפוי סוגי הנתונים |
| [AGE-RATINGS.md](AGE-RATINGS.md) | טיוטות IARC ו־Apple ומיפוי גיל קהל היעד |
| [CHILDREN-POLICY.md](CHILDREN-POLICY.md) | מצבי הסעיפים של Google Families ושל Apple Kids |
| [PRIVACY.he.md](PRIVACY.he.md) ו־[PRIVACY.en.md](PRIVACY.en.md) | טיוטות מקבילות למדיניות פרטיות |
| [OWNER-DECISIONS.md](OWNER-DECISIONS.md) | החלטות והשלמות של רועי לפני ההגשה |
| [LICENSES.md](LICENSES.md) | מקור ורישוי הקבצים החדשים |
| [tools/scan.py](tools/scan.py) ו־[תוצאות הבדיקה](verification/RESULTS.md) | שחזור מקומי ואינדקס ראיות |

מתחילים בהחלטות ובחסמי ההגשה שבדוח. אחר כך משווים את טיוטות השאלונים לבנייה החתומה, בודקים את המדיניות בשתי השפות ומעדכנים את כל התשובות המותנות לפני ההגשה.

## מסמכי החנויות לבדיקת השדות בזמן ההגשה

הקישורים הם חומר לעיון בזמן ההגשה. העבודה על הטיוטות נעשתה ללא פתיחת דפי המדיניות או מסכי המסופים.

- Google Play [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469), [Target audience and content](https://support.google.com/googleplay/android-developer/answer/9285070), [Families Policy Requirements](https://support.google.com/googleplay/android-developer/answer/9893335), [Content ratings](https://support.google.com/googleplay/android-developer/answer/9859655), [Account deletion](https://support.google.com/googleplay/android-developer/answer/13327111).
- Apple [App privacy details](https://developer.apple.com/app-store/app-privacy-details/), [Manage app privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/), [Age rating values and definitions](https://developer.apple.com/help/app-store-connect/reference/age-ratings-values-and-definitions/), [Set an app age rating](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/), [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Kids category](https://developer.apple.com/app-store/kids-apps/).
