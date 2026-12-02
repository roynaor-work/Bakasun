#!/usr/bin/env python3
"""Build evidence sheets from captures. Run from the kit directory."""
import argparse
import hashlib
import json
from pathlib import Path
from statistics import mean

from PIL import Image

GAMES = {
    "tennis": "טניס",
    "islandRacing": "מירוצים",
    "alpineRush": "סקי",
    "navalDuel": "ספינות",
    "fireRescue": "כיבוי אש",
    "catchCriminal": "תפוס את הפושע",
    "boarDefense": "אי החזירים",
    "alienDefense": "הגנת חייזרים",
}
LEVELS = ("before", "low", "mid", "high")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def fp(value, places=2):
    return "—" if value is None else f"{value:.{places}f}"


def write_json(path, payload):
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")


def make_sheet(capture, target, id, scenes, manifest_entry):
    frames = []
    for row in scenes:
        for level in ("before", "mid"):
            path = capture / f"{id}-{row['scene']}-{level}.png"
            with Image.open(path) as original:
                frames.append(original.convert("RGB"))
            manifest_entry.setdefault("frames", []).append({
                "scene": row["scene"], "level": level, "sha256Png": digest(path),
                "width": frames[-1].width, "height": frames[-1].height,
            })
    width, height = frames[0].size
    if any(im.size != (width, height) for im in frames):
        raise ValueError(f"Frame size varies within {id}")
    canvas = Image.new("RGB", (width * 2, height * len(scenes)))
    for i, im in enumerate(frames):
        canvas.paste(im, ((i % 2) * width, (i // 2) * height))
    path = target / f"{id}-pairs.webp"
    canvas.save(path, "WEBP", quality=87, method=6)
    manifest_entry.update(pairs=path.name, sha256=digest(path), bytes=path.stat().st_size,
                          distinctBefore=len({f["sha256Png"] for f in manifest_entry["frames"] if f["level"] == "before"}))


def render_tables(data):
    timing = [
        "| משחק ופריים | לפני מ״ש | low מ״ש / שינוי | mid מ״ש / שינוי | high מ״ש / שינוי |",
        "|---|---:|---:|---:|---:|",
    ]
    quality = [
        "| משחק ופריים | RMSE לפני / low / mid / high | שפה p10 לפני / low / mid / high | ליבה p10 לפני / low / mid / high | ליבת 3:1 באחוזים לפני / low / mid / high |",
        "|---|---:|---:|---:|---:|",
    ]
    verdict = [
        "| משחק | תוספת מרבית low / mid / high | פריימים בתקציב low / mid / high | שפה p10 של 3:1 לפני / low / mid / high |",
        "|---|---:|---:|---:|",
    ]
    for item in data:
        label = GAMES[item["id"]]
        overhead = {level: [] for level in LEVELS[1:]}
        scene_count = len(item["scenes"])
        if scene_count == 0:
            verdict.append(f"| {label} | — | 0 | — |")
            continue
        edge_pass = dict.fromkeys(LEVELS, 0)
        for row in item["scenes"]:
            name = f"{label} {row['scene']}"
            levels = row["report"]["levels"]
            if all(levels[level]["samples"] for level in LEVELS):
                costs = {level: mean(levels[level]["samples"]) for level in LEVELS}
                cells = [fp(costs["before"])]
                for level in LEVELS[1:]:
                    delta = 100 * (costs[level] / costs["before"] - 1)
                    overhead[level].append(delta)
                    cells.append(f"{fp(costs[level])} / {delta:+.1f}%")
                timing.append(f"| {name} | " + " | ".join(cells) + " |")
            measurements = [levels[level]["metrics"] for level in LEVELS]
            for level, measurement in zip(LEVELS, measurements):
                if measurement["edge"] and measurement["edge"]["p10"] >= 3:
                    edge_pass[level] += 1
            def cell(fn, places=2):
                return " / ".join(fp(fn(m), places) for m in measurements)
            quality.append(f"| {name} | " + " | ".join([
                cell(lambda m: m["edgeRMSE"], 3),
                cell(lambda m: (m["edge"] or {}).get("p10")),
                cell(lambda m: (m["core"] or {}).get("p10")),
                cell(lambda m: 100 * m["core"]["atLeast3"] if m["core"] else None, 1),
            ]) + " |")
        top = " / ".join(f"{max(rows):+.1f}%" if rows else "—" for rows in overhead.values())
        passed = " / ".join(f"{sum(n <= 15 for n in rows)}/{len(rows)}" for rows in overhead.values())
        edges = " / ".join(f"{n}/{scene_count}" for n in edge_pass.values())
        verdict.append(f"| {label} | {top} | {passed} | {edges} |")
    return {"VERDICT": "\n".join(verdict), "TIMING": "\n".join(timing), "QUALITY": "\n".join(quality)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("capture", type=Path)
    parser.add_argument("--target", type=Path, default=Path("verification"))
    parser.add_argument("--allow-partial", action="store_true")
    args = parser.parse_args()
    args.target.mkdir(parents=True, exist_ok=True)
    reports, manifest_games = [], []
    for id in GAMES:
        source = args.capture / f"{id}.json"
        if not source.exists():
            if args.allow_partial:
                continue
            raise FileNotFoundError(source)
        report = json.loads(source.read_text())
        report["id"] = id
        reports.append(report)
        scenes = report["scenes"]
        if not args.allow_partial:
            assert len(scenes) == 6 and "failure" not in report, id
            assert len({row["frame"] for row in scenes}) == 6, id
            for row in scenes:
                for level in LEVELS:
                    data = row["report"]["levels"][level]
                    assert len(data["samples"]) == (8 if id == "alienDefense" else 4) and min(data["samples"]) > 0, (id, level)
                    assert data["metrics"]["edgeRMSE"] is not None, (id, level)
        entry = {"id": id, "scenes": len(scenes)}
        if scenes:
            make_sheet(args.capture, args.target, id, scenes, entry)
        manifest_games.append(entry)

    write_json(args.target / "measurements.json", reports)
    write_json(args.target / "manifest.json", {"games": manifest_games})
    table_file = args.target / "tables.md"
    tables = render_tables(reports)
    table_file.write_text("\n\n".join(["# טבלאות מדידה", *tables.values()]) + "\n")


if __name__ == "__main__":
    main()
