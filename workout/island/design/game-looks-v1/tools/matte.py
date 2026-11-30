"""Trace the original review frames into a transparent foreground for each scene.

The coordinates belong to the checked-in 844×390 frames. Revisit the contours if
the camera, stage or frame changes. Nothing here is loaded by the games.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

EVIDENCE = Path(__file__).resolve().parents[1] / 'verification'
SIZE = (844, 390)
AA = 4
INK = (20, 36, 59)


class Matte:
    def __init__(self):
        self.mask = Image.new('L', (SIZE[0]*AA, SIZE[1]*AA))
        self.draw = ImageDraw.Draw(self.mask)
        self.plates = []

    def coords(self, points):
        return tuple(round(value * AA) for value in points)

    def poly(self, points):
        self.draw.polygon([self.coords(point) for point in points], fill=255)

    def box(self, bounds, radius, alpha=255):
        self.draw.rounded_rectangle(self.coords(bounds), radius*AA, fill=alpha)

    def circle(self, x, y, radius, alpha=255, ring=0):
        bounds = self.coords((x-radius,y-radius,x+radius,y+radius))
        if ring:
            self.draw.ellipse(bounds, outline=alpha, width=ring*AA)
        else:
            self.draw.ellipse(bounds, fill=alpha)

    def patch(self, source, x, y, radius, glyph, color=(11,34,51)):
        # Keep the captured glyph, with the control's tint remapped to a clean fill.
        # The source's alpha-blended water is visible around these controls.
        x0, y0, x1, y1 = glyph
        patch = source.crop(glyph)
        opacity = patch.convert('RGB').getchannel('R').point(
            lambda red: max(0, min(255, round((red-65)*1.55))))
        patch.putalpha(opacity)
        self.plates.append((x,y,radius,patch,(x0,y0),color))

    def composite_plates(self, target):
        for x,y,radius,glyph,position,color in self.plates:
            plate = Matte()
            plate.circle(x,y,radius,205)
            fill = Image.new('RGBA', SIZE, color)
            fill.putalpha(plate.image())
            target.alpha_composite(fill)
            rim = Matte()
            rim.circle(x,y,radius,151,ring=1)
            line = Image.new('RGBA', SIZE, (177,218,225))
            line.putalpha(rim.image())
            target.alpha_composite(line)
            target.alpha_composite(glyph, position)

    def line(self, points, width):
        self.draw.line([self.coords(point) for point in points], fill=255, width=width*AA)

    def image(self):
        return self.mask.resize(SIZE, Image.Resampling.LANCZOS)


def aliens(hud, actors, paper):
    hud.box((777.8,7,836,64),13)
    hud.circle(128,316,50,205,ring=2)
    hud.circle(128,316,24)
    hud.circle(730,202,29)
    hud.box((697,206,720,228),4)
    for y in (201,271,343):
        hud.circle(798,y,33,238)
    hud.box((765,211,785,233),4)
    for x in (18,40,62,84,106,128,150,172):
        hud.poly([(x-10,17),(x-7,12),(x,13),(x+7,12),(x+10,17),(x,27)])
    for x in (390,406,422,438,454):
        hud.circle(x,18,4.2)
    # Formation shown at 3.057 s. Each crop follows the top antenna and saucer lip.
    for x in (154,261,368,475,582,690):
        for y in (53,87):
            actors.poly([(x-5,y-15),(x+2,y-16),(x+5,y-12),(x+5,y-9),
                         (x+13,y-7),(x+19,y-2),(x+20,y+2),(x+14,y+8),
                         (x+1,y+12),(x-14,y+11),(x-20,y+5),(x-20,y),
                         (x-11,y-8),(x-4,y-9)])
    actors.poly([(422,311),(429,319),(435,335),(443,340),(446,322),
                 (450,321),(451,348),(469,360),(470,369),(438,366),
                 (437,379),(428,381),(426,390),(418,390),(416,381),
                 (407,380),(405,365),(374,370),(374,361),(392,347),
                 (394,322),(398,322),(399,341),(410,336),(415,321)])


def naval(hud, actors, paper):
    hud.box((15,16,213,66),12)
    hud.box((15,71,213,103),12)
    hud.box((222,24,310,58),17)
    hud.box((413,16,527,66),12)
    hud.box((770,15,829,73),13)
    hud.box((569,307,717,363),12)
    hud.circle(778,324,51)
    hud.patch(paper,696,214,30,(682,200,710,228))
    hud.box((323,146,380,157),7)
    hud.box((401,139,458,150),7)
    hud.box((442,132,499,144),7)
    hud.box((329,117,353,147),10)
    hud.line([(334,176),(334,172),(341,172)],2)
    hud.line([(362,172),(369,172),(369,177)],2)
    hud.line([(334,188),(334,193),(341,193)],2)
    hud.line([(362,193),(369,193),(369,188)],2)
    actors.poly([(313,185),(326,181),(341,181),(344,176),(349,175),(351,169),
                 (354,169),(357,174),(362,174),(365,181),(389,182),
                 (391,190),(363,192),(322,192),(314,190)])
    actors.poly([(397,174),(411,172),(420,172),(420,164),(426,164),
                 (428,158),(431,157),(433,163),(440,165),(444,170),
                 (457,169),(460,173),(459,177),(441,181),(402,182),(397,180)])
    actors.poly([(442,163),(457,163),(458,156),(464,157),(468,151),
                 (471,152),(472,156),(480,158),(483,162),(498,163),
                 (500,167),(497,171),(464,172),(444,168)])
    actors.poly([(413,246),(419,245),(419,240),(426,240),(426,255),
                 (431,255),(435,274),(438,300),(435,326),(410,328),
                 (407,313),(406,289),(409,259),(418,254),(418,249),(413,248)])


def farm(hud, actors, paper):
    hud.box((12,8,78,42),17)
    hud.box((622,8,772,39),16)
    hud.box((780,8,836,64),14)
    hud.box((399,4,444,25),5,176)
    hud.circle(772,103,27,227)
    hud.circle(772,164,27,227)
    hud.patch(paper,772,223,26,(763,208,782,239),(25,50,64))
    hud.circle(772,318,55)
    hud.box((642,285,711,351),15)
    hud.circle(422,205,13.6,196,ring=2)
    hud.box((417,200,427,210),4)
    hud.circle(78,312,55,188,ring=2)
    actors.poly([(338,245),(340,239),(345,236),(350,237),(354,235),
                 (361,244),(360,262),(355,268),(352,264),(345,267),
                 (341,261)])
    actors.poly([(389,242),(389,236),(400,234),(400,229),(407,228),
                 (411,235),(413,246),(412,254),(410,265),(404,265),
                 (402,260),(395,269),(391,265),(392,258)])
    actors.poly([(424,218),(428,213),(435,211),(436,207),(441,209),
                 (448,209),(452,215),(452,231),(446,237),(431,238),(424,233)])
    actors.box((396,190,406,197),3)
    # Fixed camera foreground. Keep the outline of the photographed emplacement
    # and sandbags, with the new beach unobstructed between them.
    actors.poly([(0,373),(27,362),(73,359),(120,354),(157,357),
                 (173,366),(188,365),(207,358),(242,359),(265,366),
                 (290,361),(312,356),(342,362),(352,347),(368,338),
                 (367,321),(371,308),(378,301),(389,295),(400,296),
                 (409,302),(414,311),(415,329),(430,329),(432,313),
                 (438,303),(448,296),(458,296),(469,302),(476,314),
                 (478,332),(490,341),(493,353),(513,365),(562,363),
                 (605,356),(650,355),(695,355),(741,360),(784,353),(844,355),
                 (844,390),(0,390)])
    actors.line([(56,289),(110,315),(141,299)],6)
    actors.line([(59,324),(113,282)],8)
    actors.line([(198,325),(234,296)],7)
    actors.line([(202,289),(224,335)],7)
    actors.line([(619,329),(642,291)],8)
    actors.line([(620,292),(640,330)],7)


def main():
    for game, shape in [('aliens',aliens),('naval-battle',naval),('boar-island',farm)]:
        directory = EVIDENCE / game
        photo = Image.open(directory/'baseline.png').convert('RGBA')
        if photo.size != SIZE:
            raise ValueError(f'{game}: expected {SIZE}, got {photo.size}')
        hud, actors = Matte(), Matte()
        shape(hud,actors,photo)
        alpha = actors.image()
        outline = Image.new('RGBA', SIZE, INK)
        outline.putalpha(alpha.filter(ImageFilter.MaxFilter(3)))
        model = photo.copy()
        model.putalpha(alpha)
        outline.alpha_composite(model)
        photo.putalpha(hud.image())
        outline.alpha_composite(photo)
        hud.composite_plates(outline)
        outline.save(directory/'foreground.png',optimize=True)


if __name__ == '__main__':
    main()
