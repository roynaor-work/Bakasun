"""Measure uncompressed capture pairs, model CVD and build evidence sheets."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

MATRICES = {
    'protanopia': [[.152286, 1.052583, -.204868], [.114503, .786281, .099216], [-.003882, -.048116, 1.051998]],
    'deuteranopia': [[.367322, .860646, -.227968], [.280085, .672501, .047413], [-.011820, .042940, .968881]],
    'tritanopia': [[1.255528, -.076749, -.178779], [-.078411, .930809, .147602], [.004733, .691367, .303900]],
}
RGB_WEIGHTS = np.array([.2126, .7152, .0722])
SIZE = (844, 390)


def linear(rgb):
    srgb = np.asarray(rgb, dtype=np.float32) / 255
    return np.where(srgb <= .04045, srgb / 12.92, ((srgb + .055) / 1.055) ** 2.4)


def luminance(rgb):
    return linear(rgb) @ RGB_WEIGHTS


def ratio(a, b):
    return (np.maximum(a, b) + .05) / (np.minimum(a, b) + .05)


def simulate(rgb, matrix):
    out = np.clip(linear(rgb) @ np.asarray(matrix, dtype=np.float32).T, 0, 1)
    srgb = np.where(out <= .0031308, out * 12.92, 1.055 * out ** (1 / 2.4) - .055)
    return np.rint(srgb * 255).astype(np.uint8)


def read_image(path):
    with Image.open(path) as image:
        return np.asarray(image.convert('RGB'))


def rect(box, offset):
    x, y, w, h = box
    ox, oy = offset
    return (max(0, int(np.floor(x+ox))), max(0, int(np.floor(y+oy))),
            min(SIZE[0], int(np.ceil(x+w+ox))), min(SIZE[1], int(np.ceil(y+h+oy))))


def rgb_hex(pixel):
    return '#' + ''.join(f'{int(v):02x}' for v in pixel)


def contrast(candidate, offset, original, cleaned):
    x, y, r, b = rect(candidate['box'], offset)
    if r <= x or b <= y:
        return {'outcome':'outside'}
    fg = original[y:b, x:r].reshape((-1, 3))
    bg = cleaned[y:b, x:r].reshape((-1, 3))
    delta = np.abs(fg.astype(np.int16) - bg).max(axis=1)
    changed = delta >= 8
    count = int(changed.sum())
    if count < 3:
        return {'outcome':'not-isolated', 'changedPixels':count}
    strong = changed & (delta >= np.percentile(delta[changed], 75))
    indices = np.flatnonzero(strong)
    ratios = ratio(luminance(fg[indices]), luminance(bg[indices]))
    order = np.argsort(ratios)
    index = indices[order[len(order)//2]]
    value = float(np.median(ratios))
    threshold = candidate.get('threshold', 3)
    exempt = candidate.get('disabled', False) or candidate.get('decorative', False)
    if candidate['kind'].startswith('pseudo'):
        outcome = 'needs-review'
    else:
        outcome = 'exempt' if exempt else 'below' if value < threshold else 'at-or-above'
    return {'ratio':round(value, 3), 'p10':round(float(np.percentile(ratios, 10)), 3),
            'p90':round(float(np.percentile(ratios, 90)), 3), 'foreground':rgb_hex(fg[index]),
            'background':rgb_hex(bg[index]), 'pixel':[int(x + index % (r-x)), int(y + index // (r-x))],
            'changedPixels':count, 'corePixels':len(indices), 'threshold':threshold, 'outcome':outcome}


def edge_samples(cleaned, box, offset):
    x, y, r, b = rect(box, offset)
    if r - x < 8 or b - y < 8:
        return []
    hx, hy = (x+r)//2, (y+b)//2
    samples = {
        'left':[(x-2,hy),(x,hy),(x+3,hy)], 'right':[(r+1,hy),(r-1,hy),(r-4,hy)],
        'top':[(hx,y-2),(hx,y),(hx,y+3)], 'bottom':[(hx,b+1),(hx,b-1),(hx,b-4)],
    }
    result = []
    for side, points in samples.items():
        if not all(0 <= px < SIZE[0] and 0 <= py < SIZE[1] for px, py in points):
            continue
        values = np.stack([cleaned[py,px] for px,py in points])
        levels = luminance(values)
        result.append({'side':side,'points':points,'rgb':[rgb_hex(v) for v in values],
                       'outsideToEdge':round(float(ratio(levels[0], levels[1])), 3),
                       'outsideToInside':round(float(ratio(levels[0], levels[2])), 3)})
    return result


def measure(path):
    data = json.loads(path.read_text())
    source = path.with_suffix('.png')
    original = read_image(source)
    clean = read_image(path.with_suffix('.masked.png'))
    if original.shape != (390, 844, 3) or clean.shape != original.shape:
        raise ValueError(f'wrong image size: {path}')
    data['sourceSha256'] = hashlib.sha256(source.read_bytes()).hexdigest()
    for frame in data['frames']:
        offset = frame['offset']
        for c in frame['candidates']:
            c.update(contrast(c, offset, original, clean))
        for c in frame['targets']:
            size = c['box'][2:]
            c['touch'] = ('disabled' if c['disabled'] else 'covered' if not any(c['hit']) else
                          'below' if min(size) < 44 else 'at-or-above')
            c['edgeSamples'] = edge_samples(clean, c['box'], offset)
        for c in frame['graphical']:
            c['edgeSamples'] = edge_samples(original, c['box'], offset)
    return data


def flash(folder):
    path = folder / 'motion' / 'timestamps.json'
    if not path.is_file():
        return None
    times = np.array(json.loads(path.read_text()))
    timestamps = (times - times[0]).tolist() if times.size else []
    gaps = np.diff(times)
    result = {'frames':len(times), 'duration':round(float(times[-1]-times[0]),3) if len(times)>1 else 0,
              'timestamps':[round(t, 4) for t in timestamps],
              'medianFps':round(float(1 / np.median(gaps)), 2) if gaps.size else 0,
              'largestGapMs':round(float(1000 * max(gaps)), 2) if gaps.size else None,
              'maxGeneralAlternatingPairs':0, 'maxSaturatedRedAlternatingPairs':0,
              'maxGeneralAreaOver3':0, 'maxRedAreaOver3':0}
    if len(times) < 3:
        return result
    # No resizing. Timing and areas are based on delivered compositor samples.
    images = [read_image(p) for p in sorted(path.parent.glob('*.jpg'))]
    light = [luminance(im).astype(np.float32) for im in images]
    lin = [linear(im) for im in images]
    red = [np.divide(im[...,0], im.sum(axis=-1), out=np.zeros(im.shape[:2], dtype=np.float32), where=im.sum(axis=-1)>0) >= .8 for im in lin]
    red_level = [320 * np.maximum(im[...,0]-im[...,1]-im[...,2], 0) for im in lin]
    general_events, red_events = [], []
    for i in range(1, len(images)):
        diff = light[i] - light[i-1]
        general_events.append(np.where((np.abs(diff) >= .1) & (np.minimum(light[i], light[i-1]) < .8), np.sign(diff), 0).astype(np.int8))
        dr = red_level[i] - red_level[i-1]
        red_events.append(np.where((np.abs(dr) > 20) & (red[i] | red[i-1]), np.sign(dr), 0).astype(np.int8))
    for name, events in [('General', general_events), ('SaturatedRed', red_events)]:
        max_pairs, area = 0, 0
        for left in range(len(times)-2):
            right = np.searchsorted(times, times[left]+1, side='right')
            first = np.zeros(events[0].shape, dtype=np.int8)
            pairs = np.zeros_like(first)
            for event in events[left:right-1]:
                opposed = first * event == -1
                pairs += opposed
                first = np.where(opposed, 0, np.where(event != 0, event, first))
            max_pairs = max(max_pairs, int(pairs.max()))
            area = max(area, int((pairs > 3).sum()))
        result[f'max{name}AlternatingPairs'] = max_pairs
        result['maxGeneralAreaOver3' if name=='General' else 'maxRedAreaOver3'] = area
    return result


def make_sheet(folder, states, evidence):
    order = [('play', 'Original'), ('play', 'Protanopia'), ('play', 'Deuteranopia'), ('play', 'Tritanopia')]
    if not (folder / 'play.png').exists():
        order = [(states[0]['state'], 'Original')]
    if folder.name != 'library':
        order += [(s['state'], 'Original') for s in states if s['state'] != 'play' and (s['state'], 'Original') not in order]
        if (folder / 'meter.png').exists():
            order += [('meter', name.title()) for name in MATRICES]
    header = 22
    sheet = Image.new('RGB', (SIZE[0]*2, (SIZE[1]+header)*((len(order)+1)//2)), '#101925')
    draw = ImageDraw.Draw(sheet)
    tiles = []
    for i, (state, title) in enumerate(order):
        source = read_image(folder / f'{state}.png')
        if title.lower() in MATRICES:
            source = simulate(source, MATRICES[title.lower()])
        x, y = i%2*SIZE[0], i//2*(SIZE[1]+header)
        draw.text((x+8, y+5), f'{folder.name}  /  {state}  /  {title}', fill='white')
        sheet.paste(Image.fromarray(source), (x,y+header))
        tiles.append({'state':state, 'vision':title.lower(), 'rect':[x,y+header,*SIZE]})
    name = f'{folder.name}.webp'
    sheet.save(evidence / name, format='WEBP', lossless=True, method=6)
    return {'file':name,'tiles':tiles}


def make_icons(raw, measured, evidence):
    seen = set()
    tiles = []
    for game, proof in measured.items():
        if game == 'library':
            continue
        for state in sorted(proof['states'], key=lambda s: s['state'] != 'play'):
            source = Image.fromarray(read_image(raw / game / (state['state']+'.png')))
            for frame in state['frames']:
                for item in frame['candidates']:
                    if item['kind'] != 'icon' or not item.get('label') or item.get('decorative') or item.get('disabled'):
                        continue
                    if max(item['nominal']) > 144 or min(item['nominal']) < 5:
                        continue
                    key = (game, item['selector'], item['label'])
                    if key in seen:
                        continue
                    seen.add(key)
                    crop = source.crop(rect(item['box'], frame['offset']))
                    crop.thumbnail((24,24), Image.Resampling.LANCZOS)
                    if max(crop.size) < 24:
                        scale = 24/max(crop.size)
                        crop = crop.resize(tuple(max(1,round(s*scale)) for s in crop.size), Image.Resampling.LANCZOS)
                    tiles.append(({'game':game,'state':state['state'],'id':len(tiles)+1,'selector':item['selector'],
                                   'label':item['label'],'native':item['nominal'],'ratio':item.get('ratio')}, crop))
    columns, step, height = 12, 54, 44
    if not tiles:
        return []
    sheet = Image.new('RGB',(columns*step, (len(tiles)+columns-1)//columns*height), '#182233')
    draw = ImageDraw.Draw(sheet)
    for i,(entry, crop) in enumerate(tiles):
        x,y = (i%columns)*step, (i//columns)*height
        draw.text((x+3,y+4), str(entry['id']), fill='white')
        sheet.paste(crop,(x+19+(24-crop.width)//2,y+5+(24-crop.height)//2))
        entry['sheetXY'] = [x+19, y+5]
    sheet.save(evidence / 'icons-24.webp', format='WEBP', lossless=True, method=6)
    return [entry for entry, _ in tiles]


def main(raw, evidence):
    evidence.mkdir(parents=True, exist_ok=True)
    measured = {}
    for folder in sorted(raw.iterdir()):
        if not folder.is_dir() or not (folder / 'run.json').is_file():
            continue
        print(folder.name, flush=True)
        game = {'run':json.loads((folder / 'run.json').read_text()), 'states':[]}
        for path in sorted(folder.glob('*.json')):
            if path.with_suffix('.masked.png').exists():
                game['states'].append(measure(path))
        game['motion'] = flash(folder)
        if game['states']:
            game['sheet'] = make_sheet(folder, game['states'], evidence)
        measured[folder.name] = game
    icons = make_icons(raw, measured, evidence)
    (evidence / 'measurements.json').write_text(json.dumps({'games':measured,'icons24':icons},ensure_ascii=False,separators=(',',':'))+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('raw', type=Path)
    parser.add_argument('evidence', type=Path)
    args = parser.parse_args()
    main(args.raw, args.evidence)
