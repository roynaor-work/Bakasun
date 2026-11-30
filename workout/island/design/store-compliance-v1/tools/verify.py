#!/usr/bin/env python3
"""Verify the compliance files and their references using only local Git and Python."""

import argparse
from collections import Counter
import csv
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

from scan import BASE

PACKAGE = "workout/island/design/store-compliance-v1"
ROOT = Path(__file__).resolve().parents[1]
MAX_FILES = 30
MAX_BYTES = 3_000_000


def git(*args):
    return subprocess.check_output(["git", *args])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--staged", action="store_true", help="check the staged tree before committing")
    args = parser.parse_args()
    target = ("--cached", BASE) if args.staged else (BASE, "HEAD")
    tracked = git("diff", "--name-status", "-z", *target).decode().split("\0")
    changes = list(zip(tracked[::2], tracked[1::2]))
    assert changes and all(status == "A" and path.startswith(PACKAGE + "/") for status, path in changes), changes

    files = sorted(path for path in ROOT.rglob("*") if path.is_file() and "__pycache__" not in path.parts)
    assert len(files) <= MAX_FILES and sum(path.stat().st_size for path in files) <= MAX_BYTES
    assert all(path.suffix in {".md", ".py", ".mjs", ".csv"} and not path.is_symlink() for path in files)
    assert {path for _, path in changes} == {
        f"{PACKAGE}/{path.relative_to(ROOT).as_posix()}" for path in files
    }
    git("diff", "--check", *target)

    line_counts = {}
    refs = set()
    relative_links = 0
    for path in files:
        source = path.read_text(encoding="utf-8")
        assert not re.search(r"[\u0600-\u06ff\u0750-\u077f\u0870-\u08ff\ufb50-\ufdff\ufe70-\ufeff]", source), path
        assert all("!" not in line or not re.search(r"[\u0590-\u05ff]", line) for line in source.splitlines()), path
        if path.suffix != ".md":
            continue
        for link in re.findall(r"\]\(([^):#]+)(?:#[^)]*)?\)", source):
            assert (path.parent / link).is_file(), (path, link)
            relative_links += 1
        refs.update(re.findall(r"`((?:workout/island/|store/|\.github/)[^:`\s]+):(\d+)(?:–(\d+))?`", source))

    for source, start, end in sorted(refs):
        if source not in line_counts:
            line_counts[source] = len(git("show", f"{BASE}:{source}").decode("utf-8-sig").splitlines())
        assert 1 <= int(start) <= int(end or start) <= line_counts[source], (source, start, end)

    scan_path = ROOT / "tools" / "scan.py"
    with TemporaryDirectory(prefix="compliance-verify-") as temp:
        summary = Path(temp) / "scan-summary.csv"
        regenerated = subprocess.check_output([sys.executable, str(scan_path), "--summary-file", str(summary)])
        assert (ROOT / "verification" / "source-candidates.csv").read_bytes() == regenerated
        assert (ROOT / "verification" / "scan-summary.csv").read_bytes() == summary.read_bytes()

    with (ROOT / "verification" / "source-candidates.csv").open(encoding="utf-8", newline="") as candidate_file:
        candidates = Counter(row["category"] for row in csv.DictReader(candidate_file))
    print(f"PASS Git diff: {len(changes)} additions under {PACKAGE}")
    print(f"PASS package: {len(files)} files, {sum(path.stat().st_size for path in files)} bytes")
    print(f"PASS references: {len(refs)} file-and-line references, {relative_links} internal links")
    print(f"PASS independent regeneration: {sum(candidates.values())} candidate rows, {len(candidates)} categories")
    print("PASS whitespace and all package character restrictions")


if __name__ == "__main__":
    main()
