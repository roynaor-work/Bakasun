"""Join the v37 P0 audit with the tracked paths and packaging rules at v41."""
import argparse
from collections import Counter, defaultdict
import csv
import json
from pathlib import Path, PurePosixPath
import re
import subprocess

BASE = "cb683eec661805ed8643d3d4ced5e3e685a27166"
AUDIT = "353a48a2512fb8bf7124ee70c6d9cb687eab6068"
ISLAND = "workout/island/"
DELIVERY = Path(__file__).resolve().parents[1]
STATES = {
    "default": "נטען תמיד",
    "flag": "נטען רק עם דגל",
    "fallback": "לא נטען",
    "inactive": "לא נטען",
    "notice": "לא נטען",
    "review": "לא הוכרע",
}

def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args]).decode("utf-8-sig")

def csv_rows(path, delimiter=","):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream, delimiter=delimiter))

def write_rows(path, rows):
    with path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path, help="Bakasun checkout with the v41 commit")
    parser.add_argument("audit", type=Path, help="Directory with the v37 audit CSV files")
    parser.add_argument("output", type=Path, help="Output directory")
    args = parser.parse_args()

    entries = {}
    for record in git(args.repo, "ls-tree", "-rz", BASE).split("\0"):
        if record:
            head, path = record.split("\t", 1)
            mode, kind, blob = head.split()
            if kind == "blob" and mode in ("100644", "100755"):
                entries[path] = blob

    manifest = json.loads(git(args.repo, "show", BASE + ":" + ISLAND + "offline-manifest.json"))
    listed = defaultdict(list)
    for group, members in {"shell": manifest["shell"], "core": manifest["core"], **manifest["games"]}.items():
        for member in members:
            listed[member or "index.html"].append(group)

    # Run the pinned, read-only predicate. The staging CLI also needs a full checkout.
    stage = {"__name__": "stage_pages_predicate"}
    exec(compile(git(args.repo, "show", BASE + ":.github/scripts/stage-pages.py"),
                 "stage-pages.py", "exec"), stage)
    published = {
        path.removeprefix(ISLAND) for path in entries
        if path.startswith(ISLAND) and stage["allowed_path"](path)
        and (path in stage["ENTRY_FILES"] or path.startswith(stage["RUNTIME_DIRS"])
             or path.count("/") == 2 or path.removeprefix(ISLAND) in listed)
    }
    keep = set(listed) | {
        "index.html", "manifest.webmanifest", "release.json", "release.mjs",
        "offline-manifest.json", "credits.html",
    }
    directories = {str(parent) for path in keep for parent in PurePosixPath(path).parents if parent.parts}
    notice = re.compile(r"^(licen[cs]es?|licen[cs]e\..*|licen[cs]es\..*|notice.*|ofl.*|copying.*|dedication.*)$", re.I)
    slim = {path for path in published if path in keep or (
        notice.fullmatch(PurePosixPath(path).name) and str(PurePosixPath(path).parent) in directories
    )}
    missing = set(listed) - published
    assert not missing, sorted(missing)
    policy = json.loads(git(args.repo, "show", BASE + ":store/flag-policy.json"))
    assert not policy["pin"], "Store URL defaults have changed"
    for transform in policy["transforms"]:
        contents = git(args.repo, "show", BASE + ":" + ISLAND + transform["file"])
        assert contents.count(transform["from"]) == transform["count"], transform["id"]

    asset_rows = {row["path"]: row for row in csv_rows(args.audit / "assets.csv")}
    follow_up = [row for row in csv_rows(args.audit / "follow-up.csv") if row["priority"] == "P0"]
    assert len(follow_up) == len({row["path"] for row in follow_up}) == 1703
    rules = [(re.compile(row["pattern"]), row) for row in csv_rows(DELIVERY / "tools" / "routes.tsv", "\t")]

    results = []
    for source in follow_up:
        audited = source["path"]
        relative = audited.removeprefix(ISLAND)
        carrier, _, fragment = relative.partition("#")
        material = asset_rows[audited]
        rule = next((row for pattern, row in rules if pattern.fullmatch(relative)), None)
        if not rule:
            raise ValueError("P0 is missing a review rule: " + relative)
        state = rule["state"]
        full_contains = carrier in published
        slim_contains = carrier in slim
        normal = STATES[state]
        store = STATES[state] if slim_contains and state in {"default", "review"} else "לא נטען"
        if normal == "נטען תמיד" and not full_contains:
            raise ValueError("Default route cannot load a file absent from the full package: " + relative)
        blob = entries.get(ISLAND + carrier, "")
        audited_blob = material["git_blob"]
        if fragment:
            change = "מוטמע בקובץ נושא"
        elif not blob:
            change = "חסר בבסיס"
        else:
            change = "זהה" if blob == audited_blob else "השתנה מאז הביקורת"
        results.append({
            "path": audited, "family": rule["family"], "kind": source["type"],
            "audit_source": material["source"], "audit_licence": source["licence"],
            "object": "מוטמע" if fragment else "קובץ",
            "manifest_groups": "|".join(dict.fromkeys(listed.get(carrier, ()))),
            "full_package": int(full_contains), "slim_package": int(slim_contains),
            "regular_route": normal, "slim_route": store, "route_detail": state,
            "evidence": rule["evidence"], "conditions": rule["condition"],
            "base_comparison": change,
        })

    args.output.mkdir(parents=True, exist_ok=True)
    write_rows(args.output / "p0-loads.csv", results)
    counts = defaultdict(Counter)
    for row in results:
        counter = counts[row["family"]]
        counter["total"] += 1
        counter["inline"] += row["object"] == "מוטמע"
        counter["manifest"] += bool(row["manifest_groups"])
        counter["full"] += row["full_package"]
        counter["slim"] += row["slim_package"]
        counter[row["route_detail"]] += 1
        counter["default_slim"] += row["slim_route"] == "נטען תמיד"
        counter["missing_default"] += row["route_detail"] == "default" and not row["slim_package"]
    fields = ["total", "inline", "manifest", "full", "slim", "default", "default_slim",
              "missing_default", "flag", "fallback", "inactive", "notice", "review"]
    by_family = [
        {"family": key, **{field: value[field] for field in fields}}
        for key, value in sorted(counts.items())
    ]
    write_rows(args.output / "family-counts.csv", by_family)
    totals = Counter()
    for value in counts.values():
        totals.update(value)
    summary = json.dumps({"base": BASE, "audit": AUDIT, "manifest_paths": len(listed),
                      "full_paths": len(published), "slim_paths": len(slim),
                      "p0": dict(totals), "version_changes": Counter(row["base_comparison"] for row in results)},
                     ensure_ascii=False, indent=2) + "\n"
    (args.output / "totals.json").write_text(summary, encoding="utf-8", newline="\n")
    print(summary, end="")

if __name__ == "__main__":
    main()
