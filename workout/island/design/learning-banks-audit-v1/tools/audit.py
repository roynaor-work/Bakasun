"""Build or verify the audited packs using only pinned Git objects and local runtimes."""

import argparse
from collections import Counter, defaultdict
from copy import deepcopy
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unicodedata

from edits import ENGLISH_GLOSSES, english_edits, hebrew_edits, math_edits, offset_id
from language_rules import canon, english_exercise_key, english_lexical_index, exact, hebrew_matches
from math_rules import numeric_options, solve, unpoint


ROOT = Path(__file__).resolve().parents[1]
BASE = '6806a715a5507a62b6e07193e89c91b2519187be'
SOURCES = {
    'math': 'b9ab68a518fdb92f135002c419dd0ec26a9a8c36',
    'hebrew': '47c902af69f51a2387f837e96c4f2c37faf0828f',
    'english': 'b10c7381963efd336248bfe771902fd1e6813177',
}
PREFIX = 'workout/island/design/learning-'
FIELDS = {'id','domain','topic','age','difficulty','prompt','options',
          'hint','explanation','answer','speech','followUps'}
ARABIC = re.compile(r'[\u0600-\u06ff\u0750-\u077f\u0870-\u08ff\ufb50-\ufdff\ufe70-\ufeff'
                    r'\U00010e60-\U00010eff\U0001ee00-\U0001eeff]')
SENSITIVE = re.compile(r'\b(?:נשק|רובה|פצצה|נהרג|מתאבד|התאבדות|מלחמה|התעללות|הימור|הימורים|סמים|'
                       r'gun|bomb|suicide|abuse|gambling|drug|war)\b', re.I)


def git(*args):
    return subprocess.check_output(['git', '-C', str(ROOT), *args])


def source_dir(domain):
    return f'{PREFIX}{domain}-bank-v1'


def sources():
    banks = {}
    hashes = {}
    with tempfile.TemporaryDirectory(prefix='learning-originals-') as tmp:
        for domain, revision in SOURCES.items():
            directory = source_dir(domain)
            data = git('show', f'{revision}:{directory}/data/{domain}.json')
            banks[domain] = json.loads(data)
            hashes[domain] = hashlib.sha256(data).hexdigest()
            if domain == 'math':
                continue
            dest = Path(tmp) / domain
            dest.mkdir()
            modules = {'hebrew': ('build','lexicon','passages','language','scenes'),
                       'english': ('lexicon','exercises','rules')}[domain]
            for module in modules:
                code = git('show', f'{revision}:{directory}/tools/{module}.mjs')
                (dest / f'{module}.mjs').write_bytes(code)
        captured = subprocess.check_output(['node', str(ROOT / 'tools/source_reference.mjs'), tmp])
    return banks, json.loads(captured), hashes


def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for item in value:
            yield from strings(item)
    elif isinstance(value, dict):
        for item in value.values():
            yield from strings(item)


def prompt_key(s):
    s = canon(unpoint(s))
    return re.sub(r'[^a-z0-9א-ת▮×+?/%=:−]+', ' ', s).strip()


def option_key(s):
    return canon(unicodedata.normalize('NFC', s)).strip('.,?״"')


def text_check(q):
    if set(q) != FIELDS or q['age'] not in range(6, 13) or q['difficulty'] not in (1,2,3):
        raise ValueError(f'{q["id"]}: fields, age or difficulty')
    speech = q['speech']
    if set(speech) != {'prompt','options','hint','explanation'} or len(speech['options']) != 4:
        raise ValueError(f'{q["id"]}: speech structure')
    for key in ('prompt','hint','explanation'):
        if not q[key].strip():
            raise ValueError(f'{q["id"]}: empty {key}')
    options = q['options']
    if len(options) != 4 or not all(option.strip() for option in options) or len(set(map(option_key, options))) != 4:
        raise ValueError(f'{q["id"]}: options must be four distinct strings')
    if q['domain'] == 'english':
        for segments in [speech['prompt'], speech['hint'], speech['explanation'], *speech['options']]:
            if not segments or not all(set(part) == {'text','lang'} and part['text'].strip()
                                       and part['lang'] in ('he','en-US') for part in segments):
                raise ValueError(f'{q["id"]}: invalid bilingual segments')
    elif not all(isinstance(field, str) and field.strip()
                 for field in [speech['prompt'],speech['hint'],speech['explanation'],*speech['options']]):
        raise ValueError(f'{q["id"]}: invalid Hebrew speech strings')
    if any(ARABIC.search(s) or re.search(r'[!！]', s) for s in strings(q)):
        raise ValueError(f'{q["id"]}: script or punctuation')
    if not isinstance(q['answer'], int) or not 0 <= q['answer'] < 4:
        raise ValueError(f'{q["id"]}: invalid answer index')


def math_duplicate(q, math_bank):
    age, slot = q['age'], int(q['id'].split('-')[-1])
    if 169 <= slot <= 171:
        return offset_id(q, -6)
    if age <= 7 and 46 <= slot <= 48:
        return offset_id(q, -9)
    if 172 <= slot <= 174:
        operands = re.findall(r'\d+', q['prompt'])
        eligible = ('מחלקים ' + operands[0], 'ל־' + operands[1] + ' ')
        for other in math_bank:
            if other['age'] != age or other['topic'] not in ('groups','parts'):
                continue
            prompt = unpoint(other['prompt'])
            if prompt.startswith(eligible[0] + ' ') and eligible[1] in prompt:
                return other['id']
    if q['id'] == 'math-8-101':
        return 'math-8-92'
    return None


def source_label_he(rule):
    return {
        'reading':'passages.mjs', 'rhyme':'language.mjs', 'image':'language.mjs',
        'relation':'language.mjs', 'proverb':'scenes.mjs + language.mjs',
        'punctuation':'RULES.md', 'spelling':'build.mjs', 'onset':'RULES.md + lexicon.mjs',
    }.get(rule, 'lexicon.mjs + RULES.md')


def audit(banks, refs):
    he = refs['hebrew']
    en = refs['english']
    he_index = {(x['age'],x['topic'],canon(x['prompt'])):x for x in he['specs']}
    en_lex = english_lexical_index(en['lexicon'], en['labels'])
    en_ex = {(x['age'],canon(x['prompt'])):x for x in en['exercises']}
    glossary = {x['en']:(x['he'], *ENGLISH_GLOSSES[x['en']]) for x in en['lexicon']
                if x['en'] in ENGLISH_GLOSSES}
    final = {domain:[] for domain in banks}
    ledger = {}
    normalized_prompts = {}
    for domain, bank in banks.items():
        for original in bank:
            text_check(original)
            q = deepcopy(original)
            item_id = q['id']
            if item_id in ledger:
                raise ValueError(f'Duplicate ID {item_id}')
            age, topic, question = q['age'], q['topic'], canon(q['prompt'])
            reading_load = {
                'promptChars':len(q['prompt']),
                'promptWords':len(re.findall(r"[\w]+", unpoint(q['prompt']))),
                'longestOptionWords':max(len(x.split()) for x in q['options']),
            }
            remove = None
            near = None
            reasons = []
            revised_key = None
            pair = None
            if domain == 'math':
                method, source = 'exact-rational', 'displayed prompt'
                expected = solve(q['prompt'])
                options = numeric_options(q)
                if len(set(options)) != 4:
                    remove = ('equivalent-options', 'יש אפשרויות שקולות מבחינה מספרית.')
                matches = [i for i, option in enumerate(options) if option == expected]
                key = str(expected)
                near = math_duplicate(q, bank)
                if near:
                    remove = ('near-duplicate', 'אותה פעולה על אותם נתונים בניסוח מקביל.')
                if not remove:
                    reasons = math_edits(q)
                    revised_key = str(solve(q['prompt']))
                    if numeric_options(q)[q['answer']] != solve(q['prompt']) and q['answer'] in matches:
                        raise ValueError(f'{item_id}: math edit changed the answer without changing its option')
            elif domain == 'hebrew':
                spec = he_index[(age,topic,question)]
                matches, method = hebrew_matches(q, spec, he)
                if not matches:
                    raise ValueError(f'{item_id}: independent rule disagrees with all the source options')
                proof = spec['proof']
                source = f'{source_label_he(proof["rule"])} / {proof["rule"]}'
                if 'global' in proof:
                    source += f' / {proof["global"]+1}'
                key = spec['correct']
                reasons, remove, near = hebrew_edits(q, spec)
            else:
                pair = en_lex.get((age,topic,question))
                exercise = en_ex.get((age,question))
                if pair:
                    row, forward = pair
                    method = 'bilingual-reference'
                    source = f'lexicon.mjs / {age} / {topic} / {row["en"]}'
                    key = row['he' if forward else 'en']
                elif exercise:
                    key, method = english_exercise_key(q, exercise)
                    source = f'exercises.mjs / {age} / {exercise["topic"]} / {item_id}'
                else:
                    raise ValueError(f'{item_id}: no source')
                matches = exact(q['options'], key)
                reasons = english_edits(q, glossary, exercise)
                if pair and pair[1] and pair[0]['en'] in glossary:
                    revised_key = glossary[pair[0]['en']][1]
                if key == 'warmup':
                    revised_key = 'warm-up'
                if item_id == 'english-7-156':
                    revised_key = 'in a tree'
            if len(matches) != 1 and not remove:
                remove = ('unverifiable', 'לא ניתן לאימות. הבדיקה לא מצאה אפשרות מקומית יחידה.')
            if not remove and matches[0] != original['answer']:
                q['answer'] = matches[0]
                reasons.append(('answer-key', 'אינדקס התשובה תוקן לפי החישוב או המקור.'))
            normalized = (domain, age, prompt_key(q['prompt']))
            if not remove and normalized in normalized_prompts:
                near = normalized_prompts[normalized]
                remove = ('duplicate', 'הפרומפט זהה לאחר נרמול רווחים, ניקוד ופיסוק.')
            if not remove:
                normalized_prompts[normalized] = item_id
                text_check(q)
                if revised_key is not None and domain != 'math' and exact(q['options'], revised_key) != [q['answer']]:
                    raise ValueError(f'{item_id}: revised answer missing or ambiguous')
                final[domain].append(q)
            flagged = sorted({x.group(0).lower() for text in strings(original)
                              for x in SENSITIVE.finditer(unpoint(text))})
            ledger[item_id] = {
                'id':item_id, 'domain':domain, 'age':age, 'topic':topic, 'difficulty':q['difficulty'],
                'method':method, 'reference':source, 'expected':key,
                'originalAnswer':original['answer'], 'matchingIndices':matches,
                'originalReadingLoad':reading_load,
                'outcome':'removed' if remove else 'corrected' if reasons else 'valid',
                'reasons':[{'code':code,'reason':why} for code,why in ([remove] if remove else reasons)],
            }
            if flagged:
                ledger[item_id]['sensitiveKeywords'] = flagged
            if near:
                ledger[item_id]['duplicateOf'] = near
            if not remove:
                ledger[item_id]['finalAnswer'] = q['answer']
                if revised_key is not None and revised_key != key:
                    ledger[item_id]['revisedExpected'] = revised_key
    return final, ledger


def repair_links(final, ledger):
    for bank in final.values():
        group = defaultdict(list)
        by_id = {q['id']:q for q in bank}
        for q in bank:
            group[q['age'],q['topic']].append(q)
        for q in bank:
            level = q['difficulty']
            peers = [p for p in group[q['age'],q['topic']] if p['id'] != q['id']]
            for event, direction in [('correct',1),('incorrect',-1)]:
                previous = q['followUps'][event]
                eligible = [p for p in peers if direction * (p['difficulty']-level) >= 0]
                assigned = by_id.get(previous)
                if assigned in eligible:
                    continue
                # Prefer an adjacent level in the requested direction, then same-level review.
                order = sorted(eligible, key=lambda p: (abs(p['difficulty']-(level+direction)),p['id']))
                next_id = order[0]['id'] if order else None
                q['followUps'][event] = next_id
                record = ledger[q['id']]
                record['outcome'] = 'corrected'
                record['reasons'].append({'code':'follow-up',
                    'reason':'קישור ההמשך עודכן לאחר הסרת יעד. ללא יעד מתאים נשמר ערך ריק.',
                    'event':event,'from':previous,'to':next_id})



def emit(final, original, ledger, hashes):
    def json_text(value, indent=None):
        return json.dumps(value, ensure_ascii=False, indent=indent) + '\n'
    outputs = {}
    for domain, bank in final.items():
        outputs[f'data/{domain}.json'] = json_text(bank, 2)
    outputs['verification/questions.jsonl'] = ''.join(json_text(x) for x in ledger.values())
    original_ids = {q['id']:q for bank in original.values() for q in bank}
    final_ids = {q['id']:q for bank in final.values() for q in bank}
    changes = []
    for record in ledger.values():
        item_id = record['id']
        if record['outcome'] == 'valid':
            if original_ids[item_id] != final_ids[item_id]:
                raise ValueError(f'{item_id}: unrecorded edit')
            continue
        change = {key:record[key] for key in ('id','domain','age','topic','outcome','reasons')}
        if record['outcome'] == 'corrected':
            before, after = original_ids[item_id], final_ids[item_id]
            change['fields'] = sorted(k for k in FIELDS if before[k] != after[k])
            if not change['fields']:
                raise ValueError(f'{item_id}: recorded edit without a change')
        if 'duplicateOf' in record:
            change['duplicateOf'] = record['duplicateOf']
            if change['duplicateOf'] not in final_ids:
                raise ValueError(f'{item_id}: duplicate counterpart was removed')
        changes.append(change)
    outputs['verification/changes.json'] = json_text(changes, 2)
    counts = defaultdict(Counter)
    for record in ledger.values():
        age, domain, topic = (record[k] for k in ('age','domain','topic'))
        for grouping in [(age,domain,'*'),(age,domain,topic)]:
            counts[grouping]['reviewed'] += 1
            counts[grouping][record['outcome']] += 1
            if any(r['code'] == 'unverifiable' for r in record['reasons']):
                counts[grouping]['unverifiable'] += 1
    file = io.StringIO()
    writer = csv.writer(file, lineterminator='\n')
    columns = ['reviewed','valid','corrected','removed','unverifiable']
    writer.writerow(['age','domain','topic',*columns])
    for grouping, values in sorted(counts.items()):
        writer.writerow([*grouping,*(values[c] for c in columns)])
    outputs['verification/counts.csv'] = file.getvalue()
    outputs['verification/sources.json'] = json_text({
        'base':BASE, 'inputs':{domain:{'commit':sha, 'sha256':hashes[domain],
                                       'records':len(original[domain])}
                               for domain, sha in SOURCES.items()}
    }, 2)
    return outputs


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='regenerate the three banks and audit evidence')
    args = parser.parse_args()
    banks, refs, hashes = sources()
    final, ledger = audit(banks, refs)
    repair_links(final, ledger)
    outputs = emit(final, banks, ledger, hashes)
    for path, contents in outputs.items():
        target = ROOT / path
        encoded = contents.encode('utf-8')
        if args.write:
            target.parent.mkdir(exist_ok=True, parents=True)
            target.write_bytes(encoded)
        elif target.read_bytes() != encoded:
            sys.exit(f'{path}: differs from the reproducible audit')
    print('Reviewed:', len(ledger), 'outcomes:', dict(Counter(row['outcome'] for row in ledger.values())))
    print('Retained:', {d:len(bank) for d,bank in final.items()})
    print('Reference methods:', dict(Counter(row['method'] for row in ledger.values())))


if __name__ == '__main__':
    main()
