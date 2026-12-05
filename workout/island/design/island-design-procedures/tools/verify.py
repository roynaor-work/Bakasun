"""בדיקה מקומית של חבילת הנהלים. ההפעלה מפורשת ואינה דורשת רשת."""

import argparse
import csv
import hashlib
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit


SOURCE_BLOBS = {
    "GPT_ISLAND_RULES_HE.md": "b0b73c06395aa03be8de329ffb47f915c9b462a6",
    "GPT_ISLAND_INSTRUCTIONS_HE.txt": "b1c1c11e505205e6667e1d8ad65c47e5c3f30778",
}
HANDOFF = ("README.md", "REPORT.md", "INTEGRATION.md")
ENTRY = ("GPT_ISLAND_RULES_HE.md", "GPT_ISLAND_INSTRUCTIONS_HE.txt", "CLAUDE.md", "ops/CONTROL.md")
SCENES = ("האי ומסך הכניסה למשחק", "כדורסל", "כדורגל", "משחקי הליבה האחרים")
PROSE_LINK = re.compile(r"\[[^\]\n]+\]\(([^)\n]+)\)")
BANNED_TEXT = re.compile(r"[\u0021\u0600-\u06ff\u0750-\u077f\u0870-\u089f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]")


def read_text(path):
    return path.read_text(encoding="utf-8") if path.is_file() else ""


def git_blob(path):
    if not path.is_file():
        return ""
    data = path.read_bytes()
    header = f"blob {len(data)}\0".encode("ascii")
    return hashlib.sha1(header + data).hexdigest()


def verify(folder):
    source_matches = sum(git_blob(folder / name) == sha for name, sha in SOURCE_BLOBS.items())
    handoff_count = sum(bool(read_text(folder / name).strip()) for name in HANDOFF)
    entry = read_text(folder / "AGENTS.md")
    workflow = read_text(folder / "WORKFLOW.md")
    rules = read_text(folder / "GPT_ISLAND_RULES_HE.md")
    sections = re.findall(r"^## (\d+)\. ", rules, re.MULTILINE)
    prose = sorted(folder.glob("*.md")) + sorted(folder.glob("*.txt"))
    broken = []
    disallowed = []
    checked_links = 0
    for path in prose:
        body = read_text(path)
        if BANNED_TEXT.search(body):
            disallowed.append(path.name)
        for target in PROSE_LINK.findall(body):
            parts = urlsplit(target)
            if parts.scheme or not parts.path:
                continue
            checked_links += 1
            resolved = (path.parent / parts.path).resolve()
            if not (resolved.is_relative_to(folder) and resolved.is_file()):
                broken.append(f"{path.name} -> {target}")
    for problem in broken + disallowed:
        print(problem, file=sys.stderr)
    return [
        ("source_blobs", source_matches, len(SOURCE_BLOBS)),
        ("numbered_rules", int(sections == [str(n) for n in range(1, 19)]), 1),
        ("handoff_documents", handoff_count, len(HANDOFF)),
        ("agent_entry_references", sum(item in entry for item in ENTRY), len(ENTRY)),
        ("workflow_scopes", sum(item in workflow for item in SCENES), len(SCENES)),
        ("local_links_resolve", int(checked_links > 0 and not broken), 1),
        ("language_characters", int(bool(prose) and not disallowed), 1),
    ]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    folder = args.directory.resolve()
    rows = verify(folder)
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(("check", "observed", "expected"))
    writer.writerows(rows)
    return 0 if all(actual == expected for _, actual, expected in rows) else 1


if __name__ == "__main__":
    raise SystemExit(main())
