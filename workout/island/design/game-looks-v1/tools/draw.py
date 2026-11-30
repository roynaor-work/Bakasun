"""Generate the original SVG components from authored vector shapes.

Runs with Python's standard library and writes only to assets/.
"""
from pathlib import Path
from random import Random

PACKAGE = Path(__file__).resolve().parents[1]
INK = '#14243b'


def svg(content, width=844, height=390):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
            f'viewBox="0 0 {width} {height}" stroke-linejoin="round" stroke-linecap="round">\n'
            f'{content}\n</svg>\n')


def path(d, fill='none', stroke='none', weight=1, extra=''):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{weight}" {extra}/>'


def group(elements, extra=''):
    return f'<g {extra}>\n' + '\n'.join(elements) + '\n</g>'


def gradient(name, stops, angle='x2="0" y2="1"'):
    colors = ''.join(f'<stop offset="{offset}" stop-color="{color}"/>' for offset, color in stops)
    return f'<linearGradient id="{name}" {angle}>{colors}</linearGradient>'


def circle(x, y, r, color, extra=''):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}" {extra}/>'


def base(top, lower, stops=''):
    return (f'<defs>{gradient("sky", [(0, top), (1, lower)])}{stops}</defs>\n'
            '<rect width="844" height="390" fill="url(#sky)"/>')


def starfield(seed, tint, count=96):
    rng = Random(seed)
    stars = []
    for i in range(count):
        x, y = rng.randint(0, 844), rng.randint(0, 390)
        r = rng.choice([.45, .65, .8, 1.2])
        a = rng.choice([.18, .26, .43, .68])
        stars.append(circle(x, y, r, tint, f'opacity="{a}"'))
        if i % 19 == 0 and 101 < y < 291:
            stars.append(path(f'M{x-4} {y}h8m-4 -4v8', stroke=tint, extra='opacity=".6"'))
    return group(stars)


def planet(x, y, radius, colors, bands, ring=''):
    light, mid, dark, rim = colors
    # An offset light source is clipped to the planet; rings sit on both sides of its silhouette.
    defs = f'''<defs>
<radialGradient id="globe" cx=".30" cy=".25" r=".80">
  <stop stop-color="{light}"/><stop offset=".55" stop-color="{mid}"/><stop offset="1" stop-color="{dark}"/>
</radialGradient>
<clipPath id="surface">{circle(0, 0, radius, '#fff')}</clipPath>
</defs>'''
    arc = f'<ellipse rx="{radius * 1.76:.0f}" ry="{radius * .32:.0f}" transform="rotate(-24)"'
    back = f'{arc} fill="none" stroke="{rim}" opacity=".4" stroke-width="6"/>' if ring else ''
    front = path(f'M{-radius*1.68:.0f} 0 A{radius*1.75:.0f} {radius*.34:.0f} -24 0 0 {radius*1.58:.0f} {-radius*.62:.0f}', stroke=rim, weight=3, extra='opacity=".76"') if ring else ''
    return group([defs, back, circle(0, 0, radius+5, rim, 'opacity=".14"'),
                  circle(0, 0, radius, 'url(#globe)', f'stroke="{INK}" stroke-width="4"'),
                  group(bands, 'clip-path="url(#surface)"'), front,
                  path(f'M{-radius*.93:.0f} {-radius*.34:.0f} A{radius:.0f} {radius:.0f} 0 0 1 {radius*.5:.0f} {-radius*.86:.0f}', stroke=rim, weight=3, extra='opacity=".8"')],
                 f'transform="translate({x} {y})"')


def debris(positions, colors):
    face, edge, glint = colors
    form = [path('M-23 -4L-8 -16 14 -14 23 -1 17 11 -5 15 -20 8Z', face, INK, 3),
            path('M-23 -4 -6 -4 2 -11 14 -14 23 -1 8 2 -5 15', edge, INK, 2),
            path('M-15 -7 -7 -12 4 -11', stroke=glint, weight=2)]
    return '\n'.join(group(form, f'transform="translate({x} {y}) rotate({a}) scale({s})"') for x, y, a, s in positions)


def space_backdrops():
    ice = [
        base('#090f26','#1d3454'),
        path('M-30 215Q110 124 303 175T691 153Q771 117 875 94V320Q705 317 535 286T172 311L-30 354Z','#224263',extra='opacity=".52"'),
        starfield(11,'#c1e6ff'),
        path('M-15 180Q234 130 481 230T865 243M-20 202Q194 153 410 245T863 274',stroke='#708da9',weight=1.5,extra='opacity=".24"'),
        planet(36,299,96,('#cceaf1','#456b93','#10283d','#91dce9'),[
            path('M-115 -30Q-28 -62 14 -50T114 -81L117 -60Q40 -21 -3 -32T-112 -8Z','#f0f7ff',extra='opacity=".44"'),
            path('M-111 11Q-56 -17 -10 -6T110 -39L112 -22Q49 12 5 9T-111 33Z','#abd8f3',extra='opacity=".38"'),
            path('M-107 58Q-33 28 7 32T104 7L99 27Q58 62 7 58T-108 78Z','#182d54',extra='opacity=".49"'),
            path('M-106 82Q-37 60 19 67T107 49',stroke='#c5fcff',weight=3,extra='opacity=".41"')], True),
        debris([(224,198,28,.55),(189,224,48,.31),(597,292,-15,.85),(648,316,28,.56),(619,265,-20,.28),(724,125,-10,.36)],('#557493','#243f67','#9eddff')),
        path('M-15 378Q97 372 189 341m-124 33q76-19 115-46',stroke='#6b98b6',weight=1.5,extra='opacity=".4"'),
    ]
    ember = [
        base('#170f27','#3b233b'),
        path('M-20 205Q121 101 276 162T560 196Q729 147 868 162V280Q696 228 561 275T301 268Q154 207-20 320Z','#613448',extra='opacity=".55"'),
        path('M-20 283Q173 174 297 229T509 246L474 271Q353 253 291 259T-20 354Z','#985653',extra='opacity=".35"'),
        starfield(22,'#f6c4b0',74),
        planet(677,280,111,('#603a55','#3a2740','#1a142a','#ffb084'),[
            path('M-82 -78L-61 -54 -69 -31 -87 -36 -119 -2M-61 -54 -24 -46 -8 -18 17 -11 32 15M-8 -18 -21 17 -6 36 -16 59 16 93M-21 17 -55 21 -72 45 -104 54',stroke='#f08372',weight=4,extra='opacity=".68"'),
            path('M32 15 61 9 93 -14 116 -10M32 15 43 36 72 50 85 81M43 36 28 64 36 100',stroke='#a35d6e',weight=2),
            path('M-112 -17 -91 -62 -69 -31 -89 -18 -83 15 -101 32Z','#5f3551',INK,2),
            path('M-12 51 14 36 34 42 29 70 58 97 -31 118Z','#281e35')
        ]),
        path('M555 236Q583 148 655 143M569 224Q595 167 628 158',stroke='#f8a97a',weight=2,extra='opacity=".54"'),
        debris([(130,197,16,1.04),(94,229,-42,.61),(186,242,77,.48),(247,275,24,.81),(208,294,43,.33),(306,348,-12,1.45), (348,322,75,.54)],('#a05c63','#4d3553','#ffc99f')),
        path('M69 214l-14 10m170 31-22 18m105 32-31 28m102-9-18 14',stroke='#f59675',weight=2,extra='opacity=".60"'),
    ]
    aurora = [
        base('#0d1b2d','#143a48'),
        starfield(33,'#c4ffdc',85),
        path('M-24 140Q145 140 245 218T500 190Q658 87 879 106Q695 147 617 255T294 313Q106 201-24 250Z','#22786f',extra='opacity=".33"'),
        path('M-27 165Q122 168 244 240T486 223Q650 117 880 122Q667 155 573 248T315 290Q97 198-19 232Z','#3bb99a',extra='opacity=".39"'),
        path('M-22 198Q100 177 242 257T485 236Q690 118 870 140',stroke='#adf1ac',weight=3,extra='opacity=".64"'),
        path('M-26 221Q86 194 245 274T513 239Q685 131 868 160',stroke='#55bcaf',weight=1.4,extra='opacity=".65"'),
        planet(761,343,59,('#b5ebbb','#4c8b76','#14314b','#a1fbe2'),[
            path('M-66 10Q4 -48 60 -26L65 -15Q-8 -15 -68 30Z','#abeeae',extra='opacity=".48"'),
            path('M-72 44Q-9 -4 67 -5',stroke='#d5f6bd',weight=3,extra='opacity=".43"')
        ]),
        debris([(55,333,51,.82),(79,312,-10,.38),(153,350,-12,.5),(637,125,30,.46),(654,111,72,.25)],('#56a88f','#28546a','#b5f8c7')),
    ]
    return {'ice-orbit':ice,'copper-eclipse':ember,'polar-aurora':aurora}


def naval_sky(top, horizon, far, near):
    return base(top, horizon, gradient('sea', [(0, far), (.3, near), (1, '#102b47')]))


def sea(horizon):
    return f'<rect y="{horizon}" width="844" height="{390-horizon}" fill="url(#sea)"/>'


def coast_waves(seed, horizon, tone):
    rng = Random(seed)
    waves = []
    for y in [horizon+8, horizon+16, horizon+28, horizon+45, horizon+67,
              horizon+95, horizon+134, horizon+183, horizon+240]:
        scale = (y-horizon)/56
        for x in range(-25, 850, int(40 + 72*scale)):
            x += rng.randint(-20, 22)
            length = round(8 + rng.randrange(18,52) * scale)
            h = round(1+scale*.8, 1)
            waves.append(path(f'M{x} {y}q{round(length*.28)} {-h} {round(length*.52)} 0t{round(length*.48)} 0',
                              stroke=tone, weight=round(.55+min(scale,1.3),1), extra='opacity=".27"'))
    return group(waves)


def bluff(x, y, s, colors, shape):
    a, b, c, coast = colors
    left = ('M0 0Q30-9 46-16L77-53 110-69 138-45 151-52 173-30 190-19 225-8 250 0Z',
            'M44-8 77-53 110-69 103-38 125-31 138-45 151-52 152-24 177-13Z',
            'M77-53 110-69 138-45 104-38Z')
    right = ('M0 0 34-9 57-31 72-30 93-71 122-79 145-55 155-58 189-26 213-17 250 0Z',
             'M37-5 56-29 72-30 93-71 103-45 122-39 145-55 155-58 148-25 177-10Z',
             'M93-71 122-79 145-55 124-51 103-45Z')
    ridge, shadow, facet = right if shape else left
    return group([path('M-24 2Q76 34 235 13L272 4Q212 -11 107 -6T-24 2Z',coast,INK,2.5),
                  path(ridge,a,INK,3),path(shadow,b),path(facet,c),
                  path('M-13 9Q5 12 21 13m166 4q29-3 49-8',stroke=coast,weight=2)],f'transform="translate({x} {y}) scale({s})"')


def naval_backdrops():
    reef = [
        naval_sky('#60969f','#daf2d4','#468f99','#1c697c'),
        circle(126,61,20,'#fcf4ce','opacity=".74"'),
        path('M-20 116 34 98 76 104 116 87 148 100 203 94 267 117 344 111 386 102 409 111 465 115 521 94 574 100 605 88 650 104 698 101 736 90 790 102 860 98V138H-20Z','#709c9c',extra='opacity=".63"'),
        sea(120),
        path('M-20 156Q135 151 252 155T503 151Q680 137 866 162V242Q683 218 540 241T240 242Q95 228-20 270Z','#55b1a2',extra='opacity=".38"'),
        path('M-12 220Q80 181 174 192T286 221Q171 222 115 253T-12 283Z','#88c9a2',extra='opacity=".27"'),
        path('M-15 221q120-33 210-19 26 5 43 13-78-3-151 21-57 18-102 18Z','#a1d2ad',extra='opacity=".18"'),
        path('M3 256q69-8 105-23m30-6q35-12 65-12m-41 15q27-6 51-7m-171 34q16-4 33-8',
             stroke='#d9ead0',weight=1.4,extra='opacity=".37"'),
        path('M863 202Q779 191 688 214T561 245Q683 218 868 271Z','#88c9a2',extra='opacity=".26"'),
        coast_waves(11,120,'#dcffed'),
        bluff(-24,148,1.13,('#6c957a','#447369','#9ec098','#f2d8a0'),False),
        bluff(598,146,1.04,('#648b76','#3e6768','#a5c199','#f1d6a0'),True),
        path('M-15 159Q67 175 200 157m403-1q124 20 252-1M33 169q48 8 87 1m552-2q60 7 132-1',stroke='#dbf7df',weight=2,extra='opacity=".7"'),
    ]
    fog = [
        naval_sky('#15243e','#80a7b9','#3b605e','#22495e'),
        circle(628,67,33,'#d6e7e9','opacity=".13"'),circle(628,67,24,'#dbe7ec','opacity=".82"'),
        path('M0 120 65 97 121 110 181 90 230 117 295 111 337 117 413 112 469 116 520 97 605 104 702 91 761 106 844 92V136H0Z','#375974'),
        sea(119),
        bluff(-43,147,1.24,('#365770','#203654','#55788a','#7792a5'),True),
        bluff(632,139,.98,('#2d4f6a','#1c334d','#547180','#678596'),False),
        path('M-20 143Q122 122 260 144T527 138Q721 120 864 135V154Q689 146 556 156T274 156Q104 142-20 164Z','#b8d5d5',extra='opacity=".27"'),
        coast_waves(22,120,'#a9dadd'),
        path('M128 132V98h9v34m-13-34h17l-4-6h-9Z','#536482',INK,3),
        path('M132 96 229 141 140 104Z','#f7d898',extra='opacity=".23"'),
        path('M-16 257Q167 224 240 232m355 40Q735 237 873 245',stroke='#69b1bf',weight=2,extra='opacity=".37"'),
    ]
    dusk = [
        naval_sky('#715477','#f3b579','#9d787e','#5e566e'),
        circle(590,99,45,'#fed59d','opacity=".22"'),circle(590,99,34,'#ffe5b5'),
        path('M-20 101Q74 94 153 100T347 96m210-12q61-11 115-3t190-4m-710-5q123 12 208-4',stroke='#ffdba8',weight=4,extra='opacity=".53"'),
        path('M-25 122 58 102 112 111 216 96 286 116 342 106 412 122 488 110 522 119 655 111 703 97 752 104 863 90V133H-25Z','#786078',extra='opacity=".76"'),
        sea(120),
        path('M550 121H625l89 172-193-14Z','#f4b887',extra='opacity=".18"'),
        coast_waves(33,120,'#facda9'),
        path('M-20 154 20 145 44 131 85 130 85 122H102V131H149V138H172V145L231 149 258 157Q131 165-20 163Z','#53566a',INK,3),
        path('M626 145 652 137 678 133 715 113 738 117 762 104 790 109 826 90 867 91V153Q742 159 626 152Z','#534759',INK,3),
        path('M36 139H172m-124 7H185m523-4 45-13 29 2 74-26',stroke='#d18b76',weight=2,extra='opacity=".65"'),
        path('M-18 169Q94 179 242 164m379-3q129 11 238-5',stroke='#ffbf9b',weight=2,extra='opacity=".64"'),
    ]
    return {'reef-channel':reef,'moon-watch':fog,'amber-strait':dusk}


def coastal_sky(top, haze, sea_far, sea_near, bank):
    return base(top,haze,gradient('sea',[(0,sea_far),(1,sea_near)]) +
                gradient('bank',[(0,bank[0]),(1,bank[1])]))


def bank(colors):
    pale, shade = colors
    return [
        path('M-10 258Q92 243 204 256Q324 278 449 276T666 267Q745 268 854 251V392H-10Z','url(#bank)',INK,3),
        path('M-10 262Q96 247 202 262Q335 286 468 280T671 273Q783 271 854 257',stroke=pale,weight=3,extra='opacity=".68"'),
        path('M-20 284Q103 261 199 283T460 291M531 288Q693 283 860 269',stroke=shade,weight=2,extra='opacity=".53"'),
    ]


def crop_rows(colors):
    dark, light = colors
    rows = []
    for x, y, s in [(1,293,.62),(38,298,.7),(77,304,.75),(123,310,.84),(173,316,.99),
                    (717,291,.56),(745,294,.62),(777,297,.74),(811,303,.84),(846,308,.97)]:
        rows.append(group([
            path('M-38 13Q-6 5 27 8',stroke=dark,weight=5),
            path('M-28 10q3-11 10-11-2 7-9 11m13-2q3-12 12-13-4 9-11 13m14-1Q6-6 14-8 12 1 4 6m13 1Q24-4 31-5 28 1 21 7',
                 light,dark,2)
        ],f'transform="translate({x} {y}) scale({s})"'))
    return group(rows)


def reed_beds(colors):
    leaf, edge = colors
    beds = []
    for x, y, s in [(4,268,1.24),(29,277,.8),(65,274,.78),(100,281,.84),(140,279,.56),
                    (638,281,.60),(697,272,.72),(816,268,.93),(841,283,1.22)]:
        beds.append(group([
            path('M0 0Q-16-4-22-25-9-20-1-3Q-6-20 1-34 9-23 3-3Q13-26 24-24 19-8 6 2Z',leaf,edge,3),
            path('M-2 0l2-20m7 22 11-17m-22 14-12-12',stroke=edge,weight=1.5)
        ],f'transform="translate({x} {y}) scale({s})"'))
    return group(beds)


def lantern(x, y, s, colors):
    shade, flame = colors
    return group([
        circle(0,-26,19,flame,'opacity=".14"'),
        path('M-3 0V-18m6 18V-18',stroke=shade,weight=4),
        path('M-8-20v-12l8-6 8 6v12Z',shade,INK,2.5),
        path('M-5-31H5V-23H-5Z',flame,INK,1.5),
        path('M-11-20H11M-10-33H10',stroke=INK,weight=2.5),
        path('M0-30v4',stroke='#fff2ce',weight=2.5)
    ],f'transform="translate({x} {y}) scale({s})"')


def farm_backdrops():
    harvest = [
        coastal_sky('#486e8b','#f0d6a4','#779c97','#377a79',('#dcaf6e','#795d52')),
        circle(171,98,40,'#fbd894','opacity=".28"'),circle(171,98,30,'#fae2a8'),
        path('M-15 82Q75 71 131 78m245-6q55-10 157-10t178 15M276 119q67-6 125-3m281-13q69-13 183-7',stroke='#fce0af',weight=4,extra='opacity=".47"'),
        path('M-9 160 62 129 107 141 160 128 206 152 256 143 325 153 391 142 474 161 555 143 604 154 689 135 731 140 803 129 853 151V176H-9Z','#79978e'),
        sea(166),
        bluff(-19,183,1,('#759876','#52766c','#9eb177','#e5c28e'),False),
        bluff(665,179,.79,('#769281','#58736b','#a0ad7c','#e5c28e'),True),
        path('M129 143v-22l12-10 16 10v23Z','#bf7957',INK,3),
        path('M127 123l14-15 19 14m-15 19v-10h7v10',stroke='#f3c488',weight=2),
        coast_waves(49,166,'#f5edbf'),
        *bank(('#fff0bc','#765638')),
        crop_rows(('#695640','#b69055')),
        path('M-15 334Q79 328 150 343m526-9q85-17 184-12',stroke='#d5a76e',weight=3,extra='opacity=".7"'),
    ]
    marsh = [
        coastal_sky('#415d6c','#c2d3c6','#6f9b9c','#3e6972',('#718c77','#394e50')),
        path('M-22 93Q47 61 134 81T279 76Q339 64 398 69m155 13q62-18 143-5q81 11 174-9',
             stroke='#a5bfc5',weight=5,extra='opacity=".20"'),
        path('M-8 125Q80 90 187 124T364 126Q473 107 559 128T855 112V167H-8Z','#bccbcc',extra='opacity=".44"'),
        path('M-20 168 26 148 49 149 63 136 73 146 96 126 115 141 143 122 158 151 192 159 252 168M577 167l51-17 40-2 20-20 15 16 32-25 16 26 34-10 15 15 54 8v13H577Z','#6f8b8b'),
        sea(165),
        bluff(-45,180,.82,('#638481','#416161','#92ac96','#a6b1a1'),True),
        bluff(664,179,.94,('#648684','#47676d','#89aa9c','#9aafac'),False),
        path('M-12 183Q127 166 254 182T489 180Q659 165 857 173V191Q692 188 509 196T241 195Q109 184-12 201Z','#d8e2cc',extra='opacity=".27"'),
        coast_waves(58,165,'#c5efe1'),
        path('M-13 237Q48 234 92 245T184 248M651 238q68 10 100-2t106-6',
             stroke='#afcdbb',weight=3,extra='opacity=".30"'),
        path('M55 186q26 5 52 1m16 3q15 2 32 0m540 0q67 5 120-6',
             stroke='#e1ecce',weight=2,extra='opacity=".60"'),
        *bank(('#c2d6be','#3a5950')),
        reed_beds(('#93ae78','#344b45')),
        path('M-14 318Q113 301 215 323m396 5q93-21 249-17',stroke='#6f9685',weight=2,extra='opacity=".7"'),
    ]
    lanterns = [
        coastal_sky('#282741','#c0888b','#676785','#414a66',('#8d6b67','#433749')),
        circle(152,92,39,'#efd3bb','opacity=".15"'),circle(152,92,29,'#f0c6ab'),
        path('M145 82q8-7 19-3m-31 24q13 6 31 2m-20 6h9',stroke='#d49e9a',weight=3,extra='opacity=".66"'),
        path('M-7 155 46 146 63 137 99 146 146 128 189 144 259 145 295 155 337 150 400 159 497 147 520 151 585 142 644 152 704 139 738 144 782 127 860 139V178H-7Z','#665579'),
        sea(165),
        bluff(-21,183,.89,('#5c526b','#3e435d','#867287','#ab7c79'),False),
        bluff(657,179,.86,('#62566f','#43435f','#8d758c','#ad7a7a'),True),
        path('M107 166h91l60 103-161-13Z','#f5b28d',extra='opacity=".13"'),
        path('M-12 111q66-11 105-3m136 19q79-13 168-6t171-8m35 6q73-8 126 5t130 0',
             stroke='#e2a9a5',weight=3,extra='opacity=".25"'),
        coast_waves(67,165,'#e7b8ba'),
        *bank(('#eab1a1','#54384c')),
        path('M-10 293Q83 269 202 300m435-8q113-19 227-17',stroke='#cd9783',weight=2,extra='opacity=".72"'),
        lantern(66,294,.86,('#684e5b','#ffc67b')),lantern(150,289,.64,('#684e5b','#ffc67b')),
        lantern(694,291,.69,('#694f59','#ffd181')),lantern(818,303,1.03,('#684e5b','#ffc67b')),
    ]
    return {'harvest-shore':harvest,'reed-mist':marsh,'lantern-bank':lanterns}


def texture(kind, tint, seed):
    rng = Random(seed)
    marks = []
    for _ in range(25):
        x, y = rng.randrange(7,151), rng.randrange(7,89)
        a = rng.choice([.13,.20,.32,.44])
        if kind == 'weave':
            shape = f'M{x-3} {y}l3 -2 3 2 -3 2Z'
        elif kind == 'current':
            shape = f'M{x-6} {y}q4 -2 9 0l3 0'
        else:
            shape = f'M{x-3} {y+1}q2 -3 5 -4m-1 5 3 -2'
        marks.append(path(shape,stroke=tint,weight=rng.choice([.8,1,1.3]),extra=f'opacity="{a}"'))
    return svg(group(marks),160,96)


def impact(x, y, scale, colors):
    main, core = colors
    return group([
        path('M-24-1 -13-4 -17-13 -7-10 -3-24 3-11 13-19 11-8 25-7 14 1 22 11 9 8 7 22 0 11 -12 20 -9 8 -22 10Z',main,INK,3.1),
        path('M-10 0 -3-3 -2-11 3-4 11-5 7 2 11 7 2 7 -3 13 -5 5Z',core),
        path('M-29-12l-7-4m29-15 1-6m31 19 7-4m-9 39 8 5m-48-6-8 5',stroke=main,weight=2.5),
    ],f'id="impact" transform="translate({x} {y}) scale({scale})"')


def streak(x, y, height, colors):
    main, core = colors
    return group([
        path(f'M0 {-height/2} Q7 {-height/3} 4 2L0 {height/1.4:.1f} -4 1Q-6 {-height/3} 0 {-height/2}Z',main,INK,2.7),
        path(f'M0 {-height/2+5:.1f}V{height/4:.1f}',stroke=core,weight=3)
    ],f'transform="translate({x} {y})"')


def space_effects(kind, colors):
    main, core = colors
    accents = [
        [path('M382 141l8-12 8 12-8 12Z',main,INK,2.5),path('M390 135v12',stroke=core,weight=2)],
        [path('M406 152l-17-21 3 13-10-2 11 14Z',main,INK,2.5),path('M399 149l-6-6',stroke=core,weight=2)],
        [circle(393,138,9,main,f'stroke="{INK}" stroke-width="3"'),circle(393,138,4,core)],
    ]
    return [
        impact(551,122,.64,colors),
        group([streak(422,250,24,colors),streak(422,199,24,colors),
               path('M413 288 415 273m14 15-2-15',stroke=main,weight=2)],'id="propulsion"'),
        group(accents[kind],'id="pickup"')
    ]


def naval_effects(kind, colors):
    main, core = colors
    splash = [
        path('M-38 8Q-24 4-16-3l-7-12 13 6 8-17 6 17 11-8-3 13Q26 0 36 8Z',main,INK,3),
        path('M-15 6q10-2 14-17l4 11 9-4-3 7 13 4Z',core),
        path('M-28-13l-6-5m46-6 2-5m9 14 7-4',stroke=main,weight=3),
    ]
    lane = [
        path('M416 251Q397 268 393 293t-12 37l-14 16 24-10q12-11 14-31t13-52ZM426 252q18 15 23 45t13 37l14 16-25-12q-11-12-14-32t-13-49Z',
             main,INK,2.6,extra='opacity=".62"'),
        path('M415 254q-16 18-18 39t-11 34m42-72q16 18 19 42t10 30',
             stroke=core,weight=3),
        path('M390 306l-6 9m-5 17-8 8m83-32 6 9m7 17 7 5',
             stroke=core,weight=2,extra='opacity=".78"')
    ]
    designs = [
        path('M366 328q-15 2-32 14m146-14q18 3 34 14',stroke=main,weight=2),
        path('M384 349q39 23 75 1m-87 13q50 27 99 1',stroke=main,weight=2.5,extra='opacity=".7"'),
        path('M375 325l-20 13m111-13 20 13m-112 9-12 8m108-8 15 8',stroke=main,weight=2,extra='opacity=".8"')
    ]
    return [
        group(lane + [designs[kind]],'id="wake"'),
        group(splash,'id="splash" transform="translate(521 183) scale(.66)"'),
        path('M485 192q35 11 71 0m-55 5q19 6 39 0',stroke=main,weight=2,extra='opacity=".73"')
    ]


def farm_effects(kind, colors):
    main, core = colors
    cues = [
        path('M-17 1Q-8 7-3 4m6 0q6 3 14 -3m-19 10q5 1 11-1',stroke=core,weight=2),
        path('M-25 6 -15 2 -11 6 -7 0 0 5 8 0 12 5 25 4',stroke=core,weight=2.3),
        path('M-19 6q20 9 38 1m-28 9h17',stroke=core,weight=2),
    ]
    return [
        impact(472,254,.49,colors),
        group([
            path('M-26 8Q-15 7-7 3l-10-9 15 3 5-13 5 14 13-6-7 12 12 6Z',main,INK,2.5),
            cues[kind],
        ],'id="shore-spray" transform="translate(365 267) scale(.72)"'),
        group([
            path('M-15-12h7m-7 0v7m30-7H8m7 0v7m-30 17h7m-7 0v-7m30 7H8m7 0v-7',stroke=INK,weight=4.4),
            path('M-15-12h7m-7 0v7m30-7H8m7 0v7m-30 17h7m-7 0v-7m30 7H8m7 0v-7',stroke=main,weight=2)
        ],'id="threat-cue" transform="translate(437 224)"')
    ]


def main():
    groups = [
        ('aliens',space_backdrops(),'weave',space_effects,
         [('#769bcd','#77dbff','#ecffff'),('#f29099','#ff9470','#ffe7b6'),('#93c7a7','#9ef3bc','#fbffb0')]),
        ('naval-battle',naval_backdrops(),'current',naval_effects,
         [('#a2efd4','#81dabf','#f0ffe0'),('#8cbed4','#6ae6e9','#e4feff'),('#ebb6a1','#ffb797','#fff0b2')]),
        ('boar-island',farm_backdrops(),'grain',farm_effects,
         [('#c09967','#ffce78','#fff3c2'),('#bad7c5','#b6f3e4','#f2fff8'),('#ebb3a4','#ffb27e','#fff3c2')]),
    ]
    for game, backdrops, pattern, effects, palettes in groups:
        for index, ((name, backdrop), (tint, main, core)) in enumerate(zip(backdrops.items(), palettes)):
            dest = PACKAGE / 'assets' / game / name
            dest.mkdir(parents=True, exist_ok=True)
            (dest/'background.svg').write_text(svg('\n'.join(backdrop)),encoding='utf-8')
            (dest/'texture.svg').write_text(texture(pattern,tint,100+index),encoding='utf-8')
            (dest/'effects.svg').write_text(svg('\n'.join(effects(index,(main,core)))),encoding='utf-8')


if __name__ == '__main__':
    main()
