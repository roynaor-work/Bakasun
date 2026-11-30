#!/usr/bin/env python3
"""Original vector artwork. Run python3 generate-assets.py, then node render-assets.mjs."""
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FONT = base64.b64encode((ROOT / 'fonts/Heebo.ttf').read_bytes()).decode()
FONT_CSS = f"@font-face{{font-family:Heebo;src:url(data:font/ttf;base64,{FONT})}}text{{font-family:Heebo,sans-serif}}"

def svg(w, h, body, font=False):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><title>My City original store artwork</title><defs><linearGradient id="sea" x2="1" y2="1"><stop stop-color="#127f9b"/><stop offset="1" stop-color="#07556d"/></linearGradient><linearGradient id="night" x2="1" y2="1"><stop stop-color="#173348"/><stop offset="1" stop-color="#091d2e"/></linearGradient></defs>' + (f'<style>{FONT_CSS}</style>' if font else '') + body + '</svg>'

# All silhouettes are geometric drawings created for this package. No game art is copied.
CITY = '''
<ellipse cx="512" cy="740" rx="276" ry="62" fill="#053e56" opacity=".23"/>
<path d="M251 594Q251 557 290 548L689 522Q744 520 772 571L800 655Q813 698 770 720L525 811Q500 820 475 807L243 688Q215 674 228 641Z" fill="#24b9a9"/>
<path d="M251 572Q251 538 291 532L690 505Q740 504 768 553L793 616Q808 654 768 675L525 766Q500 775 477 762L247 654Q218 640 231 609Z" fill="#f6ebca"/>
<path d="M301 593L486 688Q507 701 535 688L717 620" fill="none" stroke="#133d52" stroke-width="61" stroke-linecap="round"/>
<path d="M306 593L487 685Q510 698 534 685L713 620" fill="none" stroke="#f7d775" stroke-width="5" stroke-dasharray="18 20"/>
<path d="M308 497L410 444L492 488V613L409 652L308 602Z" fill="#f0785c"/>
<path d="M410 444L492 488V613L410 652Z" fill="#cb4c49"/>
<path d="M291 492L391 398Q402 389 414 396L506 476L411 526Z" fill="#ffe0a0"/>
<path d="M411 526L506 476L414 396L404 397Z" fill="#e9b96b"/>
<path d="M480 396L593 340L683 383V560L571 613L480 568Z" fill="#5bc7c3"/>
<path d="M593 340L683 383V560L593 602Z" fill="#1e9c9c"/>
<path d="M480 396L593 340L683 383L571 439Z" fill="#c3efda"/>
<path d="M531 410V351L593 320L636 342V407L576 436Z" fill="#d9f4df"/>
<path d="M593 320L636 342V407L593 428Z" fill="#61b9af"/>
<path d="M629 474L703 438L754 464V573L680 608L629 583Z" fill="#f6be50"/>
<path d="M703 438L754 464V573L703 598Z" fill="#dd8a36"/>
<path d="M629 474L703 438L754 464L680 500Z" fill="#ffe6a7"/>
<g fill="#123f55"><path d="M334 533L357 545V579L334 568Z"/><path d="M374 553L397 565V599L374 588Z"/><path d="M506 445L529 456V492L506 481Z"/><path d="M546 465L569 476V512L546 501Z"/><path d="M506 507L529 518V554L506 543Z"/><path d="M546 527L569 538V574L546 563Z"/><path d="M648 507L666 515V547L648 538Z"/></g>
<path d="M362 429V367" stroke="#164e59" stroke-width="16" stroke-linecap="round"/>
<circle cx="362" cy="345" r="43" fill="#9cce63"/><path d="M362 306A40 40 0 0 0 340 380" fill="none" stroke="#bfdf7f" stroke-width="12"/>
<circle cx="715" cy="346" r="42" fill="#ffd575"/>
'''

def icon_a():
    return svg(1024, 1024, '<rect width="1024" height="1024" fill="url(#sea)"/><circle cx="512" cy="512" r="403" fill="#209bad" opacity=".35"/><path d="M100 750Q200 690 290 747M765 248Q854 193 927 225" fill="none" stroke="#7cd8d0" stroke-width="15" stroke-linecap="round" opacity=".28"/>' + CITY)

def icon_b():
    return svg(1024, 1024, '''<rect width="1024" height="1024" fill="#f6ebca"/>
<g transform="rotate(-9 512 512)"><rect x="186" y="186" width="652" height="652" rx="164" fill="#0d657a"/>
<rect x="222" y="222" width="274" height="274" rx="66" fill="#f07a5b"/>
<circle cx="359" cy="359" r="91" fill="#ffe7b2"/><path d="M359 268Q305 359 359 450M359 268Q413 359 359 450M268 359H450M289 302Q359 350 429 302M289 416Q359 369 429 416" fill="none" stroke="#c75946" stroke-width="12"/>
<rect x="528" y="222" width="274" height="274" rx="66" fill="#47b5ad"/>
<path d="M560 452V346L608 317L655 344V452M658 452V297L707 273L754 300V452" fill="#ffdf99"/><path d="M582 370H601M582 404H601M683 333H704M683 370H704M683 407H704M726 349H742M726 385H742" stroke="#0e6274" stroke-width="14"/>
<rect x="222" y="528" width="580" height="274" rx="66" fill="#c5dd83"/>
<path d="M276 730L420 574L511 683L600 593L749 745Z" fill="#168b91"/><path d="M420 574L367 634L401 629L422 648L440 628L469 636Z" fill="#fff3d7"/><path d="M600 593L563 639L593 631L612 650L635 633Z" fill="#fff3d7"/>
</g>''')

def icon_c():
    return svg(1024, 1024, '''<rect width="1024" height="1024" fill="url(#night)"/>
<path d="M236 762V433A276 276 0 0 1 788 433V762Z" fill="#c6df86"/>
<circle cx="660" cy="350" r="72" fill="#ef785e"/>
<path d="M270 762V500L380 449L469 492V762M445 762V373L550 327L630 365V762M609 762V552L706 509L754 535V762" fill="#137f87"/>
<path d="M380 449L469 492V762H380M550 327L630 365V762H550M706 509L754 535V762H706" fill="#0b5f70"/>
<path d="M307 541V584M307 626V670M488 416V458M488 501V543M488 586V628M647 585V624M647 667V708" stroke="#f8e6b4" stroke-width="19"/>
<path d="M252 779Q512 632 772 779" fill="none" stroke="#f5bf65" stroke-width="69"/>
<path d="M259 779Q512 645 765 779" fill="none" stroke="#183b4e" stroke-width="5" stroke-dasharray="22 24"/>
''')

for name, data in [('a-city', icon_a()), ('b-play', icon_b()), ('c-gateway', icon_c())]:
    (ROOT / f'icons/{name}.svg').write_text(data)

# Android 108dp layers represented at 10px/dp. Essential artwork is entirely
# inside the 66dp safe circle (radius330 at540); transparent pixels are deliberate.
(ROOT/'icons/android/foreground.svg').write_text(svg(1080,1080, '<g transform="translate(156 156) scale(.75)">' + CITY + '</g>'))
(ROOT/'icons/android/background.svg').write_text(svg(1080,1080,'<rect width="1080" height="1080" fill="#09677f"/>'))
(ROOT/'icons/android/monochrome.svg').write_text(svg(1080,1080, '''<g fill="#fff" transform="translate(27 27) scale(.95)"><path d="M335 668V460L456 400L535 440V668ZM531 669V371L640 318L725 362V669ZM713 667V503L770 474L806 492V667Z"/><path d="M293 680L540 795L813 680V730L540 848L293 730Z"/></g>'''))
(ROOT/'icons/android/ic_launcher.xml').write_text('''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/store_icon_background" />
    <foreground android:drawable="@drawable/store_icon_foreground" />
    <monochrome android:drawable="@drawable/store_icon_monochrome" />
</adaptive-icon>
''')

for lang in ['he','en']:
    he=lang=='he'
    art='<g transform="translate(-24 -27) scale(.56)">'+CITY+'</g>' if he else '<g transform="translate(478 -27) scale(.56)">'+CITY+'</g>'
    title='העיר שלי' if he else 'My City'
    caption='עיר קטנה. הרבה דרכים לשחק.' if he else 'A small city. Plenty to play.'
    x=944 if he else 64
    body=f'''<rect width="1024" height="500" fill="#102f43"/>
<circle cx="{271 if he else 775}" cy="250" r="235" fill="#14586a"/>
<path d="M0 459Q160 399 340 462T680 460T1024 455" fill="none" stroke="#287784" stroke-width="2"/>
{art}
<g text-anchor="start" direction="{'rtl' if he else 'ltr'}"><text x="{x}" y="171" font-size="18" font-weight="500" fill="#9bd4ce">{'בונים עיר. בוחרים משחק.' if he else 'BUILD A CITY. CHOOSE A GAME.'}</text>
<text x="{x}" y="269" font-size="{'76' if he else '86'}" font-weight="800" fill="#fff0ce">{title}</text>
<text x="{x}" y="322" font-size="{'25' if he else '26'}" fill="#fff0ce">{caption}</text></g>'''
    (ROOT/f'feature/feature-{lang}.svg').write_text(svg(1024,500,body,True))

for lang in ['en','he']:
    rtl=lang=='he'
    # Transparent screenshot aperture: x381 y300 width2106 height972.
    tx=2728 if rtl else 140
    caption = 'עיר קטנה. הרבה דרכים לשחק.' if rtl else 'A small city. Plenty to play.'
    body=f'''<path d="M0 0H2868V1320H0Z M381 300V1272H2487V300Z" fill="#102f43" fill-rule="evenodd"/>
<path d="M0 900Q160 940 290 1120M2590 80Q2700 120 2868 95" fill="none" stroke="#1a5c6b" stroke-width="22" stroke-linecap="round"/>
<circle cx="{'165' if rtl else '2695'}" cy="191" r="47" fill="#f47960"/>
<g text-anchor="start" direction="{'rtl' if rtl else 'ltr'}"><text x="{tx}" y="92" fill="#a9d8d2" font-size="32" font-weight="600">{'העיר שלי' if rtl else 'MY CITY'}</text><text id="caption" x="{tx}" y="213" fill="#fff2d2" font-size="96" font-weight="800">{caption}</text></g>
<rect x="370" y="289" width="2128" height="994" rx="15" fill="none" stroke="#64bcb7" stroke-width="10"/>
'''
    (ROOT/f'screenshot-frames/frame-{lang}.svg').write_text(svg(2868,1320,body,True))

slots=[]
for idiom,pt,scales in [('iphone','20',[2,3]),('iphone','29',[2,3]),('iphone','40',[2,3]),('iphone','60',[2,3]),('ipad','20',[1,2]),('ipad','29',[1,2]),('ipad','40',[1,2]),('ipad','76',[1,2]),('ipad','83.5',[2]),('ios-marketing','1024',[1])]:
    for scale in scales:
        size=int(float(pt)*scale)
        slots.append({'idiom':idiom,'size':f'{pt}x{pt}','scale':f'{scale}x','filename':f'icon-{size}.png'})
(ROOT/'icons/ios/AppIcon.appiconset/Contents.json').write_text(json.dumps({'images':slots,'info':{'version':1,'author':'xcode'}},indent=2)+'\n')
listing={}
for lang in ['he','en']:
    parts=re.split(r'^\[([a-z_]+)\]\n',(ROOT/f'listing/{lang}.txt').read_text(),flags=re.M)
    fields={parts[i]:parts[i+1].strip() for i in range(1,len(parts),2)}
    listing[lang]={k:fields[k] for k in ['title','short_description','full_description','keywords','whats_new']}
preview=ROOT/'preview.html'
if preview.exists():
    text=preview.read_text()
    text=re.sub(r'(?s)(<!-- LISTING_DATA_START -->).*?(<!-- LISTING_DATA_END -->)',lambda m:m[1]+'<script type="application/json" id="listingData">'+json.dumps(listing,ensure_ascii=False).replace('<','\\u003c')+'</script>'+m[2],text)
    preview.write_text(text)
print('SVG sources, iOS catalog and preview listing data generated')
