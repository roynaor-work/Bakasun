#!/usr/bin/env python3
"""Verify local GLBs, published texels and projected kit/number legibility at 48 px."""
import argparse
from itertools import product
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True

import numpy as np
from PIL import Image

from atlas import INK, SIZE, texture
from body import Body, ROOT, read_body
from build import load_catalog
from colors import LUMA, MODES, compare, linear, rgb
from measure import measure
from render import ANGLES, HEIGHTS, canvas_width, frame, pixels, pose_maps, shrink

HEIGHT = HEIGHTS[0]


def verify_body(role, original, adapted):
    assert adapted.doc['skins'][0]['joints'] == original.doc['skins'][0]['joints']
    assert adapted.doc['nodes'] == original.doc['nodes']
    assert np.array_equal(adapted.array(adapted.doc['skins'][0]['inverseBindMatrices']),
                          original.array(original.doc['skins'][0]['inverseBindMatrices']))
    assert (ROOT / 'models' / adapted.doc['images'][0]['uri']).is_file()
    statistics = []
    for source_mesh, atlas_mesh in zip(original.doc['meshes'], adapted.doc['meshes'], strict=True):
        src, = source_mesh['primitives']
        attr = src['attributes']
        faces = original.array(src['indices']).reshape(-1, 3)
        regions = original.array(attr['_REGION']).ravel()[faces[:, 0]]
        codes = original.array(attr['_SEG']).ravel()[faces[:, 0]]
        number = (codes >= 1) & (codes <= 42)
        garment = np.isin(regions, [1, 2, 3, 8])
        expected = [faces[~number & ~garment], faces[~number & garment]]
        for i, part in enumerate(atlas_mesh['primitives']):
            new_idx = adapted.array(part['indices']).ravel()
            old_idx = expected[i].ravel()
            assert len(new_idx) == len(old_idx)
            for key in ('POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0', '_REGION', '_SEG'):
                actual = adapted.array(part['attributes'][key])[new_idx]
                assert np.array_equal(actual, original.array(attr[key])[old_idx]), (role, key)
            for new_target, old_target in zip(part['targets'], src['targets'], strict=True):
                assert np.array_equal(adapted.array(new_target['POSITION'])[new_idx],
                                      original.array(old_target['POSITION'])[old_idx]), role
            if i == 1:
                uv = adapted.array(part['attributes']['TEXCOORD_0'])[new_idx].reshape(-1, 3, 2)
                assert (uv > 0).all() and (uv < 1).all()
                tile = (uv * 2).astype(int)
                assert np.all(tile == tile[:, :1])
        statistics.append({'lod': atlas_mesh['extras']['lod'], 'meshTriangles': sum(len(f) for f in expected),
                           'legacyNumberTrianglesRemoved': int(number.sum()), 'atlasTriangles': len(expected[1])})
    return statistics


def contrast(a, b):
    y1, y2 = linear(a) @ LUMA, linear(b) @ LUMA
    return (np.maximum(y1, y2) + .05) / (np.minimum(y1, y2) + .05)


def ink_measure(shaded, blank, semantic, mode):
    drawn, bare = pixels(shaded, mode), pixels(blank, mode)
    ratios = contrast(drawn, bare)
    solid = shrink(semantic == 3) >= .65
    readable = solid & (ratios >= 3)
    rows, columns = np.nonzero(readable)
    return {'rows': int(np.unique(rows).size), 'columns': int(np.unique(columns).size),
            'visibleCorePixels': int(readable.sum()),
            'coreMedianRatio': float(np.median(ratios[solid])) if solid.any() else 0}


def minima(rows):
    return {key: min(row[key] for row in rows) for key in rows[0]}


def verify_sport(sport, pairs, original, body):
    samples = []
    for pair_index, (name, *kits) in enumerate(pairs, 1):
        loaded = []
        for side, kit in enumerate(kits):
            path = ROOT / 'textures' / f'{sport}-{pair_index:02}-{chr(97 + side)}.png'
            with Image.open(path) as opened:
                assert opened.mode == 'RGB' and opened.size == (SIZE, SIZE)
                decoded = np.array(opened)
            generated, labels = texture(kit, side)
            assert np.array_equal(decoded, generated), path
            blank, blank_labels = texture([*kit[:3], None], side)
            loaded.append((decoded, labels, blank, blank_labels))
        samples.append((name, kits, loaded))

    records = {name: [] for name, *_ in pairs}
    preview = np.array(Image.open(ROOT / 'preview' / f'{sport}.png'))
    width = canvas_width(HEIGHT)
    baseline = []
    for lod, (view_index, view) in product((0, 1), enumerate(ANGLES)):
        maps = pose_maps(body, HEIGHT, view, lod)
        for pair_index, (label, kits, loaded) in enumerate(samples, 1):
            a, b = [frame(maps, atlas, mask, sport) for atlas, mask, _, _ in loaded]
            plain = [frame(maps, atlas, mask, sport) for _, _, atlas, mask in loaded]
            core = shrink(np.isin(a[1], [1, 2]) & np.isin(b[1], [1, 2])) == 1
            pattern = float(shrink((plain[0][1] == 2) ^ (plain[1][1] == 2)).sum())
            assert core.sum() >= 25 and pattern >= 15, (sport, label, lod, view)
            mode_data = {}
            for mode_index, mode in enumerate(MODES):
                rendered = [pixels(shaded, mode) for shaded, _ in (a, b)]
                if lod == 0:
                    y = (view_index * len(MODES) + mode_index) * HEIGHT
                    for side, data in enumerate(rendered):
                        x = (pair_index * 2 + side) * width
                        assert np.array_equal(data, preview[y:y + HEIGHT, x:x + width]), (sport, label, view, mode)
                ratio = float(np.min(contrast(rendered[0][core], rendered[1][core])))
                assert ratio > 3, (sport, label, lod, view, mode, ratio)
                glyphs = [ink_measure(shaded, blank, mask, mode)
                          for (shaded, mask), (blank, _) in zip((a, b), plain, strict=True)]
                for kit, glyph in zip(kits, glyphs, strict=True):
                    assert glyph['rows'] >= 5 and glyph['columns'] >= 3 and glyph['visibleCorePixels'] >= 10, (sport, label, kit[-1], lod, view, mode, glyph)
                    assert glyph['coreMedianRatio'] >= 4.5, (sport, label, lod, view, mode, glyph)
                mode_data[mode] = {'renderedShirtRatio': ratio, 'numbers': glyphs}
            records[label].append({'lod': lod, 'view': view, 'coreShirtPixels': int(core.sum()),
                                   'patternDifferencePxEquivalent': pattern, 'modes': mode_data})
        if lod == 0:
            for side, (palette, number) in enumerate(zip(load_catalog()['baseline'][sport], (7, 4), strict=True)):
                kit = (*palette, None, number)
                shade, mask = frame(pose_maps(original, HEIGHT, view, legacy_kit=kit), None, None, sport)
                for mode_index, mode in enumerate(MODES):
                    y, x = (view_index * len(MODES) + mode_index) * HEIGHT, side * width
                    assert np.array_equal(pixels(shade, mode), preview[y:y + HEIGHT, x:x + width])
                baseline.append({'view': view, 'number': number, 'rows': int((shrink(mask == 3) >= .65).any(axis=1).sum())})
    return records, baseline


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--bodies', type=Path, help='Optional local pinned v4 model directory.')
    args = p.parse_args()
    catalog = load_catalog()
    _, after = measure(catalog)
    assert len(after) == 16 and all(len(info['pairs']) == 8 for info in catalog['sports'].values())
    swatch_floor = min(ratio for _, _, modes in after for ratio, _ in modes.values())
    assert swatch_floor > 3
    prisms, all_records, basics = {}, {}, {}
    for sport, info in catalog['sports'].items():
        original = read_body(info['model'], args.bodies)
        body = Body((ROOT / 'models' / f"{info['model']}.glb").read_bytes())
        prisms[sport] = verify_body(info['model'], original, body)
        all_records[sport], basics[sport] = verify_sport(sport, info['pairs'], original, body)
    cases = [case for records in all_records.values() for samples in records.values() for case in samples]
    modes = [measure for case in cases for measure in case['modes'].values()]
    glyphs = [glyph for m in modes for glyph in m['numbers']]
    kit_inks = [compare(rgb(INK[side]), rgb(color))
                for info in catalog['sports'].values() for pair in info['pairs'] for side, kit in enumerate(pair[1:])
                for color in kit[:2]]
    gray_pattern = [float(compare(rgb(kit[0]), rgb(kit[1]))['gray'][0])
                    for info in catalog['sports'].values() for pair in info['pairs'] for kit in pair[1:]]
    summary = {'pairModeChecks': len(modes), 'projectedNumberModeChecks': len(glyphs),
               'minTextureRatio': swatch_floor,
               'minRenderedShirtRatio': min(m['renderedShirtRatio'] for m in modes),
               'minRenderedByMode': {mode: min(case['modes'][mode]['renderedShirtRatio'] for case in cases) for mode in MODES},
               'minGrayPatternRatioInTexture': min(gray_pattern),
               'minPatternDifferencePxEquivalent': min(case['patternDifferencePxEquivalent'] for case in cases),
               'minInkSwatchRatio': min(float(ratio) for entry in kit_inks for ratio, _ in entry.values()),
               'minNumberMetrics': minima(glyphs)}
    results = {'heightPx': HEIGHT, 'summary': summary, 'bodies': prisms, 'baselineGlyphs': basics, 'pairs': all_records}
    (ROOT / 'verification' / 'measurements.json').write_text(json.dumps(results, indent=2, ensure_ascii=False) + '\n')
    print(json.dumps(summary, indent=2))


if __name__ == '__main__':
    main()
