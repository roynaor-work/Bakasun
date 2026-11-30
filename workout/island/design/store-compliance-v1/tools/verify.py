#!/usr/bin/env python3
"""Verify the compliance files and their references using only local Git and Python."""

from collections import Counter
import csv
from pathlib import Path
import re
import subprocess
import sys

from scan import BASE

PACKAGE = "workout/island/design/store-compliance-v1"
ROOT = Path(__file__).resolve().parents[1]
MAX_FILES = 30
MAX_BYTES = 3_000_000


def git(*args):
    return subprocess.check_output(["git", *args])


def main():
    tracked = git("diff", "--name-status", "-z", BASE, "HEAD").decode().split("\0")
    changes = list(zip(tracked[::2], tracked[1::2]))
    assert changes and all(status == "A" and path.startswith(PACKAGE + "/") for status, path in changes), changes

    files = sorted(path for path in ROOT.rglob("*") if path.is_file() and "__pycache__" not in path.parts)
    assert len(files) <= MAX_FILES and sum(path.stat().st_size for path in files) <= MAX_BYTES
    assert all(path.suffix in {".md", ".py", ".csv", ".txt"} and not path.is_symlink() for path in files)

    line_counts = {}
    refs = set()
    relative_links = 0
    for path in ROOT.glob("*.md"):
        source = path.read_text(encoding="utf-8")
        assert not re.search(r"[\u0600-\u06ff\u0750-\u077f\u0870-\u08ff\ufb50-\ufdff\ufe70-\ufeff]", source), path
        assert all("!" not in line or not re.search(r"[\u0590-\u05ff]", line) for line in source.splitlines()), path
        for target in re.findall(r"\]\(([^):#]+)(?:#[^)]*)?\)", source):
            assert (path.parent / target).exists(), (path, target)
            relative_links += 1
        refs.update(re.findall(r"`((?:workout/island/|store/|\.github/)[^:`\s]+):(\d+)(?:–(\d+))?`", source))

    for source, start, end in sorted(refs):
        if source not in line_counts:
            line_counts[source] = len(git("show", f"{BASE}:{source}").decode("utf-8-sig").splitlines())
        assert 1 <= int(start) <= int(end or start) <= line_counts[source], (source, start, end)

    scan_path = ROOT / "tools" / "scan.py"
    for filename, args in [("source-candidates.csv", []), ("scan-summary.csv", ["--summary"])]:
        recorded = (ROOT / "verification" / filename).read_bytes()
        regenerated = subprocess.check_output([sys.executable, str(scan_path), *args])
        assert recorded == regenerated, filename

    with (ROOT / "verification" / "source-candidates.csv").open(encoding="utf-8", newline="") as candidate_file:
        candidates = Counter(row["category"] for row in csv.DictReader(candidate_file))
    print(f"PASS Git diff: {len(changes)} additions under {PACKAGE}")
    print(f"PASS package: {len(files)} files, {sum(path.stat().st_size for path in files)} bytes")
    print(f"PASS references: {len(refs)} file-and-line references, {len(relative_links)} internal links")
    print(f"PASS independent regeneration: {sum(candidates.values())} candidate rows, {len(candidates)} categories")
    print("PASS Hebrew Markdown character restrictions")


if __name__ == "__main__":
    main()
