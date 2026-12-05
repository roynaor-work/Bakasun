"""Collect compact seed records and matched eight-frame camera evidence."""
import argparse
from collections import Counter
import json
from pathlib import Path
from shutil import copyfile

from PIL import Image, ImageDraw

GAMES = {
    "hoops": "כדורסל", "soccer": "כדורגל", "tennis": "טניס",
    "catch": "תפוס את הפושע", "alpine": "אלפיין מסלול מכשולים", "fire": "כיבוי והצלה",
}
VARIANTS = ("before", "base-on", "after")
CATEGORIES = ("fall", "hover", "penetration", "pelvisChange")
SEEDS = [4242 + 7919 * i for i in range(50)]


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def save(path, payload):
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def reduce_run(data):
    if [r["seed"] for r in data["records"]] != SEEDS:
        raise ValueError("Expected all 50 ordered seeds")
    if "SwiftShader" not in data["metadata"]["gpu"] or data["metadata"]["exposedWasm"] != "undefined":
        raise ValueError("Unexpected renderer or WASM setting")
    counts = Counter()
    originals = Counter()
    for entry in data["records"]:
        counts.update(entry["grounding"]["counts"])
        originals.update(e["role"] for e in entry["incidents"])
    return {
        "counts": dict(counts), "legacyIncidentsByRole": dict(originals),
        "digest": data["digest"], "seeds": len(SEEDS),
        "seconds": round(sum(r["live"] for r in data["records"]), 2),
        "eligible": sum(r["grounding"]["eligible"] for r in data["records"]),
        "soleFrames": sum(r["grounding"]["soleFrames"] for r in data["records"]),
        "errors": data["errors"], "blocked": data["blocked"], "missing": data["missing"],
    }


def montage(source, dest, game):
    sets = []
    for variant in ("before", "after"):
        path = source / f"{game}-{variant}-capture.json"
        if not path.is_file():
            continue
        data = load(path)
        if len(data.get("captureRows", [])) != 8:
            raise ValueError(f"Incomplete frame capture: {path}")
        sets.append((variant, data))
    if not sets:
        return
    if len(sets) == 2 and sets[0][1]["capture"] != sets[1][1]["capture"]:
        raise ValueError(f"The before/after capture for {game} uses different frames")
    tile_w, tile_h, label = 422, 195, 22
    sheet = Image.new("RGB", (tile_w * 4, (tile_h + label) * 2 * len(sets)), "#111924")
    draw = ImageDraw.Draw(sheet)
    captures = {}
    for run_index, (variant, data) in enumerate(sets):
        captures[variant] = data
        seed, actor, start = data["capture"]
        for i, frame in enumerate(data["captureRows"]):
            x = i % 4 * tile_w
            y = (i // 4 + 2 * run_index) * (tile_h + label)
            shown_frame = frame.get("frame", int(start) + i) if game != "soccer" else i + 1
            name = f"{variant}  seed {seed}  {actor}  frame {shown_frame}"
            draw.text((x + 8, y + 4), name, fill="#e7eff7")
            with Image.open(source / f"{game}-{variant}-{i+1}.png") as shot:
                sheet.paste(shot.convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS), (x, y+label))
    sheet.save(dest / f"{game}-frames.jpg", quality=91, optimize=True)
    save(dest / f"{game}-frames.json", captures)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    args.destination.mkdir(parents=True, exist_ok=True)
    report = {}
    for game, title in GAMES.items():
        runs = {}
        for variant in VARIANTS:
            path = args.source / f"{game}-{variant}.json"
            if path.is_file():
                runs[variant] = reduce_run(load(path))
                copyfile(path, args.destination / path.name)
        if runs:
            if len({r["digest"] for r in runs.values()}) != 1:
                raise ValueError(f"Simulation signature differs for {game}")
            report[game] = {"title": title, "runs": runs}
            montage(args.source, args.destination, game)
    save(args.destination / "summary.json", report)
    outlier = args.source / "hoops-outlier"
    if (outlier / "hoops-after-capture.json").is_file():
        destination = args.destination / outlier.name
        destination.mkdir(exist_ok=True)
        montage(outlier, destination, "hoops")
    for game, data in report.items():
        for variant, s in data["runs"].items():
            cells = [str(s["counts"][k]) if k not in ("hover", "penetration") or s["soleFrames"] else "-"
                     for k in CATEGORIES]
            print("|", " | ".join([game, variant, *cells, str(s["eligible"]), s["digest"][:12]]), "|")


if __name__ == "__main__":
    main()
