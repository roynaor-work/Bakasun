"""Rank unique on-demand game package entries in the pinned Island manifest."""
import json
from pathlib import Path

PACKAGE = Path(__file__).resolve().parents[1]
ISLAND = PACKAGE.parents[1]
GAMES = ("hoops", "soccer", "racing")


def ranked():
    manifest = json.loads((ISLAND / "offline-manifest.json").read_bytes())
    games = manifest["games"]
    paths = set().union(*(games[key] for key in GAMES))
    rows = [(path, *manifest["files"][path],
             [key for key in GAMES if path in games[key]]) for path in paths]
    return sorted(rows, key=lambda row: (-row[2], row[0]))


if __name__ == "__main__":
    for rank, (path, digest, size, games) in enumerate(ranked()[:30], 1):
        print(rank, path, size, digest, ",".join(games), sep="\t")
