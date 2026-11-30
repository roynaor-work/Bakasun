"""Read manually located pixels from exact tiles of the evidence sheets."""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

from measure import MATRICES, luminance, ratio, simulate

PAIRS = [
    ("soccer", "play", "SOC-V01", "blue and red shirts", (365, 284), (686, 87)),
    ("streetSlam", "meter", "HOO-V01", "perfect and good zones", (640, 177), (640, 195)),
    ("streetSlam", "meter", "HOO-V01", "perfect zone and dark track", (640, 177), (640, 228)),
    ("tennis", "play", "TEN-C01", "baseline and clay", (370, 314), (370, 311)),
    ("alpineRush", "play", None, "coin and its dark card", (421, 28), (439, 28)),
    ("islandRacing", "play", None, "rank and its dark card", (42, 36), (67, 32)),
    ("boarDefense", "play", "BOA-C02", "crosshair and sea", (422, 205), (422, 198)),
    ("fireRescue", "play", None, "water bar and its dark card", (115, 90), (115, 103)),
    ("navalDuel", "play", "NAV-C01", "cannon glyph and orange button", (778, 326), (765, 327)),
    ("alienDefense", "play", None, "active and inactive wave dots", (390, 18), (407, 18)),
    ("catchCriminal", "play", None, "blue and red police lights", (407, 250), (437, 250)),
]


def samples(evidence):
    measurements = json.loads((evidence / "measurements.json").read_text())
    rows = []
    for game, state, finding, subject, *points in PAIRS:
        sheet = measurements["games"][game]["sheet"]
        tile = next(t for t in sheet["tiles"] if t["state"] == state and t["vision"] == "original")
        x0, y0, _, _ = tile["rect"]
        with Image.open(evidence / sheet["file"]) as opened:
            image = opened.convert("RGB")
            pixels = np.array([image.getpixel((x0+x, y0+y)) for x, y in points], dtype=np.uint8)
        modes = {"original": pixels, **{name: simulate(pixels, m) for name, m in MATRICES.items()}}
        rows.append({"game": game, "state": state, "finding": finding, "subject": subject, "points": points,
                     "modes": {key: {"rgb": rgb.tolist(), "ratio": round(float(ratio(*luminance(rgb))), 3)}
                               for key, rgb in modes.items()}})
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("verification", type=Path)
    print(json.dumps(samples(parser.parse_args().verification), indent=2))
