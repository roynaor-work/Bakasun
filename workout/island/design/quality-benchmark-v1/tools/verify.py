"""Validate viewport, reversibility, cue bounds and pixel contrast."""

import hashlib
import json
import math
from pathlib import Path

from PIL import Image, ImageChops

OUT = Path(__file__).resolve().parents[1] / "verification"
SIZE = (844, 390)


def open_shot(name):
    with Image.open(OUT / name) as image:
        assert image.size == SIZE, (name, image.size)
        return image.convert("RGB")


def luminance(rgb):
    srgb = [value / 255 for value in rgb]
    linear = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in srgb]
    return sum(v * weight for v, weight in zip(linear, [0.2126, 0.7152, 0.0722]))


def contrast(left, right):
    dark, light = sorted([luminance(left), luminance(right)])
    return (light + 0.05) / (dark + 0.05)


def p10(values):
    return sorted(values)[math.ceil(len(values) * 0.1) - 1]


def inspect(sport, fixture):
    original = open_shot(fixture["shot"])
    before = open_shot(f"{sport}-prototype-before.png")
    after = open_shot(f"{sport}-prototype-after.png")
    assert original.tobytes() == before.tobytes(), sport
    diff = ImageChops.difference(before, after)
    extent = diff.getbbox()
    assert extent is not None, sport
    x, y, diameter = (fixture[key] for key in ("x", "y", "diameter"))
    radius = diameter / 2 + 5
    changed_count = 0
    pixels = diff.load()
    for row in range(extent[1], extent[3]):
        for col in range(extent[0], extent[2]):
            if pixels[col, row] != (0, 0, 0):
                changed_count += 1
                distance = math.hypot(col + 0.5 - x, row + 0.5 - y)
                assert radius - 5.0 <= distance <= radius + 5.5, (sport, col, row, distance)

    def point(angle, length):
        a = math.radians(angle)
        return math.floor(x + math.cos(a) * length), math.floor(y + math.sin(a) * length)

    pairs = []
    for cardinal in (0, 90, 180, 270):
        for shift in (-12, 0, 12):
            angle = cardinal + shift
            mark = [point(angle, radius), point(angle, radius + 2.9)]
            against_scene = max(contrast(after.getpixel(p), before.getpixel(p)) for p in mark)
            pairs.append({
                "angleDegrees": angle,
                "sampleXY": mark,
                "markerVsOriginal": round(against_scene, 3),
            })
    ratios = [sample["markerVsOriginal"] for sample in pairs]
    return {
        "beforeEqualsBaseline": True, "changedPixels": changed_count, "changeBox": extent,
        "strokeVsBackdropP10": p10(ratios), "samplesAtLeast3to1": sum(r >= 3 for r in ratios),
        "sampleCount": len(ratios), "samples": pairs,
    }


def main():
    baseline = json.loads((OUT / "baseline.json").read_text(encoding="utf-8"))
    prototype = json.loads((OUT / "prototype.json").read_text(encoding="utf-8"))
    for key in ("errors", "httpErrors", "externalBlocked", "wasmRequests"):
        assert prototype[key] == [], (key, prototype[key])
    result = {}
    all_frames = set()
    for sport in ("soccer", "hoops"):
        frames = baseline[sport]["frames"]
        assert len(frames) == 3 and baseline[sport]["rafMs"], sport
        for data in frames:
            assert data["view"] == [*SIZE, 1] and "SwiftShader" in data["backend"], data
            shot = open_shot(data["shot"])
            digest = hashlib.sha256(shot.tobytes()).hexdigest()
            assert digest not in all_frames, data["shot"]
            all_frames.add(digest)
        result[sport] = inspect(sport, prototype["timing"][sport]["fixture"])
    assert len(all_frames) == 6
    (OUT / "pixels.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    for sport, data in result.items():
        print(sport, "p10", data["strokeVsBackdropP10"],
              "changed px", data["changedPixels"], "samples", data["samplesAtLeast3to1"])


if __name__ == "__main__":
    main()
