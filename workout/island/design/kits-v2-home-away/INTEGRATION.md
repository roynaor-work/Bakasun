# מסירת חיבור · מדי בית וחוץ

בסיס נקודות החיבור הוא גרסת האי `island-v2-20261107-36`, בקומיט `faeba910db6b4f082c8a0673741965d43c8f1470`. הקבצים בתיקייה הם תוצרי עיצוב ובדיקה. החיבור המתואר כאן מיועד למימוש של Claude.

## דגלים וקדימות

| פרמטרים | מסלול מוצע |
| --- | --- |
| ללא דגלים או עם `?kitsV2=0` | המסלול הקיים |
| `?kitsV1Pair=4` בלבד | המסלול הקיים, לפי ההתנהגות הנוכחית שבה מספר הצמד לבדו אינו מפעיל את החבילה |
| `?kitsV1=1&kitsV1Pair=4` | הצמד הרביעי של גרסה 1. ערך חסר או מחוץ לטווח 1–8 בוחר את הצמד הראשון |
| `?kitsV2=1` | גרסה 2, לפי זהויות המארחת והאורחת |
| `?kitsV2=1&kitsV1=1&kitsV1Pair=4` | גרסה 2 מקבלת קדימות. אם הכנת המדים נכשלת או שאין מיפוי לשתי הקבוצות, עוברים לכל הזוג של גרסה 1 |
| כשל בגרסה 2 כשגרסה 1 כבויה | עוברים לכל הזוג במסלול הבסיס |

ההכרעה מיושמת פעם אחת בתחילת המשחק ולפני טעינת חומרי הקבוצות. פרמטר `kitsV1Pair` נשאר בורר צמד של גרסה 1. מזהי הקבוצות מבוססים על חוזה המשחק ואינם נגזרים ממספר הצמד. העבירו את בחירת המסלול גם לטעינת הדמות. כאשר גרסה 2 פעילה, מטעני הכדורגל והכדורסל משתמשים בדגם הרגיל עם מיפוי האזורים הקיים. הם טוענים את גוף האטלס של גרסה 1 רק במסלול גרסה 1. [מטען כדורגל](https://github.com/roynaor-work/Bakasun/blob/faeba910db6b4f082c8a0673741965d43c8f1470/workout/island/minigames/soccer-design-character.mjs#L709-L721) · [מטען כדורסל](https://github.com/roynaor-work/Bakasun/blob/faeba910db6b4f082c8a0673741965d43c8f1470/workout/island/minigames/hoops-athlete.mjs#L100-L109) · [התנהגות גרסה 1 בבסיס](https://github.com/roynaor-work/Bakasun/blob/faeba910db6b4f082c8a0673741965d43c8f1470/workout/island/minigames/kits-v1.mjs#L37-L54)

## חוזה הנתונים

```js
import { resolveKits } from './kits-v2/resolve-kits.mjs';

const kits = resolveKits('saffron', 'lagoon', 'soccer');
const { home, away, awayChoice, keepers } = kits;
```

- כדורגל משתמש ב־`soccer`. בכדורסל מעבירים `basketball`, וממפים אליו את המזהה הקיים `hoops` במתאם בלבד.
- קבוצות מתקבלות כמזהים או כרשומות עם `id` מהקטלוג. הפלט לכל תלבושת כולל `shirt`, `trim`, `shorts`, `socks`, `light`, `dark`, `tone`, `numberColor`, `number` ו־`teamId`. בכדורסל `socks` ו־`keepers` הם `null`. בכדורגל `keepers.home` ו־`keepers.away` הם שתי תלבושות מלאות.
- מעבירים `shirt` ו־`trim` רק למשטחים המיועדים לבד, את `shorts` למכנסיים ואת `socks` לגרבי הכדורגל. `light` ו־`dark` הם גוני הזהות של הסט. צבע הספרה מגיע מ־`numberColor`. שומרים את מספר התצוגה בנפרד ממספרי השחקנים או הכרטיסים שמשמשים את חוקי המשחק ואת מראה הדמות.
- שומרים בתחילת הסשן מיפוי מפורש ממזהי הליגה או היריבה למזהי הקטלוג. המקום במערך הוא אינדקס לתצוגה ולסימולציה. סדר הבית והחוץ נקבע לפי נתוני המשחק, וממפים את הפלט חזרה לאינדקסים המקוריים. במשחק שאין בו לוח בית וחוץ, אפשר להשתמש בהקצאת המארחת שכבר נותן מצב המשחק.

## כדורגל

1. ב־`startSoccer` מחברים את המיפוי אחרי הרכבת `viewConfig` דרך `soccerViewConfig` ו־`withSoccerV7Kits`. במשחק האי בבסיס, `viewConfig.team` הוא צד השחקן ו־`viewConfig.opponent` היריבה לפי השלב. העדיפו מזהה יריבה יציב. אם הוא חסר, השתמשו במיפוי מפורש של מצב המשחק ומיקום היריבה במערך. העבירו את ההכרעה בנפרד ל־`createSoccerView`, ושמרו את אובייקט הקבוצה המקורי שהסשן מעביר לסימולציה. [סשן](https://github.com/roynaor-work/Bakasun/blob/faeba910db6b4f082c8a0673741965d43c8f1470/workout/island/minigames/soccer-session.mjs#L80-L88) · [בחירת היריבה](https://github.com/roynaor-work/Bakasun/blob/faeba910db6b4f082c8a0673741965d43c8f1470/workout/island/activity/soccer-team.mjs#L14-L28)
2. ב־`createSoccerView` השתמשו באותה הכרעה לצבע חולצה שמשמש גם לסמני קבוצה, ונטרלו עבורה את בחירת גרסה 1 ואת הסט הקוסמטי שיכול להחליף צבעים. התאימו את מיפוי הבד גם למסלולי `setupAthletes` והגיבוי. אם מסלול גיבוי אינו יכול להחיל את כל המדים, הפעילו את מסלול הגיבוי לזוג כולו. [תצוגת כדורגל](https://github.com/roynaor-work/Bakasun/blob/faeba910db6b4f082c8a0673741965d43c8f1470/workout/island/minigames/soccer-view.mjs#L55-L68)
3. ב־`loadDesignCharacters`, בחרו ב־`keepers` עבור `slot.role === 'keeper'` ובמדי השדה ביתר המקרים. צרו את החומרים דרך אזורי הבד הקיימים ב־`athleteKitFor` ובבניית המופע. אם המספר נכתב מחדש בכל פריים, העבירו גם לעדכון את מספר התצוגה הקבוע. השאירו את כפפות השוער, השיער, העור והנעליים בערוצי החומר הקיימים. [נקודת הלבשת הדמות](https://github.com/roynaor-work/Bakasun/blob/faeba910db6b4f082c8a0673741965d43c8f1470/workout/island/minigames/soccer-design-character.mjs#L783-L823)

## כדורסל

1. ב־`startHoops` קחו את `setup.game?.home` ואת `setup.game?.away` אם יש משחק ליגה. `setup.teams[0]` הוא הצד שבשליטת המשתמש גם במשחק חוץ. מפו את המדים בחזרה לפי `team.id`, והעבירו לתצוגה בלבד. [הכנת הסשן](https://github.com/roynaor-work/Bakasun/blob/faeba910db6b4f082c8a0673741965d43c8f1470/workout/island/minigames/hoops-session.mjs#L46-L54) · [סדר הקבוצות](https://github.com/roynaor-work/Bakasun/blob/faeba910db6b4f082c8a0673741965d43c8f1470/workout/island/minigames/hoops-franchise.mjs#L71-L94)
2. ב־`createHoopsView` תרגמו את ההכרעה ל־`primary`, `trim`, `secondary` ו־`shortsBase` לפני בניית `looks` ולפני שמירת `cards`. כך שחקני הספסל מקבלים את אותם מדים. הגנו גם על נתיב `setKit` מפני החלפת צבע חלקית באמצע המשחק. [הקמת שחקנים](https://github.com/roynaor-work/Bakasun/blob/faeba910db6b4f082c8a0673741965d43c8f1470/workout/island/minigames/hoops-view.mjs#L128-L142)
3. ב־`bodyFactory` שב־`hoops-athlete.mjs` השתמשו בגוני הבד ובמספר התצוגה הקבוע גם בבנייה וגם בצביעה מחדש. העבירו מספר תצוגה גם ל־`hoopsNumbersTexture` ב־`createHoopsView`, באמצעות כרטיס תצוגה נפרד. התאימו את מיפוי הבד לגרסאות הגיבוי שבשימוש. אחרי מיפוי החומר, בדקו שתיקוני תאורה וצביעה מאוחרים שומרים על הניגודיות ברינדור. [חומרי הדמות](https://github.com/roynaor-work/Bakasun/blob/faeba910db6b4f082c8a0673741965d43c8f1470/workout/island/minigames/hoops-athlete.mjs#L164-L187)

## אימות בעת החיבור

- טענו את המודולים מעותק זמן־ריצה מקומי. כללו אותם בחבילת האופליין בעת השילוב ונהלו את משאבי החומרים במחזור החיים הקיים. אין צורך במפענח WASM, בחיבור לרשת או בשירות חיצוני בשביל המדים.
- הפעילו את הדגלים לפי הטבלה, כולל כשל טעינה מדומה. השוו צלליות ותנועה, חומרים של שחקני ספסל, שוערים ושידורים חוזרים. בצעו בדיקה בציוד היעד ובמצבי האיכות של המשחק. במהלך המשחק התוספת הגלויה היא צבעי המדים וספרת הגופייה.
