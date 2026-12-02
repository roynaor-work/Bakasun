#!/usr/bin/env python3
"""Pack transparent PNG sprites and measure visible differences in every CVD mode."""
import csv
import itertools
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
COLUMNS = 8
BACKGROUNDS = {"light": "#e8edf9", "dark": "#293553"}
LUMA = np.array([.2126, .7152, .0722])
CONTRAST = .12


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def linear(srgb):
    return np.where(srgb <= .04045, srgb / 12.92, ((srgb + .055) / 1.055) ** 2.4)


def srgb(linear_rgb):
    return np.where(linear_rgb <= .0031308, 12.92 * linear_rgb, 1.055 * linear_rgb ** (1 / 2.4) - .055)


def simulate(image, background, transform):
    clear = Image.new("RGBA", image.size, background)
    composite = Image.alpha_composite(clear, image)
    rgb = np.asarray(composite.convert("RGB"), dtype=np.float64) / 255
    rgb = np.clip(linear(rgb) @ transform.T, 0, 1)
    return srgb(rgb)


def sprite(dir_path, body, size, index):
    with Image.open(dir_path / f"{body}-{size}-{index}.png") as raw:
        return raw.resize((raw.width // 2, raw.height // 2), Image.Resampling.LANCZOS)


def atlas(frames, dest):
    tile = frames[0].width
    rows = (len(frames) + COLUMNS - 1) // COLUMNS
    canvas = Image.new("RGBA", (COLUMNS * tile, rows * tile))
    for i, image in enumerate(frames):
        canvas.paste(image, ((i % COLUMNS) * tile, (i // COLUMNS) * tile))
    canvas.save(dest, optimize=True)


def count_delta(a, b):
    return int(np.count_nonzero(np.abs(a - b) >= CONTRAST))


def silhouette(image):
    return image.getchannel("A").point(lambda alpha: 255 if alpha >= 96 else 0).getbbox()


def contact_sheet(frames, items, transforms, destination):
    """The displayed sprites stay at 48 px, without a contact-sheet magnifier."""
    modes = list(transforms)
    step_x, step_y = 112, 87
    sheet = Image.new("RGB", (196 + step_x * len(modes), 30 + len(items) * step_y), "#f7f8fc")
    draw = ImageDraw.Draw(sheet)
    for col, mode in enumerate(modes):
        draw.text((216 + col * step_x, 9), mode, fill="#19233c", font_size=14)
    for row, (image, item) in enumerate(zip(frames[1:], items, strict=True)):
        y = 25 + row * step_y
        draw.text((15, y + 28), item["id"], fill="#19233c", font_size=14)
        for col, (mode, transform) in enumerate(transforms.items()):
            output = simulate(image, BACKGROUNDS["light"], transform)
            rendered = Image.fromarray(np.round(output * 255).astype(np.uint8))
            sheet.paste(rendered, (208 + col * step_x, y))
    sheet.save(destination, optimize=True)


def main():
    raw = Path(sys.argv[1])
    captured = read_json(raw / "capture.json")
    catalog = read_json(ROOT / "wardrobe.json")
    vision = read_json(ROOT / "vision.json")
    transforms = {key: np.array(mode["matrix"]).reshape(3, 3) for key, mode in vision.items()}
    packed = ROOT / "sprites"
    packed.mkdir(exist_ok=True)
    verification = ROOT / "verification"
    verification.mkdir(exist_ok=True)
    items = catalog["items"]
    result = []
    heights = {}
    for body, size in itertools.product(captured["bodies"], captured["sizes"]):
        frames = [sprite(raw, body, size, i) for i in range(len(items) + 1)]
        atlas(frames, packed / f"{body}-{size}.png")
        boxes = [silhouette(frame) for frame in frames]
        assert all(box and 0 < min(box[:2]) and max(box[2:]) < frames[0].width for box in boxes), (body, size, boxes)
        heights[f"{body}-{size}"] = {
            "baselinePx": boxes[0][3] - boxes[0][1],
            "fullSilhouetteMinPx": min(box[3] - box[1] for box in boxes),
            "fullSilhouetteMaxPx": max(box[3] - box[1] for box in boxes),
            "framePx": frames[0].width,
        }
        if size == 216:
            continue
        if size == 48:
            contact_sheet(frames, items, transforms, verification / f"vision-{body}-48.png")
        for bg_name, background in BACKGROUNDS.items():
            for mode, transform in transforms.items():
                composed = [simulate(frame, background, transform) @ LUMA for frame in frames]
                for i, item in enumerate(items, start=1):
                    change = count_delta(composed[i], composed[0])
                    neighbors = (
                        (count_delta(composed[i], composed[j]), peer["id"])
                        for j, peer in enumerate(items, start=1)
                        if j != i and (peer["slot"], peer.get("sport")) == (item["slot"], item.get("sport"))
                    )
                    separation, nearest = min(neighbors)
                    result.append([body,size,bg_name,mode,item["id"],item["slot"],change,separation,nearest])
    with (verification / "pixel-results.csv").open("w", encoding="utf-8", newline="") as out:
        writer = csv.writer(out, lineterminator="\n")
        writer.writerow(["body","nominal_px","background","vision","item","slot","changed_pixels","nearest_pixels","nearest_item"])
        writer.writerows(result)
    aggregate = {}
    for body, size, slot in itertools.product(captured["bodies"], captured["sizes"][:-1], ["head","shoes","accessory","ball"]):
        group = [row for row in result if (row[0],row[1],row[5]) == (body,size,slot)]
        aggregate[f"{body}-{size}-{slot}"] = {
            "measurements": len(group),
            "minChange": min(row[6] for row in group),
            "minSeparation": min(row[7] for row in group),
            "countBelow3": sum(min(row[6], row[7]) < 3 for row in group),
        }
    write_json(verification / "render-results.json", {
        **captured, "frames": len(captured["bodies"]) * len(captured["sizes"]) * (len(items) + 1),
        "measurements": len(result), "contrastThresholdSrgbLuma": CONTRAST,
        "backgrounds": BACKGROUNDS, "heights": heights, "aggregate": aggregate,
    })
    index = {"items": items, "vision": vision, "sizes": captured["sizes"], "columns": COLUMNS}
    (ROOT / "preview-data.js").write_text(
        "// Generated by tools/pack-sprites.py.\nwindow.wardrobeData = "
        + json.dumps(index, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8",
    )
    print(f"Packed {len(result)} measurements into {len(captured['bodies']) * len(captured['sizes'])} atlases.")


if __name__ == "__main__":
    main()
