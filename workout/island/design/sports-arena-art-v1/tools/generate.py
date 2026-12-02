"""Generate the original arena texture set offline (Python, Pillow, NumPy)."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "textures"


def export(image, name, *, low=512, lossless=False):
    for tier, limit in (("mid", low), ("high", 1024)):
        target = OUT / tier
        target.mkdir(parents=True, exist_ok=True)
        output = image.copy()
        output.thumbnail((limit, limit), Image.Resampling.LANCZOS)
        output.save(target / f"{name}.webp", "WEBP", quality=91, method=6, lossless=lossless)


def rgb_image(array):
    return Image.fromarray(np.uint8(np.clip(array, 0, 255)))


def noise(rng, width, height, columns, rows):
    samples = np.uint8(rng.uniform(0, 255, (rows, columns)))
    return np.asarray(Image.fromarray(samples).resize((width, height), Image.Resampling.BICUBIC), dtype=float) / 255 - .5


def turf():
    # Full-pitch UV: horizontal axis follows the length of the field.
    rng = np.random.default_rng(28031)
    w, h = 1024, 672
    v, u = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    mowing = np.tanh(6 * np.sin(u * np.pi * 16))
    form = noise(rng, w, h, 14, 9)
    cut = noise(rng, w, h, 142, 320) * 6 + rng.normal(0, 2.0, (h, w))
    mouths = sum(np.exp(-((u - x) / .052)**2 - ((v - .5) / .091)**2) for x in (.015, .985))
    spots = sum(np.exp(-((u - x) / .018)**2 - ((v - .5) / .03)**2) for x in (.105, .5, .895))
    wear = mouths * .7 + spots * .36
    base = np.array([53, 108, 56]) + mowing[..., None] * [6, 8, 3]
    base += form[..., None] * [7, 9, 5]
    base += wear[..., None] * [22, 12, -9] + cut[..., None] * .38
    export(rgb_image(base), "turf")


def grass_detail():
    rng = np.random.default_rng(10368)
    size = 512
    fibers = np.full((size, size), 128.0)
    for _ in range(29000):
        x, y = rng.integers(0, size, 2)
        length = int(rng.integers(2, 9))
        shade = rng.uniform(-34, 36)
        for i in range(length):
            fibers[(y + i) % size, (x + i // 3) % size] += shade * (1 - .55 * i / length)
    grain = rng.normal(0, 3.5, fibers.shape)
    export(rgb_image(np.repeat((fibers + grain)[..., None], 3, axis=2)), "grass-fibers", low=256)


def maple():
    # Tile has real grain direction, staggered joints, and a periodic seam.
    rng = np.random.default_rng(8486)
    w, h = 1024, 512
    out = np.zeros((h, w, 3))
    rough = np.zeros((h, w))
    x = np.arange(w)
    for row in range(16):
        top = row * 32
        shift = (row * 197 + int(rng.integers(0, 120))) % w
        color = np.repeat(np.array([[190, 133, 83]], dtype=float), w, axis=0)
        micro = rng.normal(0, .65, (32, w))
        grain = noise(rng, w, 32, 11, 30) * 10 + noise(rng, w, 32, 38, 14) * 5 + micro
        board_rough = np.repeat(142., w)
        start = 0
        for length in (248, 277, 211, 288):
            end = start + length
            warm = rng.uniform(-13, 13)
            color[start:end] += (warm, warm * .85, warm * .55)
            color[start] *= .83
            color[start + 1] *= 1.06
            board_rough[start:end] += rng.uniform(-17, 17)
            board_rough[start] += 32
            start = end
        flame = np.sin(x * np.pi * 14 / w + np.sin(x * np.pi * 6 / w) * .75)
        grain += np.sin(np.arange(32)[:, None] * 1.6 + flame[None, :] * 1.35) * 1.7
        color = color[None, :, :] + grain[..., None]
        color[0] *= .84
        color[1] *= 1.04
        out[top:top + 32] = np.roll(color, shift, axis=1)
        rough[top:top + 32] = np.roll(board_rough[None, :] + grain * .8, shift, axis=1)
    export(rgb_image(out), "maple")
    export(rgb_image(np.repeat(rough[..., None], 3, axis=2)), "maple-rough")


def dim(color, value):
    return tuple(max(0, min(255, round(channel * value))) for channel in color)


def terraces(sport):
    rng = np.random.default_rng(32297 if sport == "soccer" else 3261)
    w, h = 1024, 320
    base, seat, shirts = (
        ((21, 39, 48), (33, 69, 75), ((65, 154, 146), (101, 166, 168), (201, 210, 195),
         (230, 184, 114), (56, 87, 108), (127, 111, 141)))
        if sport == "soccer" else
        ((34, 31, 45), (70, 43, 49), ((192, 88, 57), (154, 90, 75), (218, 199, 176),
         (222, 173, 105), (78, 114, 137), (119, 108, 137)))
    )
    tones = ((111, 72, 57), (154, 111, 89), (200, 152, 118), (217, 176, 147), (82, 58, 49))
    image = Image.new("RGB", (w, h), base)
    draw = ImageDraw.Draw(image)
    cells, rows = 24, 5
    for row in range(rows):
        y = row * 64
        for at in range(64):
            draw.line((0, y + at, w, y + at), fill=dim(base, 1.16 - .4 * at / 64))
        draw.rectangle((0, y + 55, w, y + 59), fill=dim(base, .66))
        draw.line((0, y + 60, w, y + 60), fill=dim(base, 1.7), width=2)
        for col in range(cells):
            x = round((col + .5) * w / cells)
            draw.rounded_rectangle((x-17, y+20, x+17, y+53), radius=6, fill=seat, outline=dim(seat, 1.25), width=2)
            draw.rounded_rectangle((x-15, y+39, x+15, y+56), radius=5, fill=dim(seat, .85))
            if rng.random() < .16:
                continue
            a = x + int(rng.integers(-4, 5))
            b = y + int(rng.integers(9, 20))
            shirt = shirts[int(rng.integers(0, len(shirts)))]
            skin = tones[int(rng.integers(0, len(tones)))]
            shadow = dim(shirt, .61)
            draw.ellipse((a-16, b+23, a+17, y+55), fill=dim(base, .55))
            draw.rounded_rectangle((a-13, b+14, a+13, y+51), radius=8, fill=shadow)
            draw.rounded_rectangle((a-10, b+14, a+9, y+47), radius=5, fill=shirt)
            draw.polygon([(a-12, b+18), (a-7, b+14), (a-7, y+46), (a-12, y+42)], fill=dim(shirt, 1.11))
            draw.line((a-12, b+25, a-15, y+43), fill=dim(skin, .8), width=3)
            if rng.random() < .105:
                draw.line((a+9, b+22, a+15, b+8), fill=skin, width=4)
            else:
                draw.line((a+11, b+24, a+14, y+43), fill=dim(skin, .82), width=3)
            draw.ellipse((a-7, b-2, a+7, b+15), fill=dim(skin, .71))
            draw.ellipse((a-5, b+1, a+5, b+13), fill=skin)
            draw.arc((a-6, b-1, a+6, b+15), 180, 281, fill=dim(skin, 1.17), width=2)
    export(image, f"terrace-{sport}")


def fascia(sport):
    # A repeating ornamental finish for the perimeter boards. No type or badges.
    w, h = 1024, 96
    base, accent, highlight = (
        ((15, 38, 49), (28, 112, 118), (128, 194, 174)) if sport == "soccer"
        else ((45, 28, 51), (161, 73, 50), (230, 170, 111))
    )
    image = Image.new("RGB", (w, h), base)
    draw = ImageDraw.Draw(image)
    for x in (0, 256, 512, 768):
        draw.polygon([(x, 76), (x+59, 15), (x+177, 15), (x+115, 76)], fill=dim(accent, .57))
        draw.polygon([(x+66, 76), (x+125, 15), (x+163, 15), (x+103, 76)], fill=accent)
        draw.line((x+115, 75, x+174, 15), fill=dim(highlight, .8), width=2)
        draw.line((x+144, 75, x+203, 15), fill=dim(accent, .86), width=4)
        draw.line((x+174, 75, x+233, 15), fill=dim(accent, .49), width=2)
    for y in (5, 89):
        draw.line((0, y, w, y), fill=dim(highlight, .44), width=2)
    export(image, f"fascia-{sport}", lossless=True)


def lamp():
    w, h = 256, 128
    image = Image.new("RGB", (w, h), (26, 37, 49))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((3, 3, 252, 124), radius=9, fill=(48, 61, 76), outline=(118, 137, 150), width=3)
    for y in (12, 48, 84):
        for x in (12, 59, 106, 153, 200):
            draw.rounded_rectangle((x, y, x+42, y+31), radius=4, fill=(149, 185, 206))
            draw.rounded_rectangle((x+2, y+2, x+40, y+28), radius=4, fill=(211, 232, 238))
            draw.rounded_rectangle((x+4, y+4, x+38, y+24), radius=4, fill=(252, 244, 225))
            draw.line((x+9, y+7, x+34, y+7), fill=(255, 255, 248), width=2)
    export(image, "lamp", low=128, lossless=True)


if __name__ == "__main__":
    turf()
    grass_detail()
    maple()
    for game in ("soccer", "hoops"):
        terraces(game)
        fascia(game)
    lamp()
