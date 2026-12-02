"""Build the manifest, standalone SVG archive, and a file:// preview."""
import sys
sys.dont_write_bytecode = True

from argparse import ArgumentParser
from base64 import b64encode
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from config import AGES, DEFAULT_PER_AGE, DEFAULT_SEED, KINDS, MAX_SVG_BYTES
from generators import make_bank
from svg import render

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = Path(__file__).with_name("preview-template.html")
PAINT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{}</svg>'
CHECK = PAINT_ICON.format('<path d="m4 12 5 5L20 6"/>')
CLOSE = PAINT_ICON.format('<path d="m6 6 12 12M18 6 6 18"/>')
PLAY = PAINT_ICON.format('<path d="m9 5 11 7-11 7Z"/>')
CHOICE_LABELS = ("בחירה ראשונה", "בחירה שנייה", "בחירה שלישית", "בחירה רביעית")


def preview_sample(bank, age):
    rows = [entry for entry in bank if entry["age"] == age]
    kinds = list(dict.fromkeys(KINDS))
    offset = (age - 7) % len(KINDS)
    extras = (KINDS[offset], KINDS[(offset + 3) % len(KINDS)])
    sample = []
    for index, kind in enumerate(kinds + list(extras)):
        slot = "abcd"[(index + offset) % 4]
        eligible = [p for p in rows if p["type"] == kind and p not in sample]
        sample.append(next((p for p in eligible if p["answer"] == slot), eligible[0]))
    return sample


def art_image(svg):
    encoded = b64encode(svg.encode()).decode()
    return f'<img class="art" alt="" width="640" height="400" src="data:image/svg+xml;base64,{encoded}">'


def preview_card(puzzle, art):
    buttons = []
    for label, option in zip(CHOICE_LABELS, puzzle["options"]):
        buttons.append(f'<button type="button" class="choice" aria-label="{label}" aria-pressed="false"'
                       f' data-option="{option["id"]}"><span class="result" aria-hidden="true"></span></button>')
    return (
        f'<article class="card" data-id="{puzzle["id"]}" data-answer="{puzzle["answer"]}">'
        '<div class="card-tools"><button class="icon-button example" type="button"'
        f' data-type="{puzzle["type"]}" aria-label="דוגמה חזותית">{PLAY}</button></div>'
        f'<div class="game">{art_image(art)}{"".join(buttons)}</div>'
        '<span class="sr-only" role="status"></span></article>'
    )


def demo_template(puzzle):
    prior = "abcd".index(puzzle["answer"])
    boxes = "".join(
        '<span class="choice example-result" aria-hidden="true">'
        f'<span class="result">{CHECK}</span></span>' if i == prior else
        '<span class="choice" aria-hidden="true"></span>' for i in range(4)
    )
    return (f'<template id="demo-{puzzle["type"]}" data-id="{puzzle["id"]}"><div class="game">'
            f'{art_image(render(puzzle, demo=True))}{boxes}</div></template>')


def preview(bank, arts):
    ages = []
    boards = []
    for age in AGES:
        pressed = "true" if age == AGES.start else "false"
        hidden = "" if age == AGES.start else " hidden"
        ages.append(f'<button type="button" data-age="{age}" aria-pressed="{pressed}">{age}</button>')
        cards = "\n".join(preview_card(puzzle, arts[puzzle["svg"]]) for puzzle in preview_sample(bank, age))
        boards.append(f'<section class="boards" data-age="{age}" aria-label="גיל {age}"{hidden}>\n{cards}\n</section>')

    shown = {p["id"] for p in preview_sample(bank, AGES.start)}
    candidates = [p for p in bank if p["age"] == AGES.start and p["id"] not in shown]
    demos = "\n".join(demo_template(next(p for p in candidates if p["type"] == kind)) for kind in KINDS)
    page = TEMPLATE.read_text(encoding="utf-8")
    replacements = {"AGES": "".join(ages), "BOARDS": "\n".join(boards),
                    "DEMOS": demos, "CHECK": CHECK, "CLOSE": CLOSE}
    for marker, value in replacements.items():
        page = page.replace(f"@@{marker}@@", value)
    return page


def build_artifacts(seed, per_age, output):
    bank = make_bank(seed, per_age)
    arts = {puzzle["svg"]: render(puzzle) for puzzle in bank}
    for name, art in arts.items():
        if len(art.encode()) > MAX_SVG_BYTES:
            raise ValueError(f"{name} is over {MAX_SVG_BYTES} bytes")

    output.mkdir(parents=True, exist_ok=True)
    with ZipFile(output / "puzzles-svg.zip", "w", ZIP_DEFLATED, compresslevel=9) as archive:
        for name, art in arts.items():
            entry = ZipInfo(name, (2026, 11, 7, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, art.encode(), ZIP_DEFLATED, compresslevel=9)

    manifest = {"version": 1, "seed": seed, "perAge": per_age,
                "svgArchive": "puzzles-svg.zip", "puzzles": bank}
    # Each puzzle fits on one line for review, keeping the bank compact.
    header = json.dumps({k: v for k, v in manifest.items() if k != "puzzles"}, separators=(",", ":"))
    rows = ",\n".join("  " + json.dumps(p, ensure_ascii=False, separators=(",", ":")) for p in bank)
    (output / "puzzles.json").write_bytes((header[:-1] + ',\n"puzzles":[\n' + rows + "\n]}\n").encode())
    (output / "preview.html").write_bytes(preview(bank, arts).encode())


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED)
    parser.add_argument("--per-age", type=int, default=DEFAULT_PER_AGE)
    parser.add_argument("--out", type=Path, default=ROOT)
    args = parser.parse_args()
    if args.per_age < DEFAULT_PER_AGE:
        parser.error(f"--per-age must be at least {DEFAULT_PER_AGE}")
    build_artifacts(args.seed, args.per_age, args.out)


if __name__ == "__main__":
    main()
