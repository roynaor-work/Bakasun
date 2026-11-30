"""Solve the displayed prompt using independent rules and rational arithmetic."""

import re
import unicodedata
from fractions import Fraction


def unpoint(text):
    return ''.join(c for c in unicodedata.normalize('NFD', text)
                   if not unicodedata.combining(c))


def round_school(number, unit):
    return ((number / unit + Fraction(1, 2)) // 1) * unit


def series(a, b, c):
    if b - a != c - b:
        raise ValueError('The displayed sequence has unequal steps')
    return c + (b - a)


def series_inside(a, c, d):
    b = a + d - c
    if 2 * b != a + c:
        raise ValueError('The displayed sequence has unequal steps')
    return b


def alternating(first, second, a, b, c):
    if b - a != first or c - b != second:
        raise ValueError('The displayed steps contradict the rule')
    return c + first


def repeated(a, b, c, d):
    if (a, b) != (c, d):
        raise ValueError('The displayed pairs do not repeat')
    return a


def doubling(a, b, c):
    if b != 2 * a or c != 2 * b:
        raise ValueError('The displayed terms do not double')
    return 2 * c


# # captures one displayed number. A fraction occupies two captures.
# A few pre-edit formulations are accepted so their recorded answer can be audited too.
RULES = [
    ('מה בא מיד אחרי #?', lambda a: a + 1),
    ('מה בא מיד לפני #?', lambda a: a - 1),
    ('סופרים מן המספר # בקפיצה של #. מה המספר הבא?', lambda a, b: a + b),
    ('מה המספר הגדול בקבוצה #, #, #, #?', max),
    ('מה המספר הקטן בקבוצה #, #, #, #?', min),
    ('סופרים # חרוזים ועוד #. כמה חרוזים יש?', lambda a, b: a + b),
    ('עגלו את # לכפולה הקרובה ביותר של #.', round_school),
    ('כמה הם # ועוד #?', lambda a, b: a + b),
    ('כמה הם # פחות #?', lambda a, b: a - b),
    ('מה חסר בתרגיל # + ? = #?', lambda a, b: b - a),
    ('מה חסר בתרגיל # − ? = #?', lambda a, b: a - b),
    ('מהו הסכום של # ושל #?', lambda a, b: a + b),
    ('חשבו: # + # + #.', lambda a, b, c: a + b + c),
    ('חשבו: # + # × #.', lambda a, b, c: a + b * c),
    ('יש # סלים. בכל סל # כדורים. כמה כדורים יש?', lambda a, b: a * b),
    ('מחלקים # קביות בשוה ל־# קפסאות. כמה בכל קפסה?', lambda a, b: a / b),
    ('אורזים # חרוזים, # בכל שקית. כמה שקיות יתמלאו?', lambda a, b: a // b),
    ('לכל זוג ילדים # כדורים. כמה כדורים ל־# זוגות?', lambda a, b: a * b),
    ('מסדרים # שורות, ובכל שורה # קביות. כמה קביות יש?', lambda a, b: a * b),
    ('בקפסה # שלשות של חרוזים. כמה חרוזים בקפסה?', lambda a: 3 * a),
    ('איזה מספר משלים: # × ? = #?', lambda a, b: b / a),
    ('מחלקים # קביות לקבוצות של #. כמה קביות ישארו?', lambda a, b: a % b),
    ('למשלש # צלעות. כמה צלעות ב־# משלשים נפרדים?', lambda a, b: 3 * b if a == 3 else None),
    ('לרבוע # קדקדים. כמה קדקדים ב־# רבועים נפרדים?', lambda a, b: 4 * b if a == 4 else None),
    ('למחמש # צלעות. כמה צלעות ב־# מחמשים נפרדים?', lambda a, b: 5 * b if a == 5 else None),
    ('מחברים # נקדות בטור. כמה קטעים בין נקדות סמוכות?', lambda a: a - 1),
    ('צירו # מלבנים נפרדים. כמה צלעות יש להם בסך הכל?', lambda a: 4 * a),
    ('למששה # קדקדים. כמה קדקדים ב־# מששים נפרדים?', lambda a, b: 6 * b if a == 6 else None),
    ('ארך צלע רבוע הוא # סנטימטרים. מה הקפו בסנטימטרים?', lambda a: 4 * a),
    ('צלעות מלבן הן # ו־# סנטימטרים. מה הקפו בסנטימטרים?', lambda a, b: 2 * (a + b)),
    ('מלבן מכסה ב־# שורות של # רבועי יחידה. מה שטחו ברבועי יחידה?', lambda a, b: a * b),
    ('למתמן # צלעות. כמה צלעות ב־# מתמנים נפרדים?', lambda a, b: 8 * b if a == 8 else None),
    ('ארך צלע רבוע הוא # סנטימטרים. מה שטחו בסנטימטרים רבועים?', lambda a: a ** 2),
    ('ברשת יש # שורות של # רבועים. כמה רבועים בסך הכל?', lambda a, b: a * b),
    ('זוית ישרה חלקה לשתים. חלק אחד הוא # מעלות. כמה מעלות בחלק האחר?', lambda a: 90 - a),
    ('תבה בנויה מקביות יחידה: # בארך, # ברחב ו־# בגבה. מה נפחה בקביות יחידה?', lambda a, b, c: a * b * c),
    ('למשלש בסיס # סנטימטרים וגבה אליו # סנטימטרים. מה שטחו בסנטימטרים רבועים?', lambda a, b: a * b / 2),
    ('סרט בארך # סנטימטרים ועוד #. מה הארך הכולל?', lambda a, b: a + b),
    ('סרט בארך # סנטימטרים ועוד # סנטימטרים. מה הארך הכולל?', lambda a, b: a + b),
    ('סרט בארך # סנטימטרים ועוד # סנטימטר. מה הארך הכולל?', lambda a, b: a + b),
    ('שק שוקל # קילוגרמים. הוציאו #. כמה קילוגרמים נשארו?', lambda a, b: a - b),
    ('היו בשק # קילוגרמים של ארז. הוציאו # קילוגרמים. כמה קילוגרמים של ארז נשארו בשק?', lambda a, b: a - b),
    ('היו בשק # קילוגרמים של ארז. הוציאו # קילוגרם. כמה קילוגרמים של ארז נשארו בשק?', lambda a, b: a - b),
    ('כד מכיל # כוסות מים. מזגו כוס אחת. כמה כוסות נותרו?', lambda a: a - 1),
    ('כד מכיל # כוסות מים. מזגו # כוסות. כמה כוסות נותרו?', lambda a, b: a - b),
    ('בכד יש # כוסות מים. מזגו ממנו כוס אחת. כמה כוסות נותרו?', lambda a: a - 1),
    ('בכד יש # כוסות מים. מזגו ממנו # כוסות. כמה כוסות נותרו?', lambda a, b: a - b),
    ('משחק נמשך # דקות ועוד דקה אחת. כמה דקות בסך הכל?', lambda a: a + 1),
    ('משחק נמשך # דקות ועוד # דקות. כמה דקות בסך הכל?', lambda a, b: a + b),
    ('כדור עולה # שקלים. שלמתם #. כמה שקלים עדף תקבלו?', lambda a, b: b - a),
    ('המשחק החל בשעה # ונמשך שעה אחת. באיזו שעה הסתים?', lambda a: (a + 1) % 24),
    ('כמה סנטימטרים יש ב־# מטרים?', lambda a: 100 * a),
    ('כמה גרמים יש ב־# קילוגרמים?', lambda a: 1000 * a),
    ('כמה מיליליטרים יש ב־# ליטרים?', lambda a: 1000 * a),
    ('כמה דקות יש ב־# שעות?', lambda a: 60 * a),
    ('המשחק החל בשעה # ונמשך # שעות. באיזו שעה הסתים?', lambda a, b: (a + b) % 24),
    ('מחלקים # פסות פרי ל־# חלקים שוים. כמה פסות בכל חלק?', lambda a, b: a / b),
    ('יש # פלחים. אכלו חצי מהם. כמה פלחים נשארו?', lambda a: a / 2),
    ('כמה חצאים יש ב־# עוגות שלמות?', lambda a: 2 * a),
    ('מחלקים # תותים ל־# צלחות שוות. כמה בכל צלחת?', lambda a, b: a / b),
    ('מצרפים # חצאים של תפוח. כמה תפוחים שלמים הם?', lambda a: a / 2),
    ('עוגה נחתכה ל־# פסות שוות. אכלו #. כמה פסות נשארו?', lambda a, b: a - b),
    ('חשבו: #/# + #/#.', lambda a, b, c, d: a / b + c / d),
    ('מהו #/# מתוך # חרוזים?', lambda a, b, c: a * c / b),
    ('מה המונה החסר בשויון #/# = ?/#?', lambda a, b, d: a * d / b),
    ('אכלו #/# מעוגה. איזה חלק מן העוגה נשאר?', lambda a, b: 1 - a / b),
    ('כתבו את #/# כמספר עשרוני.', lambda a, b: a / b),
    ('מה הם # אחוזים מתוך # נקדות?', lambda a, b: a * b / 100),
    ('מתוך # זריקות, # נקלעו. מהו אחוז הקליעות?', lambda a, b: b * 100 / a),
    ('מהי ספרת האחדות במספר #?', lambda a: a % 10),
    ('במספר #, איזו ספרה מצינת קבוצות של #?', lambda a, b: (a // b) % 10),
    ('במספר #, מה ערך הספרה במקום ה־#?', lambda a, b: ((a // b) % 10) * b),
    ('כמה הן עשרת אחת ועוד # אחדות?', lambda a: 10 + a),
    ('הוסיפו # למספר #. מה התוצאה?', lambda a, b: a + b),
    ('כמה עשרות שלמות יש במספר #?', lambda a: a // 10),
    ('כמה הן # עשרות ועוד # אחדות?', lambda a, b: a * 10 + b),
    ('בסקר: # בחרו תפוח ו־# בחרו אגס. כמה בחרו בסך הכל?', lambda a, b: a + b),
    ('בטבלה: # כדורים ו־# חבלים. בכמה רבים הכדורים מהחבלים?', lambda a, b: a - b),
    ('בנתונים #, #, #: מה הערך הגבוה ביותר?', max),
    ('בטבלה #, #, #: מה הערך הנמוך ביותר?', min),
    ('בטבלה שלוש תוצאות: #, #, #. מה הסכום?', lambda *xs: sum(xs)),
    ('בטבלה שלוש תוצאות: #, #, #. כמה יש בסך הכל?', lambda *xs: sum(xs)),
    ('בטבלה: # כדורים ו־# חבלים. כמה כדורים יש יותר מחבלים?', lambda a, b: a - b),
    ('עגלו את # לכפולה הקרובה ביותר של #. באמצע מעגלים כלפי מעלה.', round_school),
    ('בשלשה משחקים נצברו #, #, # נקדות. מה הממצע?', lambda *xs: sum(xs) / len(xs)),
    ('מה ההמשך: #, #, #, ?', series),
    ('מה חסר: #, ?, #, #?', series_inside),
    ('מה ההמשך בקפיצות שוות: #, #, #, ?', series),
    ('מה חסר בסדרה בקפיצות שוות: #, ?, #, #?', series_inside),
    ('הדפוס חוזר בזוגות: #, #, #, #, ?', repeated),
    ('מה ההמשך בקפיצות שוות: #, #, ?', lambda a, b: 2 * b - a),
    ('הקפיצות הן #, #, וחוזרות. מה אחרי #, #, #?', alternating),
    ('בכל צעד מכפילים בשתים: #, #, #, ?', doubling),
    ('במשחק נאספו # קביות. נאספו עוד #. כמה קביות יש?', lambda a, b: a + b),
    ('בקערה # תותים. אכלו #. כמה תותים נשארו?', lambda a, b: a - b),
    ('בסבוב הראשון נצברו # נקדות ובשני #. כמה נקדות ביחד?', lambda a, b: a + b),
    ('מחלקים # פלחים בשוה ל־# צלחות. כמה בכל צלחת?', lambda a, b: a / b),
    ('יש # שקלים. פרי עולה # ומיץ #. כמה שקלים נשארו אחרי הקניה?', lambda a, b, c: a - b - c),
    ('בכל סבוב נצברו # נקדות. כמה נקדות נצברו ב־# סבובים?', lambda a, b: a * b),
]

NUMBER = r'(-?\d+(?:\.\d+)?)'
MATCHERS = [(re.compile(re.escape(template).replace(r'\#', NUMBER)), apply)
            for template, apply in RULES]
PICTURE = re.compile(r'כל ▮ מיצג (\d+)\. שורה: (▮+)\. מה הכמות\?')


def solve(prompt):
    text = unpoint(prompt)
    picture = PICTURE.fullmatch(text)
    if picture:
        return Fraction(picture[1]) * len(picture[2])
    for pattern, apply in MATCHERS:
        match = pattern.fullmatch(text)
        if match:
            result = apply(*(Fraction(n) for n in match.groups()))
            if result is not None:
                return Fraction(result)
    raise ValueError(f'Unsupported or inconsistent math prompt {prompt!r}')


def numeric_options(question):
    return [Fraction(option.replace('−', '-')) for option in question['options']]
