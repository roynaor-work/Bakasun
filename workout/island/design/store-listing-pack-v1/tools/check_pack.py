#!/usr/bin/env python3
"""Validate add-only scope, text restrictions, budgets, and local listing field lengths."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import unicodedata


BASE = "589b632ee2de36de772a72ce31e38a1010d3abf5"
PREFIX = "workout/island/design/store-listing-pack-v1/"
REQUIRED = {
    "README.md", "REPORT.md", "INTEGRATION.md", "PRIVACY.he.md", "PRIVACY.en.md",
    "STORE-FORMS.md", "FAMILIES-COPPA.md", "LISTING.md", "BLOCKERS.md",
}
ALLOWED_SUFFIXES = {".md", ".py", ".json", ".txt"}


def git(repo, *args):
    return subprocess.check_output(["git", *args], cwd=repo)


def assert_scope(repo, revision, expected):
    diff = git(repo, "diff", "--name-status", "--no-renames", "-z", BASE, revision)
    tokens = diff.decode().strip("\0").split("\0")
    paths = set()
    for status, name in zip(tokens[::2], tokens[1::2], strict=True):
        if status != "A" or not name.startswith(PREFIX):
            raise ValueError(f"change outside add-only scope: {status} {name}")
        paths.add(name.removeprefix(PREFIX))
    if paths != expected:
        raise ValueError(f"scope differs from local package: {sorted(paths ^ expected)}")


def listings(path):
    fields = re.findall(r"```text\n(.*?)\n```", path.read_text(), re.DOTALL)
    if len(fields) != 8:
        raise ValueError("LISTING.md must have four copy fields per locale")
    sizes = {}
    for index, language in enumerate(("he", "en")):
        short, subtitle, long, keywords = fields[index * 4: index * 4 + 4]
        sizes[language] = dict(short_chars=len(short), subtitle_chars=len(subtitle),
                               long_chars=len(long), keywords_utf8_bytes=len(keywords.encode()))
        for value, limit in zip(sizes[language].values(), (80, 30, 4000, 100), strict=True):
            if not 0 < value <= limit:
                raise ValueError(f"listing budget exceeded for {language}: {value} / {limit}")
    return sizes


def check(pack, revision):
    repo = Path(git(pack, "rev-parse", "--show-toplevel").decode().strip())
    files = sorted(p for p in pack.rglob("*") if p.is_file() or p.is_symlink())
    names = {p.relative_to(pack).as_posix() for p in files}
    if missing := REQUIRED - names:
        raise ValueError(f"missing documents: {sorted(missing)}")
    for directory in ("tools", "verification"):
        if not any(name.startswith(directory + "/") for name in names):
            raise ValueError(f"missing deliverables in {directory}/")
    total = sum(p.stat().st_size for p in files)
    if len(files) > 25 or total > 2_000_000:
        raise ValueError(f"package exceeds limits: {len(files)} files, {total} bytes")

    for file in files:
        if file.is_symlink() or file.suffix not in ALLOWED_SUFFIXES:
            raise ValueError(f"unexpected file: {file.relative_to(pack)}")
        content = file.read_text(encoding="utf-8")
        for number, line in enumerate(content.splitlines(), start=1):
            if any("ARABIC" in unicodedata.name(c, "") for c in line):
                raise ValueError(f"Arabic characters: {file.name}:{number}")
            has_hebrew = any("HEBREW" in unicodedata.name(c, "") for c in line)
            if has_hebrew and {"!", "！"} & set(line):
                raise ValueError(f"exclamation mark in Hebrew: {file.name}:{number}")
    assert_scope(repo, revision, names)
    return {"files": len(files), "bytes": total, "listing": listings(pack / "LISTING.md")}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("revision", nargs="?", default="HEAD", help="Git revision to check")
    args = parser.parse_args()
    try:
        print(json.dumps(check(Path(__file__).resolve().parents[1], args.revision), indent=2))
    except ValueError as error:
        parser.exit(1, f"{error}\n")
