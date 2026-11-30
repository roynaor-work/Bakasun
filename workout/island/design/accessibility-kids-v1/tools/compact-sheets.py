"""Fit the asset budget while preserving every gameplay and CVD tile pixel."""

import argparse
import json
from pathlib import Path
import re

from PIL import Image

EXACT = {"play", "meter", "native-load"}


def clean_text(value):
    if isinstance(value, dict):
        return {key: clean_text(item) for key, item in value.items()}
    if isinstance(value, list):
        return [clean_text(item) for item in value]
    if isinstance(value, str) and re.search(r"[\u0590-\u05ff]", value):
        return value.replace("!", "")
    return value


def write_plate(part, source, path, lossless):
    if not part:
        return []
    width, height = part[0]["rect"][2:]
    header = 22
    board = Image.new("RGB", (2*width, (height+header)*((len(part)+1)//2)), "#101925")
    tiles = []
    for row, tile in enumerate(part):
        x, y, w, h = tile["rect"]
        left, top = (row % 2)*w, (row // 2)*(h+header)
        board.paste(source.crop((x, y-header, x+w, y+h)), (left, top))
        tiles.append({**tile, "rect": [left, top+header, w, h],
                      "pixels": "exact" if lossless else "compressed preview of original capture"})
    board.save(path, "WEBP", lossless=lossless, quality=86, method=5)
    return tiles


def compact(path):
    index = path / "measurements.json"
    bundle = clean_text(json.loads(index.read_text()))
    for key, game in bundle["games"].items():
        sheet = game["sheet"]
        filename = path / sheet["file"]
        with Image.open(filename) as image:
            board = image.convert("RGB")
        if key == "library":
            sheet["tiles"] = write_plate(sheet["tiles"], board, filename, False)
            continue
        exact, auxiliary = [], []
        for tile in sheet["tiles"]:
            group = exact if tile["state"] in EXACT or tile["vision"] != "original" else auxiliary
            group.append(tile)
        sheet["tiles"] = write_plate(exact, board, filename, True)
        if auxiliary:
            preview = path / (filename.stem + "-other.webp")
            game["auxiliarySheet"] = {"file": preview.name, "tiles": write_plate(auxiliary, board, preview, False)}
    index.write_text(json.dumps(bundle, ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("verification", type=Path)
    compact(parser.parse_args().verification)
