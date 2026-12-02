# נוסחי חנות · העיר שלי

> טיוטת מטא־דאטה. אפשר להעתיק כל שדה בנפרד. מסמך זה אינו ייעוץ משפטי.

שם מוצע באנגלית My City. השם בעברית נמצא במניפסט ובעוטף. זמינות השם באנגלית ובחירת השם בחשבונות החנות — **לא אומת**. אנגלית היא שפת הרישום המוצעת. ממשק המוצר בבסיס הנבדק הוא בעברית.

## עברית

### Google Play · תיאור קצר

```text
בונים עיר על אי ומשחקים בכדורגל, כדורסל, טניס ומרוצים.
```

### Apple · כותרת משנה

```text
בונים עיר ומשחקים בספורט
```

### תיאור ארוך · שתי החנויות

```text
בעיר שלי מתחילים על אי קטן ובונים עיר משלכם. בוחרים דמות, סוללים דרכים ומקימים בתים, פארקים ומבני ספורט. עם ההתקדמות אפשר לשדרג מבנים ולפתוח אפשרויות נוספות בעיר.

בספריית משחקי העיר מחכים כדורגל, כדורסל, טניס, מרוצי מכוניות וגלישה בשלג. בוחרים משחק, מתקדמים בשלבים או בליגות ומשפרים תוצאות. אפשר גם לצאת למשימות חילוץ וכיבוי.

בתחנות הלמידה בעיר אפשר לתרגל חשבון ועברית. בחירת גיל בהגדרות הלמידה עוזרת להתאים את השאלות. המשחק מיועד לילדים בני 7 עד 12 והממשק בעברית.
```

### Apple · מילות מפתח

```text
בנייה,ספורט,טניס,כדורגל,כדורסל,מרוצים,סקי,חשבון,אי
```

## English

### Google Play · Short description

```text
Build an island town and play soccer, basketball, tennis and racing games.
```

### Apple · Subtitle

```text
Build a town and play sports
```

### Long description · both stores

```text
In My City, you start on a small island and build a town of your own. Choose a character, lay roads, and add homes, parks and sports facilities. As your town grows, you can upgrade buildings and unlock more things to do.

Visit the town's game library to play soccer, basketball, tennis, car racing and snow sports. Pick a game, progress through stages or leagues, and improve your results. You can also take on firefighting and rescue missions.

Learning stations offer math and Hebrew activities. An age setting adjusts the questions. My City is designed for children ages 7 to 12. The game interface is in Hebrew.
```

### Apple · Keywords

```text
island,building,sports,soccer,basketball,tennis,racing,ski,rescue,math,hebrew,kids
```

ל־Google Play השתמשו במונחים שכבר מופיעים באופן טבעי בתיאור. יעדי העבודה הם עד 80 תווים לתיאור קצר, עד 30 לכותרת משנה, עד 4,000 לתיאור ארוך ועד 100 בתים ב־UTF-8 למילות Apple. הדרישות בחשבון ההגשה והטיפול במילות חיפוש בעברית — **לא אומת**. הספירה המקומית מופיעה ב[דוח](REPORT.md).

### בסיס לטענות בתיאור

| טענה | הוכחה בקומיט הבסיס |
|---|---|
| בחירת דמות ובנייה על אי | `workout/island/ui/interface.mjs:805–851`, `workout/island/data/config.json:2–27,164–226`, `workout/island/app.mjs:85–99` |
| דרכים, פארקים, מבני ספורט ושדרוגים | `workout/island/data/config.json` מאפייני `seedRoad`, סוגי המבנים ו־`levels`. `workout/island/ui/interface.mjs:727–743` מציג תוצאות שדרוג |
| ענפי הספורט, חילוץ ושלבים | `workout/island/data/featureFlags.json:15–27`, `workout/island/ui/activity.mjs:154–183,262–279`. מצב הריצה הקצרה בשלג שונה מליגת הסקי |
| חשבון ועברית, התאמה לפי גיל | `workout/island/assets/learning-v2/src/integration-runtime.mjs:4–18,30–67`, `workout/island/assets/learning-v2/src/integration.mjs:52–69` |
| ממשק בעברית | `workout/island/index.html:1–3`, `workout/island/app.mjs:31–43` |
| 7–12 | יעד שהתבקש לתוצר. התאמת דירוג החנות, טווח בחירת הגיל והמשחקים בפועל — **לא אומת** |

את המשפטים ״ללא פרסומות״, ״ללא רכישות בכסף אמיתי״ ו״משחקים בלי אינטרנט״ אפשר להעביר למטא־דאטה לאחר אימות החבילה והגדרות החנות. ההבטחה ״ללא מלל במהלך המשחקים״ **לא אומת**. יש מצב חזותי עם סמלים ומספרים בחלק מהממשקים, עם חריגים בתוכן ובמצבי משחק. ראו [חסמים](BLOCKERS.md).

## צילומי מסך מומלצים

| סדר | תמונה | מסך ונקודת צילום |
|---|---|---|
| 1 | העיר על האי | מבט רחב לאחר בחירת דמות, כמה דרכים ומבנים בנויים, בלי חלון קופץ |
| 2 | משחקי העיר | תפריט `[data-action=quick-games]`, עם כרטיסי ספורט גלויים |
| 3 | כדורגל | `soccer`, פריים של משחק פעיל, הכדור והשחקנים בקדמת המגרש |
| 4 | כדורסל | `streetSlam`, פריים של זריקה קרובה לסל |
| 5 | מרוץ | `islandRacing`, פריים פעיל עם המכוניות והמסלול |
| 6 | טניס או שלג | `tennis` בחבטה או `alpineRush` במסלול. לבחור לפי הנכסים שיאושרו |
| 7 | תחנת למידה | פעילות חשבון בתחנה פתוחה, בלי גיל או שם אמיתי |
| 8 | כיבוי והצלה | `fireRescue`, משימת מים או חילוץ מייצגת לאחר סקירת התאמת תוכן |

ההמלצות מתייחסות לצילומי מסך חדשים מתוך הבנייה המאושרת, לרוחב. להשתמש בשמירת דוגמה מקומית עם שמות דמיוניים, ולצלם בברירת המחדל שתוגש. אפשר להתחיל מסדר הגודל של 2556×1179 לטלפון ו־1920×1080 לטאבלט Android או 2732×2048 ל־iPad, ולבדוק את ממדי הקבלה, הגרסאות והשפות בחשבון בזמן ההגשה. קבלת הממדים וצילום גרסאות יעד — **לא אומת**. הסקריפט הקיים וצילומי הייחוס, שאישורם לפרסום **לא אומת**, מופיעים תחת `store/scripts/screenshots.mjs:15–22,45–68` ו־`store/listing/screenshots/`.
