"""Render the manually reviewed licence audit from pinned repository evidence."""
import argparse
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess

HERE = Path(__file__).resolve().parent
PREFIX = 'workout/island/design/licence-audit-v2/'
ASSET = re.compile(r'\.(glb|gltf|fbx|png|jpe?g|webp|avif|gif|svg|ico|ogg|mp3|wav|opus|m4a|mp4|webm|woff2?|ttf|ktx2|bin)$', re.I)
GAME_NAMES = {'soccer':'כדורגל','hoops':'כדורסל','alpine':'סקי','alpineLeague':'סקי','alpineRunner':'סקי','tennis':'טניס','racing':'מרוצים','naval':'ספינות','boar':'חזירים','fire':'כיבוי','alien':'הגנה','catch':'מרדף'}

def git(repo, *args):
    return subprocess.check_output(['git', '-C', str(repo), *args])

def family(entries):
    return sorted({GAME_NAMES[g] for g in entries if g in GAME_NAMES})

def slug(row):
    return row['package'].replace('/', '--').replace('.', '-')

def url(e):
    return 'https://github.com/roynaor-work/Bakasun/blob/' + e['commit'] + '/' + e['path'] + '#L' + str(e['line'])

def md(value):
    return str(value).replace('|', '\\|').replace('\n', '<br>')

def render(data):
    base = data['base_commit']
    rows = sorted(data['rows'], key=lambda r: (-len(family(r['exposed_games'])), -len(family(r['direct_games'])), r['package']))
    result = {}
    fields = ['חבילה','מצב בסריקה','מה היא','כלי או מקור','רישוי מוצע','ראיה: נתיב וקומיט','רמת ביטחון במקור','מה חסר לאישור','החלטה מוצעת','משחקים ישירים','מספר משחקים ישירים','חשיפה משותפת למשחקים','סדר עדיפות','קבצים בסריקה','התאמות מקור זהות','טיוטה','הערות']
    matrix = []
    for rank, row in enumerate(rows, 1):
        direct = family(row['direct_games'])
        shared = bool(row['shared_core'] or row['shared_shell'])
        exposure = len(family(row['exposed_games'])) if shared else 0
        deps = ', '.join(direct) or 'אין רישום משחק ישיר'
        if 'city' in row['direct_games']:
            deps += '; גם העיר'
        evidence = '; '.join(e['path'] + ':' + str(e['line']) + ' @ ' + e['commit'] for e in row['evidence']) + '; היסטוריה: ' + '; '.join(h['commit'] + ' — ' + h['summary'] for h in row['history'])
        draft_path = 'drafts/' + slug(row) + '/LICENSE-DRAFT.md'
        matrix.append([row['package'], {'block':'חסום','review':'לבדיקה'}[row['scan_status']], row['description'], row['creator'], row['proposed_license'], evidence, row['confidence'], row['missing'], row['decision'], deps, len(direct), exposure, rank, row['scan_files'], str(row['exact_matches']) + '/' + str(row['scan_files']), draft_path, row['notes']])
        lines = ['# LICENSE-DRAFT.md', '', '**טיוטה, לא אושרה**', '', 'חבילה: `' + row['package'] + '`.', '', 'בסיס הביקורת: `' + base + '`.', '', row['description'] + '.', '', 'כלי או מקור: ' + row['creator'] + '.', '', 'רישוי מוצע לפי הראיות: ' + row['proposed_license'] + '.', '', 'רמת ביטחון במקור: ' + row['confidence'] + '. רמת הביטחון אינה אישור מסחרי.', '', row['notes'], '', '## תנאים להשלמת הטיוטה', '', row['missing'] + '.', '', 'החלטה מוצעת לבעלים: ' + row['decision'] + '.', '', 'עד למילוי התנאים, היקף ההרשאה המסחרית הכוללת הוא לא ידוע. נדרש אישור. אין במסמך הענקת רישיון, שינוי רישיון מקור או הסרת חסימה בסריקת החנות.', '', 'אישור עתידי צריך לזהות את הקבצים והגיבובים, את בעל הזכויות או ההרשאה, את הזכות לשנות ולהפיץ באפליקציה מסחרית ואת חובות ההודעות והייחוס. מסמכי אישור עם פרטים אישיים יישמרו מחוץ לריפו הציבורי; כאן יפורסם רק סיכום אנונימי אם יאושר.', '', '## ראיות מהמאגר', '']
        for e in row['evidence']:
            lines += ['- [' + e['path'] + ':' + str(e['line']) + '](' + url(e) + ') בקומיט `' + e['commit'] + '`: ' + e['summary'] + '.']
        lines += ['', '## נוסח מוצע לאימוץ לאחר אישור', '']
        if row['creator'] == 'הקלטה של הבעלים':
            lines += ['בכפוף להסכמה נפרדת בכתב של בעל הזכויות: מאושר שילוב ההקלטות המזוהות בטבלת הקבצים באפליקציה מסחרית, לרבות העתקה, חיתוך, נרמול, קידוד, שילוב ונגינה במוצר והפצתו בחנויות. היקף ההרשאה לטריטוריות, משך השימוש, שיווק וזכויות מבצעים או הקלטות רקע ייקבע בהסכמה הפרטית. לפני קבלת ההסכמה אין לנוסח זה תוקף.']
        elif 'לא ידוע' not in row['proposed_license'] and row['proposed_license'].startswith('CC0-1.0'):
            lines += ['לאחר אימות ואישור שרשרת המקור: קובצי הנכסים המזוהים להלן הם עותקים או נגזרות של המקורות המצוינים בראיות, שהצהרותיהם מתעדות CC0-1.0. יש לצרף את הודעת המקור ואת נוסח CC0 המתאים לעותקי ההפצה. ההודעה מתייחסת לנכסים המפורטים בלבד, ואינה משנה את רישיונות הספריות והכלים או מעניקה זכויות צד שלישי. זהו נוסח מוצע להודעת הפצה, ללא הקדשה חדשה בשם בעל זכויות שלא אישר אותה.']
        else:
            lines += ['רישוי כולל: לא ידוע. נדרש אישור. כל רכיב יופץ רק לפי תנאים מפורשים של בעל הזכויות או ספק מורשה, לאחר התאמה לקבצים ולנגזרות המפורטים להלן. ההרשאה המבוקשת היא לשילוב, שינוי והפצה באפליקציה מסחרית; הרשאה למכירת נכס המקור בנפרד אינה נכללת בבקשה. היכן שנדרש ייחוס, יישמרו הודעות המקור והשינויים. רכיב ללא אסמכתה יוחלף או יוסר מאריזת המוצר במשימת המשך.']
        lines += ['', '## עקבות היסטוריה', '', 'הודעות קומיט:']
        for h in row['history']:
            lines += ['', '- [`' + h['commit'] + '`](https://github.com/roynaor-work/Bakasun/commit/' + h['commit'] + '): ' + h['summary'] + '.']
        lines += ['', 'קומיט שינוי אחרון במשפחת הריצה: `' + row['integration_commit'] + '`. זהו מזהה עקיבות, ואינו הוכחת רישיון.', '', '## היקף ותלויות', '', 'קבצים בסריקה: ' + str(row['scan_files']) + '. התאמות SHA-256 למקור שנבדקו: ' + str(row['exact_matches']) + '. קובץ שלא הושווה אינו נחשב התאמה.', '', 'משחקים ברשימות ההורדה הישירות: ' + deps + '.']
        if shared:
            lines += ['', 'יש שימוש ברשימת core או shell. חשיפה דרך המעטפת: ' + str(exposure) + ' משחקים; אין בכך הוכחה שכל מנוע משחק טוען את הנכס.']
        lines += ['', '## קבצים מדויקים', '', '| נתיב | SHA-256 | מקור זהה שנבדק |', '|---|---|---|']
        for item in row['inventory']:
            sources = '; '.join(s['path'] + ' @ ' + s['commit'] for s in item['sources']) or 'לא אותרה או לא נבדקה זהות בינארית; ראו ראיות ותנאי האישור'
            lines += ['| `' + item['path'] + '` | `' + item['sha256'] + '` | ' + md(sources) + ' |']
        result[draft_path] = '\n'.join(lines) + '\n'
    buf = io.StringIO(newline='')
    writer = csv.writer(buf, lineterminator='\n')
    writer.writerow(fields)
    writer.writerows(matrix)
    result['table.csv'] = buf.getvalue()
    lines = ['# טבלת ביקורת רישוי v2', '', '**טיוטה, לא אושרה. בכל 34 החבילות נדרש אישור.**', '', 'היקף: 29 חסומות ו־5 לבדיקה מתוך הסריקה המצומצמת. הביטחון מתייחס לזיהוי המקור בלבד. מזהי קומיט מלאים ב־CSV ובטיוטות.', '', 'סדר הטבלה: חשיפה למשחקים דרך רשימות הורדה, ואז מספר משחקים ישירים. חשיפה משותפת אינה תלות של מנוע המשחק. העיר אינה נספרת כמשחק, ושלושת מצבי הסקי נספרים כמשחק אחד.', '', '| עדיפות | חבילה | מה היא | כלי או מקור | רישוי מוצע | ראיה: נתיב וקומיט | ביטחון במקור | מה חסר לאישור | החלטה | משחקים ישירים | חשיפה משותפת |', '|---:|---|---|---|---|---|---|---|---|---|---:|']
    for row, cells in zip(rows, matrix):
        evidence = '<br>'.join('[' + e['path'] + ':' + str(e['line']) + ' @ ' + e['commit'][:12] + '](' + url(e) + ')' for e in row['evidence'])
        evidence += '<br>' + '<br>'.join('[היסטוריית חיבור @ ' + h['commit'][:12] + '](https://github.com/roynaor-work/Bakasun/commit/' + h['commit'] + ')' for h in row['history'])
        vals = [cells[12], '[' + cells[0] + '](' + cells[15] + ')', cells[2], cells[3], cells[4], evidence, cells[6], cells[7], cells[8], cells[9] + ' (' + str(cells[10]) + ')', cells[11]]
        lines.append('| ' + ' | '.join(md(v) for v in vals) + ' |')
    result['table.md'] = '\n'.join(lines) + '\n'
    confidence = {v:sum(r['confidence'] == v for r in rows) for v in ['גבוהה','בינונית','נמוכה']}
    unknown = sum('לא ידוע' in r['proposed_license'] or 'לא אומתו' in r['proposed_license'] or 'דורש' in r['proposed_license'] or 'דורשים' in r['proposed_license'] for r in rows)
    total_assets = sum(r['scan_files'] for r in rows)
    total_matches = sum(r['exact_matches'] for r in rows)
    summary = ['# דוח ביקורת רישוי v2', '', '**טיוטה, לא אושרה**', '', 'תאריך הביקורת: ' + data['audit_date'] + ', אזור זמן ' + data['timezone'] + '.', '', 'קומיט main העדכני שאומת בעת תחילת ההרצה ושממנו נוצר הענף:', '', '`' + base + '`', '', 'ענף העבודה: `codex/licence-audit-v2`. הבסיס ננעל באמצעות fetch ואימות ההפניה המרוחקת. התקדמות מאוחרת של main אינה משנה את הביקורת הזאת.', '', 'קומיט עדכון הסריקה ששימשה להגדרת ההיקף: `' + data['scan_commit'] + '`.', '', '## סיכום', '', 'נבדקו כל 29 החבילות החסומות וכל 5 החבילות לבדיקה: 34 חבילות, ' + str(total_assets) + ' קובצי נכסים. כל מנייני הקבצים שוחזרו בדיוק מתוך המניפסט והסריקה. לכל חבילה טיוטה נפרדת, ראיות מוצמדות לקומיט, גיבובי קבצי הריצה, פערי אישור והחלטה מוצעת.', '', 'זהות בינארית למקור נבדקה ונמצאה ב־' + str(total_matches) + ' קבצים. נתון זה מתייחס להשוואות שנבחרו, ואינו שיעור הכיסוי המשפטי. כשיש עיבוד או דחיסה נשמרת ראיית כלי הבנייה והיסטוריית החיבור, ואין טענה לזהות בינארית.', '', 'ביטחון בזיהוי מקור: ' + ' · '.join(v + ': ' + str(n) for v,n in confidence.items()) + '. ב־' + str(unknown) + ' שורות הרישוי המוצע כולל רכיב לא ידוע או פער מהותי בתנאים. גם ביתר השורות נדרש אישור התאמת העותק וההודעות.', '', 'המצב בסורק נשאר 29 חסומות ו־5 לבדיקה. הביקורת אינה מוסיפה רישיונות לחבילות, אינה מספקת אישור בעלים ואינה משנה את בניית החנות.', '', '## ממצאים שמחייבים החלטה', '', '- `assets/models` ו־`assets/game-catch`: דגמי Meshy מתועדים במקור. אין בריפו תנאי חשבון מסחרי למועד היצירה. יש להשיג אסמכתה להרשאות, או להחליף את הדגמים. ציון CC0 ליד רכיב אחר ב־ASSETS אינו חל על כל התיקייה.', '- `assets/kid-full.glb`: ASSETS מציין במפורש שאין הצהרת CC0 נפרדת ושאין לייחס את הדמות ל־Kenney. נדרש אישור למקורות ולרפרנסים או החלפה.', '- `design/hoops`, `assets/hoops-v7`: מקור MakeHuman/MPFB אינו פותר את פערי השיער והנעליים שתועדו במקור. רישוי תוספות ואולם צריך אישור בנפרד. ברישיון ההיסטורי של hoops-tall-v1 מתועדת הסרה של שיער ונעליים ישנים ובנייה חדשה בקוד; אין להשליך זאת על v7.', '- `assets/athlete` וקובץ hoops-anim ב־`assets/models`: תנועת CMU אינה CC0. נוסחי התיעוד בריפו נבדלים בשאלת מכירת נתוני התנועה. נדרש נוסח תנאים תואם וייחוס המקור המבוקש, ללא פרטים אישיים חדשים בתוצר הביקורת.', '- שלוש חבילות `*-rec`: תיעוד בעלות קיים, אך דרישת STORE-READINESS להסכמה בכתב לשימוש מסחרי אינה מתמלאת במשפט בעלות ב־README. אישור חתום יישמר באופן פרטי, בלי פרטים אישיים בריפו.', '- `assets/tennis-callouts-v2`: הפלט מסומן CC0, אבל תנאי מודל הקול אינם מצורפים. אין בסביבה קלט שמע, ולא בוצעה האזנה או בדיקת דובר. מקור הטקסט והשיטה נבדקו בלבד.', '- `assets/ultra-hub` ו־`assets/boot`: צילומי משחק ווידאו יורשים את מגבלות התוכן המוצג. יש למפות את הסצנות לרישיונותיהן או לצלם מחדש אחרי פתרון הנכסים.', '- `assets/hoops-v8`, `assets/soccer-v8`: מקוריות בקוד מוכחת יותר מההרשאה המסחרית. MIT ו־Apache של ספריות הצפייה אינם רישיון לתוצר. טקסט DejaVu שנאפה דורש שימור תנאים מתאימים.', '- `assets/naval-v7`: ארבע הספינות תואמות למקור CC0. לשני האטלסים ולתמונת המילוי נדרש תיעוד נגזרת נוסף. אין לייחס להם רישיון לפי שם בלבד.', '- `assets/progress-board-v1`: כל 29 האיורים תואמים למקור ההיסטורי, אך לא נמצא רישיון לחבילה. זיהוי מקור Codex אינו מעניק רישיון; נדרש אישור בכתב או החלפה.', '- `assets/textures`: הודעות Poly Haven מתעדות CC0 לארבע מפות. רישיון קוד Water אינו ראיה מספקת לרישוי תמונת waternormals. אטלס הקהל דורש אימות בגדי המקור.', '- `assets/alpine-rush`: בסריקה המצומצמת נכלל רק granite-v5.webp, מתוצר ImageGen. מודל Soldier/Vanguard של Mixamo נמצא במשפחת המקור אך אינו בקובץ הנכסים היחיד שנסרק. אם ייארז או יופעל, תנאי Mixamo נדרשים בנפרד; אין להציגו כ־CC0 או MIT מוכח.', '- `assets/audio`: שלושת קובצי g3h מתועדים CC0 ב־CC0-SOURCES.md. שם זה אינו מזוהה כהודעת רישיון על ידי הסורק. התיקון העתידי הוא שימור הודעה מוכרת, אחרי אישור ההתאמה.', '', '## סדר החלטות לבעלים', '', '| סדר | השפעה | החלטה ותנאי סיום |', '|---|---|---|', '| 1 | מעטפת משותפת ל־10 משחקים ולעיר | models, textures, boot, ultra-hub, icons, progress-board: לאשר את שרשרת המקור או להחליף רכיבים לא מוכחים; אחרי טיפול לצלם מחדש כרטיסים וקליפ לפי הצורך |', '| 2 | דמויות המשמשות שני משחקים | kid-full לכדורגל ולטניס, athlete-body-v22 ו־athlete לכדורגל ולכדורסל: לאשר CC0 היכן שמתועד ולסגור את תנאי CMU בנפרד |', '| 3 | כל חבילה ייעודית למשחק יחיד | לפעול לפי סדר table.md; חבילות עם זהות קובץ ורישיון מקור מפורש דורשות השלמת הודעה ואישור התאמה; בחבילות לא ידועות להשיג רישיון או להחליף |', '| 4 | קול מוקלט וקול TTS | להשיג הסכמות פרטיות להקלטות ואת תנאי מודל הקול; אם אין אסמכתה, לבחור חלופה מאושרת |', '', 'הטבלה מדרגת את כל 34 החבילות לפי מספר משפחות המשחקים הנחשפות ברשימות ההורדה. יש 13 רשומות games במניפסט: שלושה מצבי סקי נספרים כמשחק אחד, והעיר מדווחת בנפרד. החשיפה המשותפת היא 10 משחקים. core או shell יוצרים חשיפה בהורדה או במעטפת; אין בכך הוכחה שכל משחק טוען את הנכס. ספירת משחקים ישירים ניתנת בנפרד. מתגים, נפילות וחבילות המשותפות דרך קוד עשויים להוסיף תלות שאינה רשומה במניפסט.', '', 'ממצאי קרדיט מחוץ ל־34: `assets/racing-v7` הוא CC-BY-4.0 לפי הסריקה והרישיון הקיים. אין לשנותו ל־CC0; נדרש לשמר את הייחוס, קישור הרישיון והשינויים בהפצה. גם `assets/soccer-v6` מסווג כקרדיט בסריקה. זהות יוצרים אישיים אינה מועתקת לתוצר זה; לפני הפצה יש לקיים את תנאי הייחוס המקוריים באמצעי מתאים.', '', '## שיטה וראיות', '', 'ההיקף נקבע מ־store/credits/scan.json ומ־store/LICENSES-REPORT.md. הסריקה האחרונה נוצרה לבנייה המצומצמת. כל נכס בשורה הוצלב עם offline-manifest.json; עבור assets/audio נכללו רק g3h, כי תתי־התיקיות האחרות הן חבילות מורשות נפרדות. כל 34 המניינים תואמים לסריקה. רשימות הקבצים והגיבובים בטיוטות וב־tools/audit-data.json הן ההגדרה המדויקת להיקף, ולא כל התיקייה.', '', 'נקראו ASSETS, CHANGELOG, README, REPORT, הודעות רישוי, מניפסטים וכלי העתקה ועיבוד רלוונטיים. היסטוריית git שימשה למיפוי חיבור ומקור. הודעת החיבור הראשונה של לפחות אחד מקובצי ההיקף מוצמדת לכל חבילה; אינה בהכרח קומיט המקור של כל הקבצים. סיכומי ההודעות הושמטו מפרטים אישיים. חבילות מקור שלא הועתקו ל־main נקראו מתוך קומיטים היסטוריים של אותו ריפו בלבד: athlete-body-v1, hoops-tall-v1 ו־progress-board-praise-v1. שמות מחברי קומיטים, חתימות, כתובות דואר ופרטי חשבון לא הועתקו.', '', 'ראיה לדף רישוי היא נתיב בקומיט נתון, מספר שורה ומזהה blob. דף מקור שאומר שנכס CC0 הוא ראיה להצהרה שנשמרה, ואינו אימות עצמאי מול ספק חיצוני. זהות SHA-256 מוכיחה שהקבצים שווים; הרשאה נבחנת בנפרד. רשימת המקורות וההחלטות היא עריכה ידנית מבוקרת, והסקריפט מפיק ממנה טבלאות וטיוטות ללא הסקת רישוי אוטומטית.', '', 'מקורות הרקע: [scan.json](../../../../store/credits/scan.json), [דוח החנות](../../../../store/LICENSES-REPORT.md), [ASSETS](../../ASSETS.md), [CHANGELOG](../../CHANGELOG.md), [STORE-READINESS](../../STORE-READINESS.md), [המניפסט](../../offline-manifest.json), [בונה החנות](../../../../store/scripts/build-web.mjs).', '', '## מה לא נבדק', '', '- 59 החבילות המסווגות תקינות ושתי חבילות הקרדיט לא עברו ביקורת מחודשת מלאה. סיווג הסורק אינו המלצת אישור גורפת.', '- לא נבדקו שירותים חיצוניים, תנאי חשבונות, חשבוניות, הסכמים פרטיים, רשויות רישוי או מסמכי אישור שאינם בריפו. אין קביעה משפטית חדשה.', '- לא בוצעה האזנה, הקלטה, זיהוי דובר, השוואת תמונות לרפרנס חיצוני או בדיקת טלפון. ההקלטות ונתוני המקור לא הועלו לשירות חיצוני.', '- אין בדיקה מלאה של כל נכס מחוץ לבנייה המצומצמת, של כל קובץ קוד או של כל תיקיית מקור. בפרט טקסטורות חיצוניות של athlete ומודל Mixamo דורשים מיפוי אריזה בעת הרחבת הבנייה.', '- לא נוצרה בניית חנות ולא שונו רישיונות, קרדיטים, קוד משחק, CONTROL או קבצים קיימים. אילוץ המשתמש לקבצים חדשים בתיקייה זו גובר על הנוהל המקומי לעדכון CONTROL.', '', '## אימות התוצר', '', 'הסקריפט מאמת 34 שורות ייחודיות, 34 טיוטות, 29 חסומות ו־5 לבדיקה, התאמת מספרי קבצים לסריקה, קיום ראיות בקומיטים, גיבובים, עקביות CSV ו־Markdown ותקרת קבצים ומשקל. בדיקת פרטיות טקסטואלית חוסמת כתובות דואר, תבניות מפתחות נפוצות, סימני קריאה וטקסט בכתב האסור לפי הבקשה. בדיקה ידנית נדרשת גם לשמות אנשים ולמספרי חשבון, שאינם ניתנים לזיהוי ודאי בתבנית כללית.', '']
    for name, value in data['verification'].items():
        summary += ['- ' + name + ': ' + str(value)]
    result['REPORT.md'] = '\n'.join(summary) + '\n'
    result['README.md'] = '\n'.join(['# ביקורת רישוי v2', '', '**טיוטה, לא אושרה**', '', 'ביקורת ראיות בלבד ל־29 חבילות חסומות ול־5 חבילות לבדיקה. כל התוצרים כאן חדשים; לא הוענק רישיון ולא הוסר חסם מסחרי.', '', '- [REPORT.md](REPORT.md): בסיס main, סיכום, החלטות, שיטה ומה לא נבדק.', '- [table.md](table.md) ו־[table.csv](table.csv): כל החבילות, ראיות, פערים ותעדוף לפי משחקים.', '- [drafts](drafts/): LICENSE-DRAFT.md נפרד לכל חבילה. שמות התיקיות ממירים לוכסן לשני מקפים.', '- [tools/audit-data.json](tools/audit-data.json): החלטות שנערכו ידנית, הפניות לקומיטים וגיבובי קבצים.', '- [tools/generate.py](tools/generate.py): יצירת טבלה וטיוטות באופן דטרמיניסטי ואימות ראיות לקריאה בלבד.', '', '## שחזור ואימות', '', '1. מתוך checkout של הריפו מריצים אימות ללא שינוי קבצים:', '', '```sh', 'python3 workout/island/design/licence-audit-v2/tools/generate.py --check', '```', '', '2. לשחזור נפרד משתמשים ביעד חדש שאינו קיים:', '', '```sh', 'python3 workout/island/design/licence-audit-v2/tools/generate.py --output /tmp/licence-audit-v2-rebuilt', '```', '', '3. התוצאה הרצויה היא 34 שורות ו־34 טיוטות, גיבובים תואמים וכל הקבצים במסגרת 50 קבצים ו־3MB. אין התקנת חבילות ואין בקשות למקורות רישוי חיצוניים; Git עשוי להשלים אובייקטים של אותו ריפו אם ה־checkout חלקי.', '', 'הסקריפט אינו משנה נתוני החלטות, אינו כותב מחוץ ליעד החדש ואינו עורך קבצים קיימים. אישורי בעלים ומסמכים עם פרטים אישיים נשמרים מחוץ לריפו. אחרי החלטות ואישורים, שילוב רישיונות בחבילות עצמן דורש משימת המשך מפורשת.', ''])
    return result

def validate_sources(repo, data):
    base = data['base_commit']
    scan = json.loads(git(repo, 'show', base + ':store/credits/scan.json'))
    targets = {p['key'].split(') ')[-1]:p for p in scan['packages'] if p['status'] in ('block','review')}
    rows = data['rows']
    assert len(rows) == len(targets) == 34
    assert len({r['package'] for r in rows}) == 34
    assert {r['package'] for r in rows} == set(targets)
    assert sum(r['scan_status'] == 'block' for r in rows) == 29
    assert sum(r['scan_status'] == 'review' for r in rows) == 5
    manifest = json.loads(git(repo, 'show', base + ':workout/island/offline-manifest.json'))
    assert sorted(manifest['games']) == data['game_entries']
    paths = set(manifest['core'] + manifest['shell'] + sum(manifest['games'].values(), []))
    cache = {}
    def blob(sha, path):
        key = (sha,path)
        if key not in cache:
            cache[key] = git(repo, 'show', sha + ':' + path)
        return cache[key]
    for row in rows:
        pkg = row['package']
        expected = sorted(p for p in paths if (p == pkg or p.startswith(pkg + '/')) and ASSET.search(p) and (pkg not in ['assets/audio'] or p.startswith('assets/audio/g3h/')))
        assert row['scope_files'] == expected
        assert row['scan_files'] == targets[pkg]['files'] == len(row['inventory']) == len(expected)
        assert row['needs_approval'] and 'נדרש אישור' in row['missing']
        direct = sorted(g for g,v in manifest['games'].items() if set(v) & set(expected))
        assert direct == row['direct_games']
        assert row['shared_core'] == sorted(set(expected) & set(manifest['core']))
        assert row['shared_shell'] == sorted(set(expected) & set(manifest['shell']))
        assert row['exposed_games'] == (sorted(manifest['games']) if row['shared_core'] or row['shared_shell'] else direct)
        for h in row['history']:
            assert git(repo, 'cat-file', '-t', h['commit']).decode().strip() == 'commit'
        for e in row['evidence']:
            b = blob(e['commit'], e['path'])
            header = ('blob ' + str(len(b)) + '\0').encode()
            assert hashlib.sha1(header + b).hexdigest() == e['blob_sha']
            assert 0 < e['line'] <= len(b.decode().splitlines())
        assert [x['path'] for x in row['inventory']] == ['workout/island/' + p for p in expected]
        for item in row['inventory']:
            b = blob(base, item['path'])
            assert len(b) == item['bytes']
            assert hashlib.sha256(b).hexdigest() == item['sha256']
            for source in item['sources']:
                assert hashlib.sha256(blob(source['commit'], source['path'])).hexdigest() == item['sha256']
        assert row['exact_matches'] == sum(bool(x['sources']) for x in row['inventory'])

def validate_outputs(files, data):
    assert len(files) <= data['limits']['files']
    assert sum(len(v.encode()) for v in files.values()) <= data['limits']['bytes']
    assert sum(p.endswith('/LICENSE-DRAFT.md') for p in files) == 34
    reader = list(csv.reader(io.StringIO(files['table.csv'])))
    assert len(reader) == 35 and all(len(v) == len(reader[0]) for v in reader)
    for path, text in files.items():
        assert not Path(path).is_absolute() and '..' not in Path(path).parts
        assert chr(33) not in text
        assert not re.search('[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]', text)
        assert not re.search(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', text)
        assert not re.search(r'AKIA[A-Z0-9]{16}|gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|BEGIN [A-Z ]*PRIVATE KEY', text)
        if path.endswith('/LICENSE-DRAFT.md'):
            assert 'טיוטה, לא אושרה' in text and 'נדרש אישור' in text

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--check', action='store_true')
    group.add_argument('--output', type=Path)
    parser.add_argument('--repo', type=Path, default=Path.cwd())
    args = parser.parse_args()
    repo = Path(git(args.repo, 'rev-parse', '--show-toplevel').decode().strip())
    data = json.loads((HERE / 'audit-data.json').read_text())
    validate_sources(repo, data)
    files = render(data)
    files['tools/audit-data.json'] = (HERE / 'audit-data.json').read_text()
    files['tools/generate.py'] = Path(__file__).read_text()
    validate_outputs(files, data)
    if args.check:
        dest = HERE.parent
        assert {str(p.relative_to(dest)) for p in dest.rglob('*') if p.is_file()} == set(files)
        for path, value in files.items():
            assert (dest / path).read_bytes() == value.encode(), path
    else:
        dest = args.output.resolve()
        assert not dest.exists(), 'Choose a new output directory'
        dest.mkdir(parents=True)
        for path, value in files.items():
            output = dest / path
            output.parent.mkdir(parents=True, exist_ok=True)
            with output.open('x', encoding='utf-8', newline='') as handle:
                handle.write(value)
    print('Verified 34 packages, 34 drafts, ' + str(len(files)) + ' files, ' + str(sum(len(v.encode()) for v in files.values())) + ' bytes')

if __name__ == '__main__':
    main()
