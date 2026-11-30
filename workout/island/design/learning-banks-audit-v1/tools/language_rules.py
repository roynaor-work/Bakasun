"""Question-to-source correspondence, with separate rules for closed grammar cases."""

import re
import unicodedata
from math_rules import unpoint


def canon(text):
    return ' '.join(unicodedata.normalize('NFC', text).replace('’', "'").casefold().split())


def letter_key(text):
    return unpoint(text).translate(str.maketrans('ךםןףץ', 'כמנפצ'))


def onset(text):
    match = re.match(r'[א-ת][\u0591-\u05c7]*', text)
    if match is None:
        raise ValueError(text)
    cluster = match[0]
    letter = cluster[0]
    if letter in 'בכפ':
        return {'ב': ('v', 'b'), 'כ': ('kh', 'k'), 'פ': ('f', 'p')}[letter]['ּ' in cluster]
    if letter == 'ש':
        return 's' if 'ׂ' in cluster else 'sh'
    return {'א':'vowel', 'ע':'vowel', 'ח':'kh', 'ט':'t', 'ת':'t', 'ס':'s', 'ק':'k'}.get(letter, letter)


def hebrew_matches(question, topic_source, references):
    options = question['options']
    rule = topic_source['proof']['rule']
    prompt = question['prompt']
    plain = unpoint(prompt)
    proof = topic_source['proof']
    match rule:
        case 'punctuation':
            if 'הסימן' in plain or 'איזה סימן חסר' in plain:
                key = 'סימן שאלה'
            elif 'מפריד' in plain:
                key = 'פסיק'
            elif 'הפרוט' in plain:
                key = 'נקודתים'
            else:
                key = 'נקדה'
            return [i for i, option in enumerate(options) if unpoint(option) == key], 'reading-rule'
        case 'onset':
            lead = onset(prompt.split('״')[1])
            return [i for i, option in enumerate(options) if onset(option) == lead], 'phonology-rule'
        case 'letter':
            word = letter_key(prompt.split('״')[1])
            char = word[-1] if 'האחרונה' in plain else word[0]
            letters = 'אבגדהוזחטיכלמנסעפצקרשת'
            key = references['letterNames'][letters.index(char)]
            return exact(options, key), 'alphabet-rule'
        case 'sort':
            ordered = sorted(options, key=letter_key)
            return exact(options, ordered[-1 if 'אחרון' in plain else 0]), 'alphabet-rule'
        case 'reading':
            return exact(options, topic_source['correct']), 'passage'
        case 'rhyme':
            endings = {canon(row['mate']): row['ending'] for row in references['rhymes']}
            expected = references['rhymes'][proof['global']]['ending']
            return [i for i, option in enumerate(options)
                    if endings.get(canon(option)) == expected], 'rhyme-reference'
        case _:
            return exact(options, topic_source['correct']), 'authored-language-reference'


def exact(options, key):
    return [i for i, option in enumerate(options) if canon(option) == canon(key)]


PAST = dict(go='went', eat='ate', see='saw', take='took', write='wrote',
            bring='brought', find='found')
PLURAL = dict(child='children', tooth='teeth', foot='feet', mouse='mice', goose='geese')
COMPARATIVE = dict(good='better', bad='worse', big='bigger', hot='hotter', thin='thinner')
OPPOSITES = dict(hot='cold', big='small', up='down', happy='sad', old='new', fast='slow',
                 long='short', wet='dry', day='night', open='closed', full='empty',
                 clean='dirty', near='far', early='late', strong='weak', heavy='light',
                 wide='narrow', safe='dangerous', easy='difficult', quiet='noisy', deep='shallow')


def regular(word, suffix, endings=()):
    if re.search(r'[^aeiou]y$', word):
        return word[:-1] + {'s':'ies', 'ed':'ied', 'er':'ier'}[suffix]
    if word.endswith('e') and suffix in ('er', 'ed'):
        return word + suffix[1:]
    if word.endswith(endings):
        return word + 'es'
    return word + suffix


def english_exercise_key(question, ref):
    prompt = question['prompt']
    rule = ref['rule']
    kind = rule['kind']
    match kind:
        case 'to_be':
            subject = prompt.split(': ', 1)[1].split(' ___')[0]
            if subject == 'I':
                return 'am', 'grammar-rule'
            plural = {'You', 'We', 'They', 'The cats', 'My friends', 'My brother and I',
                      'The children', 'The two teams'}
            return ('are' if subject in plural else 'is'), 'grammar-rule'
        case 'present_simple':
            subject = prompt.split(': ', 1)[1].split(' ___')[0].lower()
            verb = rule['verb']
            if rule['negative']:
                return ('does not' if subject in ('he', 'she', 'it') else 'do not'), 'grammar-rule'
            if subject not in ('he', 'she', 'it'):
                return verb, 'grammar-rule'
            return ('has' if verb == 'have' else regular(verb, 's', ('s','sh','ch','x','z','o'))), 'grammar-rule'
        case 'past_simple':
            word = rule['verb']
            return PAST.get(word, regular(word, 'ed')), 'grammar-rule'
        case 'plurals':
            word = prompt.rsplit(' ', 1)[-1].rstrip('?')
            return PLURAL.get(word, regular(word, 's', ('s','sh','ch','x','z'))), 'grammar-rule'
        case 'comparatives':
            word = prompt.split(': ', 1)[0].rsplit(' ', 1)[-1]
            return COMPARATIVE.get(word, regular(word, 'er')), 'grammar-rule'
        case 'articles':
            if '. I like ___ ' in prompt:
                return 'the', 'grammar-rule'
            word = re.search(r'___ ([a-z]+)', prompt)[1]
            consonantal_vowel_letter = {'university','uniform','useful'}
            silent_h = {'hour','honest'}
            vowel = (word in silent_h or
                     (word not in consonantal_vowel_letter and word[0] in 'aeiou'))
            return ('an' if vowel else 'a'), 'grammar-rule'
        case 'opposites':
            return OPPOSITES[rule['word']], 'semantic-reference'
        case 'reading':
            return rule['facts'][rule['ask']], 'passage'
        case 'spelling':
            return rule['word'], 'lexicon'
        case 'prepositions':
            return rule['relation'], 'scenario'
        case 'phrases':
            return rule['completion'], 'scenario'
        case 'sentence':
            return rule['meaning'], 'scenario'
    raise ValueError(kind)


def english_lexical_index(lexicon, labels):
    index = {}
    for age in range(6, 13):
        for topic in labels:
            rows = [row for row in lexicon if row['age'] == age and row['topic'] == topic]
            for i, row in enumerate(rows):
                level = 1 + (3 * i) // len(rows)
                label = labels[topic]
                he, en = row['he'], row['en']
                prompt = [f'בְּנוֹשֵׂא {label}, מָה פֵּרוּשׁ {en}?',
                          f'בְּנוֹשֵׂא {label}, אֵיךְ אוֹמְרִים {he} בְּאַנְגְּלִית?',
                          f'אֵיזֶה אִיּוּת מַתְאִים לְ־{he}?'][level-1]
                key = (age, topic, canon(prompt))
                if key in index:
                    raise ValueError(f'Ambiguous reference key {key}')
                index[key] = (row, level == 1)
    return index
