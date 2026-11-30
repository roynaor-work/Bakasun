#!/usr/bin/env python3
"""Compose paired screenshots without resizing the source pixels."""

import json
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageFont

scratch, manifest = map(Path, sys.argv[1:])
output = manifest.parent
data = json.loads(manifest.read_text())
fonts = Path('/usr/share/fonts/truetype/dejavu')

def font(size, bold=False):
    face = 'DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf'
    try:
        return ImageFont.truetype(str(fonts / face), size)
    except OSError:
        return ImageFont.load_default(size=size)

heading, label, tiny = font(30, True), font(17), font(14)
text, quiet, accent = '#eff6f0', '#acbdb9', '#b7dfae'
background = '#101c1d'
views = ['FRONT', 'THREE-QUARTER', 'SIDE', 'BACK']

def screenshot(canvas, coordinates, frame):
    with Image.open(scratch / frame['file']) as shot:
        canvas.paste(shot.convert('RGB'), coordinates)
    x, y = coordinates
    draw = ImageDraw.Draw(canvas)
    draw.line((x + frame['width'] // 2, y, x + frame['width'] // 2, y + frame['height'] - 1),
              fill='#c8d5cb', width=1)

for sheet in data['originals']:
    frames = sheet['frames']
    w, h = frames[0]['width'], frames[0]['height']
    left, top, gap, band = 142, 91, 8, 25
    canvas = Image.new('RGB', (left + 8 * (w + gap) + 12, top + 4 * (h + band + gap) + 12), background)
    draw = ImageDraw.Draw(canvas)
    title = sheet['slug'].replace('-', ' ').title()
    draw.text((24, 16), title, font=heading, fill=text)
    focus = 'Knee / ankle / shoe' if sheet['scale'] == 'legs' else 'Full athlete'
    draw.text((26, 58), f"{sheet['clip']}   ·   {focus}   ·   v4 left / v5 right", font=label, fill=quiet)
    for i, frame in enumerate(frames):
        angle, step = divmod(i, 8)
        x, y = left + step * (w + gap), top + angle * (h + band + gap)
        if not step:
            draw.text((24, y + 6), views[angle], font=tiny, fill=accent)
        draw.text((x + 8, y + 3), f"{step + 1}   {frame['time']:.3f}s", font=tiny, fill=quiet)
        draw.text((x + w // 2 + 8, y + 3), 'v5', font=tiny, fill=accent)
        draw.text((x + w // 2 - 28, y + 3), 'v4', font=tiny, fill=quiet)
        screenshot(canvas, (x, y + band), frame)
    canvas.save(output / (sheet['slug'] + '.jpg'), quality=91, subsampling=0, optimize=True)

groups = data['sizeReadability']
w, h = groups[0]['frames'][0]['width'], groups[0]['frames'][0]['height']
left, top, gap, band = 146, 108, 8, 25
canvas = Image.new('RGB', (left + 4 * (w + gap) + 14, top + len(groups) * (h + band + gap) + 14), background)
draw = ImageDraw.Draw(canvas)
draw.text((24, 17), 'Hand silhouettes', font=heading, fill=text)
draw.text((26, 60), 'v4 left / v5 right   ·   identical lens per pair', font=label, fill=quiet)
for i, group in enumerate(groups):
    y = top + i * (h + band + gap)
    draw.text((24, y + 7), group['role'].upper(), font=tiny, fill=accent)
    for j, frame in enumerate(group['frames']):
        x = left + j * (w + gap)
        sizes = [round(box['height'], 1) for box in frame['boxes']]
        caption = f'{sizes[0]:.1f} / {sizes[1]:.1f} px' if j < 3 else 'Palm detail'
        draw.text((x + 8, y + 4), caption, font=tiny, fill=quiet)
        screenshot(canvas, (x, y + band), frame)
canvas.save(output / 'hands.png', optimize=True)
