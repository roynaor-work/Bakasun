"""Retain native 844x390 captures in lossless sheets; compare isolated ball pixels."""
import json, sys, math
from pathlib import Path
from PIL import Image, ImageDraw
source, pack = map(Path, sys.argv[1:])
data=json.loads((source/'frames.json').read_text())
out=pack/'verification'
def sheet(items, name, columns=2):
    result=Image.new('RGB',(844*columns,422*math.ceil(len(items)/columns)), '#101e26')
    draw=ImageDraw.Draw(result)
    for index,(file,label) in enumerate(items):
        x=(index%columns)*844;y=(index//columns)*422
        draw.text((x+12,y+8),label,fill='#f3cf90')
        result.paste(Image.open(source/file).convert('RGB'),(x,y+32))
    result.save(out/name,optimize=True)
for sequence in ['swish','rim','goal','wide']:
    frames=[r for r in data['captures'] if r['sequence']==sequence]
    sheet([(f'{sequence}-{r["index"]}.png',f'{sequence} | AFTER | frame {r["index"]+1}/8 | {r["time"]:.3f}s | 844 x 390 | ball 12px') for r in frames],sequence+'-8-frames.png')
for sequence in ['swish','goal']:
    items=[]
    for diameter in [8,10,12,14]:
        for mode in ['before','after']:
            items.append((f'read-{sequence}-{mode}-{diameter}.png',f'{sequence} | {mode.upper()} | ball {diameter}px | native size'))
    sheet(items,'readability-'+sequence+'.png')
sheet([(f'contact-{s}-{mode}.png',f'{s} | {mode.upper()} | 12px ball') for s in ['swish','rim','goal','wide'] for mode in ['before','after']],'contact-before-after.png')
def luminance(rgb):
    values=[v/255 for v in rgb]
    values=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in values]
    return sum(a*b for a,b in zip(values,[.2126,.7152,.0722]))
measurements=[]
for row in data['readability']:
    image=Image.open(source/(row['stem']+'.png')).convert('RGB')
    bg=Image.open(source/(row['stem']+'-background.png')).convert('RGB')
    cx,cy=row['ball']['x'],row['ball']['y'];r=row['diameter']/2
    contrasts=[];pixels=[]
    for y in range(max(0,int(cy-r-2)),min(390,math.ceil(cy+r+2))):
        for x in range(max(0,int(cx-r-2)),min(844,math.ceil(cx+r+2))):
            a,b=image.getpixel((x,y)),bg.getpixel((x,y))
            if max(abs(a[k]-b[k]) for k in range(3))<6: continue
            la,lb=luminance(a),luminance(b)
            contrasts.append((max(la,lb)+.05)/(min(la,lb)+.05));pixels.append((x,y))
    contrasts.sort()
    measurements.append({k:row[k] for k in ['sequence','enabled','diameter']}|{
        'changedPixels':len(pixels),'bbox':None if not pixels else [min(x for x,y in pixels),min(y for x,y in pixels),max(x for x,y in pixels)+1,max(y for x,y in pixels)+1],
        'medianContrast':contrasts[len(contrasts)//2] if contrasts else 0,'pixelsContrastAtLeast1_5':sum(c>=1.5 for c in contrasts),
        'method':'Ball-only image difference >=6 RGB levels against the same frame with ballRoot hidden; contrast includes dark seams and shading, no recognition claim'})
(out/'readability.json').write_text(json.dumps(measurements,indent=2)+'\n')
print(json.dumps({'sheets':7,'readabilitySamples':len(measurements)}))
