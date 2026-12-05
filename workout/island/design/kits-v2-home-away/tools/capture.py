#!/usr/bin/env python3
"""Render before/after boards and measure shared garment pixels using pinned CC0 bodies.

SPDX-License-Identifier: CC0-1.0
The projection, Machado matrices and block numerals build on kits-v1 CC0 tools.
The field, court, and fixture composition are original to this package.
"""

import argparse
from functools import lru_cache
import hashlib
from itertools import product
import json
from pathlib import Path
import struct
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
BODY_COMMIT = 'acc90c1da8485b26e8f7ef94063be3d97a4bfba4'
BODY_PATH = 'workout/island/design/athlete-body-v4/runtime'
BODIES = {'soccer': ('soccer', '0213d77f477b616f721143d6a6d012c5b31a41f2'),
          'basketball': ('wing', '2cbbf34a76bb4106127bd9602f41e8e93730503a')}
# Pinned main config.json and hoops-league.mjs, with shorts/socks from athleteKitFor.
BASE = {'soccer': (('#2868ee', '#ffcf69', '#f2f2ee', '#2868ee'), ('#e94d51', '#fff4d9', '#20242c', '#e94d51')),
        'basketball': (('#1446a0', '#ffffff', '#1446a0', '#f4f4f0'), ('#b3122e', '#ffffff', '#b3122e', '#f4f4f0'))}
BASE_KEEPERS = (('#cf9d2e', '#1d2430', '#1d2430', '#cf9d2e'), ('#167b72', '#1d2430', '#1d2430', '#167b72'))
VIEWS = {'front': 0, 'quarter': 30, 'back': 180}
SCALE = 4
HEIGHT = 48
FRAME = (844, 390)
LUMA = np.array([.2126, .7152, .0722])
MATRICES = {
    'protanopia': [[.152286, 1.052583, -.204868], [.114503, .786281, .099216], [-.003882, -.048116, 1.051998]],
    'deuteranopia': [[.367322, .860646, -.227968], [.280085, .672501, .047413], [-.011820, .042940, .968881]],
    'tritanopia': [[1.255528, -.076749, -.178779], [-.078411, .930809, .147602], [.004733, .691367, .303900]],
}
MODES = ('original', *MATRICES, 'gray')
REGION_COLORS = {0: '#ba805f', 4: '#222735', 5: '#e2ddd1', 6: '#f7f2ed',
                 7: '#382920', 9: '#815b3b', 10: '#713f39', 11: '#201c1d',
                 12: '#fff5dd', 13: '#b3aea4'}
SEGMENTS = ('abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg')
DIGITS = (
    ('01110','11011','11011','11011','11011','11011','01110'),
    ('00110','01110','00110','00110','00110','00110','01111'),
    ('11110','00011','00011','01110','11000','11000','11111'),
    ('11110','00011','00011','01110','00011','00011','11110'),
    ('11011','11011','11011','11111','00011','00011','00011'),
    ('11111','11000','11000','11110','00011','00011','11110'),
    ('01111','11000','11000','11110','11011','11011','01110'),
    ('11111','00011','00011','00110','00110','01100','01100'),
    ('01110','11011','11011','01110','11011','11011','01110'),
    ('01110','11011','11011','01111','00011','00011','11110'),
)
FIXTURES = (
    ('saffron', 'cypress'), ('ember', 'amethyst'), ('lagoon', 'pomegranate'),
    ('squall', 'obsidian'), ('obsidian', 'squall'), ('limestone', 'myrtle'),
    ('coral', 'iris'), ('dune', 'fig'), ('glacier', 'copper'),
    ('cypress', 'lagoon'), ('myrtle', 'amethyst'), ('pomegranate', 'saffron'),
)


def linear(srgb):
    v = np.asarray(srgb, dtype=float) / 255
    return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)


@lru_cache(maxsize=None)
def tint(hex_color):
    return linear(list(bytes.fromhex(hex_color.lstrip('#'))))


def simulate(c, mode):
    if mode == 'original':
        return c
    if mode == 'gray':
        return np.repeat((c @ LUMA)[..., None], 3, axis=-1)
    return np.clip(c @ np.array(MATRICES[mode]).T, 0, 1)


def encode(c):
    c = np.clip(c, 0, 1)
    return np.round(255 * np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)).astype(np.uint8)


def shrink(values):
    height, width = values.shape[:2]
    return values.reshape(height // SCALE, SCALE, width // SCALE, SCALE, *values.shape[2:]).mean(axis=(1, 3))


def contrast(a, b):
    ya, yb = linear(a) @ LUMA, linear(b) @ LUMA
    return (np.maximum(ya, yb) + .05) / (np.minimum(ya, yb) + .05)


class Body:
    def __init__(self, data, expected):
        if hashlib.sha1(f'blob {len(data)}\0'.encode() + data).hexdigest() != expected:
            raise ValueError('Body bytes differ from the pinned CC0 GLB')
        magic, version, total, length, tag = struct.unpack_from('<4sIII4s', data)
        if (magic, version, total, tag) != (b'glTF', 2, len(data), b'JSON'):
            raise ValueError('Expected a local GLB 2.0 model')
        self.doc = json.loads(data[20:20 + length])
        self.data = data[28 + length:]

    def array(self, index):
        accessor = self.doc['accessors'][index]
        view = self.doc['bufferViews'][accessor['bufferView']]
        component = np.dtype({5121: 'u1', 5123: '<u2', 5126: '<f4'}[accessor['componentType']])
        width = {'SCALAR': 1, 'VEC3': 3}[accessor['type']]
        return np.ndarray((accessor['count'], width), dtype=component, buffer=self.data,
                          offset=view.get('byteOffset', 0) + accessor.get('byteOffset', 0),
                          strides=(view.get('byteStride', width * component.itemsize), component.itemsize))

    def project(self, height, view, lod, number=None):
        primitive, = self.doc['meshes'][lod]['primitives']
        attr = primitive['attributes']
        positions, normals, colors = (self.array(attr[key]) for key in ('POSITION', 'NORMAL', 'COLOR_0'))
        regions = self.array(attr['_REGION']).ravel()
        segments = self.array(attr['_SEG']).ravel()
        faces = self.array(primitive['indices']).reshape(-1, 3)
        active = {side * 21 + 'abcdefg'.index(char) + 1
                  for side in range(2) for char in SEGMENTS[number]} if number is not None else set()
        angle = np.deg2rad(VIEWS[view])
        c, s = np.cos(angle), np.sin(angle)
        right, forward = np.array([c, 0, -s]), np.array([s, 0, c])
        shape = (height * SCALE, round(height * .49) * SCALE)
        pixels_per_meter = (shape[0] - .1) / self.doc['extras']['canonicalHeightMeters']
        xp = positions @ right * pixels_per_meter + shape[1] / 2
        yp = (self.doc['extras']['canonicalHeightMeters'] + self.doc['extras']['canonicalFloorY'] - positions[:, 1]) * pixels_per_meter
        depth = np.full(shape, -np.inf)
        zp = positions @ forward
        normal_light = .73 + .27 * np.clip(normals @ (forward * .87 + right * -.27 + [0, .41, 0]), 0, 1)
        lighting = np.ones(shape)
        albedo = np.zeros((*shape, 3))
        region_map = np.full(shape, -1)
        cloth_x = np.zeros(shape)
        cloth_y = np.zeros(shape)
        for face in faces:
            code = segments[face[0]]
            digit = 1 <= code <= 42
            if digit and code not in active:
                continue
            x, y, z = xp[face], yp[face], zp[face]
            x0, y0 = max(0, int(np.floor(x.min()))), max(0, int(np.floor(y.min())))
            x1, y1 = min(shape[1], int(np.ceil(x.max()))), min(shape[0], int(np.ceil(y.max())))
            if x0 >= x1 or y0 >= y1:
                continue
            det = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
            if abs(det) < 1e-10:
                continue
            py, px = np.ogrid[y0:y1, x0:x1]
            dx, dy = px + .5 - x[0], py + .5 - y[0]
            b = ((y[2] - y[0]) * dx - (x[2] - x[0]) * dy) / det
            c_weight = ((x[1] - x[0]) * dy - (y[1] - y[0]) * dx) / det
            a = 1 - b - c_weight
            near = a * z[0] + b * z[1] + c_weight * z[2]
            area = np.s_[y0:y1, x0:x1]
            take = (a >= 0) & (b >= 0) & (c_weight >= 0) & (near > depth[area])
            if not take.any():
                continue
            weights = np.stack((a[take], b[take], c_weight[take]), axis=-1)
            depth[area][take] = near[take]
            calibrated = positions[face]
            region = int(regions[face[0]])
            point_y = weights @ calibrated[:, 1]
            lighting[area][take] = weights @ normal_light[face]
            albedo[area][take] = (weights @ colors[face]) * tint(REGION_COLORS.get(region, '#ffffff'))
            region_map[area][take] = 14 if digit else region
            cloth_x[area][take] = (weights @ calibrated[:, 0]) / .24 * (-1 if calibrated[:, 2].mean() < 0 else 1)
            cloth_y[area][take] = (1.41 - point_y) / .50
        return region_map, cloth_x, cloth_y, albedo, lighting


def glyph(x, y, number):
    digits = [np.array([list(row) for row in DIGITS[int(digit)]]) == '1' for digit in str(number)]
    cells = digits[0] if len(digits) == 1 else np.concatenate((digits[0], np.zeros((7, 1), bool), digits[1]), axis=1)
    width = .84 if len(digits) == 1 else 1.35
    u, v = (x / width + .5) * cells.shape[1], (y - .23) / .55 * 7
    bounds = (u >= 0) & (u < cells.shape[1]) & (v >= 0) & (v < 7)
    return bounds & cells[np.clip(v.astype(int), 0, 6), np.clip(u.astype(int), 0, cells.shape[1] - 1)]


def dress(projected, kit, phase):
    regions, x, y, bare, light = projected
    fabric = bare.copy()
    shirt = (regions == 1) | ((regions == 3) & (y < .98))
    shorts = (regions == 2) | ((regions == 3) & (y >= .98))
    base, trim = tint(kit['shirt']), tint(kit['trim'])
    shirt_trim = shirt & ((regions == 3) if phase == 'before' else ((y > .04) & (y < .16) & (np.abs(x) < .47)))
    short_trim = shorts & (regions == 3) if phase == 'before' else np.zeros_like(shorts)
    fabric[shirt] = base
    fabric[shorts] = tint(kit['shorts'])
    fabric[shirt_trim] = trim
    if phase == 'before':
        fabric[short_trim] = base
    if kit['socks']:
        fabric[regions == 8] = tint(kit['socks'])
    blank = fabric.copy()
    digits = ((regions == 14) if phase == 'before' else glyph(x, y, kit['number']) & shirt)
    if phase == 'before':
        blank[digits] = base
    fabric[digits] = trim if phase == 'before' else tint(kit['numberColor'])
    drawn = fabric * light[..., None]
    return drawn, blank * light[..., None], (shirt, shorts, shirt_trim, short_trim, digits, regions >= 0)


def render_pixels(shaded, visible, mode='original', backing=None):
    colors = simulate(shaded, mode).copy()
    if backing is not None:
        colors[~visible] = simulate(tint(backing), mode)
    return np.round(shrink(encode(colors))).astype(np.uint8)


def render_sprite(dressed):
    shaded, _, (_, _, _, _, _, visible) = dressed
    count = shrink(visible)
    colors = shrink(encode(shaded) * visible[..., None]) / np.where(count > 0, count, 1)[..., None]
    return Image.fromarray(np.dstack((np.round(colors), np.round(count * 255))).astype(np.uint8), 'RGBA')


def measure(dressed, sport):
    a, b = dressed
    ratio_masks = {}
    for region, label in enumerate(('shirt', 'shorts')):
        shared = a[2][region] & b[2][region] & ~a[2][4] & ~b[2][4]
        ratio_masks[label] = shrink(shared) == 1
        ratio_masks[label + 'Base'] = shrink(shared & ~a[2][region + 2] & ~b[2][region + 2]) == 1
    backing = '#30564e' if sport == 'soccer' else '#6c4d40'
    samples = {name: int(mask.sum()) for name, mask in ratio_masks.items()}
    readings = {}
    for mode in MODES:
        colors = [render_pixels(shaded, labels[5], mode, backing) for shaded, _, labels in dressed]
        ratios = contrast(*colors)
        numbers = []
        for drawn, (_, blank, labels) in zip(colors, dressed, strict=True):
            bare = render_pixels(blank, labels[5], mode, backing)
            ink = shrink(labels[4]) >= .65
            glyph_ratio = contrast(drawn, bare)
            readable = ink & (glyph_ratio >= 3)
            rows, columns = np.nonzero(readable)
            numbers.append({'rows': len(np.unique(rows)), 'columns': len(np.unique(columns)),
                            'visibleCorePixels': int(readable.sum()),
                            'coreMedianRatio': round(float(np.median(glyph_ratio[ink])), 4) if ink.any() else None})
        readings[mode] = {'minimumRatio': {name: round(float(ratios[mask].min()), 4) if samples[name] else None
                                            for name, mask in ratio_masks.items()}, 'numbers': numbers}
    return {'corePixels': samples, 'modes': readings}


@lru_cache(maxsize=None)
def landscape(sport):
    width, height = 406, 358
    image = Image.new('RGB', (width, height))
    draw = ImageDraw.Draw(image)
    if sport == 'soccer':
        draw.rectangle((0, 0, width, 85), fill='#132c2b')
        for row in range(6):
            y = 10 + row * 11
            draw.rectangle((0, y + 4, width, y + 9), fill=('#244744', '#2a4c44')[row % 2])
            for i in range(29):
                x = (i * 15 + row * 7) % width
                shade = ('#50746a', '#5c7e6a', '#436b64', '#668779')[((i * 3) ^ row) % 4]
                draw.rounded_rectangle((x, y, x + 6, y + 5), radius=2, fill=shade)
        draw.rectangle((0, 74, width, 91), fill='#1d4b40')
        draw.rectangle((0, 91, width, height), fill='#2c6751')
        for i in range(9):
            x = i * 62 - 82
            draw.polygon(((x, 91), (x + 31, 91), (x + 74, height), (x + 17, height)), fill='#35735a')
        line = '#acd1ac'
        draw.polygon(((58, 98), (347, 98), (402, 335), (3, 335)), outline=line, width=2)
        draw.line((12, 227, 393, 227), fill=line, width=2)
        draw.ellipse((162, 207, 243, 247), outline=line, width=2)
        draw.polygon(((125, 98), (280, 98), (295, 149), (111, 149)), outline=line, width=2)
        draw.polygon(((108, 335), (297, 335), (282, 283), (123, 283)), outline=line, width=2)
        draw.line((174, 97, 174, 78, 231, 78, 231, 97), fill='#e1eee0', width=2)
        for x in range(180, 229, 5):
            draw.line((x, 79, x, 97), fill='#76a197')
        for y in range(82, 96, 5):
            draw.line((175, y, 230, y), fill='#76a197')
    else:
        draw.rectangle((0, 0, width, 100), fill='#1b282f')
        for row in range(5):
            y = 8 + row * 15
            draw.rectangle((0, y + 7, width, y + 13), fill='#31434c')
            for i in range(24):
                x = (i * 18 + row * 8) % width
                draw.rounded_rectangle((x, y, x + 8, y + 7), radius=2, fill=('#586672', '#67747d', '#415661')[i % 3])
        draw.rectangle((0, 82, width, 101), fill='#2b414b')
        draw.rectangle((0, 101, width, height), fill='#bd8b5d')
        for i in range(15):
            y = round(99 + i * 11 + i * i * .48)
            draw.rectangle((0, y, width, y + 3), fill=('#c79766', '#b68157', '#cb9b70')[i % 3])
            for x in range((i % 3) * 17, width, 65):
                draw.line((x, y, x + 1, y + 10), fill='#ab7952')
        court = '#ecd5b5'
        draw.polygon(((56, 106), (349, 106), (403, 335), (2, 335)), outline=court, width=2)
        draw.polygon(((168, 106), (238, 106), (254, 189), (152, 189)), fill='#547a76', outline=court, width=2)
        draw.ellipse((151, 166, 255, 212), outline=court, width=2)
        draw.arc((69, 70, 337, 271), 0, 180, fill=court, width=2)
        draw.line((10, 255, 395, 255), fill=court, width=2)
        draw.ellipse((151, 231, 255, 279), outline=court, width=2)
        draw.rectangle((183, 82, 223, 107), fill='#c8d7d6', outline='#e5eeeb', width=2)
        draw.rectangle((196, 90, 210, 102), outline='#748d98')
        draw.ellipse((193, 103, 213, 110), outline='#b6533b', width=2)
    return image.resize(FRAME, Image.Resampling.LANCZOS)


def scene(sport, players, frame_index):
    image = landscape(sport).copy()
    xscale, yscale = FRAME[0] / 406, FRAME[1] / 358
    players = [(round(x * xscale), round(y * yscale), sprite) for x, y, sprite in players]
    shadows = Image.new('RGBA', image.size)
    draw = ImageDraw.Draw(shadows)
    for x, y, sprite in players:
        rx = round(sprite.width * .55)
        draw.ellipse((x - rx, y - 4, x + rx, y + 5), fill=(12, 21, 21, 96))
    blurred_shadows = shadows.filter(ImageFilter.GaussianBlur(3))
    image.paste(blurred_shadows, (0, 0), blurred_shadows)
    for x, y, sprite in sorted(players, key=lambda player: player[1]):
        image.paste(sprite, (x - sprite.width // 2, y - sprite.height), sprite)
    draw = ImageDraw.Draw(image)
    bx, by = round((200 + (frame_index % 3 - 1) * 18) * xscale), round(255 * yscale)
    if sport == 'soccer':
        draw.ellipse((bx - 8, by - 2, bx + 9, by + 5), fill='#275740')
        draw.ellipse((bx - 6, by - 10, bx + 6, by + 2), fill='#f4edda', outline='#213631', width=2)
        draw.regular_polygon((bx, by - 4, 2.8), 5, fill='#243d38')
    else:
        draw.ellipse((bx - 8, by - 2, bx + 9, by + 5), fill='#966345')
        draw.ellipse((bx - 6, by - 10, bx + 6, by + 2), fill='#ef9b50', outline='#683c2b', width=2)
        draw.line((bx - 5, by - 4, bx + 5, by - 4), fill='#683c2b')
        draw.arc((bx - 3, by - 9, bx + 3, by + 1), 0, 360, fill='#683c2b')
    return image


def old_kit(shirt, trim, shorts, socks, number):
    return {'shirt': shirt, 'trim': trim, 'number': number, 'shorts': shorts, 'socks': socks}


def read_body(sport, source_dir):
    role, blob = BODIES[sport]
    if source_dir is None:
        data = subprocess.check_output(['git', '-C', str(ROOT), 'show', f'{BODY_COMMIT}:{BODY_PATH}/{role}.glb'])
    else:
        data = (source_dir / f'{role}.glb').read_bytes()
    return Body(data, blob)


def resolve_fixtures():
    # Execution through Node keeps the published resolver authoritative for the captures.
    script = '''
import { TEAM_BY_ID } from './teams.mjs';
import { resolveKits } from './resolve-kits.mjs';
const fixtures = JSON.parse(process.argv[1]);
const sports = ['soccer', 'basketball'];
const samples = Object.fromEntries(sports.map(sport => [sport, fixtures.map(([a,b]) => ({
  homeId:a, awayId:b, homeName:TEAM_BY_ID[a].name, awayName:TEAM_BY_ID[b].name,
  ...resolveKits(a,b,sport)
}))]));
console.log(JSON.stringify(samples));
'''
    return json.loads(subprocess.check_output(['node', '--input-type=module', '-e', script, json.dumps(FIXTURES)], cwd=ROOT))


def compare_fixtures(bodies_dir):
    output = ROOT / 'verification'
    output.mkdir(exist_ok=True)
    cases = resolve_fixtures()
    result = {'modelCommit': BODY_COMMIT, 'dimensions': list(FRAME), 'projectedHeightPx': HEIGHT,
              'samplesPerPixel': SCALE ** 2, 'sports': {}}
    for sport, fixtures in cases.items():
        print(f'Rendering {sport}', flush=True)
        body = read_body(sport, bodies_dir)
        projection = lru_cache(maxsize=None)(body.project)
        result['sports'][sport] = []
        baseline = [old_kit(*colors, number) for colors, number in zip(BASE[sport], (7, 4), strict=True)]
        baseline_readings = []
        for angle, lod in product(VIEWS, (0, 1)):
            dressed = [dress(projection(HEIGHT, angle, lod, kit['number']), kit, 'before') for kit in baseline]
            baseline_readings.append({'phase': 'before', 'view': angle, 'lod': lod, **measure(dressed, sport)})
        for index, fixture in enumerate(fixtures, 1):
            filenames = {phase: f'{sport}-{index:02}-{phase}.png' for phase in ('before', 'after')}
            report = {key: fixture[key] for key in ('homeId', 'awayId', 'homeName', 'awayName', 'awayChoice')}
            report.update(frames=filenames, measurements=baseline_readings.copy())
            kits = [fixture['home'], fixture['away']]
            for angle, lod in product(VIEWS, (0, 1)):
                dressed = [dress(projection(HEIGHT, angle, lod), kit, 'after') for kit in kits]
                report['measurements'].append({'phase': 'after', 'view': angle, 'lod': lod, **measure(dressed, sport)})
            view = tuple(VIEWS)[(index - 1) % len(VIEWS)]
            for phase, kits in (('before', baseline), ('after', [fixture['home'], fixture['away']])):
                xys = [(122, 275, 112, view), (280, 275, 112, view)]
                if sport == 'soccer':
                    xys += [(67, 180, 65, 'quarter'), (338, 180, 65, 'quarter')]
                    keepers = [old_kit(*colors, 1) for colors in BASE_KEEPERS] if phase == 'before' else [fixture['keepers']['home'], fixture['keepers']['away']]
                    kits = [*kits, *keepers]
                sprites = []
                for (x, y, height, facing), kit in zip(xys, kits, strict=True):
                    pose = projection(height, facing, 0, kit['number'] if phase == 'before' else None)
                    sprites.append((x, y, render_sprite(dress(pose, kit, phase))))
                scene(sport, sprites, index).save(output / filenames[phase], optimize=True)
            result['sports'][sport].append(report)
    payload = json.dumps(result, ensure_ascii=False, separators=(',', ':'))
    (output / 'render-measurements.json').write_text(payload + '\n', encoding='utf-8')
    print(f"Wrote {2 * sum(map(len, cases.values()))} frames at {FRAME[0]}×{FRAME[1]} plus pixel readings")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--bodies', type=Path, help='Directory containing the pinned original soccer.glb and wing.glb')
    compare_fixtures(parser.parse_args().bodies)
