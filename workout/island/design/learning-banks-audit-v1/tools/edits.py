"""Editorial decisions. Each audit entry retains the reason and changed fields."""

import re

from math_rules import unpoint


def replace_he_prompt(q, prompt):
    q['prompt'] = prompt
    q['speech']['prompt'] = (prompt.replace('___', 'הַמִּלָּה הַחֲסֵרָה')
                             .replace('״', '').replace(':', '.'))


def math_edits(q):
    p = q['prompt']
    plain = unpoint(p)
    s = q['speech']
    reasons = []
    if q['id'] in ('math-6-142','math-6-143','math-6-144'):
        reasons.append(age_six_sum(q))
    if 'בכמה רבים הכדורים מהחבלים' in plain:
        before = 'בְּכַמָּה רַבִּים הַכַּדּוּרִים מֵהַחֲבָלִים?'
        after = 'כַּמָּה כַּדּוּרִים יֵשׁ יוֹתֵר מֵחֲבָלִים?'
        for obj in (q, s):
            obj['prompt'] = obj['prompt'].replace(before, after)
        reasons.append(('wording', 'נוסחה שאלת השוואה במילים שכיחות.'))
    if plain.startswith('מה ההמשך:'):
        for obj in (q, s):
            obj['prompt'] = re.sub(r'^מָה הַהֶמְשֵׁךְ', 'מָה הַהֶמְשֵׁךְ בִּקְפִיצוֹת שָׁווֹת', obj['prompt'])
        reasons.append(('ambiguous', 'נוסף כלל הקפיצה הקבועה לסדרה.'))
    if plain.startswith('מה חסר:'):
        for obj in (q, s):
            obj['prompt'] = re.sub(r'^מָה חָסֵר', 'מָה חָסֵר בְּסִדְרָה בִּקְפִיצוֹת שָׁווֹת', obj['prompt'])
        reasons.append(('ambiguous', 'נוסף כלל הקפיצה הקבועה לסדרה עם מקום חסר.'))
    if q['id'] in ('math-8-18','math-9-18'):
        for obj in (q, s):
            obj['prompt'] += ' בְּאֶמְצַע מְעַגְּלִים כְּלַפֵּי מַעְלָה.'
        reasons.append(('ambiguous', 'צוינה מוסכמת העיגול כלפי מעלה במקרה של מרחק שווה.'))
    if plain.startswith('סרט בארך') and 'סנטימטרים' in plain and plain.count('סנטימטרים') == 1:
        if plain.endswith('ועוד 1. מה הארך הכולל?'):
            q['prompt'] = q['prompt'].replace('1. מָה', '1 סֶנְטִימֶטֶר. מָה')
        else:
            q['prompt'] = q['prompt'].replace('. מָה', ' סֶנְטִימֶטְרִים. מָה', 1)
        s['prompt'] = s['prompt'].replace('וְעוֹד אַחַת.', 'וְעוֹד סֶנְטִימֶטֶר אֶחָד.')
        s['prompt'] = s['prompt'].replace('וְעוֹד שְׁתַּיִם.', 'וְעוֹד שְׁנֵי סֶנְטִימֶטְרִים.')
        s['prompt'] = s['prompt'].replace('וְעוֹד שָׁלוֹשׁ.', 'וְעוֹד שְׁלוֹשָׁה סֶנְטִימֶטְרִים.')
        reasons.append(('units', 'יחידת האורך נוספה גם לכמות השנייה.'))
    if plain.startswith('שק שוקל'):
        for obj in (q, s):
            text = obj['prompt']
            first = re.search(r'שׁוֹקֵל (.+?) קִילוֹגְרָמִים', text)[1]
            second = re.search(r'הוֹצִיאוּ (.+?)\.', text)[1]
            unit = 'קִילוֹגְרָם' if unpoint(second) in ('1','אחד','אחת') else 'קִילוֹגְרָמִים'
            spoken = {'אחת':'קִילוֹגְרָם אֶחָד', 'שתים':'שְׁנֵי קִילוֹגְרָמִים',
                      'שלוש':'שְׁלוֹשָׁה קִילוֹגְרָמִים'}
            amount = spoken.get(unpoint(second), f'{second} {unit}')
            obj['prompt'] = (f'בַּשַּׂק הָיוּ {first} קִילוֹגְרָמִים שֶׁל אֹרֶז. '
                             f'הוֹצִיאוּ {amount}. כַּמָּה קִילוֹגְרָמִים נִשְׁאֲרוּ?')
        reasons.append(('ambiguous', 'השאלה מונה את משקל האורז בתחילה ובסוף ומציינת את יחידת הכמות שהוצאה.'))
    if plain.startswith('כד מכיל'):
        for obj in (q, s):
            obj['prompt'] = obj['prompt'].replace('כַּד מֵכִיל', 'בַּכַּד יֵשׁ').replace('מָזְגוּ', 'מָזְגוּ מִמֶּנּוּ')
        reasons.append(('ambiguous', 'צוין שהכד מכיל בפועל את כמות המים הנתונה ושהמזיגה מתוכו.'))
    return reasons


def age_six_sum(question):
    rows = [(1, 2, 4), (3, 4, 5), (4, 5, 7)]
    numbers = ('', 'אַחַת', 'שְׁתַּיִם', 'שָׁלוֹשׁ', 'אַרְבַּע', 'חָמֵשׁ', 'שֵׁשׁ', 'שֶׁבַע',
               'שְׁמוֹנֶה', 'תֵּשַׁע', 'עֶשֶׂר', 'אַחַת עֶשְׂרֵה', 'שְׁתֵּים עֶשְׂרֵה',
               'שְׁלוֹשׁ עֶשְׂרֵה', 'אַרְבַּע עֶשְׂרֵה', 'חֲמֵשׁ עֶשְׂרֵה', 'שֵׁשׁ עֶשְׂרֵה', 'שְׁבַע עֶשְׂרֵה')
    values = rows[int(question['id'].rsplit('-', 1)[1]) - 142]
    total = sum(values)
    options = [sum(values[:2]), values[-1], total + 1]
    options.insert(question['answer'], total)
    line = 'בַּטַּבְלָה שָׁלוֹשׁ תּוֹצָאוֹת: {}. כַּמָּה יֵשׁ בְּסַךְ הַכֹּל?'
    question['prompt'] = line.format(', '.join(map(str, values)))
    question['options'] = list(map(str, options))
    question['explanation'] = ' + '.join(map(str, values)) + f' = {total}.'
    question['speech']['prompt'] = line.format(', '.join(numbers[n] for n in values))
    question['speech']['options'] = [numbers[n] for n in options]
    question['speech']['explanation'] = f'מְחַבְּרִים אֶת שְׁלוֹשׁ הַתּוֹצָאוֹת וּמְקַבְּלִים {numbers[total]}.'
    return ('age-load', 'שלוש התוצאות הוקטנו למספרים חד ספרתיים. הסכום עד עשרים בגיל שש.')


ENGLISH_GLOSSES = {
    'pond': ('בְּרֵכָה קְטַנָּה שֶׁל מַיִם', 'המילה pond מתארת ברכה קטנה, כל השנה או בחלק ממנה.'),
    'skating': ('הַחְלָקָה עַל קֶרַח אוֹ עַל גַּלְגִּלִּיּוֹת', 'skating כולל גם החלקה על הקרח.'),
    'court': ('מִגְרַשׁ טֶנִיס אוֹ כַּדּוּרְסַל', 'court יכול להיות גם בעל משטח חימר או דשא.'),
    'dizzy': ('חָשׁ סְחַרְחֹרֶת', 'התרגום מבהיר שמדובר בתחושה.'),
    'heater': ('מַכְשִׁיר חִמּוּם', 'heater כולל מכשירי חימום מסוגים שונים.'),
    'muffin': ('מַאֲפֶה קָטָן בְּצוּרַת גָּבִיעַ', 'הגדרת muffin צומצמה לסוג המאפה המבוקש.'),
    'tide': ('גֵּאוּת אוֹ שֵׁפֶל שֶׁל הַיָּם', 'האפשרות מתארת מצבים משתנים של גובה פני הים.'),
    'windy': ('שֶׁיֵּשׁ בּוֹ רוּחַ רַבָּה', 'windy מתאר רוח רבה גם ללא סערה.'),
}


def english_speech_replace(segments, old, new):
    for segment in segments:
        segment['text'] = segment['text'].replace(old, new)


def english_edits(q, glossary, exercise):
    if re.search(r'\bwarmup\b', ' '.join((q['prompt'], q['explanation'], *q['options']))):
        for field in ('prompt','explanation'):
            q[field] = re.sub(r'\bwarmup\b', 'warm-up', q[field])
            english_speech_replace(q['speech'][field], 'warmup', 'warm-up')
        for i, option in enumerate(q['options']):
            q['options'][i] = 'warm-up' if option == 'warmup' else option
            english_speech_replace(q['speech']['options'][i], 'warmup', 'warm-up')
        orthography = [('orthography', 'בשם הפעולה warm-up הועדף הכתיב במקף לצורך לימוד.')]
    else:
        orthography = []
    reasons = orthography
    for word in glossary:
        old, new, reason = glossary[word]
        visible = (q['prompt'], q['explanation'], *q['options'])
        if not any(old in text for text in visible):
            continue
        for field in ('prompt','explanation'):
            q[field] = q[field].replace(old, new)
            english_speech_replace(q['speech'][field], old, new)
        for i, option in enumerate(q['options']):
            q['options'][i] = option.replace(old, new)
            english_speech_replace(q['speech']['options'][i], old, new)
        reasons.append(('translation', reason))
    if exercise:
        kind = exercise['rule']['kind']
        if kind == 'articles':
            options = q['options']
            if 'some' in options and '. I like ___ ' not in q['prompt']:
                i = options.index('some')
                options[i] = 'many'
                q['speech']['options'][i] = [{'text':'many','lang':'en-US'}]
                reasons.append(('multiple-answers', 'הוסר some כמסיח מאחר שאפשר להשתמש בו גם עם שם יחיד לא מסוים.'))
            if '. I like ___ ' in q['prompt']:
                q['hint'] = 'חִשְׁבוּ אִם מְדֻבָּר בְּאוֹתוֹ פֶּרֶט שֶׁהֻזְכַּר בַּמִּשְׁפָּט הָרִאשׁוֹן.'
                q['speech']['hint'] = [{'text': q['hint'].rstrip('.'), 'lang':'he'}]
                reasons.append(('misleading-hint', 'הרמז מפנה לפריט שכבר הוזכר ולשימוש ב־the.'))
        if kind == 'present_simple' and q['age'] == 12:
            q['prompt'] = q['prompt'].replace(' every day.', '.')
            english_speech_replace(q['speech']['prompt'], ' every day', '')
            q['hint'] = 'חַפְּשׂוּ אֶת מִי שֶׁעוֹשֶׂה אֶת הַפְּעֻלָּה, וּבִדְקוּ אִם הַמִּשְׁפָּט בִּשְׁלִילָה.'
            q['speech']['hint'] = [{'text':q['hint'].replace(',', '').rstrip('.'),'lang':'he'}]
            reasons.append(('wording', 'הוסרה תדירות יומית שסתרה את התדירות שבמשפט.'))
        if kind == 'prepositions' and q['age'] in (8,9) and 'at the back' in q['prompt']:
            q['prompt'] = q['prompt'].replace('at the back of the box', 'outside the box, at the back')
            q['prompt'] = q['prompt'].replace('at the back of the chair', 'just beyond the back of the chair')
            for old, new in [('at the back of the box', 'outside the box at the back'),
                             ('at the back of the chair', 'just beyond the back of the chair')]:
                english_speech_replace(q['speech']['prompt'], old, new)
            reasons.append(('multiple-answers', 'צוין שמיקום העצם מחוץ לחפץ, ולכן in אינו מתאים.'))
        if q['id'] == 'english-7-156':
            q['prompt'] = q['prompt'].replace('on a tree', 'in a tree')
            i = q['options'].index('on a tree')
            q['options'][i] = 'in a tree'
            english_speech_replace(q['speech']['prompt'], 'on a tree', 'in a tree')
            english_speech_replace(q['speech']['options'][i], 'on a tree', 'in a tree')
            q['explanation'] = 'הַצִּפּוֹר בֵּין עַנְפֵי הָעֵץ.'
            q['speech']['explanation'] = [{'text': q['explanation'].rstrip('.'), 'lang':'he'}]
            reasons.append(('wording', 'תוקנה מילת היחס בתיאור ציפור שנמצאת בין ענפי העץ.'))
    return reasons


HEBREW_PROMPTS = {
    'hebrew-6-024': ('״הַדֶּלֶת נִסְגְּרָה, וְאָז הִשְׂתָּרֵר שֶׁקֶט״. מָה הַקֶּשֶׁר?', 'תוקן רצף הזמנים במשפט.'),
    'hebrew-7-013': ('הַכּוֹס נָפְלָה. הַמַּיִם נִשְׁפְּכוּ. מָה נִשְׁפְּכוּ?', 'ההתאמה הדקדוקית של מים היא לרבים.'),
    'hebrew-7-067': ('״הַטַּבָּח הֵכִין מָרָק בְּסִיר חַם״. מָה פֵּרוּשׁ ״הֵכִין״ כָּאן?', 'הוספה הכנה בסיר חם כדי לתחום למשמעות של בישול.'),
    'hebrew-7-115': ('מָה קָרוֹב בְּמַשְׁמָעוּתוֹ לְ״בִּשֵּׁל״ בַּמִּשְׁפָּט ״הַטַּבָּח בִּשֵּׁל מָרָק בְּסִיר״?', 'נוסף הקשר של בישול אוכל כדי לתחום את המשמעות של הכין.'),
    'hebrew-10-032': ('אֵיזוֹ מִלָּה הֲפוּכָה לְ״פּוֹרֶה״ כְּשֶׁמְּדַבְּרִים עַל שָׂדֶה שֶׁמַּגְדֵּל מַזּוֹן?', 'הניסוח מגביל את התרגיל לפוריות הקרקע.'),
    'hebrew-11-025': ('אִם הָאֹרֶךְ הַמְּדֻיָּק לֹא יָדוּעַ, אֵיזֶה תֵּאוּר מַתְאִים לְאֹרֶךְ בְּעֵרֶךְ?', 'הוגדרה המשמעות של הערכת מדידה. מדויק ומשוער יכולים לתאר אותה הערכה כשהיא קולעת.'),
    'hebrew-12-025': ('אֵיזֶה תֵּאוּר מֵבִיא רַק אֶת הָעִקָּר בְּמָקוֹם לִמְנוֹת אֶת כָּל הַפְּרָטִים?', 'תיאור תמציתי יכול לכלול פרטים. השאלה מגדירה במפורש את מטרת התיאור.'),
    'hebrew-8-013': ('נָשְׁבָה רוּחַ חֲזָקָה. הַמִּטְרִיָּה הִתְהַפְּכָה. מָה הִתְהַפְּכָה?', 'הניסוח קוצר והפועל הותאם לאפשרות הנכונה.'),
}


def hebrew_edits(q, source):
    topic = q['topic']
    j = (int(q['id'].rsplit('-', 1)[1]) - 1) % 8
    if q['id'] in ('hebrew-6-162','hebrew-7-162','hebrew-8-162'):
        i = next(i for i, option in enumerate(q['options']) if unpoint(option) == 'סוף טוב הכל טוב')
        q['options'][i] = 'אַחַת וּלְתָמִיד'
        q['speech']['options'][i] = q['options'][i]
        return [('multiple-answers', 'הוסר פתגם על סוף מוצלח, שיכול גם הוא להתאים לסיפור על התאוששות מתקלה.')], None, None
    if q['id'] == 'hebrew-12-034':
        return [], ('unverifiable', 'לא ניתן לאימות. המקור מצמיד את להסיק למסקנה, והתרגיל דורש קביעה מורפולוגית מדויקת על השורש. לא היה מקור מקומי עצמאי לקביעה זו.'), None
    if q['id'] in ('hebrew-9-067','hebrew-9-115','hebrew-9-147'):
        return [], ('translation', 'מהודר ומקושט מתארים תכונות שונות. התרחיש אינו מבסס את ההחלפה.'), None
    if topic == 'sounds' and unpoint(q['prompt']).split('״')[1][0] in 'אע':
        return [], ('unverifiable', 'לא ניתן לאימות. העיצור הפותח באלף ובעין תלוי במסורת ההגייה, והפריט לא הגדיר מסורת.'), None
    if topic == 'connectives' and q['id'] in ('hebrew-8-020','hebrew-10-019','hebrew-12-019'):
        overlapping = {'hebrew-8-020':'מה צריך לקרות כדי שזה יקרה',
                       'hebrew-10-019':'נגוד', 'hebrew-12-019':'נגוד'}[q['id']]
        i = next(i for i, option in enumerate(q['options']) if unpoint(option) == overlapping)
        q['options'][i] = 'מָה דּוֹמֶה' if q['age'] <= 8 else 'הוֹסָפָה'
        q['speech']['options'][i] = q['options'][i]
        return [('multiple-answers', 'הוחלפה אפשרות שחפפה חלקית לקשר שסומן כנכון.')], None, None
    if q['id'] in HEBREW_PROMPTS:
        prompt, reason = HEBREW_PROMPTS[q['id']]
        replace_he_prompt(q, prompt)
        explanations = {
            'hebrew-7-067':'בַּמִּשְׁפָּט זֶה, הַטַּבָּח הֵכִין מָרָק בְּבִשּׁוּל.',
            'hebrew-7-115':'בַּמִּשְׁפָּט זֶה, הַטַּבָּח הֵכִין אֶת הַמָּרָק בְּבִשּׁוּל.',
            'hebrew-10-032':'בְּשָׂדֶה פּוֹרֶה צְמָחִים גְּדֵלִים הֵיטֵב. שָׂדֶה עָקָר אֵינוֹ מַצְמִיחַ יְבוּל.',
            'hebrew-11-025':'מְשֹׁעָר פֵּרוּשׁוֹ שֶׁנָּתְנוּ מִסְפָּר בְּעֵרֶךְ, בְּלִי לָדַעַת אֶת הָאֹרֶךְ הַמְּדֻיָּק.',
            'hebrew-12-025':'תֵּאוּר תַּמְצִיתִי מְבִיא אֶת הָעִקָּר בְּמְעַט מִלִּים.',
        }
        if q['id'] in explanations:
            q['explanation'] = explanations[q['id']]
            q['speech']['explanation'] = q['explanation']
        return [('wording', reason)], None, None
    if topic == 'proverbs' and unpoint(source['correct']) == 'אין עשן בלי אש':
        return [], ('sensitive-inference', 'הפתגם עלול להציג חשד כמסקנה. הקטע מראה רק שיש מקום לבדיקה.'), None
    if topic == 'editing' and j < 6:
        return [], ('near-duplicate', 'אותו שם עצם, אותו תואר ואותה בחירת התאמה בשאלת ההשלמה המקבילה.'), offset_id(q, 48)
    if topic == 'editing':
        noun = q['options'][q['answer']].split()[0]
        index = (q['answer'] + 1) % 4
        q['options'][index] = f'{noun} {q["options"][q["answer"]]}'
        q['speech']['options'][index] = q['options'][index]
        q['hint'] = 'הַסִּירוּ אֶת הַמִּלָּה שֶׁחוֹזֶרֶת, וְהַתְאִימוּ אֶת שֵׁם הַתֹּאַר.'
        q['speech']['hint'] = q['hint']
        return [('near-duplicate', 'נוסף מסיח שמשאיר את החזרה, כדי לבדוק עריכה בנוסף להתאמת התואר.')], None, None
    if (topic == 'sentence-synonym' and (q['age'] <= 8 or j % 3 != 0)
            or topic == 'context' and q['age'] >= 9 and j % 3 == 0):
        # Context questions and their paraphrases use the same substitution in the same sentence.
        paired = offset_id(q, -80 if topic == 'sentence-synonym' else 80)
        return [], ('near-duplicate', 'אותה החלפה סמנטית באותו משפט בתרגיל המקביל.'), paired
    return [], None, None


def offset_id(question, amount):
    domain, age, serial = question['id'].split('-')
    return f'{domain}-{age}-{int(serial) + amount:0{len(serial)}d}'
