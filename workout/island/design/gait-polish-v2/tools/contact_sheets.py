"""Pair offline SwiftShader screenshots at the same seed, actor and simulation frame."""

import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps


VARIANTS = ("before", "after")
WIDTH, HEIGHT = 352, 270
LABEL = 21
BACKGROUND = "#151b22"
COORD_COLUMNS = (("left_ankle_xyz_m", 3), ("right_ankle_xyz_m", 5),
                 ("left_wrist_xyz_m", 6), ("right_wrist_xyz_m", 7))
INDEX_FIELDS = ("sport", "scene", "variant", "seed", "actor", "frame", "state", "events", "sheet",
                "speed_m_s", "hip_height_m", "torso_up", *(field for field, _ in COORD_COLUMNS),
                "ball_xyz_m", "left_knee_deg", "right_knee_deg")


def crop_frame(path, focus):
    with Image.open(path) as frame:
        if focus:
            x, y = focus
            ratio = WIDTH / HEIGHT
            crop_width = min(frame.width, round(frame.height * ratio))
            crop_height = min(frame.height, round(crop_width / ratio))
            left = max(0, min(frame.width - crop_width, round(x - crop_width / 2)))
            top = max(0, min(frame.height - crop_height, round(y - crop_height / 2)))
            frame = frame.crop((left, top, left + crop_width, top + crop_height))
        return ImageOps.fit(frame.convert("RGB"), (WIDTH, HEIGHT), Image.Resampling.LANCZOS)


def sheet(groups, output, sport, scene):
    if set(groups) != set(VARIANTS):
        raise ValueError(f"{sport}/{scene}: before and after captures are required")
    series = [sorted(groups[variant], key=lambda row: row["frame"]) for variant in VARIANTS]
    keys = [[(row["seed"], row["actor"], row["frame"]) for row in rows] for rows in series]
    if keys[0] != keys[1] or len(keys[0]) != 8 or len(set(keys[0])) != 8:
        raise ValueError(f"{sport}/{scene}: expected the same eight distinct frames for each variant")

    first_group = series[0]
    common_seed, common_actor = keys[0][0][:2]
    if any(key[:2] != (common_seed, common_actor) for key in keys[0]):
        raise ValueError(f"{sport}/{scene}: a strip must follow one actor from one seed")
    if not scene.endswith("-cycle") and any(b["frame"] != a["frame"] + 1 for a, b in zip(first_group, first_group[1:])):
        raise ValueError(f"{sport}/{scene}: expected consecutive 60 Hz frames")

    columns, row_height = 4, HEIGHT + LABEL
    contact = Image.new("RGB", (columns * WIDTH, LABEL + 4 * row_height), BACKGROUND)
    labels = ImageDraw.Draw(contact)
    labels.text((8, 4), f"{sport} / {scene}   SEED {common_seed}   ACTOR {common_actor}", fill="#ffffff")
    for v, rows in enumerate(series):
        for i, row in enumerate(rows):
            x = (i % columns) * WIDTH
            y = LABEL + (v * 2 + i // columns) * row_height
            labels.text((x + 8, y + 4), f"{VARIANTS[v]}   {i + 1:02}/08   TICK {row['frame']}", fill="#ffffff")
            frame = crop_frame(row["file"], row.get("focus"))
            contact.paste(frame, (x, y + LABEL))
    name = f"{sport}-{scene}.png"
    contact.quantize(colors=240).save(output / name, optimize=True)
    return name


def component(value):
    return round(value, 5) if isinstance(value, (float, int)) else ""


def point(value):
    return " ".join(str(component(axis)) for axis in value) if value else ""


def index_row(row, name):
    evidence = row.get("evidence", {})
    index = {field: row.get(field, evidence.get(field)) for field in INDEX_FIELDS}
    joints = evidence.get("joints")
    if joints:
        for field, i in COORD_COLUMNS:
            index[field] = point(joints[i])
        index["hip_height_m"] = component(joints[0][1] - evidence["position"][1])
    if evidence.get("knees"):
        index["left_knee_deg"], index["right_knee_deg"] = map(component, evidence["knees"])
    return {**index, "events": " ".join(index["events"] or []), "sheet": name,
            "speed_m_s": component(evidence.get("speed")), "torso_up": component(evidence.get("torsoUp")),
            "ball_xyz_m": point(evidence.get("ball"))}


def collect(manifests, output):
    groups = defaultdict(lambda: defaultdict(list))
    for manifest in manifests:
        rows = json.loads(manifest.read_text(encoding="utf-8-sig"))
        if isinstance(rows, dict):
            rows = rows["captures"]
        for row in rows:
            groups[row["sport"], row["scene"]][row["variant"]].append({**row, "file": manifest.parent / row["file"]})
    if not groups:
        raise ValueError("The capture manifest is empty")

    output.mkdir(parents=True, exist_ok=True)
    with (output / "frame-index.csv").open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=INDEX_FIELDS)
        writer.writeheader()
        for (sport, scene), variants in sorted(groups.items()):
            name = sheet(variants, output, sport, scene)
            for variant in VARIANTS:
                for row in sorted(variants[variant], key=lambda r: r["frame"]):
                    writer.writerow(index_row(row, name))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifests", type=Path, nargs="+")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    collect(args.manifests, args.output)
