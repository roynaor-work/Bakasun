import html
B='faeba910db6b4f082c8a0673741965d43c8f1470'
n='kits-v2-home-away'
task=f"""repo roynaor-work/Bakasun, ענף חדש codex/{n} מ-main (קומיט {B}, גרסה island-v2-20261107-36). רמת חשיבה: extra high.
אילוצים: קבצים חדשים בלבד תחת workout/island/design/{n}/, אסור לערוך או למחוק קבצים קיימים, בלי WASM, CDN ורשת. נכסים מקוריים או CC0 מתועד. בלי ערבית ובלי סימני קריאה בטקסטים העבריים. אפליקציית ילדים בני 7 עד 12, בלי מלל בתוך המשחקים, בלי פרסומות ובלי איסוף מידע. קרא קודם CLAUDE.md בשורש הריפו.
רקע: design/kits-v1 (ענף codex/kits-v1) נותן 16 צמדים עם ניגודיות 3:1, אבל רועי בדק בטלפון: בכדורגל הצמד אדום וכחול, משעמם ורגיל, ובכדורסל הקבוצות נראות דומות. בקשתו: כמו בחוקים האמיתיים, לכל קבוצה מדי בית ומדי חוץ, ובכל סט גוון בהיר וכהה, כדי שלא ייווצר כחול כהה מול שחור כהה. דוגמה: קבוצה אחת בכחול בהיר וכחול כהה, קבוצה שנייה בשחור ולבן. מחקר רקע: IFAB חוק 4 (הקבוצות נבדלות זו מזו ומהשופטים, ושוער נבדל מכולם; אין הגדרה מספרית, בדרך כלל קבוצת החוץ מחליפה). בליגת ה-NBA מאז 2017 אין כלל בית בהיר וחוץ כהה: המארחת בוחרת, והאורחת לובשת מדים בניגוד.
תוצר:
1. טבלת 16 קבוצות מקוריות (בלי סמלי מועדונים אמיתיים), כל אחת עם מדי בית ומדי חוץ (חולצה, פס או צווארון, מכנסיים, גרביים בכדורגל), גוון בהיר וכהה בכל סט. מגוון רחב: לא רק אדום וכחול (צהוב וירוק, כתום, סגול, טורקיז, בורדו, שחור ולבן, תכלת וכחול כהה, ירוק בקבוקים ועוד).
2. פונקציה טהורה resolveKits(homeTeam, awayTeam, sport): המארחת לובשת מדי בית; האורחת לובשת את הסט הראשון (בית, חוץ) שעובר ניגודיות לפחות 3:1 מול החולצה והמכנסיים של המארחת וגם מרחק גוון, ואם אין, סט שלישי חיוור או כהה. בכדורגל גם שוער בצבע נפרד לכל קבוצה ומכל השחקנים. בכדורסל: מארחת בהיר ואורחת כהה כברירת מחדל, בלי לאכוף.
3. בדיקת עיוורון צבעים (דאוטרנופיה ופרוטנופיה, סימולציה) לכל צמד אפשרי, 16 על 16, ורשימה של מה נכשל ומה הפתרון.
4. תצוגה של לפחות 12 צמדים בכל משחק (כדורסל וכדורגל), צילומי מסך 844x390 לפני ואחרי, ושיטת מדידה כמו ב-kits-v1.
אל תשנה מבנה דמות ומשקולות. מספר הגופיה אחד לכל קבוצה כמו ב-v1. INTEGRATION.md: דגל ?kitsV2=1, נקודות חיבור, ואיך זה מתחבר ל-?kitsV1Pair.
תוצר: design/{n}/ עם README, REPORT.md (על איזה קומיט נבנה, טבלאות מדידה לפני ואחרי, מה לא נבדק), INTEGRATION.md, tools/, verification/. תקרה: 60 קבצים, 10MB. push מיד אחרי יצירת הקבצים הראשונים, ואז בדיקות ותיקונים בקומיט נוסף. אל תכתוב שנראה טוב או שעובד בלי הרצה שראית. סמן בנפרד מה נמדד ומה הערכה. לא לחבר לקוד: Claude מחבר מאחורי דגל."""
page=f"""<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>גל 13: מדי בית וחוץ</title>
<style>body{{direction:rtl;text-align:right;unicode-bidi:embed;font-family:system-ui,Arial,sans-serif;max-width:820px;margin:0 auto;padding:16px;background:#fafafa;color:#222}}
h1{{font-size:22px}}pre{{white-space:pre-wrap;background:#fff;border:1px solid #ddd;border-radius:10px;padding:12px;font:inherit;line-height:1.6}}
button{{font:inherit;padding:12px 20px;border:0;border-radius:10px;background:#1a56db;color:#fff;cursor:pointer;min-height:48px}}.ok{{background:#0a7d32}}</style></head><body>
<h1>גל 13: מדי בית וחוץ</h1>
<p>שיחה חדשה בפרויקט "ריכוז עבודה אפליקציית E", רמת חשיבה extra high. הדבק את הטקסט כמו שהוא.</p>
<p><button id="b" onclick="navigator.clipboard.writeText(document.getElementById('t').innerText).then(()=>{{b.textContent='הועתק';b.className='ok'}})">העתק</button></p>
<pre id="t">{html.escape(task)}</pre></body></html>"""
open("index.html","w").write(page)
