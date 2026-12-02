#!/usr/bin/env python3
"""Check catalog completeness, local SVG safety, language and package budgets."""
from collections import Counter
import csv
import json
from pathlib import Path
import re
import subprocess
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parents[3]
BASE = "54a94b1c17751b88581f8c91a0cc8697e1498e49"
SVG = "{http://www.w3.org/2000/svg}"
ARABIC = re.compile(r"[\u0600-\u06ff\u0750-\u077f\u0870-\u089f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]")
HEBREW_EXCLAMATION = re.compile(r"[\u0590-\u05ff][^\n\"<>]{0,60}[!！]")
SAFE_SVG = {"svg", "path", "circle", "defs", "clipPath", "g"}


def load(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


def main():
    files = [path for path in ROOT.rglob("*") if path.is_file()]
    file_bytes = sum(path.stat().st_size for path in files)
    assert len(files) <= 100 and file_bytes <= 8_000_000
    assert not any(path.suffix in {".wasm", ".pyc"} for path in files)
    for path in files:
        if path.suffix in {".json", ".svg", ".html", ".md", ".js", ".css"}:
            text = path.read_text(encoding="utf-8")
            assert not ARABIC.search(text), path.name
            assert not HEBREW_EXCLAMATION.search(text), path.name

    catalog = load("wardrobe.json")
    config = json.loads((REPO / "workout/island/data/config.json").read_text())
    items = catalog["items"]
    assert catalog["currency"] == "money"
    assert Counter(row["slot"] for row in items) == {"head": 12, "shoes": 10, "accessory": 8, "ball": 8}
    assert Counter(row.get("kind") for row in items if row["slot"] == "head") == {"hair": 7, "hat": 5}
    assert Counter(row.get("kind") for row in items if row["slot"] == "accessory") == {"wrist": 4, "headband": 4}
    assert Counter(row.get("sport") for row in items if row["slot"] == "ball") == {"soccer": 4, "basketball": 4}
    assert len({row["id"] for row in items}) == 38
    assert len({row["nameHe"] for row in items}) == 38
    declared = set()
    for item in items:
        assert re.fullmatch("[a-z0-9-]+", item["id"])
        assert type(item["priceCoins"]) is int and item["priceCoins"] in {60,80,100,110,120,140,160}
        assert item["priceCoins"] < min(config["minigameLevels"]["soccer"][2]["cost"], config["minigameLevels"]["streetSlam"][2]["cost"])
        assert item["shapeCueHe"]
        svg = ROOT / item["svg"]
        declared.add(svg)
        assert svg.parent == ROOT / "assets" / item["slot"]
        tree = ET.parse(svg)
        assert tree.getroot().tag == SVG + "svg"
        assert len(tree.getroot().attrib["viewBox"].split()) == 4
        for fragment in tree.iter():
            assert fragment.tag.removeprefix(SVG) in SAFE_SVG
            for name, value in fragment.attrib.items():
                assert not name.startswith(("on", "href")) and "href" not in name
                assert "url(" not in value or re.fullmatch(r"url\(#[\w-]+\)", value)
    assert declared == set((ROOT / "assets").rglob("*.svg"))

    generated = (ROOT / "preview-data.js").read_text(encoding="utf-8")
    preview = json.loads(generated.split("window.wardrobeData = ", 1)[1][:-2])
    assert preview["items"] == items and preview["vision"] == load("vision.json")
    assert preview["sizes"] == [48, 65, 85, 216] and preview["columns"] == 8
    render = load("verification/render-results.json")
    assert render["frames"] == 312 and render["measurements"] == 2280
    assert all(row["countBelow3"] == 0 for row in render["aggregate"].values())
    for model in ["kid", "athlete"]:
        for size in [48, 65, 85]:
            assert render["heights"][f"{model}-{size}"]["baselinePx"] == size
    with (ROOT / "verification/pixel-results.csv").open() as source:
        rows = list(csv.DictReader(source))
    assert len(rows) == 2280
    assert len({(row["body"], row["nominal_px"], row["background"], row["vision"], row["item"]) for row in rows}) == len(rows)
    assert all(min(int(row["changed_pixels"]), int(row["nearest_pixels"])) >= 3 for row in rows)
    browser = load("verification/browser-results.json")
    assert browser["externalRequests"] == browser["consoleErrors"] == 0
    assert browser["itemSelections"] == 76

    changed = subprocess.check_output(
        ["git", "diff", "--name-status", BASE, "--"], cwd=REPO, text=True,
    ).splitlines()
    prefix = ROOT.relative_to(REPO).as_posix() + "/"
    assert all(change.startswith("A\t" + prefix) for change in changed), changed
    print(f"{len(files)} files, {file_bytes} bytes, {len(items)} SVG assets, {len(rows)} pixel measurements")


if __name__ == "__main__":
    main()
