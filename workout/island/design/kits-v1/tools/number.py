#!/usr/bin/env python3
"""Generate a local variants atlas with a selected jersey number from 0 to 99."""
import argparse
from pathlib import Path
import sys

sys.dont_write_bytecode = True

from PIL import Image

from atlas import texture
from build import load_catalog

p = argparse.ArgumentParser(description=__doc__)
p.add_argument('sport', choices=('soccer', 'hoops'))
p.add_argument('pair', type=int, choices=range(1, 9))
p.add_argument('side', choices=('a', 'b'))
p.add_argument('number', type=int)
p.add_argument('output', type=Path)
args = p.parse_args()
if not 0 <= args.number <= 99:
    p.error('number must be between 0 and 99')
side = ord(args.side) - ord('a')
kit = load_catalog()['sports'][args.sport]['pairs'][args.pair - 1][side + 1]
atlas, _ = texture([*kit[:3], args.number], side)
Image.fromarray(atlas).save(args.output, format='PNG', optimize=True)
