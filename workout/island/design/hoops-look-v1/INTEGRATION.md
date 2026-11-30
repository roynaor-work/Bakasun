# חיבור למיישם

המשחק הקיים אינו טוען את החבילה. כל ההצעות להלן הן שינויים עתידיים; במשימה זו נוספו קבצים רק לתיקייה זו. בסיס התכנון הוא `main` בקומיט `6806a715a5507a62b6e07193e89c91b2519187be`.

## מיפוי מרקמים לקוד

| מרקם, שתי סיומות PNG/WebP | קורא שנמסר | מקום לחיבור בעתיד ומה לשנות |
|---|---|---|
| `kit-home`, `kit-away`, `kit-referee` | `tools/appearance.mjs`: `loadLookTextures`, `applyLook` | `minigames/hoops-athlete.mjs`: בתוך `bodyFactory`, אחרי יצירת `inst` והקישוט הישן, להפעיל את המתאם על חומר פרטי לכל דמות. לקרוא `ctl.set({team})` ב־`applyKit`. |
| `numbers` | אותו מתאם: `hlNumberMask` | `hoops-athlete.mjs`: להעביר `card.number` כערך 0–99; `null` או ערך לא תקין מועברים ל־`ctl.set` ומסתירים את המספר. לכבות את מספרי `decorateAthleteV2` בחלופה החדשה, כדי למנוע שתי שכבות. המספר מופיע בחזה ובגב, ללא היפוך אופקי בגב. |
| `shoes`, `socks` | אותו מתאם, אזורים 4/5/8 | `hoops-athlete.mjs`: לבחור `shoe:0..2`. המכנסיים ממשיכים על עור הרגל ועל החלק העליון של הגרב הישנה עד Y=0.274 במרחב המנוחה; הגרב הנמוכה נפרדת מהנעל. |
| `skin-tones` | אותו מתאם, `skin:0..7` | `HOOPS_PROFILES` ו־`bodyFactory`: להעביר אינדקס ישיר. `v22SkinFor` מצמצם לשישה גוונים, לכן אין להעביר דרכו את הפלטה החדשה. המתאם דוגם את אחד משמונת תאי המרקם בעצמו. |
| `hair-detail` | אותו מתאם, `hair:0..7` | `appearance.hairStyle` ביצירת הגוף: לבחור את `HAIRSTYLES[hair]`. הגימור במרקם והצורה בכובע הקיים הם שני חלקים של אותה בחירה. החלפת גימור לבדה אינה מחליפה צורת תסרוקת. אין עצם חדשה. |
| `parquet-light`, `parquet-dark`, `court-markings` | `tools/venue.mjs`: `createCourt`, `setStyle` | `minigames/hoops-v8-venue.mjs`, ביצירת `court_surface`, או `hoops-arena.mjs` במסלול הגיבוי: להחליף רצפה וסימונים יחד לפי `createCourt`. להסיר מהתצוגה את הסימונים הישנים, ולא לצייר שתי מערכות קווים. `hoops-view.mjs` נשאר בעל המצלמה והסצנה. |
| `crowd` | `tools/venue.mjs`: `createCrowd` | `hoops-v8-venue.mjs`: `createPopulation`, או `hoops-view.mjs`: מסלול `buildCrowd`. האטלס החדש 4×4 במקום 8×4. לעדכן חילוץ tile ואת בחירת הווריאנט. במסלול `hoops-crowd3d.mjs` הנוכחי יש אנשים תלת־ממדיים; החבילה מציעה את הציורים לשכבה הרחוקה, ואין לטעון שתי אוכלוסיות באותו מושב. |
| `scoreboard` | `tools/venue.mjs`: `createScoreboard`, `createLiveScoreboard` | `hoops-arena.mjs`: `drawDisplays` או `hoops-v8-venue.mjs`: `createScoreSurfaces`. המרקם כולל דוגמה 48–36; במשחק חובה לדרוס אותה בערכי `score`, `clock`, `shotClock`, `quarter` מהסימולציה. המתאם החי מעדכן canvas רק בשינוי ערכים. |
| `net` | `tools/venue.mjs`: `createBasket` | `hoops-v8-venue.mjs`: חלקי `basket-home__net` / `basket-away__net`, או `hoops-arena.mjs`: `buildNet`. למרקם נדרש UV גלילי על רשת פתוחה למעלה ולמטה; אין להניח אותו על גאומטריית החוטים הקיימת ללא UV מתאים. להשאיר את מערך `dyn.nets` ואת צירי התנודה של `hoops-view.mjs`. |
| `fabric-normal` | אינו נטען בתצוגה | קלט אופציונלי לחומר בד עתידי עם UV מתאים ו־normalScale עד 0.12. יש לסמן `NoColorSpace`. דוגמת הבד בצבע כבר קיימת במדים; אין צורך במפת הנורמל לקריאות בטלפון. |

## מתאם לדמות קיימת

```js
import {loadLookTextures, applyLook, HAIRSTYLES} from '../design/hoops-look-v1/tools/appearance.mjs';

const looks = await loadLookTextures(THREE, {format:'webp'});
// ביצירת inst הקיים, appearance.hairStyle = HAIRSTYLES[hairIndex].
const ctl = applyLook(THREE, inst, looks, {
  team:'home', number:card.number, skin:skinIndex, hair:hairIndex, shoe:shoeIndex,
  shape:[1.045,1.035], // guard [.97,.98], wing [1.045,1.035], center [1.12,1.09]
});
ctl.set({number:23, team:'away'});
// בסגירה: ctl.dispose(), אחריו inst.dispose().
// רק אחרי שכל הדמויות נסגרו: looks.dispose().
```

המתאם מקבל את מחלקות Three דרך הפרמטר, ומשתף את המפות בין שחקנים. נדרש WebGL 2.0; אזורי החומר עוברים כערך `flat`, כדי שאינטרפולציה בין עור לגרב לא תייצר אזורי צבע אחרים באמצע משולש. הוא מחליף את חומר המראה ומחזיר את החומר הקודם ב־`dispose`. הוא אינו משרשר את shader המספרים הישן או את `applyHoopsLook` הישן. יש לבחור מסלול מראה אחד לשחקן ולהשאיר את פעולת `cullBodyGeometry` הקיימת בטעינת גוף v2. קריאה ל־`applyHoopsLook` אחרי המתאם אינה נתמכת, מפני שעוגני ה־shader שלו שייכים לחומר הישן.

על הגוף להחזיק `_region` בכל mesh, כולל כובע השיער. נשמרים ערכי אזור v22/v2: עור 0, גופייה 1, מכנסיים 2, פס 3, נעל 4, סוליה 5, עיניים 6, שיער 7, גרב 8. `shape` מנרמל את רוחב ועומק מרחב המנוחה. גוף athlete-body-v4 מחייב מדידת התחומים החדשים ומיפוי האזורים לפני חיבור; אין טענה שנבדקה התאמה אליו. קישוטי v3 הניסיוני אינם חלק מחוזה המתאם הזה.

יש להחזיק דגל בחירה בעת האינטגרציה, להשאיר את המסלול הקיים זמין אם טעינה נכשלת, ולקרוא ל־`loadLookTextures(...,{format:'png'})` אם נדרשת חלופת PNG. בחבילה אין ניסיון להוריד תמונה משירות חיצוני.

## צירים, מידות וחומרים

- מטרים, X אורך, Y מעלה, Z רוחב. פני רצפה Y=0.008; שכבת צבע Y=0.011 עם polygon offset. תמונת הפרקט אינה אריח חוזר: היא מלוא 28.65×15.24 מטר. יש לשמור UV של מגרש שלם.
- המידות נקראו מ־`data/config.json`: קשת 7.24 מ׳, פינות Z=±6.71, צבע ברוחב 4.88 ובעומק 5.8, סלים X=±12.75 ו־Y=3.05. הקווים הורחבו חזותית ל־8.5 ס״מ לצורך טלפון; חוקי המשחק והגאומטריה הפיזיקלית נשארים במנוע.
- מקור פריסת האטלסים הוא הפינה העליונה השמאלית ב־PNG. `TextureLoader.flipY=true`; `hlTile` מחשב את התא לאחר היפוך. במדים: שתי עמודות 256 פיקסלים, חזה/גב בגובה 384, מכנסיים בשורה התחתונה בגובה 128. הספרות 5×2, נעליים 3×1, גרביים 2×1, עור ושיער 4×2, קהל 4×4. נשמר שול פנימי כדי לצמצם זליגת mip בין תאים.
- צבעים ב־sRGB, נורמל ב־NoColorSpace. mipmaps ו־LinearMipmapLinearFilter, anisotropy עד 4. רשת alphaTest 0.35, קהל 0.42, DoubleSide ו־depthWrite; אין צורך במיזוג שקיפויות לקהל ולרשת.
- לבחור פורמט אחד לכל מפה בזמן ריצה. הסכומים בדוח כוללים גם את שני הפורמטים יחד לצורך תקרת האופליין. לא להוסיף את תמונות האימות לקאש המשחק.

`tools/load-base.mjs` הוא כלי תצוגה בלבד: הוא מסיר חומרי מקור במכולת GLB בזיכרון כדי להימנע מטעינת האטלס הישן, ומגיש את גאומטריית ה־CC0 הקיימת ל־GLTFLoader ללא מפענח נוסף. אין להחליף באמצעותו את loader המשחק.
