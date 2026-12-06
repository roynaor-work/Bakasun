"""Rank unique on-demand game package entries in the pinned Island manifest."""
import hashlib
import json
from pathlib import Path

PACKAGE = Path(__file__).resolve().parents[1]
ISLAND = PACKAGE.parents[1]
GAMES = ("hoops", "soccer", "racing")


def ranked():
    raw = (ISLAND / "offline-manifest.json").read_bytes().replace(b"\r\n", b"\n")
    if hashlib.sha256(raw).hexdigest() != "9b56c29f9ab3f0ed457477102fc2f2e3ea09ee4614b049eaf7bcb7ed63880804":
        raise ValueError("This package ranks the release 38 manifest at ceaa18c8")
    manifest = json.loads(raw)
    games = manifest["games"]
    paths = set().union(*(games[key] for key in GAMES))
    rows = [(path, *manifest["files"][path],
             [key for key in GAMES if path in games[key]]) for path in paths]
    return sorted(rows, key=lambda row: (-row[2], row[0]))


if __name__ == "__main__":
    for rank, (path, digest, size, games) in enumerate(ranked()[:30], 1):
        print(rank, path, size, digest, ",".join(games), sep="\t")
