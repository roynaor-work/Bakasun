# ביקורת פתיחה ראשונה לגילי 6–8

בגרסה 41 נדרשו **6 הקשות** עד כדורגל, כדורסל וטניס ו־**7 הקשות** עד סנובורד. לרוחב נוספו עד שלוש גלילות. בטניס, ילד שמתחיל לאורך צריך גם לסובב את המכשיר. החסם העיקרי הוא זיהוי הפעולה הנכונה בכרטיס הדמות, במפת המשחקים ובכניסה לסנובורד. בסנובורד נמדדו גם ארבעה כפתורי משחק בגודל **44×44**.

## מסלול עד משחק פעיל

[נמדד] בסיס `cb683eec6`, גרסה 41, Chromium עם SwiftShader ו־DPR 1, ב־844×390 וב־390×844 פיקסלי CSS. בכל מסלול נפתחה סביבת גלישה נקייה בכתובת הרגילה. הספרייה הציגה עשרה משחקים פעילים. ארבעת המסלולים שנבחרו לביקורת הם כדורגל, כדורסל, טניס וסנובורד.

| משחק | לרוחב | לאורך | צילום המשחק הראשון |
|---|---|---|---|
| כדורגל | 6 הקשות ו־2 גלילות | 6 הקשות | [רוחב](verification/landscape-soccer-first-play_before.png) · [אורך](verification/portrait-soccer-first-play_before.png) |
| כדורסל | 6 הקשות וגלילה | 6 הקשות וגלילה | [רוחב](verification/landscape-streetSlam-first-play_before.png) · [אורך](verification/portrait-streetSlam-first-play_before.png) |
| טניס | 6 הקשות ו־2 גלילות | 6 הקשות וסיבוב לרוחב | [רוחב](verification/landscape-tennis-first-play_before.png) · [אחרי סיבוב](verification/portrait-tennis-first-play_before.png) |
| סנובורד | 7 הקשות ו־3 גלילות | 7 הקשות וגלילה | [רוחב](verification/landscape-alpineRush-first-play_before.png) · [אורך](verification/portrait-alpineRush-first-play_before.png) |

ההקשות כוללות יציאה מהדמות, פתיחת ספרייה, כניסה למשחק, בחירת משחק ראשון והתחלה. בסנובורד מתווספת הקשה על „גלישה”. ההדגמות המונפשות מתקדמות מעצמן. לחיצה על דילוג הייתה מוסיפה הקשה. גלילות ונגיעת אבחון השמע נספרו בנפרד.

## ממצאים ותיקונים מוצעים

[בריף] ספים של 16 פיקסלים לגופן ו־48×48 ליעד מגע. הגדלים והספירות בטבלה נמדדו. „סיכון לקריאה” הוא הערכה של היכולת לבחור את הפעולה בלי לפענח מילים. במסלולים שנבדקו אפשר להתקדם ללא הזנת טקסט. [הוערך] גודל התיקונים בימי עבודה.

| עדיפות ומסך | ממצא | תיקון מוצע וגודל | צילומים |
|---|---|---|---|
| P1 · יצירת דמות | 29 מילים לרוחב ו־35 לאורך, בגופן 14–23. האיור מציג את הדמות. כפתור המעבר, בגובה 48, מסומן בטקסט בלבד ויש סיכון לקריאה. חלק מיעדי הצבע נחתכים לגובה 40.6 לרוחב ו־47.6 לאורך, מתוך 56. | להציג פעולה אחת עם חץ וסמל עיר. להשאיר התאמת דמות כפעולה נפרדת. **1–2 ימים**. | [רוחב](verification/landscape-common-avatar_before.png) · [אורך](verification/portrait-common-avatar_before.png) |
| P2 · העיר | 17 מילים בשני הכיוונים, בגופן 12–14. סמל השלט מכוון למשחקים והיעד עצמו בגובה 53–57. תשעה יעדי משנה קטנים מהסף, בהם בית ועוד 44×44 וזום באורך כ־43×44. | להגדיל את היעדים הקטנים ואת הכיתוב הנדרש לפעולה. **חצי יום עד יום**. | [רוחב](verification/landscape-common-city_before.png) · [אורך](verification/portrait-common-city_before.png) |
| P1 · ספרייה ובית המשחק | בספרייה 32 מילים לרוחב ו־29 לאורך, בגופן 14–20. המשחקים מזוהים בתמונות ובסמלים, ויעדי הכניסה שנחשפו במלואם בגובה 48. לרוחב נדרשת גלילה לכל ארבעת המשחקים. בבתי המשחק הופיעו 15–21 מילים, תוויות מגודל 9–10 ויעד חזרה בגובה 44. | להפוך את הכרטיס המאויר ליעד מגע אחד, להציג את המועדפים הראשונים במלואם ולאחד את פעולת הכניסה וההתחלה. **1–2 ימים**. | [ספרייה לרוחב](verification/landscape-common-library_before.png) · [לאורך](verification/portrait-common-library_before.png) · [אחרי גלילה](verification/landscape-soccer-library-1_before.png) · בתי [כדורגל](verification/landscape-soccer-home_before.png), [כדורסל](verification/landscape-streetSlam-home_before.png), [טניס](verification/landscape-tennis-home_before.png), [סנובורד](verification/landscape-alpineRush-home_before.png) |
| P1 · משחק ראשון | בכדורגל לרוחב, „משחק 1” מתחיל מתחת לקפל, אחרי כרטיס שחקן. בטניס לרוחב חלק מכפתורי השלבים חשופים רק בגובה 36.9 לפני גלילה, ובאורך נספרו 113 מילים במסך השלבים. בסנובורד מופיעים גם ליגה וגם שלבי גלישה. מספרים וכוכבים עוזרים בזיהוי, והבחירה במסלול הראשון עדיין נשענת על תוויות. בכדורסל כפתור המשחק הבא בגובה 48 ונגיש מיד, לצד ניהול הקבוצה. | להציג כפתור התחלה עם סמל הפעלה שמתחיל משחק ראשון ישירות. להשאיר בחירת שלבים וניהול בפתיחה נפרדת. **2–3 ימים**. | [כדורגל לפני גלילה](verification/landscape-soccer-stages_before.png) · [אחריה](verification/landscape-soccer-stages-scroll-1_before.png) · [טניס רוחב](verification/landscape-tennis-stages_before.png) · [אורך](verification/portrait-tennis-stages_before.png) · [סנובורד](verification/landscape-alpineRush-stages_before.png) · [כדורסל](verification/landscape-streetSlam-stages_before.png) |
| P1 · הוראות והדגמות | בכדורגל, כדורסל וטניס 14 מילים בכרטיס הסגור, בגופן 11–20. איור מונפש מדגים פעולה. „לשחק”, „לשמוע הוראות” וחץ ההתקדמות בגובה 44. בדיקת השמע בכדורגל הציגה שאין קול עברי זמין. בסנובורד 64/77 מילים ברוחב/אורך בפתיחת ההסבר, עם איור סטטי. הוראות המחווה בו תלויות בקריאה או בקול זמין עד להדגמה המונפשת. בשלב הבא יש הדגמה ללא מילים בכל ארבעת המשחקים. | להקדים את ההדגמה ולהציג סמל התחלה לצד יעד של לפחות 48. לצרף המחשה לכל מחווה ולהציע הקראה זמינה או מעבר מיידי להמחשה. **2–3 ימים**. | כרטיסי [כדורגל](verification/landscape-soccer-help_before.png), [כדורסל](verification/landscape-streetSlam-help_before.png), [טניס](verification/landscape-tennis-help_before.png), [סנובורד](verification/portrait-alpineRush-help_before.png) · [חיווי שמע](verification/landscape-soccer-help-audio_before.png) · [הדגמה](verification/landscape-alpineRush-demo_before.png) |
| P2 · טעינה וכניסה לטניס | הפתיחה מציגה 2 מילים בזמן הצילום וההתקדמות אוטומטית. לכדורסל יש מסך טעינת אולם עם 17 מילים בגופן 14 ואיור של סל. בטניס, מסך הסיבוב כולל איור מונפש, 5 מילים בגופן 17 וכפתור השהיה 58×58. במשחק הטניס עצמו שתי תוויות לוח ב־11 פיקסלים. | להציג בזמן הטעינה רמז חזותי קצר. להגדיל את הכיתוב שנשאר בלוח הטניס. **חצי יום עד יום**. | [פתיחה לרוחב](verification/landscape-common-boot_before.png) · [לאורך](verification/portrait-common-boot_before.png) · [טעינת כדורסל](verification/landscape-streetSlam-loading_before.png) · [סיבוב בטניס](verification/portrait-tennis-rotate_before.png) · [לוח הטניס](verification/landscape-tennis-first-play_before.png) |
| P1 · זינוק ושליטה בסנובורד | אחרי ההדגמות מופיע עוד מסך ובו 37 מילים בגופן 12.48–26.4, שש אפשרויות סביבה וטקסט „גלישה”. יעד הזינוק בגובה 44 והסביבות בגובה 31 לרוחב ו־38 לאורך. במהלך המשחק ארבעת החצים הם 44×44 בשני הכיוונים. | להתחיל עם סביבה מוכנה, להציג סמל זינוק ולהגדיל את ארבעת החצים. **1–2 ימים**. | זינוק [לרוחב](verification/landscape-alpineRush-theme_before.png) · [לאורך](verification/portrait-alpineRush-theme_before.png) · משחק [לרוחב](verification/landscape-alpineRush-first-play_before.png) · [לאורך](verification/portrait-alpineRush-first-play_before.png) |

[סיכום לכל מסך](verification/screens.csv) · [כל הטקסטים שנדגמו](verification/text.csv) · [יעדי מגע ומלבנים חשופים](verification/targets.csv) · [נקודות בקוד](INTEGRATION.md). ספירת המילים כוללת עברית גלויה בתצוגה המצולמת, לרבות מילים שהופיעו בחלקן. ספרות וסמלים אינם מילים. מידת היעד החשוף נמדדה בחלון ובמכלי גלילה. קטעי טעינה עשויים להשתנות בזמן. המספרים הם מדידות בסיס לתיקונים שטרם יושמו. הצילומים נשמרו ברזולוציית הבדיקה כדי לאפשר בדיקה חוזרת של חיתוכים וגדלים.

## מה לא נבדק

- ששת המשחקים הנוספים, ניצחון וסיום משחק, תפריטים אופציונליים, שלבים מתקדמים ופתיחה חוזרת.
- ילדים בפועל, טלפון אמיתי, VoiceOver, TalkBack והקראה במכשיר עם קול עברי מותקן.
- קצב פריימים, זמני טעינה מייצגים, קריאות בתוך טקסטורות וניגודיות.
