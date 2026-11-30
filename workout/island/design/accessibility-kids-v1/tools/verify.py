"""Verify the published evidence, base-source anchors and delivery boundaries."""

import argparse
import json
from pathlib import Path
import re
import subprocess

import numpy as np
from PIL import Image

from measure import MATRICES, SIZE, simulate

BASE = "6806a715a5507a62b6e07193e89c91b2519187be"
PUBLISHED = "f00ba7bc"
GAMES = {"soccer", "streetSlam", "tennis", "alpineRush", "islandRacing", "navalDuel",
         "fireRescue", "alienDefense", "boarDefense", "catchCriminal"}


def validate(root):
    repo = root.parents[3]
    subtree = root.relative_to(repo).as_posix()

    def git(*args):
        return subprocess.check_output(["git", *args], cwd=repo, text=True)

    for ref in (BASE, PUBLISHED):
        for line in git("diff", "--name-status", "--no-renames", ref).splitlines():
            status, path = line.split("\t")
            assert status == "A" and path.startswith(subtree + "/"), (ref, status, path)
    assert all(
        path.startswith(subtree + "/")
        for path in git("ls-files", "--others", "--exclude-standard").splitlines()
    )
    files = [path for path in root.rglob("*") if path.is_file()]
    bytes_used = sum(path.stat().st_size for path in files)
    assert 0 < len(files) <= 60 and bytes_used <= 15_000_000, (len(files), bytes_used)
    assert not any(path.suffix.lower() == ".wasm" for path in files)
    for path in files:
        if path.suffix not in (".md", ".json"):
            continue
        content = path.read_text()
        assert not re.search(r"[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]", content), path
        if path.parent.name == "verification":
            assert not re.search(r"[\u0590-\u05ff][^\S\r\n]*!", content), path

    anchors = proposals = 0
    source = {}
    for filename in ("patches.json", "supplemental-patches.json"):
        document = json.loads((root / filename).read_text())
        assert document["base"] == BASE
        proposals += len(document["findings"])
        for finding in document["findings"]:
            assert finding["edits"]
            for edit in finding["edits"]:
                file = edit["file"]
                if file not in source:
                    source[file] = git("show", f"{BASE}:{file}").splitlines()
                assert 0 < edit["line"] <= len(source[file]), edit
                snippet = "\n".join(source[file][edit["line"]-1:])
                assert snippet.startswith(edit["find"]) or edit["find"] in snippet.splitlines()[0], edit
                assert edit["find"] != edit["replace"]
                anchors += 1

    evidence = root / "verification"
    bundle = json.loads((evidence / "measurements.json").read_text())
    assert GAMES <= bundle["games"].keys()
    states = tiles = 0
    for game, record in bundle["games"].items():
        for state in record["states"]:
            assert all(item["wasm"] == "undefined" for item in state["frames"]), (game, state["state"])
        states += len(record["states"])
        assert "--use-gl=angle" in record["run"]["flags"]
        assert "--use-angle=swiftshader" in record["run"]["flags"]
        assert not any(item.startswith(("external ", "websocket ")) for item in record["run"]["blocked"])
        with Image.open(evidence / record["sheet"]["file"]) as board:
            surfaces = {}
            for tile in record["sheet"]["tiles"]:
                x, y, w, h = tile["rect"]
                assert (w, h) == SIZE and x + w <= board.width and y + h <= board.height
                surfaces[tile["state"], tile["vision"]] = np.asarray(board.crop((x, y, x+w, y+h)).convert("RGB"))
                tiles += 1
            if game == "library":
                continue
            assert all(("play", mode) in surfaces for mode in ("original", *MATRICES)), game
            for (state, mode), pixels in surfaces.items():
                if mode != "original":
                    expected = simulate(surfaces[state, "original"], MATRICES[mode])
                    assert np.array_equal(expected, pixels), (game, mode, state)
        if auxiliary := record.get("auxiliarySheet"):
            with Image.open(evidence / auxiliary["file"]) as aux:
                for tile in auxiliary["tiles"]:
                    x, y, w, h = tile["rect"]
                    assert (w, h) == SIZE and x + w <= aux.width and y + h <= aux.height
                    tiles += 1
    assert bundle["icons24"]
    with Image.open(evidence / "icons-24.webp") as sheet:
        for icon in bundle["icons24"]:
            x, y = icon["sheetXY"]
            assert 0 <= x <= sheet.width - 24 and 0 <= y <= sheet.height - 24
    return {"games": len(GAMES), "states": states, "tiles": tiles, "icons24": len(bundle["icons24"]),
            "proposals": proposals, "anchors": anchors,
            "files": len(files), "bytes": bytes_used}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    print(json.dumps(validate(parser.parse_args().root.resolve()), indent=2))
