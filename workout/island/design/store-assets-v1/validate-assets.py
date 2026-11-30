#!/usr/bin/env python3
"""Validate delivery constraints and platform image contracts. Requires Pillow."""
import json
import math
import re
import xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent
files = sorted(p for p in ROOT.rglob('*') if p.is_file())
assert len(files) <= 60, f'{len(files)} files exceeds 60'
total = sum(p.stat().st_size for p in files)
assert total <= 10_000_000, f'{total} bytes exceeds 10MB'
for p in files:
    if p.suffix in {'.md','.txt','.html','.svg','.xml','.py','.mjs','.json'}:
        text=p.read_text()
        assert not re.search(r'[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]',text),p
    if p.suffix in {'.svg','.xml'}:
        ET.parse(p)
    if p.suffix=='.svg':
        assert not re.search(r'(?:href|url)\s*[=(]\s*[\"\x27]?https?://',p.read_text()),p

def png(rel, size, mode):
    im=Image.open(ROOT/rel)
    assert im.size==size, (rel,im.size)
    assert im.mode==mode,(rel,im.mode)
    return im

for name in ['a-city','b-play','c-gateway']:
    png(f'icons/{name}-1024.png',(1024,1024),'RGB')
png('icons/google-play-512.png',(512,512),'RGB')
assert (ROOT/'icons/google-play-512.png').stat().st_size<=1_024_000
catalog=json.loads((ROOT/'icons/ios/AppIcon.appiconset/Contents.json').read_text())
assert len(catalog['images'])==18
sizes=set()
for slot in catalog['images']:
    size=int(float(slot['size'].split('x')[0])*int(slot['scale'][0]))
    png('icons/ios/AppIcon.appiconset/'+slot['filename'],(size,size),'RGB')
    sizes.add(size)
assert len(sizes)==13
for lang in ['he','en']:
    png(f'feature/feature-{lang}.png',(1024,500),'RGB')
    im=png(f'screenshot-frames/frame-{lang}.png',(2868,1320),'RGBA')
    assert im.getpixel((1434,800))[3]==0, 'Screenshot aperture must be transparent'
    assert im.getpixel((5,5))[3]==255, 'Frame background must be opaque'
for layer in ['background','foreground','monochrome']:
    im=png(f'icons/android/{layer}.png',(1080,1080),'RGB' if layer=='background' else 'RGBA')
    if layer!='background':
        # Pixel alpha>=128 checks the essential mark, excluding antialias fringe.
        px=im.load();far=0
        for y in range(1080):
            for x in range(1080):
                if px[x,y][3]>=128:
                    far=max(far,math.hypot(x-539.5,y-539.5))
        assert far<=330, (layer,'outside 66dp safe circle',far)

counts={}
for lang in ['he','en']:
    raw=(ROOT/f'listing/{lang}.txt').read_text()
    assert '!' not in raw
    parts=re.split(r'^\[([a-z_]+)\]\n',raw,flags=re.M)
    fields={parts[i]:parts[i+1].strip() for i in range(1,len(parts),2)}
    counts[lang]={k:len(fields[k]) for k in ['title','short_description','full_description','keywords','whats_new']}
    assert counts[lang]==json.loads(fields['character_counts'])
    for name,limit in [('title',30),('short_description',80),('full_description',4000),('keywords',100)]:
        assert len(fields[name])<=limit,(lang,name)
for p in (ROOT/'privacy').glob('*.md'):
    assert '!' not in p.read_text()
    assert ('טיוטה, לא עברה עורך דין' if p.stem.endswith('he') else 'Draft, not reviewed by a lawyer') in p.read_text()
print(json.dumps({'files':len(files),'bytes':total,'ios_slots':18,'ios_unique_sizes':13,'listing_counts':counts,'result':'PASS'},ensure_ascii=False,indent=2))
