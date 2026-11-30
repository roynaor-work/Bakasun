"""Build a focused 24-pixel icon sheet from the exact published screenshots."""

import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw

CROPS = [
    ("soccer", "pause", 28, 28, 24, 24),
    ("streetSlam", "shoot", 768, 315, 28, 28),
    ("tennis", "lob", 678, 321, 36, 31),
    ("alpineRush", "left", 646, 346, 24, 24),
    ("alpineRush", "slide", 802, 346, 24, 24),
    ("islandRacing", "boost", 773, 320, 30, 33),
    ("navalDuel", "cannon", 757, 299, 46, 45),
    ("fireRescue", "timer", 175, 26, 16, 16),
    ("alienDefense", "Vulcan", 785, 258, 27, 27),
    ("boarDefense", "rocket", 760, 91, 24, 24),
    ("boarDefense", "freeze", 760, 150, 24, 24),
    ("catchCriminal", "brake", 672, 224, 24, 24),
]


def draw_icons(evidence):
    index = json.loads((evidence / "measurements.json").read_text())["games"]
    board = Image.new("RGB", (720, 108), "#172631")
    draw = ImageDraw.Draw(board)
    for i, (game, label, x, y, width, height) in enumerate(CROPS):
        sheet = index[game]["sheet"]
        tile = next(row for row in sheet["tiles"] if row["state"] == "play" and row["vision"] == "original")
        ox, oy, _, _ = tile["rect"]
        with Image.open(evidence / sheet["file"]) as screenshot:
            crop = screenshot.crop((ox+x, oy+y, ox+x+width, oy+y+height))
        crop.thumbnail((24, 24), Image.Resampling.LANCZOS)
        left, top = (i % 6) * 120, (i // 6) * 54
        board.paste(crop, (left+48+(24-crop.width)//2, top+4+(24-crop.height)//2))
        draw.text((left+60, top+32), f"{game} {label}", anchor="mt", fill="white")
    board.save(evidence / "critical-icons.webp", lossless=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("verification", type=Path)
    draw_icons(parser.parse_args().verification)
