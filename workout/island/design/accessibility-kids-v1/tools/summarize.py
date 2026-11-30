"""Print the scan counts per game from the published measurements."""

import argparse
from collections import Counter
import json
from pathlib import Path

LABELS = {
    "soccer": "כדורגל", "streetSlam": "כדורסל", "alpineRush": "סקי", "tennis": "טניס",
    "islandRacing": "מרוצים", "navalDuel": "קרב ספינות", "fireRescue": "כיבוי אש",
    "alienDefense": "הגנת חייזרים", "boarDefense": "הגנת החווה", "catchCriminal": "תפוס את הפושע",
}


def cells(measured, game):
    proof = measured["games"][game]
    frames = [f for state in proof["states"] for f in state["frames"]]
    ink = Counter(item["outcome"] for f in frames for item in f["candidates"])
    hit = Counter(item["touch"] for f in frames for item in f["targets"])
    icons = sum(item["game"] == game for item in measured["icons24"])
    motion = proof.get("motion") or {}
    filename = proof["sheet"]["file"]
    return (
        f"[{LABELS[game]}]({filename})",
        f"[מסכי עזר]({proof['auxiliarySheet']['file']})", len(proof["states"]),
        f"{ink['below']} מתוך {ink['below'] + ink['at-or-above']}",
        f"{hit['below']} מתוך {hit['below'] + hit['at-or-above']}", icons,
        motion.get("frames", 0),
        motion.get("largestGapMs") or "—",
        motion.get("maxGeneralAlternatingPairs", "—") if motion.get("frames", 0) >= 3 else "—",
        motion.get("maxSaturatedRedAlternatingPairs", "—") if motion.get("frames", 0) >= 3 else "—",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("measurements", type=Path)
    bundle = json.loads(parser.parse_args().measurements.read_text())
    header = ("משחק", "מסכי עזר", "מצבים", "יחסי ניגודיות מתחת לסף", "יעדים מתחת ל־44", "אייקונים ב־24",
              "פריימים", "פער מרבי במ״ש", "זוגות בהירות", "זוגות אדום")
    print("| " + " | ".join(header) + " |")
    print("| " + " | ".join("---" for _ in header) + " |")
    for game in LABELS:
        print("| " + " | ".join(map(str, cells(bundle, game))) + " |")
