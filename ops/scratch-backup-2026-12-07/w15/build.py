import html
B='faeba910db6b4f082c8a0673741965d43c8f1470'
n='quality-benchmark-v1'
task=f"""repo roynaor-work/Bakasun, ענף חדש codex/{n} מ-main (קומיט {B}, גרסה island-v2-20261107-36). רמת חשיבה: extra high.
אילוצים: קבצים חדשים בלבד תחת workout/island/design/{n}/, אסור לערוך או למחוק קבצים קיימים, בלי WASM, CDN ורשת בתוך האפליקציה. נכסים מקוריים או CC0 מתועד. בלי ערבית ובלי סימני קריאה בטקסטים העבריים. אפליקציית ילדים בני 7 עד 12. קרא קודם CLAUDE.md בשורש הריפו.
רקע: רועי בדק בטלפון את כדורסל וכדורגל ב-v25.12 ואמר: "עדיין רמת המשחק ואיכות המשחק היא מאוד נמוכה". יעד שנבחר: "3D איכותי כמו כותרים מסחריים". לפי הלקח הראשון בפרויקט: קודם רפרנס מדוד, אחר כך קוד. המשימה היא מחקר ופער, לא בנייה.
מטרה: לברר מה בדיוק גורם למשחקי כדורגל וכדורסל מסחריים בנייד להיראות איכותיים, ומה הפער המדיד מול הקוד שלנו, וממה להתחיל.
שלב 1, בחירת רפרנסים: 6 כותרים ציבוריים בנייד ובדפדפן, מהם 3 כדורגל ו-3 כדורסל, בטווח עלות: משחק קל (למשל Score Hero, Basketball Stars, Mini Football), בינוני (Dream League Soccer, NBA 2K Mobile, Real Basketball) ואחד בדפדפן ללא התקנה (למשל Basketball Stars ב-CrazyGames או Poki). סרוק דפי חנות, קטעי וידאו ציבוריים ותיאורי מפתחים (Exa או fetch). לא להוריד נכסים ולא להעתיק קוד או גרפיקה. הוסף קישור לכל מקור.
שלב 2, פירוק איכות לממדים מדידים ולכל כותר דרג בטבלה (1 עד 5) ותאר במשפט: מצלמה (זווית, מעקב, הקשר), דמויות (פרופורציה, חומרים, הצללה, קווי מתאר), אנימציה (קצב ריצה, מעברים, תגובה לכדור), תאורה וצל, מגרש ואצטדיון (טקסטורות, קהל, שלטים), אפקטים (שובל, חלקיקים, רשת, שפריץ), ממשק (HUD, טיפוגרפיה, חגיגות), צליל. ציין מה אנחנו עושים בכל ממד לפי הקוד (קרא את workout/island/minigames/hoops-view.mjs ו-soccer-view.mjs וקבצי design/ הקיימים: render-quality, kits-v1, sports-arena-art-v1, sports-audio-v1, character-readability-v1, camera-framing-tune-v1, locomotion-gait-v1 אם כבר קיים).
שלב 3, טבלת פער: ממד, רמה בכותר הטוב ביותר, רמה אצלנו (מבחן ויזואלי: צלם 6 צילומי מסך מהמשחק שלנו ב-844x390 כבסיס), מה חסר, עלות ביצועים משוערת (milliseconds פריים בטלפון בינוני לפי ספרות ציבורית), סיכון.
שלב 4, תוכנית בשלבים: 5 עד 8 שדרוגים לפי יחס תועלת לעלות, כל אחד מאחורי דגל URL כבוי וחוזר לקודם, עם קריטריון הצלחה שאפשר למדוד (למשל ניגודיות, זמן פריים, זמן טעינה, גודל נכסים), וסדר ביצוע. התחשב בכך ש-low-end-device-v1 הראה שב-SwiftShader כל המשחקים מתחת ל-30 FPS, ושהמוצר הסופי לחנות: ללא WASM, ללא CDN, פרטיות ילדים.
שלב 5, אב-טיפוס של פער אחד בלבד שנראה הכי כדאי: מימוש קטן ומבודד (קובץ HTML או מודול בתוך התיקייה, לא מחובר), לפני ואחרי בצילומי מסך, עם זמן ציור.
INTEGRATION.md: נקודות חיבור לאב-הטיפוס ודגל מוצע. אל תכתוב שנראה טוב בלי הרצה שראית, וסמן מה נמדד ומה הערכה.
תוצר: design/{n}/ עם README, REPORT.md (על איזה קומיט נבנה, טבלת ממדים, טבלת פער, תוכנית, מה לא נבדק), INTEGRATION.md, tools/, verification/. תקרה: 60 קבצים, 15MB. push מיד אחרי יצירת הקבצים הראשונים, ואז בדיקות ותיקונים בקומיט נוסף. לא לחבר לקוד: Claude מחבר מאחורי דגל."""
page=f"""<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>גל 15: רפרנס ופער איכות</title>
<style>body{{direction:rtl;text-align:right;unicode-bidi:embed;font-family:system-ui,Arial,sans-serif;max-width:820px;margin:0 auto;padding:16px;background:#fafafa;color:#222}}
h1{{font-size:22px}}pre{{white-space:pre-wrap;background:#fff;border:1px solid #ddd;border-radius:10px;padding:12px;font:inherit;line-height:1.6}}
button{{font:inherit;padding:12px 20px;border:0;border-radius:10px;background:#1a56db;color:#fff;cursor:pointer;min-height:48px}}.ok{{background:#0a7d32}}</style></head><body>
<h1>גל 15: רפרנס ופער איכות</h1>
<p>שיחה חדשה בפרויקט "ריכוז עבודה אפליקציית E", רמת חשיבה extra high. הדבק את הטקסט כמו שהוא.</p>
<p><button id="b" onclick="navigator.clipboard.writeText(document.getElementById('t').innerText).then(()=>{{b.textContent='הועתק';b.className='ok'}})">העתק</button></p>
<pre id="t">{html.escape(task)}</pre></body></html>"""
open("index.html","w").write(page)
