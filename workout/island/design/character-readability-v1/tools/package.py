#!/usr/bin/env python3
"""Package the local evidence without altering any source game or baseline."""
import argparse
import hashlib
import json
from pathlib import Path
from statistics import mean

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
VERIFY = ROOT / "verification"
GAMES = {
    "soccer": "כדורגל",
    "hoops": "כדורסל",
    "tennis": "טניס",
    "alpineRush": "סקי",
    "islandRacing": "מירוצים",
    "navalDuel": "ספינות",
    "fireRescue": "כיבוי אש",
    "alienDefense": "הגנת חייזרים",
    "boarDefense": "אי החזירים",
    "catchCriminal": "תפוס את הפושע",
}
METHODS = {
    "before": "מקור",
    "outline": "קו מתאר",
    "rim": "אור שפה",
    "vignette": "תאורה מקומית",
    "contact": "צל מגע",
    "kit": "צבעי מדים",
}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def metric(scene, mode, key="edge", stat="p10"):
    result = scene["report"]["levels"][mode]["metrics"]
    return result[key][stat] if result and result[key] else None


def timing(scene, mode):
    return mean(scene["report"]["levels"][mode]["samples"])


def elapsed_delta(scene):
    return (timing(scene, "outline") / timing(scene, "before") - 1) * 100


def matrix_delta(actual, expected):
    assert len(actual) == len(expected)
    return max(abs(a - b) for a, b in zip(actual, expected))


def render_sheet(game, source, scenes):
    sizes = []
    for scene in scenes:
        with Image.open(source / f"{game}-{scene['scene']}-before.png") as sample:
            sizes.append(sample.size)
    width = max(size[0] for size in sizes)
    height = max(size[1] for size in sizes)
    sheet = Image.new("RGB", (width * 2, height * 6), "#131923")
    frames = []
    for scene in scenes:
        index = scene["scene"]
        frame_width, frame_height = sizes[index - 1]
        row = {"scene": index, "width": frame_width, "height": frame_height}
        for column, mode in enumerate(("before", "outline")):
            name = f"{game}-{index}-{mode}.png"
            path = source / name
            with Image.open(path) as image:
                assert image.size == (frame_width, frame_height), name
                x = column * width + (width - frame_width) // 2
                y = (index - 1) * height + (height - frame_height) // 2
                sheet.paste(image.convert("RGB"), (x, y))
            row[mode] = {"sourceName": name, "sourceSha256": sha(path)}
        frames.append(row)
    path = VERIFY / (game + ".webp")
    sheet.save(path, "WEBP", quality=88, method=6)
    with Image.open(path) as check:
        check.load()
        assert check.size == (width * 2, height * 6)
    return {
        "file": path.name, "sha256": sha(path), "bytes": path.stat().st_size,
        "frameWidth": width, "frameHeight": height, "frames": frames,
    }


def score(value, fmt=".2f"):
    return format(value, fmt) if value is not None else "—"


def before_after(scene, key, stat="p10", fmt=".2f"):
    return " → ".join(score(metric(scene, mode, key, stat), fmt) for mode in ("before", "outline"))


def scenes_table(reports):
    out = [
        "| משחק וסצנה | זמן בדיקה | שפה p10 לפני → אחרי | ליבה p10 לפני → אחרי | דגימות שפה ≥3 לפני → אחרי | ציור לפני → אחרי (מ״ש) | שינוי זמן | סף |",
        "|---|---:|---:|---:|---:|---:|---:|---|",
    ]
    for report in reports:
        for s in report["scenes"]:
            level = metric(s, "outline")
            delta = elapsed_delta(s)
            missed = []
            if level is None:
                missed.append("אין דגימת שפה")
            elif level < 3:
                missed.append("ניגודיות")
            if delta > 15:
                missed.append("זמן")
            where = str(s["offset"]) + " מ״ש" if "offset" in s else "טיק " + str(s["tick"])
            out.append(
                f"| {GAMES[report['id']]} {s['scene']} | {where} | {before_after(s, 'edge')} | "
                f"{before_after(s, 'core')} | {before_after(s, 'edge', 'atLeast3', '.1%')} | "
                f"{timing(s, 'before'):.2f} → {timing(s, 'outline'):.2f} | {delta:+.1f}% | "
                f"{', '.join(missed) if missed else 'עבר'} |"
            )
    return "\n".join(out)


def method_table(reports):
    out = [
        "| משחק | מקור | קו מתאר | אור שפה | תאורה מקומית | צל מגע | צבעי מדים |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for report in reports:
        scores = []
        for mode in METHODS:
            values = [metric(s, mode) for s in report["scenes"] if metric(s, mode) is not None]
            scores.append(f"{sum(v >= 3 for v in values)}/{len(values)} ({min(values):.2f})" if values else "—")
        out.append(f"| {GAMES[report['id']]} | " + " | ".join(scores) + " |")
    return "\n".join(out)


def summary(reports):
    scenes = [s for game in reports for s in game["scenes"]]
    def passes(mode):
        return sum((metric(s, mode) or 0) >= 3 for s in scenes)
    kit_scenes = [s for game in reports if game["id"] != "catchCriminal" for s in game["scenes"]]
    kit_passes = sum((metric(s, "outline") or 0) >= 3 for s in kit_scenes)
    time_passes = sum(elapsed_delta(s) <= 15 for s in scenes)
    restored = sum(s["report"]["metadata"]["baselineRestored"] for s in scenes)
    maximum = max(elapsed_delta(s) for s in scenes)
    return (
        f"קו המתאר הגיע ל־3:1 במדד שפה p10 ב־**{passes('outline')} מתוך {len(scenes)}** נקודות בדיקה, "
        f"לעומת {passes('before')} במקור. בתשעת משחקי הערכה לבדם עברו {kit_passes} מתוך {len(kit_scenes)}. "
        f"**{time_passes} מתוך {len(scenes)}** עמדו בתקרת תוספת זמן הציור "
        f"של 15 אחוז. התוספת המרבית הייתה {maximum:+.1f} אחוז. "
        f"בכל {restored} זוגות הפריימים הציור חזר למקור אחרי שחרור הרכיב."
    )


def publish(source):
    reference = json.loads((VERIFY / "reference.json").read_text())
    reports, manifest = [], []
    for game in GAMES:
        report = json.loads((source / f"{game}.json").read_text())
        scenes = report["scenes"]
        assert "failure" not in report, (game, report.get("failure"))
        assert [s["scene"] for s in scenes] == list(range(1, 7)), game
        assert not report["blocked"] and not report["csp"], game
        assert all("requires WebAssembly" in error for error in report["errors"]), (game, report["errors"])
        for scene in scenes:
            data = scene["report"]
            assert data["metadata"]["baselineRestored"], (game, scene["scene"])
            assert "SwiftShader" in data["metadata"]["device"], game
            assert all(len(data["levels"][mode]["samples"]) >= 4 for mode in ("before", "outline")), game
            assert (metric(scene, "outline") is None) == (metric(scene, "before") is None), game
            if metric(scene, "outline") is None:
                assert game == "boarDefense" and not data["metadata"]["silhouetteMeasured"], game
            if game in ("soccer", "hoops"):
                old = reference["render-quality-v1"]["scenes"][game][scene["scene"] - 1]
                assert scene["tick"] == old["tick"]
                scene["priorReplay"] = {
                    "tick": old["tick"],
                    "cameraPositionMaxDelta": matrix_delta(data["metadata"]["camera"][12:15], old["cameraPosition"]),
                }
            else:
                old = reference["render-quality-games-v1"]["scenes"][game][scene["scene"] - 1]
                assert scene["offset"] == old["offsetMs"]
                if game == "boarDefense":
                    assert scene["frame"] == old["renderCount"]
                scene["priorReplay"] = {
                    "offsetMs": old["offsetMs"], "priorRenderCount": old["renderCount"],
                    "cameraMatrixMaxDelta": matrix_delta(data["metadata"]["camera"], old["camera"]),
                    "focusMatrixMaxDelta": matrix_delta(data["metadata"]["focus"], old["focus"]),
                }
        manifest.append({"game": game, **render_sheet(game, source, scenes)})
        reports.append(report)
    dump(VERIFY / "measurements.json", reports)
    dump(VERIFY / "manifest.json", manifest)
    report = ROOT / "REPORT.md"
    template = report.read_text()
    for name, table in (("summary", summary(reports)), ("scenes", scenes_table(reports)), ("methods", method_table(reports))):
        start = f"<!-- {name}:begin -->"
        end = f"<!-- {name}:end -->"
        prefix, suffix = template.split(start)
        _, suffix = suffix.split(end)
        template = prefix + start + "\n\n" + table + "\n\n" + end + suffix
    report.write_text(template)
    print(f"packaged {len(reports)} games, {sum(len(r['scenes']) for r in reports)} scenes, {sum(m['bytes'] for m in manifest):,} image bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path, help="directory written by tools/run.mjs")
    publish(parser.parse_args().source)
