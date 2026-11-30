#!/usr/bin/env python3
"""Validate every SVG, assemble a deterministic sprite and offline preview."""
import argparse
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = '6806a715a5507a62b6e07193e89c91b2519187be'
NS = '{http://www.w3.org/2000/svg}'
ALLOWED = {'svg','g','rect','circle','path','symbol'}
ATTRS = {'xmlns','viewBox','width','height','fill','stroke','stroke-width',
         'stroke-linecap','stroke-linejoin','x','y','rx','opacity','cx','cy','r','d','id'}
GROUPS = {'sports':'ספורט','racing':'מרוצים','space-ships':'חלליות וספינות',
          'rescue-pursuit':'כיבוי ומרדף','general':'כללי'}
STATES = [('light','normal','בהיר · רגיל'),('light','emphasized','בהיר · מודגש'),
          ('dark','normal','כהה · רגיל'),('dark','emphasized','כהה · מודגש')]

def validate_svg(raw, file):
    assert not re.search(r'<!|<\?',raw), f'{file}: declarations are forbidden'
    root=ET.fromstring(raw)
    assert root.tag == NS+'svg' and root.get('viewBox')=='0 0 24 24', file
    for el in root.iter():
        assert el.tag.startswith(NS) and el.tag[len(NS):] in ALLOWED, f'{file}: forbidden element {el.tag}'
        assert not (el.text or '').strip() and not (el.tail or '').strip(), f'{file}: text node'
        assert set(el.attrib)<=ATTRS, f'{file}: forbidden attribute'
        for value in el.attrib.values():
            assert not re.search(r'url\s*\(|https?:|data:|javascript:|[\u0590-\u08ff]',value,re.I), f'{file}: external or textual content'
    return root

def preview(sprite, icons):
    sections=[]
    for group,label in GROUPS.items():
        cards=[]
        for icon in icons:
            if icon['group']!=group: continue
            samples=[]
            for theme,state,title in STATES:
                sizes=''.join(f'<svg class="icon s{size}" width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><use href="#{icon["id"]}"/></svg>' for size in [24,48])
                samples.append(f'<div class="sample {theme} {state}" data-theme="{theme}" data-state="{state}" aria-label="{title}">{sizes}</div>')
            # Hebrew action labels never appear visually: accessible name only.
            cards.append(f'<article class="card" data-id="{icon["id"]}" aria-label="{escape(icon["aria_label"])}"><code>{icon["id"]}</code><div class="samples">{"".join(samples)}</div></article>')
        sections.append(f'<section data-group="{group}"><h2>{label}<small>{len(cards):02d}</small></h2><div class="grid">{"".join(cards)}</div></section>')
    hidden=sprite.replace('<svg ', '<svg aria-hidden="true" class="sprite" ',1)
    return '''<!doctype html>
<html lang="he" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; connect-src 'none'; font-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>שפת המשחק · 80 אייקונים</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f6fa;color:#14243b;font-family:system-ui,sans-serif}
.sprite{position:absolute;width:0;height:0;overflow:hidden}header,main,footer{max-width:1440px;margin:auto;padding:32px}
header{border-bottom:1px solid #d4dce7}h1{font-size:36px;letter-spacing:-1px;margin:8px 0 12px}p{line-height:1.6;margin:8px 0}
.eyebrow{font-size:13px;letter-spacing:2px;direction:ltr;text-align:right;color:#006bba}label{display:inline-flex;align-items:center;gap:8px;min-height:44px;cursor:pointer}
input{width:18px;height:18px;accent-color:#006bba}input:focus-visible{outline:3px solid #006bba;outline-offset:4px}
.legend{display:flex;flex-wrap:wrap;gap:8px 24px;font-size:13px;color:#42516a}h2{font-size:22px;display:flex;gap:12px;align-items:center;margin:32px 0 16px}small{font-size:12px;background:#d8efff;color:#14243b;padding:5px 8px;border-radius:7px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(232px,1fr));gap:12px}.card{padding:8px;border:1px solid #d9e1eb;background:#fff;border-radius:16px;min-width:0}
code{display:block;direction:ltr;text-align:center;font-size:11px;line-height:24px;color:#52627b}.samples{display:grid;grid-template-columns:1fr 1fr;direction:ltr;gap:4px}
.sample{display:flex;justify-content:center;align-items:center;gap:12px;height:72px;border-radius:10px;--gi-ink:#14243b;--gi-accent:#006bba;--gi-fill:#d8efff;--gi-tile:#e6f4ff}
.light{background:#fff}.dark{background:#101b2d;--gi-ink:#f4f8ff;--gi-accent:#65d7ff;--gi-fill:#214865;--gi-tile:#18344e}
.emphasized{--gi-emphasis:1;--gi-stroke:2.3}.icon{display:block;flex:none}.s24{width:24px;height:24px}.s48{width:48px;height:48px}
body:has(#names:not(:checked)) code{visibility:hidden}footer{font-size:13px;color:#52627b;padding-top:12px;padding-bottom:40px}
@media(prefers-color-scheme:dark){body{background:#0b1321;color:#f4f8ff}header{border-color:#30415a}.card{background:#18253a;border-color:#30415a}.eyebrow{color:#65d7ff}code,.legend,footer{color:#b9c9de}}
@media(max-width:600px){header,main,footer{padding:20px}h1{font-size:28px}.grid{grid-template-columns:1fr}.sample{height:76px}}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto}}
</style>
''' + hidden + '''
<header><div class="eyebrow">BAKASUN / GAME ICONS / V1</div><h1>שפה אחת לכל משחק</h1>
<p>80 אייקונים מקוריים · 24 ו־48 פיקסלים · רגיל ומודגש · בהיר וכהה</p>
<div class="legend"><span>למעלה: בהיר · למטה: כהה</span><span>משמאל: רגיל · מימין: מודגש</span><span>בכל תא: 24 לצד 48</span></div>
<label><input type="checkbox" id="names" checked>מזהים לפיתוח</label></header>
<main>''' + ''.join(sections) + '''</main><footer>CC0 1.0 · יצירה מקורית · ללא פונטים מוטמעים, ללא רשת וללא קלט שמע</footer></html>
'''

def check_scope():
    repo=ROOT.parents[3]
    # Include tracked and untracked changes, and compare with the fixed base.
    prefix=ROOT.relative_to(repo).as_posix()+'/'
    tracked=subprocess.check_output(['git','diff','--name-status',BASE,'--'],cwd=repo,text=True)
    for line in tracked.splitlines():
        status,path=line.split('\t',1)
        assert status=='A' and path.startswith(prefix), f'Only additions under {prefix}: {line}'
    untracked=subprocess.check_output(['git','ls-files','--others','--exclude-standard'],cwd=repo,text=True)
    assert all(p.startswith(prefix) for p in untracked.splitlines()), 'Untracked file outside package'

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true',help='verify generated outputs without writing')
    args=parser.parse_args()
    icons=json.loads((ROOT/'icons.json').read_text())
    assert 70<=len(icons)<=90
    ids=[i['id'] for i in icons]
    assert len(set(ids))==len(ids)
    assert {p.stem for p in (ROOT/'icons').glob('*.svg')}==set(ids)
    symbols=[]
    bodies=[]
    for icon in icons:
        assert set(icon)=={'id','group','aria_label','recommended_use'}
        assert re.fullmatch('[a-z]+(?:-[a-z]+)*',icon['id'])
        assert icon['group'] in GROUPS
        assert re.search('[\u05d0-\u05ea]',icon['aria_label'])
        assert '!' not in icon['aria_label']+icon['recommended_use']
        file=ROOT/'icons'/f'{icon["id"]}.svg'
        raw=file.read_text()
        validate_svg(raw,file)
        body=raw[raw.index('>')+1:raw.rindex('</svg>')].strip()
        bodies.append(body)
        symbols.append(f'<symbol id="{icon["id"]}" viewBox="0 0 24 24" fill="none">\n{body}\n</symbol>')
    assert len(set(bodies))==len(bodies), 'Duplicate artwork'
    sprite='<svg xmlns="http://www.w3.org/2000/svg" fill="none">\n'+ '\n'.join(symbols)+'\n</svg>\n'
    # Validate assembled XML with the same text/external-content guard.
    validate_svg(sprite.replace('fill="none"','viewBox="0 0 24 24" fill="none"',1),'sprite.svg')
    for name,content in [('sprite.svg',sprite),('preview.html',preview(sprite,icons))]:
        if args.check: assert (ROOT/name).read_text()==content, f'Stale {name}'
        else: (ROOT/name).write_text(content,encoding='utf-8')
    files=[p for p in ROOT.rglob('*') if p.is_file()]
    assert len(files)<=150
    total=sum(p.stat().st_size for p in files)
    assert total<=3_000_000
    for file in files:
        assert file.suffix in {'.svg','.json','.html','.md','.py','.mjs'}, file
        assert not re.search('[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]',file.read_text()), f'Forbidden script: {file}'
    check_scope()
    print(json.dumps(dict(icons=len(ids),symbols=len(symbols),files=len(files),bytes=total,
        no_svg_text=True,no_external_assets=True,scope='additions-only',generated='current'),indent=2))

if __name__=='__main__': main()
