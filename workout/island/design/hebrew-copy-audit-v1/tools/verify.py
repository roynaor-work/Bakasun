"""Rebuild or compare the audit tables from the pinned Island source."""
import argparse
from collections import Counter
import csv
import gzip
import io
import json
from pathlib import Path
import re
import subprocess
import unicodedata

AUDIT = Path(__file__).resolve().parents[1]
VERIFICATION = AUDIT / "verification"
PREFIX = "workout/island/design/hebrew-copy-audit-v1/"
ROOT = AUDIT.parents[3]
BASE = "589b632ee2de36de772a72ce31e38a1010d3abf5"
HEBREW = re.compile(r"[א-ת]")
LATIN = re.compile(r"[A-Za-z]")
EXCLAMATION = re.compile(r"[!！﹗‼⁉❕❗]")
VOWEL = re.compile(r"[\u05b0-\u05bb\u05c7]|וּ")
WORD = re.compile(r"[א-ת][א-ת\u05b0-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]*")
BRACE = re.compile(r"\$?\{[^{}]*\}")
DISPLAY_PLACEHOLDER = re.compile(r"\{[a-zA-Z][a-zA-Z0-9_]*\}")
JS_PLACEHOLDER = re.compile(r"\$\{[^{}]*\}")
FORMS = re.compile(r"(?<!\w)(?:שלכם|שלך|בחרו|לחצו|נסו|גררו|כוונו|שחררו|החזיקו|הגעתם|הצלחת|ניצחתם|הפסדתם|קיבלתם|הקלידו)(?!\w)")
LOANWORDS = re.compile(r"(?<!\w)(?:יאללה|וואלה|אחלה|חלאס|סבבה|מבסוט|סתלבט|אשכרה)(?!\w)")
EVIDENCE_HEADER = ["קובץ", "שורה", "עמודה", "ערוץ", "מזהה מקור", "טקסט", "סיווג", "בעיה", "הצעה"]


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True)


def tsv(rows):
    result = io.StringIO(newline="")
    writer = csv.writer(result, delimiter="\t", lineterminator="\n")
    writer.writerows(rows)
    return result.getvalue().encode()


def read_tsv(path):
    with path.open(encoding="utf-8", newline="") as handle:
        return list(csv.reader(handle, delimiter="\t"))[1:]


def without_placeholders(value):
    # Keep the public literal prose and remove dictionary and template interpolation.
    previous = None
    while previous != value:
        previous, value = value, BRACE.sub("", value)
    return value


def arabic_letters(text):
    return any(c.isalpha() and "ARABIC" in unicodedata.name(c, "") for c in text)


def flags(row, text):
    text = without_placeholders(text)
    hebrew = bool(HEBREW.search(text))
    output = []
    if hebrew and EXCLAMATION.search(text):
        output.append("hebrewExclamation")
    if arabic_letters(text):
        output.append("arabicLetters")
    if hebrew and LATIN.search(text):
        output.append("mixedLatin")
    if hebrew and LOANWORDS.search(text):
        output.append("colloquialCandidates")
    if hebrew and FORMS.search(text):
        output.append("directAddressCandidates")
    if row["kind"] in {"bank-voice", "voice"} and hebrew:
        if not VOWEL.search(text):
            output.append("speechNoVowel")
        if any(sum(c.isalpha() for c in word) > 1 and not VOWEL.search(word)
               for word in WORD.findall(text)):
            output.append("speechWordWithoutVowel")
    return output


def prepare():
    command = ["node", "--expose-internals", str(AUDIT / "tools/scan.mjs")]
    raw = json.loads(subprocess.check_output(command, cwd=AUDIT))
    assert raw["base"] == BASE
    assert json.loads(git("show", f"{BASE}:workout/island/release.json"))["version"] == "island-v2-20261107-35"
    assert not raw["parseErrors"], raw["parseErrors"]
    assert not raw["files"]["dictionaryDuplicateKeys"]
    assert not raw["files"]["legacyDictionaryDuplicateKeys"]
    rows = raw["rows"]
    index = {}
    for row in rows:
        path, line, column, kind, anchor = (row[name] for name in ("path", "line", "column", "kind", "anchor"))
        if kind == "dictionary":
            key = (anchor,)
        elif kind.startswith("bank-"):
            key = (path, str(line), anchor)
        else:
            key = (path, str(line), str(column))
        index.setdefault(key, []).append(row)

    def set_edit(key, classification, issue, proposal):
        matches = index.get(key, [])
        assert len(matches) == 1, (key, matches)
        row = matches[0]
        assert classification in {"ודאי", "שיקול דעת"}
        assert "proposal" not in row and proposal and proposal != row["text"], (key, row)
        assert not EXCLAMATION.search(proposal) and not arabic_letters(proposal), (key, proposal)
        if row["kind"] == "dictionary":
            assert Counter(DISPLAY_PLACEHOLDER.findall(row["text"])) == Counter(DISPLAY_PLACEHOLDER.findall(proposal)), key
        else:
            assert Counter(JS_PLACEHOLDER.findall(row["text"])) == Counter(JS_PLACEHOLDER.findall(proposal)), key
        if row["kind"] == "bank-voice":
            assert VOWEL.search(proposal), key
        row.update(classification=classification, issue=issue, proposal=proposal)

    for key, classification, issue, proposal in read_tsv(AUDIT / "tools/dictionary.tsv"):
        set_edit((key,), classification, issue, proposal)
    for path, line, column_or_anchor, classification, issue, proposal in read_tsv(AUDIT / "tools/literals.tsv"):
        set_edit((path, line, column_or_anchor), classification, issue, proposal)
    return raw


def group(row):
    if row["kind"].startswith("bank-"):
        return row["path"].split("/")[1] + "/" + row["kind"]
    return row["kind"] if row["kind"] in {"dictionary", "dictionary-legacy"} else "other-source"


def metric(rows):
    before, after = Counter(), Counter()
    for row in rows:
        before.update(flags(row, row["text"]))
        after.update(flags(row, row.get("proposal", row["text"])))
    properties = ("hebrewExclamation", "arabicLetters", "mixedLatin", "colloquialCandidates",
                  "directAddressCandidates", "speechNoVowel", "speechWordWithoutVowel")
    return {key: [before[key], after[key]] for key in properties}


def alternative_issue(row):
    indicators = set(flags(row, row["text"]))
    if "speechNoVowel" in indicators:
        return "בדיקה נדרשת", "מקטע קריינות עברי ללא סימני תנועה", "לנקד לפי ההקשר ולאמת במכשיר"
    if "speechWordWithoutVowel" in indicators:
        return "בדיקה נדרשת", "ייתכן ניקוד חלקי בקריינות", "לבדוק את ההגייה לפי התפקיד במשפט"
    if "mixedLatin" in indicators and row["path"] == "assets/learning-v3/data/english.json":
        return "חריג מנומק", "האנגלית היא חלק מהתרגיל", "לשמור את האנגלית בשאלה או בתשובה"
    if "mixedLatin" in indicators:
        return "בדיקה נדרשת", "עברית ולועזית באותה מחרוזת", "לשמור שם מקש, מותג או יחידה לפי הצורך"
    if "directAddressCandidates" in indicators:
        return "בדיקה נדרשת", "ייתכן ניסוח בגוף ישיר", "לבדוק לפי כללי הפנייה בדוח"
    return "", "", "—"


def corpus_row(row):
    edit = (row["classification"], row["issue"], row["proposal"]) if "proposal" in row else alternative_issue(row)
    return [row[key] for key in ("path", "line", "column", "kind", "anchor", "text")] + list(edit)


def md(text):
    text = text.replace("!", "⟦סימן קריאה⟧")
    text = text.replace("\n", " ↵ ").replace("|", "&#124;")
    return text.replace("<", "&lt;").replace(">", "&gt;")


def findings(edits):
    output = ["# טבלת החלפות", "", "הצעות העריכה מסודרות לפי קובץ ושורה בבסיס הביקורת. מקורות גדולים כוללים מזהה שאלה ושדה.", ""]
    for classification in ("ודאי", "שיקול דעת"):
        output += [
            "## " + classification, "",
            "| קובץ | שורה | מפתח או עמודה | טקסט | הבעיה | הצעה |",
            "|---|---:|---|---|---|---|",
        ]
        for row in edits:
            if row["classification"] != classification:
                continue
            path = row["path"]
            values = [f"[{path}](../../../{path}#L{row['line']})", str(row["line"]),
                      row["anchor"] or str(row["column"]), row["text"], row["issue"], row["proposal"]]
            output.append("| " + " | ".join(md(value) for value in values) + " |")
        output.append("")
    return "\n".join(output).encode()


def reports(raw):
    rows = raw["rows"]
    bank = [row for row in rows if row["kind"].startswith("bank-")]
    base = [row for row in rows if not row["kind"].startswith("bank-")]
    edits = [row for row in rows if "proposal" in row]
    groups = sorted({group(row) for row in rows})
    ui_edits = [row for row in edits if not row["kind"].startswith("bank-")]

    def lengths(key):
        sizes = [len(without_placeholders(row[key]).split()) for row in ui_edits]
        return {"rows": len(sizes), "mean": round(sum(sizes) / len(sizes), 2),
                "wholeEntriesOver16Words": sum(size > 16 for size in sizes)}

    metrics = {
        "base": BASE, "fileCounts": raw["files"], "kindCounts": dict(Counter(row["kind"] for row in rows)),
        "rows": len(rows), "edits": dict(Counter(row["classification"] for row in edits)),
        "allBeforeAndSimulatedAfter": metric(rows),
        "groups": {key: {"rows": sum(group(row) == key for row in rows),
                         "metrics": metric([row for row in rows if group(row) == key])} for key in groups},
        "editedUiTextLengths": [lengths("text"), lengths("proposal")],
        "bankFiles": {path: {"questions": len({row["anchor"].split("/")[0] for row in bank if row["path"] == path}),
                             "metrics": metric([row for row in bank if row["path"] == path])}
                      for path in sorted({row["path"] for row in bank})},
    }
    return {
        "inventory.tsv": tsv([EVIDENCE_HEADER, *(corpus_row(row) for row in base)]),
        "learning.tsv.gz": gzip.compress(tsv([EVIDENCE_HEADER, *(corpus_row(row) for row in bank)]), mtime=0),
        "findings.md": findings(edits),
        "measurements.json": (json.dumps(metrics, ensure_ascii=False, indent=2) + "\n").encode(),
    }


def verify_scope():
    tracked = git("diff", "--name-status", "--no-renames", BASE, "--").splitlines()
    assert all(row.startswith("A\t" + PREFIX) for row in tracked), tracked
    untracked = git("ls-files", "--others", "--exclude-standard").splitlines()
    assert all(path.startswith(PREFIX) for path in untracked), untracked
    files = [item for item in AUDIT.rglob("*") if item.is_file()]
    size = sum(item.stat().st_size for item in files)
    assert len(files) <= 20 and size <= 2_000_000, (len(files), size)
    return len(files), size


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="regenerate the four static artifacts")
    args = parser.parse_args()
    outputs = reports(prepare())
    for name, payload in outputs.items():
        file = VERIFICATION / name
        if args.write:
            file.write_bytes(payload)
        else:
            assert file.read_bytes() == payload, file
    count, size = verify_scope()
    print(f"Verified {len(outputs)} static artifacts, {count} files, {size} bytes.")


if __name__ == "__main__":
    main()
