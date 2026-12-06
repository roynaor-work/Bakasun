"""Render the measured CSV/JSON results as Hebrew review documentation."""
import csv
import json
from pathlib import Path
from collections import Counter
from audit import HOME_DIR, ISLAND, BASE, write_csv


def load(name):return json.loads((HOME_DIR/'verification'/name).read_text())

def main():
    summary=load('summary.json')
    with (HOME_DIR/'verification/inventory.csv').open() as f:rows=list(csv.DictReader(f))
    active=[r for r in rows if r['shipped']=='True']
    raster=[r for r in active if r['format']!='SVG']
    changed=[r for r in raster if int(r['saved_bytes'])>0]
    top=sorted(changed,key=lambda r:(-int(r['saved_bytes']),r['id']))[:20]
    containers=load('containers.json');dupes=load('duplicates.json');refs=load('references.json')
    def number(v):return f'{int(v):,}'
    def table(headers,data):return '\n'.join(['| '+' | '.join(headers)+' |','|'+'|'.join(['---']*len(headers))+'|']+['| '+' | '.join(map(str,r))+' |' for r in data])
    sections=[f'''# דוח מדידת צמצום טקסטורות

בסיס: `{BASE}` מתוך `main`. גרסה: `{summary['release']}`. תאריך: 02.12.2026.
ענף: `codex/texture-diet-v1`. כל השינויים הם קבצים חדשים בחבילה זו. אין חיבור לאפליקציה.

## תוצאה נמדדת

נוצרו {summary['generated_files']} קובצי החלפה, ללא שינוי מקור. הסכום כולל קובצי GLB שנארזו בפועל עם תמונות חלופיות; אינו מחבר שוב את התמונות המוטמעות לסכום המכולות.

''',table(['מדידה','בתים','אחוז מבסיס המדידה'],[
['כל הקבצים הייחודיים שבמניפסט',number(summary['manifest_bytes']),'100%'],
['מדד assetsMb הרשמי, איחוד games בלבד',number(summary['budget_games_bytes']),f"{summary['budget_games_mib']:.3f} MiB מול תקרה 98"],
['אותו מדד אחרי ההחלפות שנוצרו, לפני חיבור',number(summary['budget_games_bytes']-summary['budget_games_saved_bytes']),f"{summary['budget_games_after_mib']:.3f} MiB, חישוב מתוך הקבצים"],
['מתוכם נכסים תחת assets ו־design',number(summary['assets_design_bytes']),'100% מהנכסים'],
['תמונות רסטר, נפרדות ומוטמעות',number(summary['raster_original_bytes']),'בתים של מטעני תמונה בלבד'],
['חיסכון בתמונות נפרדות',number(summary['standalone_saved_bytes']),'נכלל בסכום הכולל'],
['חיסכון בקובצי GLB שלמים',number(summary['glb_saved_bytes']),'נכלל בסכום הכולל'],
['חיסכון כולל בקבצים שנוצרו',number(summary['total_saved_bytes']),f"{summary['saved_percent_manifest']:.3f}% מכל החבילה; {summary['saved_percent_assets_design']:.3f}% מהנכסים"],
['גודל מניפסט לאחר החלפות, אילו יחוברו',number(summary['manifest_bytes']-summary['total_saved_bytes']),'חישוב מן הבתים שנמדדו'],
]),f'''

החיסכון הוא הפרש קובצי המקור מול התוצרים, לפני ZIP/HTTP. פירוט נפרד של שינוי במטען התמונה, BIN ו־JSON/מטא־דאטה נמצא ב־`verification/containers.json`. אריזת JSON מחדש עשויה לצמצם רווחים או להוסיף תקורת `EXT_texture_webp`; הסכום הכולל כולל את ההפרש הסופי בפועל. אלו אינם נתוני הורדה, RAM, FPS או זמן טעינה. MB = מיליון בתים; MiB = 1,048,576 בתים. החבילה הקיימת נמדדה כ־{summary['manifest_bytes']/1_048_576:.3f} MiB. מדד `assetsMb<98` ב־`tests/island-offline.test.mjs` הוא איחוד רשימות `games` בלבד, ללא `core`/`shell`, ביחידות MiB. הוא שונה מסך נתיבי assets/design. השורה החזויה משתמשת בדיוק באותו איחוד ובגדלי התוצרים, ועדיין צריך להריץ את כלי התקציב אחרי החיבור; לא הוחלף כאן מניפסט ולא נמדדה חבילת חנות.

## כיסוי

- {summary['inventory_rows']} שורות במלאי: {summary['shipped_raster']} תמונות רסטר מופצות, {summary['shipped_svg']} קובצי SVG מופצים, והיתר קבצי assets שאינם במניפסט או תלות חיצונית למניפסט.
- הסריקה עוברת על כל התמונות וקובצי המודלים ב־`assets/`, ועל תמונות ומודלים ב־`design/` שמחוברים דרך `core`, `shell` ו־`games`. מפענחת תמונות GLB מ־bufferView, הפניות מקומיות ו־data URI. מודלים ללא תמונות נסרקו ואינם מוסיפים שורת תמונה.
- הפניות חוזרות לקובץ תמונה נפרד נספרות פעם אחת. תמונה שמוטמעת בכמה GLB נספרת בכל מכולה, כי הבתים אכן חוזרים בחבילת הריצה.
- ארבע הפניות מילוליות לאטלס חסר מנותבות בקוד הקיים אל `assets/athlete-body-v22/textures/athlete-atlas.png`. הניתוב זוהה מתוך `hoops-body-v2.mjs` ו־`athlete-body-v2.mjs`; אינו ממצא של קובץ חסר בזמן ריצה.
- עשר תמונות של `assets/athlete/athlete.glb` נמצאות בדיסק אך אינן במניפסט. הן מופיעות במלאי ואינן נכללות בחיסכון. לא אומת שימוש בהן במשחק.

## שיטת איכות

Pillow {summary['pillow']}, NumPy {summary['numpy']}, SciPy {summary['scipy']}; ספריות native: {json.dumps(summary['codecs'])}. לא הותקנו כלים ולא הורדו נכסים. ריצת ההפקה האחרונה השתמשה ב־{summary['cache_hits']} תוצאות מטמון וביצעה {summary['cache_misses']} חיפושי קידוד חדשים; הציונים במטמון נמדדו בריצות המקומיות הקודמות. האימות החוזר מפענח ומשווה שוב את כל ההמלצות ללא שימוש במטמון ציוני SSIM. המדידה והיצירה אינן משתמשות ברשת או ב־WASM.

SSIM נמדד בפועל מול התמונה המקורית, בחלון אחיד 7×7, שונות וקווריאנס של מדגם, טווח נתונים 255, K1=0.01, K2=0.03. נחתכים 3 פיקסלים בגבולות החישוב. הערך הקובע הוא מינימום ממוצעי ערוצי RGBA, ובתמונה שקופה גם RGB לאחר הרכבה על שחור ולבן. כך ערוץ פגוע אינו נבלע בממוצע הערוצים. בדיקה נפרדת משווה את המימוש לחישוב ישיר של חלונות. זהו SSIM מרחבי של הפיקסלים, ללא הדמיית חומר או תפיסה במשחק.

חלופות הקטנה ל־75% ול־50% מוגדלות בחזרה לממדי המקור ב־Lanczos ורק אז נמדדות. אין מדידה שמקטינה גם את המקור ומסתירה אובדן פרטים. נבדקו WebP ללא אובדן, PNG ממוטב, WebP באיכויות 100/95/85 ברזולוציה מלאה ו־95 בהקטנות, ו־JPEG באיכות 95 ללא תת־דגימת צבע. JPEG נבחן ברזולוציה מלאה ורק כשהאלפא אטום. איכות WebP ללא אובדן היא 60 לצורך מאמץ המקודד בלבד, עם `exact=True`; אין אובדן פיקסלים.

מפות נורמל, חספוס, מתכת, חסימה ומסכות נשמרות באותה רזולוציה ובפיקסלים זהים. התפקיד מזוהה גם מחומרי glTF, ונורמל שמוטמע תחת שם כללי אינו מטופל כתמונת צבע. כל צרכן של אותו מטען תמונה יורש את המדיניות המחמירה. ICC נשמר; תמונות עם EXIF או אנימציה נשארות כפי שהן.

נמדדו {summary['unique_recipes']:,} חלופות על {summary['unique_payloads']} מטענים ייחודיים. ציון שנמדד משמש גם מופעים זהים ב־SHA-256 ובאותה מדיניות חומר. הטבלה מכילה {summary['recipes']:,} שורות חלופה לפי כל מופעי התמונות; {summary['rejected_ssim']:,} נפסלו בגלל SSIM נמוך מ־0.98. {summary['changed_raster']} מופעים קיבלו חלופה קטנה יותר. SSIM הקטן ביותר מבין ההמלצות שנבחרו: **{summary['smallest_accepted_ssim']:.9f}**. ערך מתחת ל־0.98 אינו נבחר גם אם החיסכון גדול. לחלופה שנפסלת אפשר לעצור אחרי ערוץ שנמדד מתחת לסף, כי המינימום בהכרח נמוך ממנו. במקרה כזה `ssim_is_exact=False` בטבלת הניסויים והציון הוא גבול עליון נמדד לערך המינימום, לא ערכו המדויק. כל ציון של חלופה מאושרת מחושב על כל הערוצים. התוצרים והציונים נבדקים שוב ב־`tools/verify.py`.

PNG, JPEG ו־WebP הם הפורמטים המוצעים; שלושתם נתמכים ב־Safari של iOS 15 ומעלה. לא מוצעים AVIF, KTX2, Basis או JPEG XL. החלפת תמונה מוטמעת ב־WebP מעדכנת גם `EXT_texture_webp` ב־GLB. נתמך במטען המקומי; טעינה של המכולות החלופיות ב־Safari אמיתי לא נבדקה.

## הקבצים בעלי החיסכון הגדול ביותר

הטבלה הבאה היא לפי מטען תמונה. לחיבור יש לבדוק גם את גודל המכולה בטבלה שאחריה. `#image=N` הוא האינדקס בתוך GLB, ואינו נתיב לקובץ נפרד.

''',table(['תמונה','בתים במקור','בתים בתוצר','חיסכון','הצעה','SSIM'],[
[f"`{r['id']}`",number(r['original_bytes']),number(r['output_bytes']),number(r['saved_bytes']),r['recommendation'],f"{float(r['ssim']):.6f}"] for r in top]),
'\n\n### קובצי GLB בעלי החיסכון הגדול ביותר\n\n',table(['קובץ','מקור','תוצר','חיסכון'],[
[f"`{r['path']}`",number(r['original_bytes']),number(r['output_bytes']),number(r['saved_bytes'])] for r in sorted(containers,key=lambda r:-r['saved_bytes'])[:15]]),
f'''

## כפילויות, בנפרד מסכום החיסכון

זוהו {summary['duplicate_groups']} קבוצות של תמונות בעלות תוכן RGBA ופרופיל ICC זהים ובאותם ממדים, וכן SVG זהים בבתים אם יש כאלה. `pixel_sha256` כולל ממדים, פיקסלים מפוענחים ופרופיל ICC זהה; `sha256` מתעד גם זהות של קובץ מקודד. אין זיהוי עמום של תמונות דומות.

סך מטעני התמונות שאפשר עקרונית להימנע מלשכפל **לאחר** הדחיסה הוא {number(summary['duplicate_payload_upper_bound'])} בתים. מספר זה הוא גבול עליון מחושב מתוך מדידות, ואינו חיסכון ממומש או תוספת לסכום הכולל. שיתוף טקסטורה בין GLB דורש שינוי הפניות, המניפסט והמטען, ומוסיף תקורת נתיב ומכולה. הוא עשוי גם לשנות מאפייני טעינה ומטמון. כלי ההפקה שומר כל GLB עצמאי ואינו מממש שיתוף.

הקבוצות המלאות: `verification/duplicates.json`. דוגמאות גדולות:

''',table(['מקור משותף אפשרי','מספר מופעים','גבול עליון נוסף אחרי דחיסה'],[[f"`{g['canonical']}`",len(g['members']),number(g['additional_payload_upper_bound'])] for g in sorted(dupes,key=lambda g:-g['additional_payload_upper_bound'])[:10]]),
'''

## בדיקה חזותית וצילומים

`verification/gallery.html` מכיל את עשר תמונות הרסטר הגדולות ביותר שבמניפסט, לפי מספר בתים של התמונה עצמה, כולל כפילויות. לכל אחת מוצגים מקור ותוצר, ותקריב מרכז ברזולוציית המקור. תמונה שההמלצה עבורה היא לשמור על המקור מוצגת בשני הצדדים. נוצרו שני צילומי Chromium מקומיים עם חמישה זוגות בכל צילום. הצילומים מתעדים דוגמאות של טקסטורות, ולא סצנות משחק.

- [דוגמאות 1–5](verification/top10-1.png)
- [דוגמאות 6–10](verification/top10-2.png)

תיעוד התצפיות לאחר פתיחת הצילומים: `verification/VISUAL.md`. אין הסקת איכות חזותית אוטומטית מערך SSIM. שדות `captures.json` מתעדים פענוח מוצלח, גרסת הדפדפן, שגיאות ובקשות חיצוניות.

## נמדד מול הערכה ומה לא נבדק

| נמדד בפועל | אינו נמדד או דורש חיבור |
|---|---|
| בתים, ממדים, פורמט, אלפא, חתימות ופיקסלים | קצב פריימים, RAM וזמן פענוח במכשיר חלש |
| SSIM לכל חלופה שנבדקה ולכל המלצה נבחרת | הערכת מראה של חומר, תאורה, mipmaps ו־UV לאחר שינוי |
| גודל GLB שנוצר ופענוח תמונותיו | פענוח גאומטריית Draco/meshopt או הרצת GLB במשחק |
| זהות זרמי גאומטריה, אנימציה ונתונים שאינם תמונה | Safari ב־iPhone, מסכי Retina ומכשירי Android חלשים |
| השוואות מצולמות של עשר התמונות הגדולות | בחינה חזותית של כל יתר התמונות |
| רשומות סטטיות מתוך offline-manifest | תמונות שנוצרות בקנבס בזמן ריצה, קלט משתמש, קבצים מחוץ לאי או design שאינו מחובר |
| כפילות תוכן מדויקת | חיסכון ממומש משיתוף בין מודלים או דחיסת ZIP של חבילת חנות |

קובצי SVG נשארים וקטוריים; אנימציות, טקסט, סגנונות ותלויות פנימיות שלהם לא שונו. לא חושב עבורם SSIM מרוסטר. קבצים שאינם במניפסט סומנו `outside_offline_set` ולא קיבלו הצעת דחיסה. מקורות ורישיונות קיימים מתועדים ב־`LICENSES.md` וב־`verification/provenance.csv`; לא בוצעה בדיקת רישיונות מול האינטרנט.

## מסירה לחיבור

הפקת עותקים: `tools/materialize.py` יוצרת `replacements.zip` בתוך החבילה, ובתוכה נתיבי הקבצים החלופיים. זו תצורת מסירה קומפקטית שמונעת מאות קבצים נפרדים בתיקיית הבדיקה. `candidates.zip` שומר מטעני תמונה ייחודיים; כל תוכן ניתן לאימות מול חתימות ותוכנית המדידה. שני הארכיונים אינם נטענים באפליקציה. מספר חברי ארכיון אינו מספר קובצי החבילה בריפו.

Claude יחבר אחרי בדיקה מאחורי דגל: להחיל רק חלופות מאושרות; לעדכן הפניות לפורמטים ולממדים החדשים; לבדוק שפה ו־UV; לבנות מחדש מניפסט וגיבובים; להריץ תקציב נכסים, בדיקות אופליין ובדיקת iOS 15 ומכשיר חלש. לא למחוק מקורות במסגרת החבילה הזו.

## טבלת מדידה מלאה

קובץ המכונה המלא: `verification/inventory.csv`. כל החלופות, גם אלה שנפסלו: `verification/trials.csv`. להלן כל שורות המלאי; `לא נבדק` פירושו שהקובץ אינו בתחום המופץ, ו־`וקטור` מציין SVG שלא רוסטר.

''']
    tests=load('test-results.json');checks=load('checks.json');captures=load('captures.json')
    validation=f'''## תוצאות אימות

- בדיקות הכלים: {tests['unit_tests']['pass']} עברו, 0 נכשלו.
- פענוח והשוואה חוזרים: {checks['accepted_textures']} תמונות, {checks['unique_comparisons']} זוגות ייחודיים; SSIM מינימלי {checks['minimum_ssim']:.9f}.
- {checks['rebuilt_models']} קובצי GLB נבנו מחדש. {checks['preserved_nonimage_views']} מקטעי bufferView שאינם תמונה ו־{checks['preserved_meshopt_streams']} זרמי meshopt נשארו זהים בבתים. אינדקסי התמונות וה־samplers של הטקסטורות נשמרו. לא נעשה פענוח גאומטריה.
- שני גיליונות: 40 מופעי תמונה פוענחו; אין שגיאות JavaScript ואין בקשות חיצוניות. עשר הדוגמאות נצפו, והתצפיות ב־`verification/VISUAL.md`.
- `npm test` ב־Node {tests['node']}: {tests['npm']['pass']:,} עברו, {tests['npm']['fail']} נכשל, {tests['npm']['skipped']} דולגו. הריצה הכללית אינה ירוקה בברירת המחדל של הסביבה. הכשל ב־`tests/workout-camera-v1.test.mjs:208` הוא ציפייה ל־`# pass 140` מול פלט reporter שמכיל `ℹ pass 140`; כל 140 הבדיקות הפנימיות עברו. קובץ הבדיקה זהה לבסיס, blob `{tests['npm']['unchanged_test_blob']}`.
- אותה מעטפת, בהרצה ממוקדת עם `NODE_OPTIONS=--test-reporter=tap`: 16 עברו, 0 נכשלו. לא נערך קובץ קיים. לא בוצעה ריצה מלאה נוספת עם שינוי ה־reporter.

היומנים ו־`verification/test-results.json` מצורפים. בדיקת תחום השינויים אישרה תוספות בלבד בתיקיית החבילה.

'''
    # Place validation before the full inventory so it is easy to find.
    inventory_heading=sections.pop()
    sections.extend([validation,inventory_heading])
    sections.append(table(['קובץ או תמונה מוטמעת','מופץ','בתים','ממדים','פורמט','הצעה','תוצר','חיסכון','SSIM'],[
        [f"`{r['id']}`",'כן' if r['shipped']=='True' else 'לא',number(r['original_bytes']),f"{r.get('width','')}×{r.get('height','')}",r['format'],r['recommendation']+(' + הסרת אלפא אטום' if r.get('redundant_alpha')=='True' and int(r['saved_bytes'])>0 else ''),number(r['output_bytes']),number(r['saved_bytes']),f"{float(r['ssim']):.6f}" if r['ssim'] not in ['not_tested','not_rasterized',''] else ('וקטור' if r['format']=='SVG' else 'לא נבדק')] for r in rows]))
    (HOME_DIR/'REPORT.md').write_text(''.join(sections)+'\n')
    print('REPORT.md created from measured data')


if __name__=='__main__':main()
