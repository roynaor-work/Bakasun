"""Draw the original island illustrations with Pillow. No input images or fonts."""
from dataclasses import dataclass
import json
import math
from pathlib import Path
import random

from PIL import Image, ImageChops, ImageColor, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
WIDTH, HEIGHT, SCALE = 1440, 840, 2
ROAD_Z = 6.0
COAST = [(0, 4), (1.3, 2.1), (3.6, .65), (7, 0), (12.2, .05),
         (14.4, 1.05), (16, 3), (17.2, 6.7), (17.2, 9.4),
         (15.6, 12), (13.7, 13.4), (10.1, 14.45), (5.1, 14.35),
         (2.4, 13), (.75, 10.55), (-.15, 7.5)]
CREAM = '#fff0cd'
INK = '#253b49'
ROOF = '#b55043'
WALL = '#f0cf98'
POOL = '#62bec5'


@dataclass(frozen=True)
class Palette:
    sky: str
    horizon: str
    water: str
    deep: str
    sun: str
    hills: str
    grass: str
    foliage: str
    rock: str
    accent: str
    windows: str


PALETTES = [
    Palette('#8bbdd0', '#fff0ce', '#66aaa7', '#398690', '#fff2bd', '#7dabb1',
            '#9caa63', '#476c51', '#916d58', '#c3704f', '#416872'),
    Palette('#6bb9d6', '#faefd9', '#65acb5', '#277b98', '#fff3be', '#6fa8bb',
            '#a7b969', '#4e7d50', '#946d53', '#cb665d', '#416a7b'),
    Palette('#73a6cc', '#f7e1cb', '#60a0b5', '#326d94', '#ffe4a5', '#7c9db1',
            '#9ca964', '#47755e', '#8e6b61', '#dc8155', '#496479'),
    Palette('#6376a9', '#fac8a3', '#597c9e', '#344c79', '#ffe1a1', '#8985a8',
            '#85985f', '#4a695f', '#7c625c', '#dc9671', '#ffe4a0'),
    Palette('#303b73', '#c99b9d', '#58638b', '#293f65', '#ffe5bb', '#6d7297',
            '#7d9066', '#3b625e', '#705c66', '#92ddd3', '#ffdd91'),
]
STAGES = [
    ('village', 'כפר קטן', 0, 'גגות חרס, שדות וספרייה קטנה', 'library'),
    ('town', 'עיירה', 3, 'בית ספר, גינת משחקים ורחבת מכולת', 'school'),
    ('city', 'עיר', 6, 'נמל פעיל, מגדלור ובתים רב־קומתיים', 'lighthouse'),
    ('large-city', 'עיר גדולה', 12, 'תחנת רכבת, מוזיאון ושדרות', 'station'),
    ('metropolis', 'מטרופולין', 18, 'היכל תרבות, טיילת מוארת ומגדלים', 'theatre'),
]


def mix(a, b, amount):
    a = ImageColor.getrgb(a) if isinstance(a, str) else a
    b = ImageColor.getrgb(b) if isinstance(b, str) else b
    return tuple(round(x + (y - x) * amount) for x, y in zip(a, b))


def project(x, z, h=0):
    return (704 + (x - z) * 45, 226 + (x + z) * 17 - h)


def blank():
    return Image.new('RGBA', (WIDTH * SCALE, HEIGHT * SCALE))


class Drawing:
    def __init__(self, image):
        self.draw = ImageDraw.Draw(image)

    @staticmethod
    def points(points):
        return [(round(x * SCALE), round(y * SCALE)) for x, y in points]

    def poly(self, points, color):
        self.draw.polygon(self.points(points), fill=color)

    def line(self, points, color, width=1):
        self.draw.line(self.points(points), fill=color, width=max(1, round(width * SCALE)), joint='curve')

    def ellipse(self, x, y, w, h, color):
        self.draw.ellipse(self.points([(x - w / 2, y - h / 2), (x + w / 2, y + h / 2)]), fill=color)

    def plane(self, points, color, height=0):
        self.poly([project(x, z, height) for x, z in points], color)

    def strip(self, x, z, w, d, color, h=0):
        self.plane([(x, z), (x + w, z), (x + w, z + d), (x, z + d)], color, h)

    def edge(self, points, color, width=1):
        self.line([project(*point) for point in points], color, width)


def backdrop(palette, index):
    image = blank()
    d = Drawing(image)
    for y in range(HEIGHT * SCALE):
        height = y / SCALE
        if height < 248:
            color = mix(palette.sky, palette.horizon, (height / 248) ** 1.18)
        else:
            color = mix(palette.water, palette.deep, ((height - 248) / 592) ** .75)
        d.draw.line([(0, y), (WIDTH * SCALE, y)], fill=color)

    rng = random.Random(200)
    if index == 4:
        for _ in range(92):
            x, y = rng.uniform(0, WIDTH), rng.uniform(0, 178)
            d.ellipse(x, y, rng.choice([1, 1.5, 2.5]), 1.5, mix(palette.sky, CREAM, rng.uniform(.18, .68)))
    sun_x, sun_y = (331, 119) if index < 3 else (309, 157)
    atmosphere = mix(palette.sky, palette.horizon, (sun_y / 248) ** 1.18)
    d.ellipse(sun_x, sun_y, 156, 156, mix(atmosphere, palette.sun, .20))
    d.ellipse(sun_x, sun_y, 126, 126, mix(atmosphere, palette.sun, .45))
    d.ellipse(sun_x, sun_y, 101, 101, palette.sun)
    for x, y, w in [(55, 120, 210), (460, 84, 134), (570, 155, 169), (1102, 93, 235), (1382, 147, 234)]:
        cloud = mix(palette.sky, palette.horizon, .77)
        d.ellipse(x, y, w, 6, cloud)
        d.ellipse(x - w * .21, y - 7, w * .38, 12, cloud)
        d.ellipse(x + w * .09, y + 6, w * .61, 3, mix(cloud, palette.sky, .22))

    ridges = [
        [(-20, 209), (39, 193), (82, 194), (127, 176), (156, 181), (202, 210), (243, 204), (328, 231), (438, 242)],
        [(797, 246), (912, 219), (991, 213), (1030, 186), (1069, 178), (1140, 206), (1182, 199), (1211, 215), (1295, 222), (1370, 197), (1450, 212)],
    ]
    for ridge in ridges:
        left, right = ridge[0][0], ridge[-1][0]
        d.poly(ridge + [(right, 249), (left, 249)], mix(palette.hills, palette.horizon, .33))
        front = [(x, 248 - (248 - y) * (0.50 + 0.11 * math.sin(x))) for x, y in ridge]
        d.poly(front + [(right, 249), (left, 249)], palette.hills)
    d.line([(0, 248), (WIDTH, 248)], mix(palette.water, palette.horizon, .54), 2)

    for _ in range(475):
        y = rng.uniform(256, HEIGHT)
        x = rng.uniform(-25, WIDTH)
        span = rng.uniform(9, 76) * ((y - 150) / 520)
        lit = abs(x - sun_x) < 140 and y < 441
        tide = mix(palette.water, palette.deep, ((y - 248) / 592) ** .75)
        color = mix(tide, palette.sun if lit else palette.horizon, rng.uniform(.07, .21 if lit else .13))
        d.line([(x, y), (x + span, y)], color, 1 if y < 520 else 1.4)
    for x, y, s in [(454, 183, 1), (479, 192, .7), (1166, 177, .8), (1190, 166, 1)]:
        bird = mix(palette.hills, INK, .56)
        d.line([(x - 7 * s, y - 2 * s), (x - 2 * s, y - 2 * s), (x, y + s),
                (x + 2 * s, y - 2 * s), (x + 7 * s, y - 3 * s)], bird, 1.7)
    return image.convert('RGB')


def terrain(image, palette):
    d = Drawing(image)
    rng = random.Random(27)
    shoreline = [project(x, z) for x, z in COAST]
    anchor = project(8.5, 7)

    def shore(scale, offset):
        return [(anchor[0] + (x - anchor[0]) * scale, anchor[1] + (y - anchor[1]) * scale + offset)
                for x, y in shoreline]

    d.poly(shore(1.11, 37), mix(palette.water, palette.deep, .24))
    d.poly(shore(1.075, 29), mix(palette.water, CREAM, .24))
    d.poly(shore(1.045, 26), mix(palette.water, CREAM, .47))
    for spread in [1.064, 1.093]:
        points = shore(spread, 30)
        for i, (a, b) in enumerate(zip(points, points[1:] + points[:1])):
            if i % 3:
                d.line([a, b], mix(palette.water, CREAM, .58 if spread < 1.08 else .26), 2)

    for i, (a, b) in enumerate(zip(shoreline, shoreline[1:] + shoreline[:1])):
        if not 5 <= i <= 12:
            continue
        color = mix(palette.rock, INK, (i % 4) * .055)
        depth = 26 + i % 3 * 5
        aa, bb = (a[0], a[1] + depth), (b[0], b[1] + depth)
        d.poly([a, b, bb, aa], color)
        d.line([aa, bb], mix(palette.rock, CREAM, .12), 3)
        for mark in range(1, 8):
            t = mark / 8 + rng.uniform(-.035, .035)
            x, y = (a[j] + (b[j] - a[j]) * t for j in (0, 1))
            shift = rng.uniform(-13, 13)
            d.poly([(x, y + 1), (x + 10, y + 2), (x + shift + 4, y + depth - 3),
                    (x + shift, y + depth - 3)], mix(color, CREAM, rng.uniform(.03, .19)))
    d.poly(shoreline, mix(palette.rock, CREAM, .48))
    d.poly(shore(.957, -3), palette.grass)
    for zone, tint in [
        ([(.9, 4), (2.5, 2.2), (7.2, .85), (8.55, 2.6), (5, 5.25), (5, 8), (2.7, 10.8), (1, 9)], .09),
        ([(11, 1.6), (13.7, 2.1), (15.8, 4), (16.25, 7.2), (12.8, 8.4), (9.7, 5)], -.09),
        ([(7.5, 10.6), (13.7, 10), (15.2, 11.4), (12.7, 12.8), (9.6, 13.73), (5.65, 13.46)], -.14),
    ]:
        d.plane(zone, mix(palette.grass, CREAM if tint > 0 else palette.foliage, abs(tint)))

    for _ in range(235):
        x, z = rng.uniform(1.65, 15.4), rng.uniform(2.5, 12.15)
        if x + z > 26.4 or x - z > 12.8:
            continue
        px, py = project(x, z)
        color = mix(palette.grass, rng.choice([palette.foliage, CREAM]), .19)
        d.line([(px, py), (px + 3, py - 4), (px + 5, py)], color, 1)


def box(d, x, z, w, depth, base, height, wall, roof):
    high = base + height
    d.plane([(x + w, z + depth), (x, z + depth), (x, z), (x + w, z)], roof, high)
    d.poly([project(x + w, z, high), project(x + w, z + depth, high),
            project(x + w, z + depth, base), project(x + w, z, base)], mix(wall, INK, .26))
    d.poly([project(x, z + depth, high), project(x + w, z + depth, high),
            project(x + w, z + depth, base), project(x, z + depth, base)], wall)
    d.edge([(x, z + depth, high), (x + w, z + depth, high), (x + w, z, high)], mix(roof, CREAM, .30), 1.5)


def front_panel(d, x, z, w, bottom, height, color):
    d.poly([project(x, z, bottom), project(x + w, z, bottom), project(x + w, z, bottom + height),
            project(x, z, bottom + height)], color)


def side_panel(d, x, z, depth, bottom, height, color):
    d.poly([project(x, z, bottom), project(x, z + depth, bottom), project(x, z + depth, bottom + height),
            project(x, z, bottom + height)], color)


def gable(d, x, z, w, depth, height, rise, roof):
    overhang = .09
    x0, x1, z0, z1 = x - overhang, x + w + overhang, z - overhang, z + depth + overhang
    mid = x + w / 2
    d.poly([project(x0, z0, height), project(mid, z0, height + rise),
            project(mid, z1, height + rise), project(x0, z1, height)], mix(roof, CREAM, .17))
    d.poly([project(x1, z0, height), project(mid, z0, height + rise),
            project(mid, z1, height + rise), project(x1, z1, height)], roof)
    d.poly([project(x0, z1, height), project(mid, z1, height + rise), project(x1, z1, height)], mix(roof, INK, .24))
    for i in range(1, 7):
        seam = z0 + (z1 - z0) * i / 7
        d.edge([(x1, seam, height + 1), (mid, seam, height + rise)], mix(roof, INK, .17), 1)


def windows(d, x, z, w, depth, bottom, rows, columns, palette, step=16, pane=8):
    for row in range(rows):
        h = bottom + row * step
        for col in range(columns):
            cell = w / columns
            lit = (row * 7 + col * 3 + round(x)) % 7 != 0
            color = palette.windows if lit else mix(palette.windows, INK, .65)
            front_panel(d, x + (col + .23) * cell, z + depth, cell * .48, h, pane, color)
            front_panel(d, x + (col + .16) * cell, z + depth, cell * .62, h - 1.5, 1.7, CREAM)
        for col in range(max(1, columns - 1)):
            cell = depth / max(1, columns - 1)
            side_panel(d, x + w, z + (col + .22) * cell, cell * .45, h, pane, mix(palette.windows, INK, .30))


def cottage(d, x, z, palette, roof=ROOF, wall=WALL, w=1.13, depth=1.04):
    box(d, x, z, w, depth, 0, 23, wall, wall)
    gable(d, x, z, w, depth, 23, 16, roof)
    front_panel(d, x + w * .31, z + depth, w * .25, 0, 14, mix(wall, INK, .55))
    front_panel(d, x + w * .67, z + depth, w * .20, 8, 8, palette.windows)
    side_panel(d, x + w, z + depth * .29, depth * .37, 8, 8, mix(palette.windows, INK, .29))


def civic(d, x, z, palette, width, depth, stories, trim, roof, pediment=False):
    height = stories * 16 + 9
    box(d, x, z, width, depth, 0, height, WALL, roof)
    windows(d, x, z, width, depth, 9, stories, round(width * 2), palette)
    box(d, x - .055, z - .055, width + .11, depth + .11, height - 1.5, 4.5, trim, roof)
    front_panel(d, x + width * .42, z + depth, width * .16, 0, 14, INK)
    d.strip(x + width * .33, z + depth, width * .34, .24, mix(trim, CREAM, .35))
    if pediment:
        gable(d, x + width * .24, z, width * .52, depth, height + 3, 18, roof)
        for column in [.28, .39, .61, .72]:
            front_panel(d, x + width * column, z + depth, .08, 2, height, CREAM)


def tree(d, x, z, palette, size=1, pine=False):
    px, py = project(x, z)
    d.line([(px, py + 1), (px + 1, py - 15 * size)], mix(palette.rock, INK, .28), 3 * size)
    shade = mix(palette.foliage, INK, .23)
    light = mix(palette.foliage, palette.grass, .43)
    if pine:
        for tier in range(3):
            w = (16 - tier * 3) * size
            y = py - (9 + tier * 8) * size
            d.poly([(px - w, y), (px - 2 * size, y - 22 * size), (px + w, y - 2 * size), (px, y + 5 * size)], shade)
            d.poly([(px - w, y), (px - 2 * size, y - 22 * size), (px + 2 * size, y + 2 * size)], light)
    else:
        d.ellipse(px + 4 * size, py - 17 * size, 29 * size, 24 * size, shade)
        d.ellipse(px - 4 * size, py - 22 * size, 26 * size, 25 * size, palette.foliage)
        d.ellipse(px - 2 * size, py - 26 * size, 20 * size, 19 * size, light)


def avenue(d, palette, index):
    paver = mix(palette.rock, CREAM, .68) if index < 2 else mix(palette.rock, CREAM, .49)
    paving = paver if index < 2 else mix(paver, INK, .32)
    length = 10 if index == 0 else 13.5
    d.strip(2.1, ROAD_Z, length, 1.06, mix(paver, CREAM, .25))
    d.strip(2.1, ROAD_Z + .12, length, .81, paving)
    if index >= 1:
        d.strip(9.3, 2.2, 1.0, 9.7, mix(paver, CREAM, .25))
        d.strip(9.42, 2.2, .76, 9.7, paving)
    if index >= 2:
        for i in range(15):
            start = 2.2 + i * .91
            if 8.9 < start < 10.5:
                continue
            d.strip(start, ROAD_Z + .49, .40, .065, mix(paver, CREAM, .60))
    if index >= 3:
        d.strip(5, 11.35, 9.7, .45, mix(paver, CREAM, .32))


def garden(d, x, z, w, depth, palette):
    d.strip(x, z, w, depth, mix(palette.rock, CREAM, .35))
    for row in range(5):
        bed = z + .12 + row * depth / 5
        d.strip(x + .15, bed, w - .30, depth / 9, mix(palette.foliage, palette.grass, .20))
        for plant in range(8):
            px, py = project(x + .26 + plant * (w - .48) / 8, bed + .05)
            d.ellipse(px, py - 1, 5, 3, mix(palette.grass, CREAM, .22 + (row % 3) * .08))


def fountain(d, x, z, palette):
    px, py = project(x, z)
    d.ellipse(px, py, 61, 26, mix(palette.rock, INK, .22))
    d.ellipse(px, py - 3, 59, 24, CREAM)
    d.ellipse(px, py - 3, 48, 17, POOL)
    d.ellipse(px, py - 5, 27, 10, '#aff1e2')
    d.line([(px - 9, py - 8), (px - 5, py - 15), (px, py - 19),
            (px + 5, py - 15), (px + 9, py - 8)], CREAM, 2)


def lighthouse(d, x, z, palette):
    box(d, x, z, .78, .78, 0, 11, CREAM, WALL)
    for i, tint in enumerate([CREAM, palette.accent, CREAM, palette.accent]):
        size = .65 - .068 * i
        box(d, x + (.78 - size) / 2, z + (.78 - size) / 2, size, size, 11 + i * 16, 16, tint, tint)
    box(d, x + .12, z + .12, .54, .54, 75, 4, INK, WALL)
    box(d, x + .19, z + .19, .40, .40, 79, 13, '#ffe58f', '#fff4bc')
    gable(d, x + .16, z + .16, .46, .46, 92, 10, INK)


def dock(d, palette):
    for x, z, w, depth in [(16.25, 7.3, 2.0, .66), (17.6, 7.3, .60, 2.9)]:
        d.strip(x, z, w, depth, mix(palette.rock, CREAM, .26), -1)
        for i in range(10):
            p = x + (i + .5) * w / 10
            d.edge([(p, z, -1), (p, z + depth, -1)], mix(palette.rock, INK, .12))
        for t in (.12, .87):
            px, py = project(x + w * t, z + depth)
            d.line([(px, py + 13), (px, py - 6)], mix(palette.rock, INK, .37), 5)
            d.ellipse(px, py - 6, 6, 3, CREAM)
    for x, z, w in [(19.3, 8.05, .82), (-.4, 10, .58)]:
        d.plane([(x - .25, z), (x, z - .33), (x + w, z - .34), (x + w + .22, z),
                 (x + w, z + .32), (x, z + .32)], mix(palette.water, CREAM, .48), -21)
        d.plane([(x, z - .24), (x + w, z - .24), (x + w + .16, z), (x + w, z + .25),
                 (x, z + .25)], INK, -16)
        d.strip(x + .14, z - .12, w * .55, .24, palette.accent, -13)


def station(d, x, z, palette):
    box(d, x, z, 2.6, 1.23, 0, 30, CREAM, mix(palette.foliage, INK, .25))
    windows(d, x, z, 2.6, 1.23, 8, 1, 6, palette, pane=13)
    box(d, x + .08, z + .11, 2.44, 1, 30, 10, mix(POOL, CREAM, .13), POOL)
    for i in range(8):
        a = x + .20 + i * .294
        d.edge([(a, z + .11, 40.4), (a, z + 1.12, 40.4)], CREAM, 2)
    box(d, x + .11, z + 1.49, 2.36, .31, 0, 12, palette.accent, CREAM)
    for i in range(8):
        front_panel(d, x + .28 + i * .24, z + 1.80, .15, 5, 5, INK)


def tower(d, x, z, palette, width, depth, stories, walls, crown, offset=0):
    height = stories * 12 + 13
    box(d, x, z, width, depth, 0, height, walls, crown)
    windows(d, x, z, width, depth, 13, stories, 3, palette, step=12, pane=6)
    for i in range(2):
        box(d, x + i * .11, z + i * .11, width - i * .22, depth - i * .22,
            height + i * 6, 6, mix(walls, CREAM, .31), crown)
    if offset:
        d.edge([(x + width / 2, z + depth / 2, height + 11),
                (x + width / 2, z + depth / 2, height + offset)], CREAM, 2)
        px, py = project(x + width / 2, z + depth / 2, height + offset)
        d.ellipse(px, py, 5, 5, palette.accent)


def theatre(d, x, z, palette):
    box(d, x, z, 2.7, 1.55, 0, 33, '#e4a795', '#ffcba3')
    windows(d, x, z, 2.7, 1.55, 10, 1, 7, palette, pane=14)
    for level in range(5):
        inset = .10 + level * .12
        box(d, x + inset, z + inset, 2.7 - 2 * inset, 1.55 - 2 * inset,
            33 + level * 5, 5, mix(palette.accent, CREAM, .17 + level * .09), palette.accent)
    box(d, x + .65, z + 1.43, 1.4, .44, 18, 5, CREAM, '#ffe4b1')
    for i in range(3):
        front_panel(d, x + .76 + i * .45, z + 1.55, .28, 0, 16, INK)


def scenery(index, palette, landmark):
    image = blank()
    d = Drawing(image)
    terrain(image, palette)
    avenue(d, palette, index)
    garden(d, 2.75, 3.34, 3.05, 2.24, palette)
    garden(d, 3.05, 7.33, 1.92, 1.58, palette)
    d.strip(5.7, 7.23, 2.15, 1.73, mix(palette.rock, CREAM, .59))
    for x, z in [(3.0, 5.83), (4.6, 5.86), (6.32, 5.86), (9.14, 5.83), (12.8, 5.84)]:
        d.strip(x, z, .07, .31, mix(palette.rock, INK, .25))
    if index >= 1:
        d.strip(10.68, 2.74, 3.20, 2.96, mix(palette.rock, CREAM, .68))
        d.strip(5.14, 9.42, 2.17, 1.79, mix(palette.rock, CREAM, .64))
        d.strip(5.27, 9.52, 1.9, 1.55, '#ca9672')
        d.strip(5.38, 9.66, 1.66, 1.27, mix(POOL, '#efe0a5', .40))
        d.edge([(5.68, 10.35, 0), (5.96, 10.24, 17), (6.14, 10.71, 0)], '#e9a654', 4)
        d.edge([(6.52, 9.91, 0), (6.60, 9.86, 17), (6.84, 9.86, 17), (6.92, 9.91, 0)], INK, 2)
        d.strip(7.71, 7.38, 1.36, 1.30, mix(palette.rock, CREAM, .65))
    if index >= 2:
        dock(d, palette)
        d.strip(13.5, 7.02, 2.52, 2.0, mix(palette.rock, CREAM, .59))
        d.strip(15.73, 7.55, 1.24, 1.40, mix(palette.rock, CREAM, .66))
        d.strip(11.1, 7.42, 3.05, 2.32, mix(palette.rock, CREAM, .62))
        fountain(d, 12.51, 8.91, palette)
    if index >= 3:
        d.strip(7.68, 9.01, 3.16, 2.07, mix(palette.rock, CREAM, .58))
        for z in (11.48, 11.67):
            d.edge([(5.2, z, 0), (14.71, z, 0)], INK, 1.5)
        for j in range(28):
            x = 5.22 + j * .34
            d.edge([(x, 11.42, 0), (x, 11.73, 0)], mix(palette.rock, INK, .26), 1)
        d.strip(3.9, 10.2, 1.29, 1.47, mix(palette.rock, CREAM, .70))
    if index >= 4:
        d.strip(10.71, 7.04, 3.59, 2.54, mix(palette.rock, CREAM, .58))
        for dx in range(8):
            for dz in range(6):
                if (dx + dz) % 2 == 0:
                    d.strip(10.78 + dx * .42, 7.11 + dz * .38, .36, .31, mix(palette.rock, CREAM, .68))

    placements = []

    def add(name, x, z, width, depth, painter, *args):
        placements.append((x + z + (width + depth) * .82, name, x, z, width, depth, painter, args))

    add('library', 6.03, 7.47, 1.60, 1.13, civic, 1.60, 1.13, 1, '#668b80', '#527971', True)
    for x, z, roof, wall in [(5.65, 4.16, ROOF, WALL), (7.24, 4.58, '#4d8491', '#f4ddb0'),
                             (8.75, 7.8, '#ba704a', '#f2d5a7'), (4, 7.12, '#be7149', '#ebc993'),
                             (2.85, 8.8, '#6b7054', '#e8c289')]:
        add('house', x, z, 1.13, 1.04, cottage, roof, wall)
    add('barn', 3.55, 2.61, .98, .9, cottage, '#a95243', '#e6ad75', .98, .90)
    if index >= 1:
        add('school', 11.04, 3.14, 2.47, 1.64, civic, 2.47, 1.64, 2, '#c36e42', '#ad593e', True)
        add('grocery', 7.82, 7.48, .88, .96, cottage, '#697d49', '#eedc9f', .88, .96)
        add('house', 10.40, 4.54, 1.13, 1.04, cottage, '#818759', WALL)
        add('house', 7.25, 9.56, 1.13, 1.04, cottage, '#bd604f', '#f2cea1')
        add('bakery', 12.85, 4.86, 1.37, 1.03, cottage, '#af5146', '#ffdcac', 1.37, 1.03)
    if index >= 2:
        add('lighthouse', 16.06, 8.09, .78, .78, lighthouse)
        add('harbor', 13.82, 7.15, 1.73, 1.0, civic, 1.73, 1.0, 1, '#768f86', '#51848e')
        add('housing', 10.52, 4.75, 1.22, .9, tower, 1.22, .9, 3, '#d09a80', '#8b6a69')
        add('housing', 14.22, 4.47, 1.25, 1.35, civic, 1.25, 1.35, 3, '#b17364', '#986253')
        add('housing', 11.37, 7.33, 1.10, .88, civic, 1.10, .88, 2, '#867b72', '#7b9893')
    if index >= 3:
        add('station', 7.83, 9.10, 2.60, 1.80, station)
        add('museum', 4.02, 10.29, 1.02, 1.06, civic, 1.02, 1.06, 2, '#c18f6f', '#936a67', True)
        for x, z, stories, wall, roof in [(8.02, 1.8, 4, '#bf9b91', '#67768a'), (9.62, 1.30, 6, '#82a3ab', '#53647c'),
                                         (13.75, 3.06, 5, '#d2b5ab', '#9d767a'), (15.36, 5.14, 4, '#799ca0', '#557a85')]:
            add('midrise', x, z, 1.2, 1.21, tower, 1.2, 1.21, stories, wall, roof)
    if index >= 4:
        add('theatre', 11.09, 7.76, 2.70, 1.87, theatre)
        for x, z, width, depth, stories, wall, roof, aerial in [
            (6.30, 1.32, 1.40, 1.39, 8, '#799fb0', '#647c9d', 27),
            (10.83, .9, 1.66, 1.62, 11, '#95b8bb', '#68839e', 40),
            (12.57, 1.29, 1.24, 1.18, 7, '#b08ca5', '#745f83', 0),
            (12.35, 5.08, 1.47, 1.24, 7, '#ae999f', '#776f94', 0),
            (14.85, 2.93, 1.00, 1.11, 6, '#9dbab9', '#7b8fa3', 0),
            (14.92, 9.52, 1.16, 1.10, 4, '#c0a49b', '#887187', 0),
        ]:
            add('tower', x, z, width, depth, tower, width, depth, stories, wall, roof, aerial)

    if index >= 2:
        def lamp(d, x, z, palette):
            px, py = project(x, z)
            d.line([(px, py), (px, py - 17), (px + 5, py - 19)], INK, 2)
            d.ellipse(px + 5, py - 17, 5, 4, palette.sun)
            if index >= 3:
                d.ellipse(px + 4, py, 16, 6, mix(palette.grass, palette.sun, .50))

        for x in (2.8, 4.9, 6.7, 8.5, 10.9, 12.4, 14.7):
            add('lamp', x, 6.02, 0, 0, lamp)
        if index == 4:
            for x in (8.6, 10.3, 12.1, 13.5, 14.4):
                add('lamp', x, 11.89, 0, 0, lamp)

    # Permanent groves frame the village and provide reference points across stages.
    for x, z, size, pine in [(1.72, 4.4, 1.23, True), (1.40, 5.60, .91, True), (2.20, 5.24, 1.19, True),
                            (1.6, 7.0, .85, False), (1.86, 8.12, 1.13, True), (1.94, 9.43, .94, False),
                            (2.2, 10.4, 1.14, True), (3.06, 11.59, .90, True), (3.41, 12.21, .85, False),
                            (4.27, 12.66, 1.00, True), (5.39, 12.83, .87, True), (6.1, 13.11, .81, False),
                            (8.33, 12.92, .94, False), (10.04, 12.81, 1.11, True), (11.16, 12.42, .84, False),
                            (12.25, 12.07, .89, False), (12.97, 11.98, .94, False), (13.75, 11.73, .79, True),
                            (4.14, 5.74, .84, False), (6.14, 3.19, .89, False), (7.42, 6.97, .63, False),
                            (9.16, 8.16, .73, False), (5.26, 9.28, .70, False), (16.02, 9.55, .75, False)]:
        add('tree', x, z, 0, 0, tree, size, pine)
    if index < 3:
        for x, z, size in [(9.6, 1.66, 1.15), (10.6, 1.9, .91), (13.42, 2.03, 1.16), (14.22, 2.65, .94)]:
            add('tree', x, z, 0, 0, tree, size, True)

    for _, _, x, z, w, depth, _, _ in placements:
        px, py = project(x + w * .54, z + depth * .62)
        d.ellipse(px + 4, py + 3, max(18, (w + depth) * 39), max(6, (w + depth) * 13),
                  mix(palette.grass, palette.foliage, .33))

    hero = blank()
    foreground = None
    for _, name, x, z, _, _, painter, args in sorted(placements, key=lambda row: row[0]):
        if name == landmark:
            painter(Drawing(hero), x, z, palette, *args)
            foreground = blank()
        else:
            painter(Drawing(foreground if foreground is not None else image), x, z, palette, *args)

    image.alpha_composite(foreground)
    hero.putalpha(ImageChops.multiply(hero.getchannel('A'), ImageChops.invert(foreground.getchannel('A'))))
    return image, hero


def sign(palette, index):
    image = Image.new('RGBA', (192 * SCALE, 128 * SCALE))
    d = Drawing(image)
    frame_dark = mix(palette.accent, INK, .42)
    face = mix(palette.sky, INK, .65)
    points = [(14, 23), (57, 23), (69, 12), (123, 12), (135, 23), (178, 23),
              (186, 31), (186, 96), (175, 107), (131, 107), (120, 117),
              (72, 117), (61, 107), (17, 107), (6, 96), (6, 31)]
    d.poly([(x, y + 3) for x, y in points], frame_dark)
    d.poly(points, mix(palette.accent, CREAM, .21))
    d.poly([(96 + (x - 96) * .901, 65 + (y - 65) * .86) for x, y in points], face)
    d.line([(29, 86), (163, 86)], mix(face, palette.accent, .57), 2)
    for x in (23, 169):
        d.ellipse(x, 65, 5, 5, palette.sun)
    d.ellipse(97, 49, 26, 26, palette.sun)
    if index == 0:
        d.poly([(54, 85), (54, 66), (72, 52), (91, 66), (91, 85)], CREAM)
        d.poly([(87, 85), (87, 69), (107, 53), (127, 69), (127, 85)], palette.accent)
        d.poly([(73, 85), (73, 73), (81, 73), (81, 85)], face)
    elif index == 1:
        d.poly([(56, 86), (56, 63), (94, 46), (135, 63), (135, 86)], CREAM)
        for x in (67, 87, 107, 125):
            d.line([(x, 69), (x, 85)], face, 4)
    elif index == 2:
        d.poly([(78, 85), (83, 54), (107, 54), (112, 85)], CREAM)
        d.poly([(77, 55), (95, 40), (113, 55)], palette.accent)
        d.line([(81, 71), (109, 71)], palette.accent, 5)
        d.line([(119, 53), (141, 49)], CREAM, 2)
        d.line([(119, 58), (141, 61)], CREAM, 2)
    elif index == 3:
        d.poly([(58, 85), (58, 67), (72, 60), (121, 60), (134, 67), (134, 85)], CREAM)
        d.line([(64, 74), (127, 74)], face, 5)
        for x in (71, 121):
            d.ellipse(x, 84, 8, 8, palette.accent)
    else:
        for x, y, w in [(55, 64, 19), (76, 51, 19), (97, 38, 22), (123, 56, 17)]:
            d.poly([(x, 85), (x, y), (x + w, y), (x + w, 85)], CREAM)
            d.line([(x + 6, y + 7), (x + w - 5, y + 7)], face, 2)
            d.line([(x + 6, y + 13), (x + w - 5, y + 13)], face, 2)
    return image


def reduce(image):
    return image.resize((image.width // SCALE, image.height // SCALE), Image.Resampling.LANCZOS)


def build():
    assets = ROOT / 'assets'
    assets.mkdir(exist_ok=True)
    manifest = []
    for index, (key, name, stars, caption, artwork) in enumerate(STAGES):
        palette = PALETTES[index]
        land, feature = scenery(index, palette, artwork)
        reduce(backdrop(palette, index)).save(assets / f'{key}-backdrop.webp', quality=87, method=6)
        reduce(land).save(assets / f'{key}-island.webp', quality=89, alpha_quality=100, method=6)
        feature = reduce(feature)
        bounds = feature.getbbox()
        feature.crop(bounds).save(assets / f'{key}-landmark.webp', lossless=True, method=6)
        reduce(sign(palette, index)).save(assets / f'{key}-sign.png', optimize=True)
        x, y, right, bottom = bounds
        manifest.append(dict(id=key, name=name, minStars=stars, caption=caption, accent=palette.accent,
                             landmark=dict(x=x, y=y, width=right-x, height=bottom-y)))
    script = 'const cityStages = ' + json.dumps(manifest, ensure_ascii=False, indent=2) + ';\n'
    (ROOT / 'stages.js').write_text(script, encoding='utf-8')


if __name__ == '__main__':
    build()
