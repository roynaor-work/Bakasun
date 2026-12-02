#!/usr/bin/env python3
"""Rebuild the offline asset inventory using the pinned Git tree and Pages rules."""
import argparse
import csv
from collections import Counter, defaultdict
import fnmatch
import json
import re
from pathlib import Path, PurePosixPath
import struct
import subprocess


HERE = Path(__file__).resolve().parent.parent
BASE = "589b632ee2de36de772a72ce31e38a1010d3abf5"
ISLAND = "workout/island/"
TYPES = {
    "מודל": ".3ds .blend .dae .fbx .glb .gltf .mhclo .obj .stl .target .usdz",
    "תמונה": ".avif .bmp .gif .heic .ico .jpeg .jpg .kra .png .psd .svg .tga .tif .tiff .webp",
    "מרקם": ".basis .dds .hdr .ktx .ktx2 .exr",
    "גופן": ".otf .ttc .ttf .woff .woff2",
    "שמע": ".aac .flac .m4a .mp3 .oga .ogg .opus .wav",
    "וידאו": ".m4v .mov .mp4 .webm",
    "בינארי": ".bin .task .tflite .wasm",
    "ארכיון": ".7z .gz .tgz .zip",
}
SUFFIX = {ext: kind for kind, values in TYPES.items() for ext in values.split()}
EMBEDDED = {
    "workout/3d/model/character.js": "מודל FBX מוטמע",
    "workout/island/view/skeleton-utils.mjs": "ספריית JS",
    "workout/island/minigames/naval-water.mjs": "ספריית JS",
    **{ISLAND + f"minigames/{game}-draco-worker.mjs": "ספריית JS"
       for game in ("alpine", "hoops", "soccer", "tennis")},
}
SCRIPTS = {".js", ".mjs", ".cjs", ".map"}
TEXT_URL = re.compile(rb"(?:https?|wss?)://([a-z0-9.-]+)", re.I)
URL_TYPES = {".css", ".html", ".js", ".json", ".mjs", ".svg", ".webmanifest"}


def git(root, *args):
    return subprocess.check_output(["git", "-C", str(root), *args])


def asset_type(path):
    parts = PurePosixPath(path).parts
    ext = PurePosixPath(path).suffix.lower()
    if path in EMBEDDED:
        return EMBEDDED[path]
    if ext in SCRIPTS and {"lib", "libs", "vendor"}.intersection(parts[2:]):
        return "ספריית JS"
    if path.startswith(ISLAND + "assets/") and ext in {".json", ".js", ".mjs"}:
        return "נתוני נכס או קוד נלווה"
    if ext == ".json" and path.startswith(ISLAND + "design/"):
        return "נתוני ערכת עיצוב"
    if ext == ".wasm":
        return "WASM"
    if path.startswith("workout/snd/") and ext == ".mp4":
        return "שמע"
    if "/music/" in path and SUFFIX.get(ext) == "שמע":
        return "מוזיקה"
    if SUFFIX.get(ext) == "תמונה" and (
        "/textures/" in path or "/texture/" in path or path.endswith("texture.svg")
    ):
        return "מרקם"
    return SUFFIX.get(ext)


def tree(root):
    for record in git(root, "ls-tree", "-rlz", BASE, "--", "workout/").split(b"\0"):
        if not record:
            continue
        data, path = record.decode().split("\t", 1)
        _, kind, blob, size = data.split()
        if kind == "blob":
            yield path, blob, int(size)


def load_rules():
    with (HERE / "EVIDENCE.tsv").open(encoding="utf-8", newline="") as stream:
        rows = list(csv.DictReader(stream, delimiter="\t"))
    ids = [row["id"] for row in rows]
    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate evidence ID")
    return rows


def apply_rules(files, rules):
    matches = {}
    verified_by_blob = defaultdict(list)
    for path, blob, _, _ in files:
        for rule in rules:
            if any(fnmatch.fnmatchcase(path, pattern) for pattern in rule["paths"].split("|")):
                matches[path] = (rule, "")
                if rule["status"] in {"מתועד", "מקורית"}:
                    verified_by_blob[blob].append((path, rule))
                break
    for path, blob, _, _ in files:
        if path in matches:
            continue
        sources = verified_by_blob.get(blob, [])
        if sources and len({r["license"] for _, r in sources}) == 1:
            source_path, rule = sources[0]
            matches[path] = (rule, source_path)
    return matches


def index_leads(paths):
    leads = {}
    prefixes = ("license", "licence", "sources", "readme", "provenance", "ofl")
    for path in sorted(paths):
        directory, _, name = path.rpartition("/")
        name = name.lower()
        if name.startswith(prefixes):
            if directory not in leads or "licen" in name and "licen" not in leads[directory].lower().rsplit("/", 1)[-1]:
                leads[directory] = path
    return leads


def hints(path, leads):
    parts = path.split("/")[:-1]
    cutoff = 4 if parts[:3] in [
        ["workout", "island", "assets"], ["workout", "island", "design"],
    ] else 3
    for last in range(len(parts), cutoff - 1, -1):
        if lead := leads.get("/".join(parts[:last])):
            return lead
    return ""


def gltf_info(path):
    with path.open("rb") as file:
        if path.suffix.lower() == ".glb":
            magic, version, _ = struct.unpack("<4sII", file.read(12))
            length, kind = struct.unpack("<I4s", file.read(8))
            if magic != b"glTF" or version != 2 or kind != b"JSON":
                raise ValueError("Unsupported GLB header")
            model = json.loads(file.read(length))
        else:
            model = json.load(file)
    resources = [
        item["uri"] for key in ("images", "buffers") for item in model.get(key, [])
        if "uri" in item and not item["uri"].startswith("data:")
    ]
    return len(model.get("images", [])), model.get("extensionsRequired", []), resources


def write_table(path, header, rows):
    with path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, delimiter="\t", lineterminator="\n")
        writer.writerow(header)
        writer.writerows((*row[:-1], row[-1] or "—") for row in rows)


def url_hosts(root, published):
    for path in sorted(published):
        if not path.startswith("workout/") or PurePosixPath(path).suffix not in URL_TYPES:
            continue
        counts = Counter(match.group(1).decode().lower().rstrip(".")
                         for match in TEXT_URL.finditer((root / path).read_bytes()))
        for host, count in sorted(counts.items()):
            if host != "www.w3.org":
                yield path, host, count


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    root = Path(git(HERE, "rev-parse", "--show-toplevel").decode().strip())
    stage = ".github/scripts/stage-pages.py"
    manifest_path = ISLAND + "offline-manifest.json"
    for path in (stage, manifest_path):
        if (root / path).read_bytes() != git(root, "show", f"{BASE}:{path}"):
            raise SystemExit(f"Restore the pinned revision before measuring: {path}")
    published = set(subprocess.check_output(["python3", stage, "--list"], cwd=root, text=True).splitlines())
    manifest = json.loads((root / manifest_path).read_bytes())
    declared = {ISLAND + path for path in [
        *manifest["core"], *manifest["shell"], *(p for game in manifest["games"].values() for p in game),
    ] if path}
    tracked = list(tree(root))
    base_paths = {row[0] for row in tracked}
    leads = index_leads(base_paths)
    files = [(p, b, n, kind) for p, b, n in tracked if (kind := asset_type(p))]
    rules = load_rules()
    matches = apply_rules(files, rules)
    rule_hits = Counter()
    counts = defaultdict(Counter)
    models = defaultdict(Counter)
    inventory = []
    model_findings = []
    for path, blob, size, kind in files:
        scope = "offline" if path in declared else "pages" if path in published else "repo"
        counts[scope]["files"] += 1
        counts[scope]["island" if path.startswith(ISLAND) else "workout_only"] += 1
        counts[scope]["bytes"] += size
        counts[scope][kind] += 1
        rule, same_as = matches.get(path, ({}, ""))
        status = rule.get("status", "לא אומת")
        rule_id = rule.get("id", "U")
        rule_hits[rule_id] += 1
        counts[scope][status] += 1
        for tag in ("attribution", "commercial"):
            counts[scope][f'{tag}:{rule.get(tag, "לא אומת")}'] += 1
        if "לא ידוע" in rule.get("source", "לא ידוע"):
            counts[scope]["מקור לא ידוע"] += 1
        hint = "" if rule else hints(path, leads)
        inventory.append((path, kind, scope, size, blob, rule_id, status, same_as, hint))
        if PurePosixPath(path).suffix.lower() in {".glb", ".gltf"}:
            try:
                textures, extensions, resources = gltf_info(root / path)
            except (ValueError, OSError, TypeError, AttributeError, struct.error) as exc:
                models[scope]["parse_errors"] += 1
                model_findings.append((path, scope, "", "", "", type(exc).__name__))
                continue
            models[scope]["models"] += 1
            models[scope]["image_entries"] += textures
            models[scope]["models_with_images"] += bool(textures)
            models[scope]["models_with_uri"] += bool(resources)
            models[scope]["models_with_external_uri"] += any(
                uri.startswith("//") or ":" in uri.split("/", 1)[0] for uri in resources
            )
            for ext in extensions:
                models[scope][ext] += 1
            if textures or extensions or resources:
                model_findings.append((path, scope, textures, ", ".join(extensions), " | ".join(resources), ""))

    args.output.mkdir(parents=True, exist_ok=True)
    write_table(args.output / "INVENTORY.tsv", (
        "path", "type", "scope", "bytes", "git_blob", "evidence_id", "status", "same_blob_as", "unverified_local_lead",
    ), inventory)
    write_table(args.output / "model-metadata.tsv", (
        "path", "scope", "image_entries", "required_extensions", "non_data_uris", "parse_error",
    ), model_findings)
    hosts = list(url_hosts(root, published & base_paths))
    write_table(args.output / "url-hosts.tsv", ("path", "literal_host", "occurrences"), hosts)
    result = {
        "static_url_host_path_pairs": len(hosts),
        "static_url_hosts": len({host for _, host, _ in hosts}),
        "git_standalone_fbx": sum(p.lower().endswith(".fbx") for p in base_paths),
        "published_by_tree": {
            "workout": sum(p.startswith("workout/") and not p.startswith(ISLAND) for p in published & base_paths),
            "island": sum(p.startswith(ISLAND) for p in published & base_paths),
        },
        "base": BASE,
        "version": json.loads((root / ISLAND / "release.json").read_text())["version"],
        "tracked": len(tracked),
        "published": len({p for p in published & base_paths if p.startswith("workout/")}),
        "offline_paths": len(declared),
        "scopes": counts,
        "model_metadata": models,
        "unmatched_rules": sorted({r["id"] for r in rules} - rule_hits.keys()),
    }
    (args.output / "inventory-summary.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8",
    )


if __name__ == "__main__":
    main()
