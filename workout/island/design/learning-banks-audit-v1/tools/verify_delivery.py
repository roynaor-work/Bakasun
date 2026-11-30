"""Check the delivered files against the pinned input and the recorded decisions."""

from collections import Counter, defaultdict
import argparse
import csv
from fractions import Fraction
import hashlib
import json

from audit import BASE, ROOT, SOURCES, git, prompt_key, source_dir, text_check
from language_rules import exact
from math_rules import numeric_options, solve


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify():
    ledger = [json.loads(line) for line in (ROOT/'verification/questions.jsonl').read_text().splitlines()]
    changes = json.loads((ROOT/'verification/changes.json').read_bytes())
    manifests = json.loads((ROOT/'verification/sources.json').read_bytes())
    decisions = {r['id']:r for r in ledger}
    listed = {r['id']:r for r in changes}
    require(len(ledger) == len(decisions), 'Multiple audit records for one question')
    require(len(changes) == len(listed), 'Multiple change entries for one question')
    require(manifests['base'] == BASE, 'Wrong base in manifest')
    total = {}
    counts = defaultdict(Counter)
    missing_links = 0
    for domain, sha in SOURCES.items():
        data = git('show', f'{sha}:{source_dir(domain)}/data/{domain}.json')
        manifest = manifests['inputs'][domain]
        require(manifest['commit'] == sha and manifest['sha256'] == hashlib.sha256(data).hexdigest(),
                f'{domain} source checksum mismatch')
        before = json.loads(data)
        actual = json.loads((ROOT/f'data/{domain}.json').read_bytes())
        old = {q['id']:q for q in before}
        new = {q['id']:q for q in actual}
        require(len(old) == manifest['records'] == len(before), 'Original count or ID mismatch')
        require(len(new) == len(actual) and set(new) <= set(old), 'Unexpected or duplicate question ID')
        keys = [prompt_key(q['prompt']) for q in actual]
        require(len(keys) == len(set(keys)), f'{domain}: duplicate prompt')
        for q in actual:
            text_check(q)
            item = q['id']
            require(q['domain'] == domain, f'{item}: wrong domain')
            require(len(q['prompt']) <= (120 if q['age'] <= 8 else 300), f'{item}: reading load')
            if domain == 'math':
                numbers = numeric_options(q)
                value = solve(q['prompt'])
                require(len(set(numbers)) == 4 and numbers[q['answer']] == value,
                        f'{item}: numerical answer or distinctness failure')
            else:
                decision = decisions[item]
                key = decision.get('revisedExpected', decision['expected'])
                require(exact(q['options'],key) == [q['answer']], f'{item}: source answer mismatch')
            require(set(q['followUps']) == {'correct','incorrect'}, f'{item}: missing outcome')
            for event, target in q['followUps'].items():
                direction = 1 if event == 'correct' else -1
                def eligible(peer):
                    return (peer['id'] != item and peer['age'] == q['age'] and peer['topic'] == q['topic']
                            and direction * (peer['difficulty'] - q['difficulty']) >= 0)
                if target is None:
                    require(not any(eligible(peer) for peer in actual), f'{item}: eligible follow-up omitted')
                    missing_links += 1
                else:
                    require(target in new and eligible(new[target]), f'{item}: invalid follow-up {target}')
        for item, q in old.items():
            record = decisions[item]
            current = new.get(item)
            outcome = 'removed' if current is None else 'valid' if current == q else 'corrected'
            require(record['outcome'] == outcome, f'{item}: discrepancy in ledger')
            require(all(record[field] == q[field] for field in ('domain','age','topic','difficulty')),
                    f'{item}: discrepancy in original grouping')
            require(record['originalAnswer'] == q['answer'], f'{item}: discrepancy in original key')
            require((item in listed) == (outcome != 'valid'), f'{item}: discrepancy in change list')
            if outcome != 'valid':
                row = listed[item]
                require(row['reasons'] and row['reasons'] == record['reasons'], f'{item}: reason missing')
                if outcome == 'corrected':
                    require(set(row['fields']) == {k for k in q if q[k] != current[k]},
                            f'{item}: changed-field discrepancy')
            if current is not None:
                require(record['finalAnswer'] == current['answer'], f'{item}: discrepancy in final key')
            if record.get('duplicateOf'):
                require(record['duplicateOf'] in new, f'{item}: duplicate counterpart absent')
            for topic in ('*',q['topic']):
                group = counts[q['age'],domain,topic]
                group['reviewed'] += 1
                group[outcome] += 1
                if any(reason['code'] == 'unverifiable' for reason in record['reasons']):
                    group['unverifiable'] += 1
        total[domain] = {'source':len(before),'retained':len(actual)}
    require(sum(d['source'] for d in total.values()) == len(ledger), 'Unknown ledger IDs')
    with (ROOT/'verification/counts.csv').open() as file:
        rows = list(csv.DictReader(file))
    require(len(rows) == len(counts), 'Missing measurement rows')
    for row in rows:
        group = counts.pop((int(row['age']),row['domain'],row['topic']))
        for key in ('reviewed','valid','corrected','removed','unverifiable'):
            require(int(row[key]) == group[key], f'{row}: measurement mismatch')
    require(not counts, 'Extra measurement rows')

    require(solve('חשבו: 1/3 + 1/6.') == Fraction(1,2), 'Fraction regression')
    require(solve('חשבו: 3 + 4 × 5.') == 23, 'Order-of-operations regression')
    require(solve('עגלו את 155 לכפולה הקרובה ביותר של 10. באמצע מעגלים כלפי מעלה.') == 160,
            'Rounding tie regression')
    require(numeric_options({'options':['0.5','1/2','2/4']}) == [Fraction(1,2)] * 3,
            'Equivalent options regression')
    files = [p for p in ROOT.rglob('*') if p.is_file()]
    require(len(files) <= 40 and sum(p.stat().st_size for p in files) <= 15_000_000, 'Package limit')
    prefix = 'workout/island/design/learning-banks-audit-v1/'
    changes_from_base = git('diff','--name-status',BASE,'HEAD').decode().splitlines()
    require(all(line.startswith('A\t' + prefix) for line in changes_from_base), 'Changes outside the task folder')
    return {'banks':total,'ledgerRows':len(ledger),'measurementRows':len(rows),
            'linksWithoutEligibleTarget':missing_links,
            'outcomes':dict(Counter(row['outcome'] for row in ledger)),
            'contentEdits':sum(row['outcome']=='corrected' and set(row['fields']) != {'followUps'} for row in changes),
            'linkOnlyEdits':sum(row['outcome']=='corrected' and row['fields'] == ['followUps'] for row in changes),
            'unverifiableRemoved':sum(any(why['code']=='unverifiable' for why in row['reasons']) for row in ledger)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    output = json.dumps(verify(), ensure_ascii=False, indent=2) + '\n'
    evidence = ROOT/'verification/delivery.json'
    if args.write:
        evidence.write_text(output, encoding='utf-8')
    else:
        require(evidence.read_text(encoding='utf-8') == output, 'Delivery evidence mismatch')
    print(output, end='')


if __name__ == '__main__':
    main()
