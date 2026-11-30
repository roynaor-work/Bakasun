"""CC0-1.0. Original deterministic raster artwork. No downloaded inputs."""
import hashlib
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
TEX = ROOT / 'textures'
TEX.mkdir(parents=True, exist_ok=True)
SKINS = ['#f3cfad', '#e2b58e', '#cc976f', '#b17a54', '#935e40', '#75462f', '#573323', '#382218']
HAIR = ['buzz', 'crop', 'side-part', 'quiff', 'curls', 'afro', 'swept-back', 'bun']
HOME, AWAY, WHITE, INK = '#113fc2', '#ffe14a', '#fffdf0', '#101d39'
inventory = []


def rgb(h):
    return tuple(int(h[i:i+2], 16) for i in (1, 3, 5))


def save(name, im, group, purpose, color='srgb', grid=None, lossless=True):
    if im.mode == 'RGB':
        im = im.quantize(colors=128, method=Image.Quantize.MEDIANCUT).convert('RGB')
    im.save(TEX / (name + '.png'), optimize=True)
    im.save(TEX / (name + '.webp'), lossless=lossless, quality=87, method=6)
    item = dict(id=name, group=group, size=list(im.size), purpose=purpose, colorSpace=color,
                png='textures/' + name + '.png', webp='textures/' + name + '.webp',
                alpha=im.mode == 'RGBA', webpLossless=lossless)
    if grid:
        item['grid'] = grid
    inventory.append(item)


SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg']


def digit(d, box, number, fill):
    x, y, w, h = box
    t = w * .16
    # Broad geometric segments with chamfered ends. Original numerals, no font input.
    lines = {'a': (x+t, y+t, x+w-t, y+t), 'g': (x+t, y+h/2, x+w-t, y+h/2),
             'd': (x+t, y+h-t, x+w-t, y+h-t), 'f': (x+t, y+t, x+t, y+h/2),
             'b': (x+w-t, y+t, x+w-t, y+h/2), 'e': (x+t, y+h/2, x+t, y+h-t),
             'c': (x+w-t, y+h/2, x+w-t, y+h-t)}
    for seg in SEGMENTS[int(number)]:
        a, b, c, e = lines[seg]
        d.line((a, b, c, e), fill=fill, width=max(1, round(t)))


def number(d, text, x, y, w, h, fill):
    n = len(text)
    cell = w/n
    for i, char in enumerate(text):
        digit(d, (x+i*cell+cell*.08, y, cell*.84, h), int(char), fill)


def kit(name, base, trim, official=False):
    im = Image.new('RGB', (512, 512), base)
    a = np.array(im).astype(np.int16)
    yy, xx = np.indices((512, 512))
    knit = ((xx + yy % 4) % 5 == 0).astype(np.int16)*3 - ((xx*2+yy) % 7 == 0)*2
    a += knit[:, :, None]
    im = Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
    d = ImageDraw.Draw(im)
    for left in (0, 256):
        if official:
            for x in range(left, left+256, 40):
                d.rectangle((x, 0, x+19, 383), fill=WHITE)
        else:
            # Strong shoulder bars and side panels, visibly different from the referee.
            d.rectangle((left, 0, left+23, 383), fill=trim)
            d.rectangle((left+232, 0, left+255, 383), fill=trim)
            d.rectangle((left+31, 44, left+224, 54), fill=trim)
            d.rectangle((left+31, 62, left+224, 66), fill=trim)
            d.line((left+22, 80, left+22, 380), fill=INK, width=3)
        # Lower row is the full-length trousers panel, with waistband and a clean hem.
        d.rectangle((left, 384, left+255, 511), fill=INK if official else base)
        d.rectangle((left, 384, left+255, 392), fill=INK)
        d.rectangle((left+8, 394, left+26, 511), fill=WHITE if official else trim)
        d.rectangle((left+230, 394, left+245, 511), fill=WHITE if official else trim)
        d.rectangle((left, 499, left+255, 505), fill=WHITE if official else trim)
    save(name, im, 'official' if official else name.removeprefix('kit-'),
         'Front jersey top-left, back top-right; full-length trousers front/back in bottom 128 pixels. Separate dynamic number layer.')


kit('kit-home', HOME, WHITE)
kit('kit-away', AWAY, INK)
kit('kit-referee', INK, WHITE, True)

im = Image.new('RGBA', (480, 128))
d = ImageDraw.Draw(im)
for i in range(10):
    digit(d, (i % 5*96+22, i//5*64+3, 52, 58), i, (255, 255, 255, 255))
save('numbers', im, 'shared', 'Ten transparent number glyphs; 5 columns x 2 rows, 96 x 64 cells.', grid=[5, 2])

# Three shoe languages, one small texture: cobalt/white, dark/amber, ivory/coral.
im = Image.new('RGB', (384, 256))
d = ImageDraw.Draw(im)
shoe_colors = [(HOME, WHITE, '#06215d'), ('#171f30', '#ffb64a', '#715026'), ('#f0e9d8', '#e85042', '#b7a487')]
for i, (base, accent, dark) in enumerate(shoe_colors):
    x = i*128
    d.rectangle((x, 0, x+127, 255), fill=base)
    d.rectangle((x, 206, x+127, 225), fill=accent)
    d.rectangle((x, 226, x+127, 255), fill=dark)
    if i == 0:
        d.rectangle((x+8, 140, x+119, 155), fill=accent)
    elif i == 1:
        d.polygon([(x+10, 160), (x+10, 108), (x+50, 80), (x+118, 112), (x+118, 160)], fill=accent)
    else:
        d.rectangle((x+8, 58, x+119, 76), fill=accent)
        d.rectangle((x+8, 88, x+119, 101), fill=accent)
    for y in range(24, 139, 19):
        d.line((x+46, y, x+82, y+9), fill=WHITE, width=5)
    for yy in range(170, 200, 8):
        for xx in range(x+12, x+120, 10):
            d.ellipse((xx, yy, xx+2, yy+2), fill=dark)
save('shoes', im, 'shared', 'Three generic basketball sneaker designs, 3 x 1 cells.', grid=[3, 1])

im = Image.new('RGB', (256, 128), WHITE)
d = ImageDraw.Draw(im)
for x in range(0, 256, 4):
    d.line((x, 0, x, 127), fill='#e4e4da')
for i, c in enumerate([HOME, INK]):
    d.rectangle((i*128, 18, i*128+127, 28), fill=c)
    d.rectangle((i*128, 34, i*128+127, 38), fill=c)
save('socks', im, 'shared', 'Crew socks with two bands; two 128 x 128 cells.', grid=[2, 1])

im = Image.new('RGB', (512, 256))
pixels = im.load()
for i, col in enumerate(SKINS):
    c = rgb(col)
    for y in range(128):
        for x in range(128):
            subtle = round(1.5*math.sin(x*.17)*math.sin(y*.13))
            pixels[i%4*128+x, i//4*128+y] = tuple(max(0, min(255, v+subtle)) for v in c)
save('skin-tones', im, 'appearance', 'Eight individually selectable tones, 4 x 2 cells. No snapping to the old six-tone palette.', grid=[4, 2])

im = Image.new('RGB', (512, 256))
d = ImageDraw.Draw(im)
hair_colors = ['#221b18', '#3b271d', '#5c3d29', '#94613c', '#1b1818', '#25201e', '#3c3030', '#c5bba1']
for i, col in enumerate(hair_colors):
    x, y = i%4*128, i//4*128
    d.rectangle((x, y, x+127, y+127), fill=col)
    hi = tuple(min(255, v+16) for v in rgb(col))
    if i in (4, 5):
        for cy in range(7, 128, 13):
            for cx in range(7, 128, 13):
                d.arc((x+cx-4, y+cy-4, x+cx+5, y+cy+5), 15, 285, fill=hi, width=2)
    else:
        for cx in range(3, 128, 7):
            d.line((x+cx, y+3, x+max(0, cx-15), y+124), fill=hi, width=1)
save('hair-detail', im, 'appearance', 'Eight texture finishes, paired with existing Head-attached hairstyle caps. 4 x 2 cells.', grid=[4, 2])

def court(dark):
    w, h = 1024, 512
    yy, xx = np.indices((h, w))
    plank = yy//12
    offset = (plank*41) % 170
    board = (xx+offset)//170
    grain = np.round(np.sin(xx*.11 + np.sin(yy*.41))*1.6 + np.sin(xx*.032+yy*.19)*1.4)
    tone = ((plank*17+board*11) % 9)-4
    base = np.array([119, 76, 46] if dark else [214, 177, 125])
    arr = np.clip(base + (grain+tone)[:, :, None], 0, 255).astype('uint8')
    im = Image.fromarray(arr)
    d = ImageDraw.Draw(im)
    for y in range(0, h, 12):
        d.line((0, y, w, y), fill='#6e482e' if dark else '#b9976b', width=1)
        for x in range(-200, w+200, 170):
            at = x-int((y//12*41) % 170)
            d.line((at, y, at, y+11), fill='#6e482e' if dark else '#b9976b', width=1)
    save('parquet-dark' if dark else 'parquet-light', im, 'court-dark' if dark else 'court-light',
         'Bare full-court parquet, 28.65 x 15.24 metres. Pair with court-markings.', lossless=False)


court(False)
court(True)

# Draw in court metres at 2x, then downsample to retain the thin antialiased lines.
scale = 2
im = Image.new('RGBA', (1024*scale, 512*scale))
d = ImageDraw.Draw(im)
sx, sy = 1024*scale/28.65, 512*scale/15.24
hx, hz, rim = 14.325, 7.62, 12.75


def point(x, z):
    return ((x+hx)*sx, (z+hz)*sy)


def line(points, color=WHITE, width=.085):
    d.line([point(x, z) for x, z in points], fill=color, width=max(1, round(width*(sx+sy)/2)), joint='curve')


def circle(cx, cz, r, start=0, end=math.tau, color=WHITE):
    line([(cx+r*math.cos(t), cz+r*math.sin(t)) for t in np.linspace(start, end, 241)], color)


for sign in [-1, 1]:
    # Painted key is separate from parquet, so the surface is selectable independently.
    p1, p2 = point(sign*hx, -2.44), point(sign*(hx-5.8), 2.44)
    d.rectangle((min(p1[0], p2[0]), p1[1], max(p1[0], p2[0]), p2[1]), fill='#173b6c')
    ft = sign*(hx-5.8)
    line([(sign*hx, -2.44), (ft, -2.44), (ft, 2.44), (sign*hx, 2.44)])
    circle(ft, 0, 1.83)
    # Actual current game's 7.24 m arc meeting 6.71 m corner lines.
    a = math.asin(6.71/7.24)
    circle(sign*rim, 0, 7.24, math.pi-a if sign == 1 else -a, math.pi+a if sign == 1 else a)
    join = sign*(rim-math.sqrt(7.24**2-6.71**2))
    for z in [-6.71, 6.71]:
        line([(sign*hx, z), (join, z)])
    circle(sign*rim, 0, 1.22, math.pi/2 if sign == 1 else -math.pi/2, math.pi*1.5 if sign == 1 else math.pi/2)
line([(-hx+.06, -hz+.06), (hx-.06, -hz+.06), (hx-.06, hz-.06), (-hx+.06, hz-.06), (-hx+.06, -hz+.06)])
line([(0, -hz), (0, hz)])
circle(0, 0, 1.83)
im = im.resize((1024, 512), Image.Resampling.LANCZOS)
save('court-markings', im, 'court-shared', 'Transparent paint and lines calibrated to data/config.json court. Visually reinforced 8.5 cm lines.')

im = Image.new('RGBA', (512, 512))
d = ImageDraw.Draw(im)
clothes = ['#52687b', '#566b60', '#8b6b58', '#837958', '#3e5266', '#716276', '#7a645b', '#6f777a']
for i in range(16):
    x, y = i%4*128, i//4*128
    short = (i*7) % 22
    cx, head, skin = x+64, y+18+short, SKINS[i%8]
    # Seated illustration: broad shoulders, bent arms, lap, two distinct legs.
    d.rounded_rectangle((cx-26, head+24, cx+26, y+92), radius=13, fill=clothes[i%8])
    d.ellipse((cx-13, head-12, cx+13, head+17), fill=skin)
    d.pieslice((cx-14, head-15, cx+14, head+11), 175, 355, fill=hair_colors[i%8])
    for side in [-1, 1]:
        sx1 = cx+side*25
        if i%3 == 0:
            d.line((sx1, head+32, cx+side*42, head+5), fill=skin, width=9)
        else:
            d.line((sx1, head+32, cx+side*33, y+79, cx+side*9, y+86), fill=skin, width=9)
        d.line((cx+side*14, y+90, cx+side*22, y+106, cx+side*18, y+121), fill='#263343', width=14)
        d.rounded_rectangle((cx+side*18-10, y+116, cx+side*18+10, y+123), radius=3, fill='#a9adb0')
    d.line((cx-6, head+8, cx+5, head+8), fill='#aa8470', width=1)
save('crowd', im, 'venue', 'Sixteen original seated/cheering illustrated spectators of varied stature and appearance. 4 x 4 cells.', grid=[4, 4])

im = Image.new('RGB', (512, 256), '#0b1427')
d = ImageDraw.Draw(im)
d.rounded_rectangle((4, 4, 507, 251), radius=16, outline='#7e8da6', width=4)
d.rectangle((18, 20, 157, 31), fill=HOME)
d.rectangle((355, 20, 493, 31), fill=AWAY)
number(d, '48', 22, 49, 130, 136, WHITE)
number(d, '36', 360, 49, 130, 136, AWAY)
number(d, '0218', 183, 38, 147, 67, WHITE)
d.ellipse((253, 59, 258, 64), fill=WHITE)
d.ellipse((253, 80, 258, 85), fill=WHITE)
number(d, '24', 215, 140, 82, 62, '#ffb65c')
for x in range(211, 306, 27):
    d.ellipse((x, 222, x+8, 230), fill=WHITE)
save('scoreboard', im, 'venue', 'Original scoreboard background and sample 48/36, 02:18, 24. Runtime must use live score data.')

im = Image.new('RGBA', (256, 256))
d = ImageDraw.Draw(im)
for start in range(-256, 513, 64):
    d.line((start, 0, start+256, 256), fill='#8090a1', width=5)
    d.line((start, 0, start-256, 256), fill='#8090a1', width=5)
    d.line((start, 0, start+256, 256), fill=WHITE, width=3)
    d.line((start, 0, start-256, 256), fill=WHITE, width=3)
save('net', im, 'venue', 'Seamless alpha diamond net. Cylinder/cone side, open ends; alphaTest .35, DoubleSide.')

# Small tangent-space weave normal. Deterministic, restrained, no far-distance moire.
yy, xx = np.indices((128, 128))
arr = np.zeros((128, 128, 3), dtype='uint8')
arr[:, :, 0] = 128 + np.round(np.sin(xx*math.pi/2)*5).astype('int16')
arr[:, :, 1] = 128 + np.round(np.sin(yy*math.pi/2)*5).astype('int16')
arr[:, :, 2] = 255
save('fabric-normal', Image.fromarray(arr), 'shared', 'Optional subtle cloth tangent normal; linear data, disable beyond 85 px players.', color='linear')

pose_source = ROOT.parent/'athlete-body-v2/runtime/hoops-v11.json'
pose_data = json.loads(pose_source.read_text())
pose = dict(clip=next(c for c in pose_data['clips'] if c['id'] == 'guard/close_guard'),
            source='workout/island/design/athlete-body-v2/runtime/hoops-v11.json',
            sourceSha256=hashlib.sha256(pose_source.read_bytes()).hexdigest(), license='CC0-1.0')
(ROOT/'tools/idle-pose.json').write_text(json.dumps(pose, separators=(',', ':'))+'\n')

manifest = dict(version=1, license='CC0-1.0', generator='tools/build_textures.py', seed='analytic, no random source',
                baseMain='6806a715a5507a62b6e07193e89c91b2519187be',
                teams=dict(home=dict(primary=HOME, trim=WHITE, numberInk=WHITE, stripeCount=2),
                           away=dict(primary=AWAY, trim=INK, numberInk=INK, stripeCount=2)),
                skinTones=SKINS, hairstyles=HAIR, textures=inventory, previewPose='tools/idle-pose.json',
                layout=dict(kit=dict(front=[0, 0, 256, 384], back=[256, 0, 256, 384],
                                     shortsFront=[0, 384, 256, 128], shortsBack=[256, 384, 256, 128]),
                            atlasOrigin='top-left in PNG; TextureLoader.flipY=true',
                            courtMeters=[28.65, 15.24], floorY=.008, rimX=12.75, rimY=3.05))
for item in inventory:
    item['files'] = {ext: dict(bytes=(TEX/(item['id']+'.'+ext)).stat().st_size,
                              sha256=hashlib.sha256((TEX/(item['id']+'.'+ext)).read_bytes()).hexdigest()) for ext in ['png', 'webp']}
(ROOT/'manifest.json').write_text(json.dumps(manifest, indent=2)+'\n')
print(json.dumps(dict(textures=len(inventory), variants=len(inventory)*2,
                      bytes=sum(p.stat().st_size for p in TEX.iterdir())), indent=2))
