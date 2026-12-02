#!/usr/bin/env python3
"""Verify delivery scope, budgets, language, SVG profile and album geometry."""

from collections import Counter
from hashlib import sha256
from itertools import combinations
import json
from pathlib import Path
import re
import subprocess
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
BASE = "54a94b1c17751b88581f8c91a0cc8697e1498e49"
PACKAGE = "workout/island/design/sticker-album-v1/"
NS = "{http://www.w3.org/2000/svg}"
SVG_ATTRIBUTES = {
    "svg": "viewBox width height fill",
    "g": "transform stroke stroke-width stroke-linecap stroke-linejoin opacity",
    "path": "d fill stroke stroke-width stroke-linecap stroke-dasharray fill-opacity",
    "circle": "cx cy r fill stroke",
    "ellipse": "cx cy rx ry fill",
    "rect": "x y width height rx fill stroke stroke-width opacity",
}
ALLOWED_COMMANDS = re.compile(r"^[\s0-9,+.EeMmLlHhVvCcSsQqTtAaZz-]+$")
COLOR = re.compile(r"^(?:none|#[\da-f]{6})$", re.I)
ARABIC = re.compile(r"[\u0600-\u06ff\u0750-\u077f\u0870-\u08ff\ufb50-\ufdff\ufe70-\ufeff\U00010ec0-\U00010eff\U0001ee00-\U0001eeff]")
HEBREW = re.compile(r"[\u0590-\u05ff]")


def safe_svg(filename, width, height):
    content = filename.read_bytes()
    assert b"<!" not in content and b"<?" not in content, filename
    xml = ElementTree.fromstring(content)
    assert xml.tag == NS + "svg", filename
    assert xml.attrib["viewBox"] == f"0 0 {width} {height}", filename
    assert (xml.attrib["width"], xml.attrib["height"]) == (str(width), str(height)), filename
    for node in xml.iter():
        assert node.tag.startswith(NS), (filename, node.tag)
        tag = node.tag.removeprefix(NS)
        assert tag in SVG_ATTRIBUTES, (filename, tag)
        assert not (node.text and node.text.strip()) and not (node.tail and node.tail.strip()), filename
        assert set(node.attrib) <= set(SVG_ATTRIBUTES[tag].split()), (filename, node.attrib)
        for key in ["fill", "stroke"]:
            assert key not in node.attrib or COLOR.fullmatch(node.attrib[key]), (filename, node.attrib[key])
        if tag == "path":
            assert ALLOWED_COMMANDS.fullmatch(node.get("d", "")), filename
        assert all("url(" not in value.lower() for value in node.attrib.values()), filename
    return len(content), sha256(content).hexdigest()


def check_page_layout(page, stickers):
    assert sorted(row["position"]["slot"] for row in stickers) == list(range(1, 11))
    boxes = []
    for row in stickers:
        p = row["position"]
        half_width, half_height = p["width"] / 2, p["height"] / 2
        box = (p["cx"] - half_width, p["cy"] - half_height,
               p["cx"] + half_width, p["cy"] + half_height)
        assert 0 <= box[0] < box[2] <= page["width"], row["id"]
        assert 0 <= box[1] < box[3] <= page["height"], row["id"]
        boxes.append(box)
    for a, b in combinations(boxes, 2):
        assert a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1], page["id"]


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True)


def check_scope():
    root = git("rev-parse", "--show-toplevel").strip()
    for line in git("-C", root, "diff", "--name-status", "--no-renames", BASE, "--").splitlines():
        status, rel = line.split("\t", 1)
        assert status == "A" and rel.startswith(PACKAGE), line
    untracked = git("-C", root, "ls-files", "--others", "--exclude-standard").splitlines()
    assert all(rel.startswith(PACKAGE) for rel in untracked), untracked


def main():
    subprocess.run(["python3", "-B", str(ROOT / "tools" / "build.py"), "--check"], check=True)
    check_scope()
    manifest = json.loads((ROOT / "achievements.json").read_text(encoding="utf-8"))
    pages, stickers = manifest["pages"], manifest["stickers"]
    assert len(pages) == 6 == len({row["id"] for row in pages})
    assert len(stickers) == 60 == len({row["id"] for row in stickers})
    assert set(row["page"] for row in stickers) == {row["id"] for row in pages}
    results = {}
    for page in pages:
        theme = page["id"]
        rows = [row for row in stickers if row["page"] == theme]
        check_page_layout(page, rows)
        assert page["coverStickerId"] in {row["id"] for row in rows}
        assert Counter(row["rarity"] for row in rows) == {"common": 4, "uncommon": 3, "rare": 3}
        assert page["asset"] == f"pages/{theme}.svg"
        page_bytes, _ = safe_svg(ROOT / page["asset"], page["width"], page["height"])
        results[theme] = {"stickers": len(rows), "pageBytes": page_bytes, "stickerBytes": 0, "largestStickerBytes": 0}
        for row in rows:
            _, name = row["id"].split(".")
            assert row["id"] == f"{theme}.{name}"
            assert row["asset"] == f"stickers/{theme}/{name}.svg"
            size, _ = safe_svg(ROOT / row["asset"], 120, 120)
            results[theme]["stickerBytes"] += size
            results[theme]["largestStickerBytes"] = max(results[theme]["largestStickerBytes"], size)

    svg_paths = {row["asset"] for row in pages + stickers}
    assert len(svg_paths) == 66
    assert {str(path.relative_to(ROOT)) for path in ROOT.rglob("*.svg")} == svg_paths
    files = [path for path in ROOT.rglob("*") if path.is_file()]
    assert all(not path.is_symlink() for path in files)
    assert len({sha256((ROOT / rel).read_bytes()).hexdigest() for rel in svg_paths}) == 66
    size = sum(path.stat().st_size for path in files)
    assert len(files) <= 100 and size <= 5_000_000, (len(files), size)
    for path in files:
        suffix = path.suffix
        assert suffix in {".svg", ".json", ".css", ".md", ".html", ".js", ".mjs", ".py", ".png", ".webp"}, path
        if suffix in {".png", ".webp"}:
            assert path.parent == ROOT / "verification", path
            continue
        text = path.read_text(encoding="utf-8")
        assert not ARABIC.search(text), path
        assert not any("!" in line and HEBREW.search(line) for line in text.splitlines()), path
    print(json.dumps({"svg": results, "packageFiles": len(files), "packageBytes": size}, indent=2))


if __name__ == "__main__":
    main()
