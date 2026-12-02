"""Verify the bank without a browser, a network connection, or extra packages."""
import sys
sys.dont_write_bytecode = True

from argparse import ArgumentParser
from collections import Counter, defaultdict, deque
from hashlib import sha256
import json
from pathlib import Path
import re
from statistics import median
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from build import build_artifacts
from config import AGES, DEFAULT_PER_AGE, KINDS, MAX_FILES, MAX_PACKAGE_BYTES, MAX_SVG_BYTES
from generators import prompt_key
from svg import ACCENTS, GROUND, GUIDE, INK, MONO, OPTION_X, OPTION_Y, PAPER, render

NAMESPACE = "{http://www.w3.org/2000/svg}"
TAGS = {"svg", "rect", "path", "circle", "g", "defs", "use"}
ATTRIBUTES = {"viewBox", "x", "y", "width", "height", "rx", "r", "cx", "cy", "d", "transform",
              "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin",
              "stroke-dasharray", "id", "href"}
FORBIDDEN_COPY = re.compile(r"[!\u0600-\u06ff\u0750-\u077f\u0870-\u08ff\ufb50-\ufdff\ufe70-\ufeff]")
ARTIFACTS = ("puzzles.json", "puzzles-svg.zip", "preview.html")


def require(condition, error):
    if not condition:
        raise ValueError(error)


def periodic(row):
    return [period for period in range(2, len(row) // 2 + 1)
            if all(a == b for a, b in zip(row, row[period:]))]


def row_shifts(cells, size):
    first = cells[:size]
    return [step for step in (-1, 1) if all(
        cells[y * size + x] == first[(x + y * step) % size]
        for y in range(size) for x in range(size)
    )]


def complete(observed, candidate):
    require(observed.count(None) == 1, "need one empty slot")
    return [candidate if value is None else value for value in observed]


def distances(model):
    cols, rows, start = (model[key] for key in ("cols", "rows", "start"))
    ends = model["terminals"]
    require(0 <= start < cols, "maze start must be in the top row")
    require(len(set(ends)) == len(set(model["marks"])) == len(ends) == 4, "maze endpoints")
    require(all(cols * (rows - 1) <= end < cols * rows for end in ends), "maze endpoints outside bottom")
    adjacent = defaultdict(set)
    for a, b in model["links"]:
        require(0 <= a < b < cols * rows and b not in adjacent[a], "invalid maze edge")
        require(abs(a % cols - b % cols) + abs(a // cols - b // cols) == 1, "non-adjacent maze edge")
        adjacent[a].add(b)
        adjacent[b].add(a)
    require(all(len(adjacent[end]) == 1 for end in ends), "maze endpoint missing its corridor")
    visited, queue = {start: 0}, deque([(start, None)])
    while queue:
        cell, previous = queue.popleft()
        for nxt in adjacent[cell] - {previous}:
            require(nxt not in visited, "loop in reachable maze component")
            visited[nxt] = visited[cell] + 1
            queue.append((nxt, cell))
    return visited


def normalized_shape(cells):
    points = {tuple(cell) for cell in cells}
    require(len(points) == len(cells) and points, "invalid shadow geometry")
    left = min(x for x, _ in points)
    top = min(y for _, y in points)
    remaining = points.copy()
    queue = [remaining.pop()]
    for x, y in queue:
        for point in ((x + 1, y), (x, y + 1), (x - 1, y), (x, y - 1)):
            if point in remaining:
                remaining.remove(point)
                queue.append(point)
    require(not remaining, "shadow has disconnected pieces")
    return {(x - left, y - top) for x, y in points}


def is_move(before, after, source, dest):
    if source == dest or not before[source] or len(before[dest]) >= 4:
        return False
    for peg, (old, new) in enumerate(zip(before, after, strict=True)):
        desired = old
        if peg == source:
            desired = old[:-1]
        if peg == dest:
            desired = old + before[source][-1:]
        if new != desired:
            return False
    return True


def solve(puzzle):
    kind, model = puzzle["type"], puzzle["model"]
    choices = {option["id"]: option["value"] for option in puzzle["options"]}

    if kind == "sequence":
        observed = model["row"]
        matching = [value for value in range(32) if periodic(complete(observed, value))]
        require(len(matching) == 1, "ambiguous periodic completion")
        metric = min(periodic(complete(observed, matching[0])))
        match = lambda value: value == matching[0]
    elif kind == "pattern":
        size, cells = model["size"], model["cells"]
        require(len(cells) == size ** 2 and None not in cells[:size], "invalid grid")
        require(len(set(cells[:size])) == size, "grid motif contains repeats")
        matching = [(value, step) for value in range(32)
                    for step in row_shifts(complete(cells, value), size)]
        require(len(matching) == 1, "ambiguous row shift")
        metric, match = size, lambda value: value == matching[0][0]
    elif kind == "odd":
        items = model["items"]
        singles = [[item for item in items if sum(other[i] == item[i] for other in items) == 1]
                   for i in range(3)]
        unique = [item for column in singles for item in column]
        require(len(unique) == 1, "odd item has competing singleton features")
        require(all(value in items for value in choices.values()), "odd option is absent from prompt")
        metric, match = len(items), lambda value: value == unique[0]
    elif kind == "maze":
        reachable = distances(model)
        reachable_ends = [end for end in model["terminals"] if end in reachable]
        require(len(reachable_ends) == 1 and set(choices.values()) == set(range(4)),
                "maze needs one reachable endpoint among four")
        metric = reachable[reachable_ends[0]]
        match = lambda value: model["terminals"][value] in reachable
    elif kind == "shadow":
        shape = normalized_shape(model["cells"])
        require(all(len(cells) == len(shape) for cells in choices.values()), "shadow tile count cue")
        metric, match = len(shape), lambda value: normalized_shape(value) == shape
    elif kind == "count":
        target, field = model["target"], model["field"]
        require(len(field) == 24 and target is not None, "count field")
        correct = field.count(target)
        require(all(type(value) is int and 0 < value <= 15 for value in choices.values()), "count options")
        metric, match = correct, lambda value: value == correct
    elif kind == "symmetry":
        cols, rows = model["cols"], model["rows"]
        left = [set() for _ in range(rows)]
        for i in model["tiles"]:
            require(0 <= i < cols * rows, "symmetry tile outside grid")
            row, col = divmod(i, cols)
            left[row].add(col)
        mirror = {row * cols + (cols - 1 - col) for row, line in enumerate(left) for col in line}
        require(all(len(set(value)) == len(mirror) for value in choices.values()), "symmetry tile count cue")
        metric, match = cols * rows, lambda value: set(value) == mirror
    elif kind == "order":
        frames, arrows = model["frames"], model["arrows"]
        require(len(frames) == len(arrows) == 3, "order length")
        for earlier, later, (source, dest) in zip(frames, frames[1:], arrows, strict=False):
            require(is_move(earlier, later, source, dest), "invalid step in shown action")
        valid_moves = [(source, dest) for source in range(3) for dest in range(3) if source != dest]
        require(all(any(is_move(frames[-1], value, *move) for move in valid_moves)
                    for value in choices.values()), "order choice is not a valid one-step move")
        metric, match = sum(map(len, frames[-1])), lambda value: is_move(frames[-1], value, *arrows[-1])
    else:
        raise ValueError(f"unsupported puzzle type: {kind}")

    require([slot for slot, value in choices.items() if match(value)] == [puzzle["answer"]],
            "independent solver disagrees with the declared answer or finds multiple answers")
    return metric


def parse_art(svg):
    require(svg.startswith(b"<svg ") and b"<!" not in svg and b"&" not in svg, "unexpected SVG preamble")
    root = ET.fromstring(svg)
    require(root.tag == NAMESPACE + "svg" and root.attrib == {"viewBox": "0 0 640 400"}, "bad SVG root")
    ids = set()
    for node in root.iter():
        require(node.tag.startswith(NAMESPACE) and node.tag.removeprefix(NAMESPACE) in TAGS, "SVG element")
        require(not (set(node.attrib) - ATTRIBUTES), "unexpected SVG attribute")
        require(not ((node.text or "").strip() or (node.tail or "").strip()), "visible SVG text")
        for name in ("fill", "stroke"):
            paint = node.get(name)
            require(paint is None or paint == "none" or re.fullmatch(r"#[0-9a-f]{6}", paint), "nonlocal paint")
        if "id" in node.attrib:
            require(node.get("id") not in ids, "duplicate SVG id")
            ids.add(node.get("id"))
        if "href" in node.attrib:
            require(node.tag == NAMESPACE + "use", "SVG reference is outside a use element")
    defs = root.find(NAMESPACE + "defs")
    definitions = {child.get("id"): child for child in defs} if defs is not None else {}
    for node in root.iter(NAMESPACE + "use"):
        ref = node.get("href", "")
        require(ref.startswith("#") and ref[1:] in definitions, "nonlocal or missing SVG reference")
    return root, definitions


def signature(node, definitions, *, merged=False, skip=(), trail=()):
    def paint(name, value):
        return MONO if merged and name in ("fill", "stroke") and value in ACCENTS else value

    attrs = tuple(sorted((name, paint(name, value)) for name, value in node.attrib.items()
                         if name not in ("id", "href", *skip)))
    referenced = ()
    if node.tag == NAMESPACE + "use":
        key = node.get("href")[1:]
        require(key not in trail, "cyclic SVG use")
        referenced = (signature(definitions[key], definitions, merged=merged, trail=(*trail, key)),)
    children = tuple(signature(child, definitions, merged=merged, trail=trail) for child in node)
    return node.tag, attrs, children + referenced


def paints(markup):
    _, attrs, subtrees = markup
    return ({value for key, value in attrs if key in ("fill", "stroke") and value != "none"}
            | set().union(*(paints(child) for child in subtrees)))


def art_checks(svg, puzzle):
    require(len(svg) <= MAX_SVG_BYTES, "SVG size cap")
    original, definitions = parse_art(svg)
    mono, mono_defs = parse_art(render(puzzle, mono=True).encode())
    original_tiles = {node.get("id"): node for node in original if node.get("id")}
    mono_tiles = {node.get("id"): node for node in mono if node.get("id")}
    require(list(original_tiles) == list(mono_tiles) == ["prompt", *"abcd"], "missing art regions")
    neutral_choices = []
    colors = []
    for option, x in zip("abcd", OPTION_X):
        node = original_tiles[option]
        require(node.get("transform") == f"translate({x} {OPTION_Y})", "choice overlay coordinates")
        colors.append(paints(signature(node, definitions)))
        achromatic = signature(node, definitions, merged=True, skip=("transform",))
        require(achromatic == signature(mono_tiles[option], mono_defs, skip=("transform",)),
                "choice geometry changed without hue")
        neutral_choices.append(achromatic)
    require(all(palette == colors[0] for palette in colors), "an option has a different paint palette")
    require(len(set(neutral_choices)) == 4, "merged hues make two choices identical")
    require(signature(original_tiles["prompt"], definitions, merged=True) ==
            signature(mono_tiles["prompt"], mono_defs), "prompt geometry changed without hue")


def luminance(color):
    def linear(v):
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    channels = [linear(int(color[i:i + 2], 16) / 255) for i in (1, 3, 5)]
    return sum(v * weight for v, weight in zip(channels, (.2126, .7152, .0722)))


def ratio(a, b):
    low, high = sorted(map(luminance, (a, b)))
    return (high + .05) / (low + .05)


def audit(directory):
    bank = json.loads((directory / "puzzles.json").read_bytes())
    require(bank["version"] == 1 and bank["svgArchive"] == ARTIFACTS[1], "manifest header")
    per_age = bank["perAge"]
    require(per_age >= DEFAULT_PER_AGE, "age quota")
    puzzles = bank["puzzles"]
    seen, records = set(), []
    positions, groups = defaultdict(Counter), defaultdict(Counter)
    sizes, metrics = defaultdict(list), defaultdict(list)
    with ZipFile(directory / ARTIFACTS[1]) as archive:
        require(archive.namelist() == [p["svg"] for p in puzzles], "SVG index differs from manifest")
        require(archive.testzip() is None, "bad ZIP CRC")
        for i, puzzle in enumerate(puzzles):
            try:
                age, kind, name = puzzle["age"], puzzle["type"], puzzle["id"]
                n = i % per_age + 1
                require(age in AGES and age == AGES.start + i // per_age, "age order")
                require(name == f"lp-{age:02d}-{n:03d}" and puzzle["svg"] == f"{name}.svg", "id or SVG name")
                require(puzzle["difficulty"] == 1 + (age - 7) // 2, "age difficulty")
                require(kind in KINDS, "invalid type")
                options = puzzle["options"]
                require([o["id"] for o in options] == list("abcd"), "choice IDs")
                require(len({json.dumps(o["value"], sort_keys=True) for o in options}) == 4, "duplicate choices")
                copy = puzzle["parentExplanation"]
                require(re.search(r"[א-ת]", copy) and len(copy) <= 84 and not FORBIDDEN_COPY.search(copy),
                        "parent explanation must be short Hebrew")
                key = json.dumps(prompt_key(kind, puzzle["model"]), sort_keys=True)
                require(key not in seen, "duplicate prompt")
                seen.add(key)
                metric = solve(puzzle)
                svg = archive.read(puzzle["svg"])
                art_checks(svg, puzzle)
                positions[age][puzzle["answer"]] += 1
                groups[age][kind] += 1
                sizes[kind].append(len(svg))
                metrics[age, kind].append(metric)
                records.append((name, len(svg)))
            except (ValueError, TypeError, KeyError, IndexError) as error:
                raise ValueError(f"{puzzle.get('id', '?')}: {error}") from error

    require(len(records) == len(AGES) * per_age, "incorrect bank size")
    for age in AGES:
        require(set(groups[age]) == set(KINDS) and sum(groups[age].values()) == per_age, "age coverage")
        require(max(groups[age].values()) - min(groups[age].values()) <= 1, "type distribution")
        require(max(positions[age].values()) - min(positions[age].values()) <= 1, "answer position imbalance")

    ink_contrast = min(ratio(INK, bg) for bg in (PAPER, GROUND, MONO, *ACCENTS))
    guide_contrast = min(ratio(GUIDE, bg) for bg in (PAPER, GROUND))
    require(ink_contrast >= 7 and guide_contrast >= 4.5, "outline contrast")
    stats = {
        "puzzles": len(records), "ages": {age: sum(groups[age].values()) for age in AGES},
        "kindCounts": {age: dict(groups[age]) for age in AGES},
        "positions": {age: dict(sorted(positions[age].items())) for age in AGES},
        "geometryMedian": {age: {kind: median(metrics[age, kind]) for kind in KINDS} for age in AGES},
        "svgBytes": {kind: {"min": min(sizes[kind]), "max": max(sizes[kind])} for kind in KINDS},
        "svgTotalBytes": sum(length for _, length in records),
        "svgLargest": dict(zip(("id", "bytes"), max(records, key=lambda pair: pair[1]))),
        "inkContrast": round(ink_contrast, 2), "guideContrast": round(guide_contrast, 2),
        "artifactBytes": {name: (directory / name).stat().st_size for name in ARTIFACTS},
        "sha256": {name: sha256((directory / name).read_bytes()).hexdigest() for name in ARTIFACTS},
    }
    return bank, stats


def check_scope(directory):
    files = [file for file in directory.rglob("*") if file.is_file()]
    wanted = [file for file in files if "__pycache__" not in file.parts]
    size = sum(file.stat().st_size for file in wanted)
    require(len(wanted) <= MAX_FILES and size <= MAX_PACKAGE_BYTES, "package limits")
    for file in wanted:
        if file.suffix in (".md", ".py", ".html", ".json"):
            for line in file.read_text(encoding="utf-8").splitlines():
                require(not (re.search(r"[א-ת]", line) and FORBIDDEN_COPY.search(line)),
                        f"forbidden punctuation or Arabic in {file.name}")
    return {"files": len(wanted), "bytes": size}


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=ROOT)
    parser.add_argument("--rebuild", action="store_true")
    args = parser.parse_args()
    bank, stats = audit(args.input)
    stats["package"] = check_scope(args.input)
    if args.rebuild:
        with TemporaryDirectory() as temp:
            build_artifacts(bank["seed"], bank["perAge"], Path(temp))
            for name in ARTIFACTS:
                require((args.input / name).read_bytes() == (Path(temp) / name).read_bytes(),
                        f"rebuild changed {name}")
        stats["rebuild"] = "byte-identical"
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
