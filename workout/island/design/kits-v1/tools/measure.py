#!/usr/bin/env python3
"""Print the before/after contrast and color difference table from local kit PNGs."""
import argparse
import sys

sys.dont_write_bytecode = True

import numpy as np
from PIL import Image

from atlas import INK, TILE
from body import ROOT
from build import load_catalog
from colors import MODES, compare, rgb

TITLES = ('רגיל', 'פרוטנופיה', 'דאוטרנופיה', 'טריטנופיה', 'אפור')


def table(rows):
    print('| משחק | צמד | ' + ' | '.join(TITLES) + ' |')
    print('| --- | --- | ' + ' | '.join(['---:'] * len(MODES)) + ' |')
    for sport, label, modes in rows:
        print(f'| {sport} | {label} | ' +
              ' | '.join(f'{ratio:.2f}:1 / {delta:.1f}' for ratio, delta in modes.values()) + ' |')


def summarize(a, b):
    return {mode: tuple(float(np.min(v)) for v in values) for mode, values in compare(a, b).items()}


def palette(sport, index, side):
    with Image.open(ROOT / 'textures' / f'{sport}-{index:02}-{chr(97+side)}.png') as image:
        pixels = np.asarray(image.convert('RGB'))[:TILE]
    colors = np.unique(pixels.reshape(-1, 3), axis=0)
    return colors[np.any(colors != rgb(INK[side]), axis=1)]


def measure(catalog):
    rows_before, rows_after = [], []
    for sport, info in catalog['sports'].items():
        label = info['label']
        first, second = (rgb(colors[0]) for colors in catalog['baseline'][sport])
        rows_before.append((label, 'חולצות בסיס', summarize(first, second)))
        for i, (name, *_kits) in enumerate(info['pairs'], 1):
            a, b = (palette(sport, i, side) for side in range(2))
            rows_after.append((label, name, summarize(a[:, None], b[None, :])))
    return rows_before, rows_after


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--check', action='store_true', help='Fail if any after ratio is at or below 3:1.')
    args = p.parse_args()
    before, after = measure(load_catalog())
    print('### לפני\n')
    table(before)
    print('\n### אחרי\n')
    table(after)
    if args.check and any(ratio <= 3 for _, _, modes in after for ratio, _ in modes.values()):
        raise SystemExit('A kit pair is at or below 3:1')


if __name__ == '__main__':
    main()
