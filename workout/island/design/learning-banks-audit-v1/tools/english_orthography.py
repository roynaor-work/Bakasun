"""Corroborate source English spellings with a locally installed Hunspell dictionary."""

import argparse
from ctypes import CDLL, c_char_p, c_int, c_void_p
from ctypes.util import find_library
import hashlib
import json
from pathlib import Path
import re

from audit import ROOT, sources


def inspect(dictionary):
    _, refs, _ = sources()
    paths = [dictionary.with_suffix(ext) for ext in ('.aff','.dic')]
    library = find_library('hunspell-1.7')
    if library is None or not all(path.is_file() for path in paths):
        raise SystemExit('Requires the locally installed Hunspell 1.7 and en_US dictionary')
    lib = CDLL(library)
    lib.Hunspell_create.argtypes = (c_char_p,c_char_p)
    lib.Hunspell_create.restype = c_void_p
    lib.Hunspell_spell.argtypes = (c_void_p,c_char_p)
    lib.Hunspell_spell.restype = c_int
    lib.Hunspell_destroy.argtypes = (c_void_p,)
    lib.Hunspell_destroy.restype = None
    handle = lib.Hunspell_create(*(str(path).encode() for path in paths))
    if not handle:
        raise SystemExit('Cannot open the local Hunspell dictionary')
    terms = sorted({row['en'] for row in refs['english']['lexicon']})
    try:
        gaps = {}
        checked_tokens = set()
        for term in terms:
            tokens = re.findall(r"[a-z]+(?:'[a-z]+)?", term.casefold())
            if not tokens:
                raise ValueError(term)
            checked_tokens.update(tokens)
            missing = [token for token in tokens if not lib.Hunspell_spell(handle, token.encode())]
            if missing:
                gaps[term] = missing
    finally:
        lib.Hunspell_destroy(handle)
    return {
        'source':'Hunspell en_US installed locally',
        'sha256':{path.name:hashlib.sha256(path.read_bytes()).hexdigest() for path in paths},
        'scope':'Spelling per token. Phrases, definitions and translations are outside this check.',
        'termsChecked':len(terms), 'distinctTokensChecked':len(checked_tokens),
        'termsWithEveryTokenRecognized':len(terms)-len(gaps), 'termsWithUnrecognizedTokens':gaps,
        'bankSpellingEdits':{'warmup':'warm-up'} if 'warmup' in gaps else {},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dictionary', type=Path, default=Path('/usr/share/hunspell/en_US'))
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    result = inspect(args.dictionary)
    content = json.dumps(result, ensure_ascii=False, indent=2) + '\n'
    evidence = ROOT / 'verification/english-orthography.json'
    if args.write:
        evidence.write_text(content, encoding='utf-8')
    elif evidence.read_text(encoding='utf-8') != content:
        raise SystemExit('Local dictionary differs from the recorded run')
    print(content, end='')


if __name__ == '__main__':
    main()
