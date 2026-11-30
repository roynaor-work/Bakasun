#!/usr/bin/env python3
"""Build the 32 kit atlas PNGs and the offline preview from pinned local bodies."""
import argparse
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True

from PIL import Image

from atlas import PATTERNS, texture
from body import ROOT, build_body, read_body
from colors import MODES, encode, linear, rgb, simulate
from render import ANGLES, FLOOR, HEIGHTS, add_preview, canvas_width, frame, pixels, pose_maps

ROW_COUNT = len(ANGLES) * len(MODES)


def load_catalog():
    return json.loads((ROOT / 'catalog.json').read_text())


def catalog_kits(catalog, sport):
    base = [(*colors, None, number) for colors, number in zip(catalog['baseline'][sport], (7, 4))]
    kits = [kit for pair in catalog['sports'][sport]['pairs'] for kit in pair[1:]]
    return [*base, *kits]


def write_json_script(data):
    js = 'window.KIT_DATA = ' + json.dumps(data, ensure_ascii=False, indent=2)
    (ROOT / 'preview' / 'data.js').write_text(js + ';\n')


def build(catalog, source_dir):
    preview = {'sports': catalog['sports'], 'modes': list(MODES), 'angles': list(ANGLES),
               'heights': list(HEIGHTS), 'rows': {}, 'patterns': {k: label for k, (label, _) in PATTERNS.items()}}
    preview['surfaces'] = {sport: ['#' + encode(simulate(linear(rgb(color)), mode)).tobytes().hex()
                                   for mode in MODES] for sport, color in FLOOR.items()}
    for sport, info in catalog['sports'].items():
        original = read_body(info['model'], source_dir)
        body = build_body(original, info['model'], sport, info['pairs'][0][1][-1])
        before = catalog_kits(catalog, sport)[:2]
        atlases = []
        for index, kit in enumerate(catalog_kits(catalog, sport)[2:]):
            atlas, labels = texture(kit, index % 2)
            atlases.append((atlas, labels))
            pair, side = divmod(index, 2)
            path = ROOT / 'textures' / f'{sport}-{pair+1:02}-{chr(97+side)}.png'
            Image.fromarray(atlas).save(path, optimize=True)
        width = (len(atlases) + len(before)) * canvas_width(max(HEIGHTS))
        sheet = Image.new('RGB', (width, ROW_COUNT * sum(HEIGHTS)))
        row_y = 0
        for height in HEIGHTS:
            w = canvas_width(height)
            preview['rows'][height] = {'width': w, 'y': row_y}
            for angle in ANGLES:
                maps = pose_maps(body, height, angle)
                base = [frame(pose_maps(original, height, angle, legacy_kit=kit), None, None, sport)[0]
                        for kit in before]
                new = [frame(maps, atlas, labels, sport)[0] for atlas, labels in atlases]
                for index, shaded in enumerate([*base, *new]):
                    for mi, mode in enumerate(MODES):
                        add_preview(sheet, index * w, row_y + mi * height, pixels(shaded, mode))
                row_y += len(MODES) * height
        sheet.save(ROOT / 'preview' / f'{sport}.png', optimize=True)
    write_json_script(preview)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--bodies', type=Path, help='Optional local pinned v4 runtime directory. Default: local git objects.')
    build(load_catalog(), p.parse_args().bodies)
