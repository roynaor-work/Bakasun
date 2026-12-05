"""Write compact CSV evidence and close-up contact sheets from browser.mjs output."""
import argparse
import csv
import json
from pathlib import Path
from statistics import median

from PIL import Image, ImageDraw


RAW_HEADER = (
    "actor", "frame", "state", "role", "speed_m_s", "pelvis_m", "bind_pelvis_m",
    "torso_up", "side_index", "ankle_along_m", "ankle_y_m", "signed_knee_degrees",
    "thigh_ratio", "shank_ratio", "foot_ratio", "stumble",
)
STATS = ("knee", "thigh", "shank", "foot")
ROLES = ("dribbler", "defender", "receiver")


def write_csv(path, header, rows):
    with path.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.writer(stream)
        writer.writerow(header)
        for row in rows:
            writer.writerow(round(value, 5) if isinstance(value, float) else value for value in row)


def summarize(rows):
    if not rows:
        return {"n": 0}
    values = {key: median(row[key] for row in rows) for key in ("speed", "cadence", "step", "jerk")}
    values.update(
        n=len(rows),
        reverse=sum(row["reverse"] for row in rows),
        leg_frames=sum(row["legFrames"] for row in rows),
        same=sum(row["same"] for row in rows),
        peak=median([row["peak"] for row in rows if row["peak"] is not None] or [0]),
    )
    for key in STATS:
        finite = [v for row in rows for v in row[key] if v is not None]
        values[key] = [min(finite), max(finite)] if finite else None
    return values


def sheet(source, output, sport, name):
    variants = ("before", "after")
    paths = [[source / f"{sport}-{variant}-{name}_{i:04}.png" for i in range(1, 9)] for variant in variants]
    if not all(p.exists() for group in paths for p in group):
        return
    width, height = 354, 336
    cell_height = height + 20
    contact = Image.new("RGB", (4 * width, 4 * cell_height), "#141821")
    text = ImageDraw.Draw(contact)
    for row, group in enumerate(paths):
        for i, path in enumerate(group):
            with Image.open(path) as original:
                x = (i % 4) * width
                y = (row * 2 + i // 4) * cell_height
                left = (original.width - width) // 2
                top = (original.height - height) // 2
                crop = original.crop((left, top, left + width, top + height))
                contact.paste(crop, (x, y + 20))
                text.text((x + 8, y + 3), f"{variants[row]}   {i + 1:02}/08", fill="#ffffff")
    contact.quantize(colors=220).save(output / f"{sport}-{name}.png", optimize=True)


def collect(source, output):
    output.mkdir(parents=True, exist_ok=True)
    summary, cycles, raw, incidents, closeups = {}, [], [], [], []
    for path in sorted(source.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        if path.name.startswith("closeup-"):
            scene = data["scene"]["name"]
            variant = path.stem.removeprefix("closeup-hoops-").removesuffix("-" + scene)
            closeups.extend((variant, scene, r["seed"], r["frame"], r["actor"], r["state"],
                             r["pelvis"], r["rest"]) for r in data["frames"])
            continue
        sport, variant = path.stem.split("-", 1)
        records = data["records"]
        run = summary.setdefault(sport, {})[variant] = {
            **{k: data[k] for k in ("match", "digest", "errors", "unavailable", "external")},
            "seeds": len(records),
            "live_seconds": sum(r["live"] for r in records),
        }
        if data.get("fixtures"):
            run["fixtures"] = {band: summarize(data["fixtures"][band]["cycles"][band]) for band in ("jog", "sprint")}
        for band in ("jog", "sprint"):
            all_cycles = []
            example_count = 0
            for record in records:
                for row in record["cycles"][band]:
                    if variant in ("before", "after"):
                        cycles.append((sport, variant, record["seed"], band, row["id"], row["i"],
                                       row["from"], row["to"], row["state"], row["speed"], row["cadence"],
                                       row["step"], *(v for k in STATS for v in row[k]), row["reverse"],
                                       row["legFrames"], row["same"], row["peak"], row["jerk"]))
                    all_cycles.append(row)
                if record["samples"][band] and example_count < 3:
                    raw.extend((sport, variant, record["seed"], band, *sample) for sample in record["samples"][band])
                    example_count += 1
            run[band] = summarize(all_cycles)
        if sport != "hoops":
            continue
        for role in ROLES:
            events = [(r["seed"], event) for r in records for event in r["incidents"] if event["role"] == role]
            actor_time = sum(r["exposure"][role] for r in records)
            run[role] = dict(count=len(events), exposure=actor_time,
                             per_hour=3600 * len(events) / run["live_seconds"] if run["live_seconds"] else None,
                             low_frames=sum(r["lowCounts"][role] for r in records))
            for i, (seed, event) in enumerate(events):
                fields = ("id", "first", "bottom", "last", "state", "pelvis", "rest", "torsoUp", "stumble")
                incidents.append((variant, seed, role, *(event[field] for field in fields)))
                if i < 3:
                    raw.extend((sport, variant, seed, "incident", *sample) for sample in event["frames"])
    for sport, variants in summary.items():
        if "before" in variants and "patched-off" in variants:
            baseline = json.loads((source / f"{sport}-before.json").read_text(encoding="utf-8"))
            off = json.loads((source / f"{sport}-patched-off.json").read_text(encoding="utf-8"))
            variants["patched-off"]["same_records_as_before"] = off["records"] == baseline["records"]
    (output / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    write_csv(output / "cycles.csv", ("sport", "variant", "seed", "band", "actor", "side_index", "first", "last", "state",
                                      "speed_m_s", "steps_s", "step_m", *(f"{k}_{b}" for k in STATS for b in ("min", "max")),
                                      "reverse_frames", "leg_frames", "identical_frames", "peak_ratio", "jerk_m_per_frame"), cycles)
    write_csv(output / "samples.csv", ("sport", "variant", "seed", "sample", *RAW_HEADER), raw)
    write_csv(output / "incidents.csv", ("variant", "seed", "role", "actor", "first", "bottom", "last", "state",
                                         "pelvis_m", "bind_m", "torso_up", "stumble"), incidents)
    write_csv(output / "closeups.csv", ("variant", "scene", "seed", "frame", "actor", "state", "pelvis_m", "bind_pelvis_m"), closeups)
    for sport in ("hoops", "soccer"):
        for name in ("jog", "sprint", "incident", "dribbler", "receiver"):
            sheet(source, output, sport, name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    collect(args.source, args.output)
