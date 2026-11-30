"""Draw the original coastal atlas and its five pictogram signs with Pillow."""
from math import cos, pi, sin
from pathlib import Path
from random import Random

from PIL import Image, ImageColor, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
W, H = 1280, 720
SCALE = 2
IDS = ("village", "town", "city", "large-city", "metropolis")
# Sky, horizon, water, foreground water, far ridge, near ridge, land, grass, accent.
PALETTES = (
    ("#f7b987", "#ffe0b1", "#8bbeb3", "#468f8b", "#d9ac97", "#8ba489", "#acd084", "#568f73", "#f6cc77"),
    ("#9cccd0", "#f6e2ad", "#87c7bd", "#469e9c", "#bdc3a2", "#819c8f", "#a5c685", "#578b72", "#ffd787"),
    ("#86bacb", "#e0e1b3", "#72b4b8", "#327e91", "#a3bab3", "#6a9694", "#96b57d", "#49877d", "#ffe0a1"),
    ("#545784", "#f7ac89", "#ad91a1", "#59668f", "#ae8099", "#766c8d", "#9f9a79", "#5f796d", "#ffd187"),
    ("#1a2449", "#615487", "#56668f", "#29395d", "#494c77", "#3f5671", "#647c74", "#3e6867", "#ffe399"),
)


def blend(a, b, fraction):
    a = ImageColor.getrgb(a) if isinstance(a, str) else a
    b = ImageColor.getrgb(b) if isinstance(b, str) else b
    return tuple(round(x + (y - x) * fraction) for x, y in zip(a, b))


class Art:
    def __init__(self, width=W, height=H):
        self.image = Image.new("RGBA", (width * SCALE, height * SCALE))
        self.draw = ImageDraw.Draw(self.image)

    def poly(self, points, color):
        self.draw.polygon([(round(x * SCALE), round(y * SCALE)) for x, y in points], fill=color)

    def box(self, x, y, w, h, color, radius=0):
        coords = tuple(round(n * SCALE) for n in (x, y, x + w, y + h))
        if radius:
            self.draw.rounded_rectangle(coords, radius=round(radius * SCALE), fill=color)
        else:
            self.draw.rectangle(coords, fill=color)

    def oval(self, x, y, w, h, color):
        self.draw.ellipse(tuple(round(n * SCALE) for n in (x, y, x + w, y + h)), fill=color)

    def line(self, points, color, width=1):
        self.draw.line([(round(x * SCALE), round(y * SCALE)) for x, y in points],
                       fill=color, width=max(1, round(width * SCALE)), joint="curve")

    def gradient(self, begin, end, upper, lower):
        for y in range(begin * SCALE, end * SCALE):
            color = blend(upper, lower, (y - begin * SCALE) / ((end - begin) * SCALE))
            self.draw.line((0, y, self.image.width, y), fill=color)

    def save(self, path, *, opaque=False):
        result = self.image.resize((self.image.width // SCALE, self.image.height // SCALE),
                                   Image.Resampling.LANCZOS)
        result = result.convert("RGB") if opaque else result
        result.save(path, optimize=True)


COAST = [(-30, 396), (85, 372), (184, 337), (273, 319), (377, 300), (501, 303),
         (605, 315), (693, 324), (781, 340), (869, 373), (916, 405), (967, 421),
         (1003, 454), (1021, 493), (1001, 532), (946, 562), (887, 591), (806, 619),
         (745, 661), (700, 742), (-30, 742)]
PROMENADE = [(-24, 599), (134, 624), (277, 631), (431, 620), (574, 596), (708, 570),
              (815, 543), (891, 516), (929, 480), (938, 444), (921, 417)]
MAIN_ROAD = [(-15, 545), (137, 535), (282, 493), (393, 477), (504, 467), (610, 449),
             (733, 432), (848, 426), (920, 443)]
FOREST = [(17, 397, 1.1), (49, 393, .8), (96, 379, .8), (137, 361, 1.1),
          (190, 350, .8), (215, 343, .65), (270, 330, .84), (313, 322, .6),
          (359, 316, .8), (418, 313, .7), (463, 315, .5),
          (38, 660, 1.15), (82, 688, .9), (156, 681, 1), (180, 670, .72),
          (232, 659, .77), (297, 678, .73), (361, 652, .8),
          (651, 601, .65), (700, 590, .65), (743, 580, .58), (790, 561, .7),
          (937, 544, .75), (908, 565, .78), (862, 583, .62),
          (971, 497, .55), (976, 475, .64), (952, 447, .6),
          (100, 510, .8), (256, 523, .66), (454, 567, .72), (792, 491, .65)]


def atmosphere(art, palette, level, rng):
    sky, horizon, water, deep, far, near, _, _, accent = palette
    art.gradient(0, 278, sky, horizon)
    art.gradient(278, H, water, deep)
    sun = [(173, 129), (218, 126), (274, 109), (910, 150), (1018, 119)][level]
    sx, sy = sun
    if level == 4:
        # Paint a crescent with a transparent cutout above the scene's sky gradient.
        moon = Art()
        moon.oval(sx-35, sy-35, 70, 70, "#fbe19b28")
        moon.oval(sx-25, sy-25, 50, 50, accent)
        moon.oval(sx-7, sy-28, 48, 42, (0, 0, 0, 0))
        art.image.alpha_composite(moon.image)
    else:
        for radius, opacity in ((58, .19), (48, .34), (38, .65), (31, .98)):
            art.oval(sx-radius, sy-radius, 2*radius, 2*radius, blend(sky, accent, opacity))
    for _ in range(26 if level == 4 else 10):
        x, y = rng.randrange(44, W-30), rng.randrange(26, 207)
        if abs(x-sx) > 58 or abs(y-sy) > 60:
            if level >= 3:
                size = rng.choice((1, 1, 2))
                art.oval(x, y, size*2, size*2, blend(sky, accent, .66))
            else:
                art.box(x, y, rng.randrange(34, 111), 1 + rng.randrange(4),
                        blend(sky, horizon, .67), 2)
    art.poly([(-20, 306), (-20, 238), (84, 207), (131, 218), (233, 157), (268, 166),
              (353, 203), (424, 190), (477, 226), (542, 224), (599, 251),
              (701, 228), (760, 226), (834, 185), (872, 180), (938, 207),
              (1018, 189), (1113, 230), (1205, 214), (1300, 235), (1300, 295)], far)
    art.poly([(-20, 320), (-20, 268), (84, 246), (167, 255), (256, 219), (306, 234),
              (356, 223), (392, 236), (473, 263), (558, 264), (620, 288),
              (737, 289), (812, 266), (903, 263), (984, 277), (1080, 262),
              (1179, 279), (1300, 276), (1300, 303), (694, 311)], near)
    for _ in range(180):
        x, y = rng.randrange(0, W), rng.randrange(305, H)
        w = rng.randrange(9, 55) * (y - 220) / 350
        water_here = blend(water, deep, (y - 278) / (H - 278))
        art.box(x, y, w, rng.choice((1, 1, 2)), blend(water_here, horizon, rng.uniform(.12, .32)), 1)
    if level >= 3:
        for _ in range(46):
            y = rng.randrange(312, 610)
            x = sx + rng.gauss(60, 42 + (y - 312) / 6)
            art.line([(x, y), (x + rng.randrange(6, 39), y)], blend(water, accent, .35), 2)


def terrain(art, palette, level, rng):
    _, horizon, water, _, _, _, land, green, accent = palette
    coast_colors = (blend(water, horizon, .44), blend(land, horizon, .53), blend(green, land, .6))
    for offset, color in zip((20, 12, 5), coast_colors):
        art.poly([(x + offset, y + offset * .65) for x, y in COAST], color)
    art.poly(COAST, land)
    hills = [
        [(-10, 426), (109, 395), (248, 354), (395, 332), (498, 332), (419, 348), (318, 364),
         (190, 398), (103, 430), (-10, 473)],
        [(-10, 579), (145, 568), (233, 545), (389, 537), (432, 551), (372, 574),
         (244, 602), (125, 603), (-10, 625)],
        [(-10, 712), (163, 700), (244, 679), (417, 676), (536, 648), (640, 637), (763, 606),
         (696, 643), (665, 720), (-10, 740)],
        [(514, 326), (627, 337), (740, 352), (819, 380), (759, 376), (652, 367), (549, 359)],
    ]
    for i, points in enumerate(hills):
        art.poly(points, blend(land, green if i % 2 == 0 else accent, .20))
    for _ in range(315):
        x = rng.randrange(8, 885)
        y = rng.randrange(327 + abs(x-426)//6, min(710, 711 - max(0, x-590)//2))
        color = blend(land, green if rng.random() > .4 else accent, rng.uniform(.15, .44))
        art.line([(x-4, y+1), (x, y), (x+4, y)], color, rng.choice((1, 1, 2)))
    path = blend(land, horizon, .61)
    asphalt = blend(green, palette[0], .29)
    branch = [(294, 494), (345, 441), (380, 410), (499, 386), (615, 374), (686, 371),
              (765, 380), (848, 426)]
    streets = [MAIN_ROAD, [(530, 464), (555, 491), (577, 532), (584, 594)]]
    if level >= 1:
        streets.append(branch)
    if level >= 2:
        streets.extend(([(132, 539), (193, 582), (267, 630)],
                        [(615, 374), (633, 419), (654, 444), (707, 485), (758, 555)]))
    if level >= 3:
        streets.append([(758, 555), (819, 506), (925, 473)])
    for points in [PROMENADE, *streets]:
        art.line(points, blend(land, green, .66), 21 if level >= 2 else 14)
        art.line(points, path, 17 if level >= 2 else 11)
        if level >= 2 and points != PROMENADE:
            art.line(points, asphalt, 10)
            for (x1, y1), (x2, y2) in zip(points, points[1:]):
                length = ((x2-x1)**2 + (y2-y1)**2)**.5
                for offset in range(7, int(length)-6, 17):
                    coords = [(x1 + (x2-x1)*t/length, y1 + (y2-y1)*t/length) for t in (offset, offset+5)]
                    art.line(coords, path, 1)
    field = [(54, 448), (232, 392), (296, 413), (117, 476)]
    art.poly(field, blend(land, green, .58))
    if level < 3:
        for index in range(7):
            x, y = 58 + index*9, 450 + index*4
            art.line([(x, y), (233+index*9, y-56)], blend(green, accent, .3 + index*.052), 3)
    else:
        art.poly([(67, 447), (229, 398), (282, 415), (119, 467)], blend(land, accent, .26))
        for x, y in [(100, 447), (163, 430), (206, 417), (233, 420)]:
            art.oval(x-15, y-5, 31, 10, blend(green, land, .12))


def tree(art, x, y, size, pal, variant=0):
    land, green = pal[6:8]
    colors = (blend(green, "#143f4a", .33), green, blend(land, green, .57))
    art.oval(x-10*size, y-1, 29*size, 8*size, blend(land, green, .43))
    art.line([(x, y), (x, y-22*size)], blend(green, "#493c41", .56), 3*size)
    for dx, dy, width, height, color in ((-12, -26, 22, 23, colors[0]),
            (-3, -30, 19, 23, colors[0]), (-12, -31, 21, 21, colors[1]),
            (-8, -37, 18, 23, colors[variant % 2 + 1])):
        art.oval(x+dx*size, y+dy*size, width*size, height*size, color)


def building(art, x, y, w, h, depth, kind, level, tone=0):
    dark = level >= 3
    edge = ("#3e435a", "#3d465f")[level == 4]
    paints = ("#eed6a4", "#eaa68a", "#99c7bf", "#eac38b", "#c2d4b1", "#dd9b9c")
    wall = blend(paints[tone], "#6f7da2", (.15 if level == 3 else .38 if level == 4 else 0))
    roof = ("#a55c53", "#b76e57", "#617f84", "#be8554", "#768b72", "#9e6677")[tone]
    roof = blend(roof, "#435571", .27 if dark else .05)
    glass = "#ffe1a2" if dark else "#486b76"
    side = blend(wall, edge, .35)
    dx, dy = depth, depth*.51
    art.oval(x-5, y-4, w+dx+22, max(9, dy+4), blend("#516d62", edge, .5))
    if kind == "farm":
        art.poly([(x-24,y+4),(x+w+15,y+4),(x+w+29,y-13),(x-9,y-13)], "#b0a670")
    art.poly([(x+w, y), (x+w+dx, y-dy), (x+w+dx, y-h-dy), (x+w, y-h)], side)
    art.box(x, y-h, w, h, wall)
    if kind in ("home", "farm", "hall"):
        ridge = min(w * .32, h * .84)
        art.poly([(x-4,y-h+1),(x+w+4,y-h+1),(x+w+dx+5,y-h-dy),
                  (x+w/2+dx,y-h-dy-ridge),(x+w/2,y-h-ridge)], roof)
        art.poly([(x-4,y-h+1),(x+w/2,y-h-ridge),(x+w/2+dx,y-h-dy-ridge),
                  (x+dx-4,y-h-dy+1)], blend(roof, "#fce0ab", .31))
        for t in (.27,.55,.8):
            art.line([(x+w*t/2,y-h-ridge*t),(x+w*t/2+dx,y-h-dy-ridge*t)], roof, 1)
        if kind != "home":
            art.box(x+w*.44, y-h-(ridge*.55), w*.13, w*.13, glass, 2)
    else:
        art.poly([(x-2,y-h),(x+dx,y-h-dy),(x+w+dx+2,y-h-dy),(x+w+2,y-h)], roof)
        art.line([(x,y-h),(x+w,y-h),(x+w+dx,y-h-dy)], blend(roof, wall, .63), 3)
        if kind == "tower":
            art.poly([(x+4,y-h-3),(x+dx+4,y-h-dy-4),(x+w+dx-6,y-h-dy-4),(x+w-6,y-h-3)],
                     blend("#8bbab6", wall, .36))
            art.line([(x+w+1,y-2),(x+w+1,y-h)], blend(glass, wall, .32), 2)
    floors = max(1, int(h // (18 if kind == "tower" else 27)))
    count = max(2, int(w//(16 if kind == "tower" else 22)))
    pitch = (w-8)/count
    for floor in range(floors):
        yy = y-h + 5 + floor * (h-5)/floors
        for i in range(count):
            xx = x + 4 + pitch*i
            color = blend(wall, glass, (.82 if (i+floor+tone)%4 else .61))
            art.box(xx, yy, min(11, pitch-4), min(10, (h-5)/floors-3), color, 1)
        art.poly([(x+w+dx*.25,yy-dy*.25),(x+w+dx*.73,yy-dy*.73),
                  (x+w+dx*.73,yy+6-dy*.73),(x+w+dx*.25,yy+6-dy*.25)],
                 blend(side, glass, .57))
    door = max(7, min(16, w*.18))
    art.box(x+(w-door)/2, y-min(16,h*.38), door, min(16,h*.38), blend(edge, roof, .32), 1)
    if kind == "shop":
        for i in range(7):
            stripe = (w+6)/7
            left = x - 3 + i*stripe
            art.poly([(left,y-h*.45),(left+stripe,y-h*.45),(left+stripe-4,y-h*.45+9),
                      (left-4,y-h*.45+9)], roof if i%2 else "#f4d49e")
    if kind == "hall":
        ax, ay = x+w*.5, y-h-w*.32
        art.line([(ax,ay),(ax,ay-27)],edge,2)
        art.poly([(ax,ay-28),(ax+23,ay-24),(ax+19,ay-18),(ax,ay-19)],"#f0b65c")
    if kind in ("school", "museum"):
        for i in range(1, 5):
            art.box(x+w*.14*i+5, y-24, 4, 23, blend(wall, "#fff0cd", .52), 1)
        art.box(x+w*.1, y-26, w*.75, 4, roof, 1)
    if kind == "station":
        art.box(x+2, y-16, w-3, 19, "#f4cc96", 2)
        for i in range(5):
            xx = x+8+i*(w-11)/5
            art.box(xx, y-22, 13, 16, edge, 5)
            art.box(xx, y-11, 13, 9, edge, 1)
        art.poly([(x-7,y-27),(x+w+3,y-27),(x+w+7,y-19),(x-12,y-19)],"#527f83")
        art.oval(x+w*.5-7,y-h+3,14,14,"#f8dfab")
        art.line([(x+w*.5,y-h+6),(x+w*.5,y-h+10),(x+w*.55,y-h+11)],edge,1.5)
    if kind == "theatre":
        art.box(x+w*.26,y-36,w*.48,35,"#4e4566",11)
        for i in range(3):
            art.box(x+w*(.31+i*.13), y-25, w*.11, 23, "#f4ca97", 4)
        art.poly([(x+w*.11,y-43),(x+w*.89,y-43),(x+w*.95,y-35),(x+w*.06,y-35)],"#fbc682")
        for dx_lamp in range(0, int(w*.78), 7):
            art.oval(x+w*.12+dx_lamp, y-40, 3, 3, "#fff0ac")


def lighthouse(art, x, y, pal, level):
    cream = blend("#f9dfb1", "#8199b4", .39 if level == 4 else 0)
    brick = "#ba7768" if level >= 3 else "#bf715d"
    art.oval(x-27,y-7,63,16,blend(pal[6],pal[7],.58))
    art.poly([(x-15,y),(x+14,y),(x+9,y-62),(x-9,y-62)],cream)
    art.poly([(x-12,y-24),(x+12,y-24),(x+11,y-38),(x-11,y-38)],brick)
    art.box(x-13,y-70,26,11,"#414b61",2)
    art.box(x-8,y-69,16,8,"#ffe2a2",2)
    art.poly([(x-15,y-70),(x,y-82),(x+15,y-70)],brick)
    art.oval(x-2,y-84,4,4,"#ffe2a2")


def docks(art, pal, level):
    water, deep = pal[2:4]
    for x, y, s in [(1103, 439, .65), (1040, 560, 1), (1152, 626, 1.07), (964, 634, .72)][:level+1]:
        art.line([(x+16*s,y+4*s),(x+66*s,y+5*s)],blend(deep,water,.66),2)
        art.poly([(x-16*s,y),(x+21*s,y),(x+13*s,y+7*s),(x-10*s,y+7*s)],"#e5bb94")
        art.line([(x,y-31*s),(x,y+1)],"#61576b",2)
        art.poly([(x-1,y-30*s),(x-1,y-4*s),(x-15*s,y-4*s)],"#f4d6aa")
        art.poly([(x+2,y-24*s),(x+17*s,y-4*s),(x+2,y-4*s)],"#c68875")
    if level:
        deck = "#9c7665" if level >= 3 else "#a98c67"
        for x, y in [(978, 460),(1013, 490)][:1 + int(level >= 2)]:
            art.poly([(x-6,y-10),(x+91,y-10),(x+99,y+5),(x,y+5)],deck)
            for dx in range(3, 95, 10):
                art.line([(x+dx-4,y-9),(x+dx+3,y+5)],blend(deck,"#f6dcab",.43),1)
            for dx in (8,88):
                art.box(x+dx,y+3,4,9,"#5c5257",1)


def park(art, x, y, pal, level):
    land, green = pal[6:8]
    art.oval(x-52,y-24,105,40,blend(land,green,.45))
    art.oval(x-32,y-20,64,30,blend(land,pal[1],.65))
    art.oval(x-14,y-15,28,18,pal[2])
    art.oval(x-3,y-22,6,16,blend(pal[1],pal[2],.3))
    for dx in (-39, 37):
        tree(art,x+dx,y-5,.53,pal,level)


def rail(art):
    track = [(596,534), (666,522), (759,513), (856,507), (916,491)]
    art.line(track,"#777179",9)
    for offset in (-2, 2):
        art.line([(x,y+offset) for x,y in track],"#f2c9a4",1)
    for x,y in [(653,524),(672,521),(693,519),(711,517),(734,515),(759,513),(782,512),
                (804,510),(826,509),(851,507),(874,503),(895,497)]:
        art.line([(x-1,y-4),(x+1,y+4)],"#b69a86",1)
    art.poly([(853,500),(860,491),(901,482),(908,485),(911,491),(857,504)],"#65a4a8")
    art.line([(859,496),(904,486)],"#c9e1bd",2)
    for x,y in ((870,493),(883,490),(895,487)):
        art.box(x,y-2,5,3,"#f4d49e",1)


# Each row is a front-left anchor, footprint width, facade height, depth, kind, and paint.
HAMLET = [(185,492,47,38,21,"farm",3),(343,395,43,30,18,"home",0),
          (396,420,39,34,16,"home",1),(487,369,47,26,19,"home",4),
          (520,429,43,35,19,"home",1),(114,576,54,37,24,"home",3),
          (300,573,44,34,23,"home",0),(362,553,48,38,24,"home",2)]
ADDITIONS = [
    [],
    [(223,472,42,41,20,"shop",4),(301,432,40,37,20,"home",5),(435,387,44,35,17,"home",2),
     (462,523,55,43,29,"shop",1),(727,480,54,39,25,"shop",0),
     (634,402,60,31,20,"home",3)],
    [(526,399,51,44,23,"civic",4),(580,441,62,49,25,"civic",0),
     (735,416,47,47,23,"civic",5),(792,446,62,43,25,"civic",2),
     (204,604,51,47,24,"civic",0),(318,463,67,53,25,"school",3),
     (260,512,52,45,25,"civic",2),(701,549,59,42,24,"civic",4)],
    [(575,379,39,66,22,"tower",2),(678,405,45,71,23,"tower",4),
     (777,382,47,57,25,"tower",5),(815,415,36,76,20,"tower",0),
     (854,463,54,46,22,"museum",3),(168,522,54,39,27,"civic",4),
     (362,515,50,61,24,"civic",2),(660,507,48,59,26,"tower",2)],
    [(472,369,42,86,22,"tower",5),(519,361,37,106,25,"tower",2),
     (650,371,43,89,22,"tower",0),(711,383,43,106,24,"tower",2),
     (876,420,37,95,22,"tower",2),(838,391,32,118,19,"tower",4),
     (770,454,45,110,24,"tower",5),(677,511,42,99,24,"tower",4)],
]
LANDMARKS = [
    (457,502,79,54,34,"hall",0),
    (613,529,91,48,34,"shop",1),
    (368,608,115,63,35,"school",0),
    (717,508,123,54,28,"station",3),
    (547,568,139,88,45,"theatre",5),
]


def scene(level):
    pal = PALETTES[level]
    rng = Random(501)
    art, layer = Art(), Art()
    atmosphere(art,pal,level,rng)
    terrain(art,pal,level,rng)
    docks(art,pal,level)
    park(art, 258, 576, pal, level)
    if level >= 2:
        park(art, 854, 511, pal, level)
    if level >= 3:
        rail(art)
    rows = list(HAMLET) + [row for group in ADDITIONS[:level+1] for row in group]
    rows += LANDMARKS[:level]
    subjects = [(row[1], "building", row) for row in rows]
    subjects += [(y, "tree", (x,y,size)) for x,y,size in FOREST]
    for _, kind, row in sorted(subjects):
        if kind == "building":
            building(art,*row[:-1],level,row[-1])
        else:
            tree(art,*row,pal,int(row[0])%2)
    if level >= 1:
        lighthouse(art, 924, 460, pal, level)
    row = LANDMARKS[level]
    building(layer,*row[:-1],level,row[-1])
    return art, layer


def sign(level):
    art = Art(160, 160)
    ink, trim, light = "#213b4e", PALETTES[level][8], "#fff0c6"
    art.oval(32,132,96,16,"#25374785")
    for x in (48, 105):
        art.box(x,106,9,35,ink,3)
        art.box(x+1,107,3,30,"#688086",2)
    shape = [(28,34),(46,17),(113,17),(133,35),(133,98),(114,116),(46,116),(28,99)]
    art.poly([(x+3,y+4) for x,y in shape], "#152f42")
    art.poly(shape, trim)
    art.poly([(32,37),(48,22),(111,22),(129,37),(129,96),(112,112),(48,112),(32,96)], ink)
    for x,y in ((43,38),(117,38),(43,94),(117,94)):
        art.oval(x-1,y-1,3,3,trim)
    if level == 0:
        art.poly([(49,65),(80,42),(111,65),(103,69),(80,52),(56,69)],trim)
        art.box(60,67,40,24,light,2)
        art.box(75,74,10,18,ink,2)
    elif level == 1:
        art.box(57,64,46,27,light,2)
        art.box(75,71,10,20,ink,2)
        for stripe in range(5):
            x = 52 + stripe*11
            art.poly([(x+3,48),(x+11,48),(x+11,64),(x,64)],trim if stripe%2 else light)
    elif level == 2:
        art.poly([(50,58),(80,42),(110,58)],trim)
        for x in (58,76,94):
            art.box(x,62,8,24,light,2)
        art.box(49,88,62,4,trim,2)
    elif level == 3:
        art.box(59,40,42,44,trim,9)
        art.box(65,47,30,17,ink,4)
        art.line([(73,83),(63,94)],light,4)
        art.line([(87,83),(97,94)],light,4)
        for x in (68,87):
            art.oval(x,72,5,5,ink)
    else:
        art.box(54,65,14,24,light,2)
        art.box(72,50,16,39,trim,2)
        art.box(93,59,14,30,light,2)
        art.line([(80,49),(80,42)],trim,2)
        for x,y in ((60,72),(60,78),(79,58),(79,65),(79,72),(99,66),(99,74)):
            art.box(x,y,3,3,ink,1)
    return art


def main():
    assets = ROOT / "assets"
    assets.mkdir(exist_ok=True)
    for level, name in enumerate(IDS):
        prefix = assets / f"{level+1:02}-{name}"
        background, layer = scene(level)
        background.save(prefix.with_suffix(".png"), opaque=True)
        layer.save(assets / f"{prefix.name}-build.png")
        sign(level).save(assets / f"{prefix.name}-sign.png")


if __name__ == "__main__":
    main()
