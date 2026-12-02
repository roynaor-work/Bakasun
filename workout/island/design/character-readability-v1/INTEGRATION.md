# חיבור עתידי לקריאות דמויות

Claude מחבר את המתאם בשלב נפרד. `readabilityEnabled(location.search)` מחזירה אמת רק ב־`?readable=1`. הסרת הפרמטר או `?readable=0` מחזירות מייד את מסלול הציור הקיים בטעינה הבאה. דגל `readablePlayers` הקיים שומר על משמעותו.

## חוזה הציור

1. ליצור מופע יחיד של `createCharacterReadability({three, renderer, lightOutside})` לכל תצוגה כאשר הדגל פעיל. הערך `lightOutside` נקבע בטבלה. להשתמש באותו עותק Three שה־renderer משתמש בו.
2. להחליף את קריאת הציור הראשית בנקודות המפורטות ב־`adapter.render(scene, camera, focus)`. אתחול, בחירה ויציאה נשארים בידי המשחק. מתקבל גם `focus=null`, למשל בזמן הילוך חוזר, ובמקרה הזה המתאם מצייר את הסצנה המקורית.
3. לקרוא ל־`adapter.dispose()` לפני שחרור ה־renderer, החלפת משחק או אובדן ההקשר. בטעינה בלי הדגל יש להשאיר את קריאת הציור המקורית באותו מקום.

```js
const adapter = readabilityEnabled()
  ? createCharacterReadability({three: T, renderer, lightOutside: false})
  : null

// The scene, camera and focus have already been updated for this frame.
if (adapter) adapter.render(scene, camera, focus)
else renderer.render(scene, camera)

// Inside the view's existing teardown.
adapter?.dispose()
```

המתאם מצייר מסכת עומק של הגוף בתיבה תחומה ומרכיב פס פנימי וחיצוני בשני גוונים. עובי הקו מחושב מגובה הגוף המוקרן ומוגבל בפיקסלי CSS. השוואת העומק מאפשרת לגוף אטום קרוב להסתיר את הקו. המסכה שואלת גאומטריה, שלד ומורפים מהמקור. היא משחררת רק משאבים שהיא יצרה. מסלול הייצור משתמש ב־WebGL 2, ב־framebuffer הראשי וב־viewport מלא. מחוץ לתנאים האלה מתקבל הציור הקיים.

## נקודות חיבור בגרסת הבסיס

כל הקבצים בטבלה תחת `workout/island/minigames/`. מספרי השורות מתייחסים לבסיס המצוין בדוח.

| משחק | מיקום הציור | דמות מוקד | פס חיצוני |
|---|---|---|---|
| כדורגל | `soccer-view.mjs:576`, הענף הרגיל של `render`, וכן ציור חוזר אחרי `lowerQuality` בשורה 579 | `characters[s.controlled]?.pivot`. להשתמש בשומרי replay של `outlinePlan` הקיים | כהה |
| כדורסל | `hoops-view.mjs:374`, אחרי `reflection.update` | `avatars.get(me?.id)?.root` כאשר אין `state.replay`. לשמור את פס נושא הכדור הקיים | כהה |
| טניס | `tennis-view.mjs:278`, אחרי עדכון פוזות | `holders[0]` | כהה |
| סקי | `alpine-runner-view.mjs:550`, אחרי עדכון הדמות והצל | `player` | כהה |
| מירוצים | `racing-view.mjs:300`, אחרי עדכון הקבוצה ותאי השירות | `cars[0].root` | בהיר |
| ספינות | `naval-view.mjs:260`, אחרי מעברי המים ולפני `p.drawImage` | `player.root` | כהה |
| כיבוי אש | `fire-view.mjs:304`, לפני `p.drawImage` | `world.truckRoot()` | בהיר |
| הגנת חייזרים | `alien-view.mjs:124`, לפני הרכבת שכבת WebGL על הקנבס | `player` | בהיר |
| אי החזירים | `boar-island/game.js:1136` עם Three המקומי למשחק | ה־`root` הראשון מתוך `enemies` שעוד פעיל ונראה. בהיעדרו `gunRig` | בהיר |
| תפוס את הפושע | `catch-view6.mjs:392`, כאשר `snap.noRender` כבוי | במצב `chase` משתמשים ב־`playerCar`. במצב אחר `thieves[0]?.actor?.root` ואז `officer?.root` כגיבוי | בהיר |

להחיל את הדגל על הציור הראשי בלבד. מעברי מראה, מים, צל, תצוגות מקדימות, תצוגה מפוצלת ו־2D נשארים במסלולים הקיימים. במעטפת האי `?readable=1` חל על אותו מסמך. אם נדרש דגל דרך iframe באי החזירים, להעביר רק את הערך `1` לכתובת המקומית שלו. בהחלפת השחקן הנשלט מוסרים את ה־root הנוכחי בכל ציור. בסקי קלאסי אפשר לחבר בנפרד ב־`alpine-view.mjs:654` אל `riders.get('player')?.root`, אחרי מדידת המסלול הזה.

חיבור עתידי צריך לאמת את זירות המשחק המלאות, את השימוש של בקרי איכות ב־`renderer.info.render` שכולל עכשיו את שני המעברים, והסתרה תחת גאומטריה שקופה. יש למדוד זמן פריים במכשירי היעד תחת תנועה לפני הפעלה כללית. פרטי החריגים בצילומים ובמדידות הקפואות מופיעים בדוח.

## צבעי מדים

הבדיקה משתמשת בצבעים מצמד 01 של kits-v1 על ערוצי החולצה והמכנסיים הקיימים. אם בוחרים לשלב מדים, יש להחיל את הצמד דרך הגדרות הקבוצות וממשק `setKit` של כדורסל, ואת נתוני `team` / `opponent` של כדורגל, לפני יצירת הדמויות. יש לשמור צבעי עור, מספרים וקבוצת יריב ולהשוות בשני קצות המגרש ובכל רמות ה־LOD. אין דרישה להחליף מודל או UV לצורך קו המתאר.
