"""Generate the asset ledger from an immutable, offline Git snapshot."""
import argparse
import csv
import hashlib
import json
import os
import posixpath
import re
import struct
import subprocess
from collections import Counter, defaultdict
from pathlib import Path, PurePosixPath

BASE = "0a5f30dfc3375d7570a61f2c550cd281435b8bc2"
ISLAND = "workout/island/"
UNKNOWN = "לא ידוע"
EXTENSIONS = {
    "image": "png jpg jpeg webp svg avif gif bmp ico tiff tif",
    "texture": "ktx ktx2 dds hdr exr basis",
    "model": "glb gltf fbx blend obj stl dae ply usdz 3ds",
    "model data": "bin draco meshoptimizer three mtl mhclo target",
    "font": "ttf otf woff woff2 ttc eot",
    "audio": "ogg mp3 wav flac m4a opus aac aiff",
    "video": "mp4 webm mov",
    "archive": "zip gz tgz tar 7z",
    "third-party library": "wasm",
}
TYPES = {"." + ext: kind for kind, exts in EXTENSIONS.items() for ext in exts.split()}
CODE = {".js", ".mjs", ".cjs", ".css", ".html", ".json", ".webmanifest"}
VENDOR = re.compile(r"/(?:vendor|node_modules|third[-_]party|libs?)/")
REFERENCE = re.compile(r"""(?<![\w/])(?:/|(?:\.\.?/)+)?(?:[\w@.-]+/)*[\w@.-]+\.[a-zA-Z0-9]+""")
EMBEDDED = re.compile(r"data:(image|audio|video|font|model)/[\w.+-]+", re.I)
BANNER = re.compile(r"@license|SPDX-License-Identifier|The MIT License|Copyright .{0,60}(?:three\.js|meshoptimizer|Google Inc)", re.I)


def suffix(path):
    return PurePosixPath(path).suffix.lower()


def kind(path):
    ext = suffix(path)
    result = TYPES.get(ext)
    if result == "image" and re.search(r"/(?:textures?|atlases?)/|(?:texture|atlas|normalmap)[-_ .]", path, re.I):
        return "texture"
    if result:
        return result
    if ext in {".js", ".mjs", ".cjs"} and (
        VENDOR.search("/" + path)
        or re.search(r"/(?:three(?:\.core|\.module|\.min)?|(?:[A-Z]+|[A-Z][a-z]+)Loader|BufferGeometryUtils|SkeletonUtils|draco_(?:decoder|wasm_wrapper)|meshopt_decoder(?:\.module)?)\.m?js$", path)
    ):
        return "third-party library"
    if ext == ".json" and re.search(r"(?:^|/)(?:clips?|motion\d*|animations?|poses?)(?:[-./])", path, re.I):
        return "animation data"
    return None


class Snapshot:
    def __init__(self, repo):
        env = dict(os.environ, GIT_NO_LAZY_FETCH="1", GIT_ALLOW_PROTOCOL="")
        self.command = ["git", "--no-lazy-fetch", "-C", repo]
        listing = subprocess.check_output(self.command + ["ls-tree", "-rz", BASE], env=env)
        self.objects = {}
        for record in listing.split(b"\0"):
            if record:
                header, path = record.split(b"\t", 1)
                mode, obj_type, sha = header.decode().split()
                if obj_type == "blob":
                    self.objects[path.decode()] = sha
        self.batch = subprocess.Popen(self.command + ["cat-file", "--batch"], env=env,
                                      stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        self.missing = set()

    def read(self, path, limit=None):
        sha = self.objects.get(path)
        if not sha:
            return b""
        self.batch.stdin.write((sha + "\n").encode())
        self.batch.stdin.flush()
        header = self.batch.stdout.readline().split()
        if len(header) != 3:
            if header != [sha.encode(), b"missing"]:
                raise RuntimeError(f"Unexpected Git response for {path}: {header}")
            self.missing.add(path)
            return b""
        size = int(header[-1])
        wanted = size if limit is None else min(limit, size)
        data = self.batch.stdout.read(wanted)
        remaining = size - wanted
        while remaining:
            chunk = self.batch.stdout.read(min(remaining, 2**20))
            if not chunk:
                raise EOFError(path)
            remaining -= len(chunk)
        if self.batch.stdout.read(1) != b"\n":
            raise EOFError(path)
        return data

    def close(self):
        self.batch.stdin.close()
        if self.batch.wait():
            raise RuntimeError("git cat-file failed")


def manifest_paths(manifest):
    for section in ("core", "shell", "games", "files"):
        value = manifest.get(section, [])
        if section == "files":
            yield from value
        elif section == "games":
            for paths in value.values():
                yield from (path for path in paths if isinstance(path, str))
        else:
            yield from (path for path in value if isinstance(path, str))


def resolve(raw, owner, paths):
    if raw.startswith("/"):
        candidates = [raw.lstrip("/").removeprefix("Bakasun/")]
    else:
        candidates = [posixpath.normpath(posixpath.join(posixpath.dirname(owner), raw)),
                      ISLAND + raw]
    return next((path for path in candidates if path in paths), None)


def inspect_glb(data):
    if len(data) < 20 or data[:4] != b"glTF" or data[16:20] != b"JSON":
        return "", [], ""
    length = struct.unpack_from("<I", data, 12)[0]
    if length + 20 > len(data):
        return "", [], "JSON chunk exceeds inspection limit"
    try:
        model = json.loads(data[20:20 + length])
    except (UnicodeError, ValueError):
        return "", [], "Unreadable GLB JSON"
    images = model.get("images", [])
    uri = [item["uri"] for item in images + model.get("buffers", []) if item.get("uri")]
    evidence = f"{sum(not item.get('uri') or item['uri'].startswith('data:') for item in images)} embedded images; {len(model.get('animations', []))} embedded clips"
    copyright_hint = "copyright field present" if model.get("asset", {}).get("copyright") else ""
    return evidence, uri, copyright_hint


def rule_table(path):
    with path.open(encoding="utf-8", newline="") as file:
        matches = []
        for row in csv.reader(file, delimiter="\t"):
            if row and not row[0].startswith("#"):
                pattern, source, licence, attribution, evidence = row
                matches.append((re.compile(pattern), (source, licence, attribution, evidence)))
        return matches


def audit(repo, destination):
    git = Snapshot(repo)
    rules = rule_table(Path(__file__).with_name("evidence.tsv"))
    island_paths = {p for p in git.objects if p.startswith(ISLAND)}
    manifest_path = ISLAND + "offline-manifest.json"
    manifest = json.loads(git.read(manifest_path))
    cached = {resolve(p, manifest_path, git.objects) for p in manifest_paths(manifest)} - {None}
    referenced = {}
    outside_code = set()
    embedded = []
    hints = defaultdict(set)
    neighbours = defaultdict(list)
    core_code = {p for p in island_paths if suffix(p) in CODE
                 and not p.startswith(tuple(ISLAND + d + "/" for d in ("design", "tests", "tools", "verification", "notes")))
                 and not kind(p) == "third-party library"}
    queue = sorted(core_code | {p for p in cached if suffix(p) in CODE})
    scanned = set()
    lib_hints = set()
    while queue:
        owner = queue.pop()
        if owner in scanned:
            continue
        scanned.add(owner)
        content = git.read(owner).decode("utf-8", "replace")
        if suffix(owner) in {".js", ".mjs", ".cjs"} and BANNER.search(content[:1800]):
            lib_hints.add(owner)
        for match in sorted(set(EMBEDDED.findall(content))):
            embedded.append((owner + "#data:" + match.lower(), "embedded " + match.lower(), owner))
        if suffix(owner) in {".js", ".mjs", ".html"} and re.search(r"<svg[\s>]", content, re.I):
            embedded.append((owner + "#inline-svg", "inline SVG", owner))
        for raw in sorted(set(REFERENCE.findall(content))):
            if suffix(raw) not in TYPES and suffix(raw) not in CODE:
                continue
            target = resolve(raw, owner, git.objects)
            if not target or target == owner or target.startswith(("tests/", "audit/", "ops/")):
                continue
            if kind(target):
                referenced.setdefault(target, owner)
            explicit = raw.startswith(("./", "../", "/workout/", "/Bakasun/workout/"))
            if not target.startswith(ISLAND) and explicit:
                if suffix(target) in CODE and target not in outside_code:
                    outside_code.add(target)
                    queue.append(target)
    assets = {p for p in island_paths | cached | set(referenced) if kind(p)}
    assets |= lib_hints
    assets |= {p for p in core_code if any(regex.fullmatch(p) for regex, _ in rules)}
    assets |= {p for p in cached if p.startswith(ISLAND + "design/") and
               suffix(p) == ".json" and re.search(r"motion|clip|keyframe|pose", p, re.I)}
    media_by_name = defaultdict(list)
    for path in sorted(assets):
        media_by_name[PurePosixPath(path).name].append(path)
    for doc in sorted(island_paths | {"CLAUDE.md", "workout/city-lab/REPORT.md"}):
        name = PurePosixPath(doc).name.lower()
        if not (name.startswith(("licen", "readme", "provenance", "source", "credits", "ofl"))
                and suffix(doc) in {".md", ".txt", ".json", ".html", ""}
                or name in {"assets.md", "changelog.md", "claude.md", "cc0-sources.md", "report.md"}):
            continue
        text = git.read(doc, 2**20).decode("utf-8", "replace")
        if re.search(r"licen[cs]|רישיון|CC0|CC.BY|מקור|provenance", text, re.I):
            neighbours[posixpath.dirname(doc)].append(doc)
            for token in set(REFERENCE.findall(text)):
                if suffix(token) not in TYPES:
                    continue
                direct = resolve(token, doc, assets)
                if direct:
                    hints[direct].add(doc)
                elif "/" not in token:
                    for target in media_by_name[token]:
                        if target.startswith(posixpath.dirname(doc) + "/"):
                            hints[target].add(doc)
    infer_by_hash = defaultdict(set)
    evidence = {}
    for path in sorted(assets):
        found = next((item for regex, item in rules if regex.fullmatch(path)), None)
        if found:
            evidence[path] = found
            if found[1] != UNKNOWN and path in git.objects:
                infer_by_hash[git.objects[path]].add(found[:3])
    source_manifests = {
        "assets/audio/g2m/sources.json": None,
        "assets/audio/g2n/sources.json": None,
        "assets/soccer-realism/provenance.json": "maps",
    }
    for relative, key in source_manifests.items():
        doc = ISLAND + relative
        content = git.read(doc)
        if not content:
            continue
        manifest = json.loads(content)
        records = manifest[key] if key else manifest
        for entry in records:
            path = posixpath.join(posixpath.dirname(doc), entry["file"])
            licence = entry.get("license", manifest.get("license") if key else None)
            if path not in assets or licence != "CC0-1.0":
                continue
            source = "ambientCG Grass005" if key else "Kenney samples via the documented mirror, adapted"
            address = entry.get("source", "")
            if address.startswith(("https://github.com/Boyquotes/", "https://raw.githubusercontent.com/Boyquotes/")):
                source = address
            evidence[path] = (source, licence, "לא", doc)
            infer_by_hash[git.objects[path]].add(evidence[path][:3])
    known_twins = {}
    for path in sorted(evidence):
        sha = git.objects.get(path)
        if sha and len(infer_by_hash[sha]) == 1 and evidence[path][:3] in infer_by_hash[sha]:
            known_twins.setdefault(sha, path)

    for pattern, known in rules:
        for owner in ("workout/island/design/fire-v7/assets-data.js",):
            if owner in git.objects:
                for key, category in (("draco", "third-party library"), ("packed-media", "embedded model and texture")):
                    path = f"{owner}#{key}"
                    if pattern.fullmatch(path):
                        embedded.append((path, category, owner))
                        evidence[path] = known
    metadata = {}
    todo = sorted(p for p in assets if (p in cached or p in referenced or
                  p.startswith(ISLAND + "assets/")) and suffix(p) in {".glb", ".gltf", ".ttf"})
    for path in todo:
        data = git.read(path, 2**20)
        if suffix(path) == ".glb":
            detail, uris, copyright_hint = inspect_glb(data)
            metadata[path] = "; ".join(x for x in (detail, copyright_hint) if x)
        elif suffix(path) == ".gltf":
            try:
                model = json.loads(data)
                uris = [item["uri"] for item in model.get("images", []) + model.get("buffers", [])
                        if item.get("uri")]
                metadata[path] = f"{len(model.get('images', []))} image entries"
            except (ValueError, UnicodeError):
                uris = []
        else:
            uris = []
            if path.endswith("/Heebo.ttf") and data:
                expected = json.loads(git.read(path.rsplit("/fonts/", 1)[0] + "/source.json"))
                if hashlib.sha256(data).hexdigest() != expected["localFont"]["sha256"]:
                    evidence.pop(path, None)
                    known_twins.pop(git.objects[path], None)
                    metadata[path] = "Heebo hash mismatch"
                else:
                    metadata[path] = "SHA-256 verified against source.json"
        for uri in uris:
            if not uri.startswith("data:"):
                target = resolve(uri.split("?", 1)[0], path, git.objects)
                if target:
                    assets.add(target)
                    referenced.setdefault(target, path)
                else:
                    metadata[path] = (metadata.get(path, "") + "; unresolved model URI").strip("; ")

    rows = []
    for path, asset_kind, owner in [(p, kind(p) or "third-party code candidate", p)
                                    for p in sorted(assets)] + sorted(set(embedded)):
        sha = git.objects[owner]
        support = []
        if path in evidence:
            source, licence, attribution, record = evidence[path]
        elif path == owner and sha in known_twins:
            twin = known_twins[sha]
            source, licence, attribution, original_record = evidence[twin]
            record = f"{original_record}; identical Git blob to {twin}"
        else:
            source = licence = attribution = UNKNOWN
            record = ""
            candidates = sorted(hints[path], key=lambda p: (p.endswith("/CHANGELOG.md"), -p.count("/"), p))
            if not candidates:
                parent = posixpath.dirname(owner)
                while parent.startswith(ISLAND):
                    if neighbours[parent]:
                        candidates = sorted(neighbours[parent], key=lambda p: ("licen" not in p.lower(), p))
                        break
                    parent = posixpath.dirname(parent)
            if candidates:
                support.append("Review: " + "; ".join(candidates[:2]))
        if owner in cached:
            usage = "offline manifest"
        elif owner in referenced or owner in core_code or owner in outside_code:
            usage = "static reference or app code"
        elif owner.startswith(ISLAND + "assets/"):
            usage = "assets directory"
        else:
            usage = "tracked only"
        if metadata.get(path):
            support.append(metadata[path])
        if owner in git.missing:
            support.append("blob unavailable offline")
        priority = ""
        action = ""
        if licence == UNKNOWN or attribution == UNKNOWN:
            priority = {"offline manifest": "P0", "static reference or app code": "P0",
                        "assets directory": "P1", "tracked only": "P2"}[usage]
            if "Mixamo" in source:
                action = "לבקש ראיית מקור ותנאי הפצה של Adobe עבור הדגם הזה, או להחליף"
            elif "MakeHuman" in source and "CMU" not in source:
                action = "לתעד רישיון לכל חלק של MakeHuman/MPFB, כולל ביגוד, שיער ונעליים, או להחליף"
            elif "Meshy" in source:
                action = "לבקש מרועי תיעוד יצירה ותנאי שימוש במועד היצירה, או להחליף"
            elif "CMU" in source:
                action = "לתעד תנאי CMU לכל קליפ ולהוסיף את נוסח ההכרה, או להחליף קליפים"
            elif usage == "tracked only":
                action = "לתעד מקור ורישיון לפני שילוב בנכס הפצה"
            else:
                action = "לתעד מקור ותנאים לפי הראיות, לבקש מרועי, או להחליף"
        elif attribution != "לא":
            priority = "P1" if usage == "tracked only" else "P0"
            action = ("לכלול נוסח רישיון והודעת זכויות בעותק שמופץ"
                      if attribution == "הודעת רישיון" else "להציג ייחוס ולכלול פרטי מקור, רישיון ושינויים")
        rows.append(dict(path=path, type=asset_kind, source=source, licence=licence,
                         attribution=attribution, usage=usage, priority=priority,
                         action=action, evidence=record, static_reference=referenced.get(owner, ""),
                         detail="; ".join(support), git_blob=sha))
    git.close()
    rows.sort(key=lambda row: row["path"])
    with (destination / "assets.csv").open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=rows[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    follow_up = sorted((row for row in rows if row["priority"]), key=lambda row: (
        row["priority"], row["type"] not in {"font", "audio", "model", "third-party library"}, row["path"]))
    with (destination / "follow-up.csv").open("w", encoding="utf-8-sig", newline="") as file:
        fields = ["priority", "path", "type", "licence", "attribution", "action"]
        writer = csv.DictWriter(file, fieldnames=fields, extrasaction="ignore", lineterminator="\n")
        writer.writeheader()
        writer.writerows(follow_up)
    counts = Counter(row["licence"] for row in rows)
    usage = Counter(row["usage"] for row in rows)
    triage = Counter((row["priority"], row["licence"] == UNKNOWN) for row in rows if row["priority"])
    summary = [
        "## תוצאות הסריקה", "",
        f"נרשמו **{len(rows):,} שורות**. {len(island_paths):,} נתיבים במאגר נסקרו לפי שם וסוג בתיקיית האי. "
        f"נבדק טקסט ב־{len(scanned):,} קובצי קוד ותצורה לצורך איתור הפניות.", "",
        "| רישיון | שורות |", "| --- | ---: |",
        *(f"| {licence} | {count:,} |" for licence, count in sorted(counts.items())),
        "", "| ראיית הפצה או שימוש | שורות |", "| --- | ---: |",
        *(f"| {state} | {count:,} |" for state, count in sorted(usage.items())),
        "", "| עדיפות | רישיון לא ידוע | רישיון מתועד עם פעולה |", "| --- | ---: | ---: |",
        *(f"| {p} | {triage[p, True]:,} | {triage[p, False]:,} |" for p in ("P0", "P1", "P2")),
        "", f"קובצי ראיות, קוד או מטא־נתונים שנפתחו ונמצאו חסרים מקומית: **{len(git.missing)}**.",
        "", "נתיבי נכס מחוץ לאי שעלו מהסריקה הסטטית:", "",
        *([f"- `{p}`" for p in sorted(assets) if not p.startswith(ISLAND)] or
          ["- הסריקה הסטטית לא זיהתה נתיב נכס מחוץ לאי."]),
    ]
    if git.missing:
        summary.extend(["", "נתיבי מקורות שלא היו זמינים לקריאה מקומית:", "",
                        *[f"- {p}" for p in sorted(git.missing)]])
    (destination / "summary.md").write_bytes(("\n".join(summary) + "\n").encode("utf-8"))
    print(f"{len(rows)} rows; {len(git.missing)} missing reads")
    if git.missing:
        print("\n".join(sorted(git.missing)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", default=".", help="Local Git repository containing the base snapshot")
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    audit(args.repo, args.out)
