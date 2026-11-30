"""Retry hard-to-render screens on the game's supported low-quality path."""

import argparse
import asyncio
import json
from pathlib import Path

import capture


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True, type=lambda p: Path(p).resolve())
    parser.add_argument("--output", required=True, type=lambda p: Path(p).resolve())
    parser.add_argument("--chromium", default="/usr/bin/chromium")
    parser.add_argument("games", nargs="+", choices=capture.GAMES)
    args = parser.parse_args()
    query = "&quality=low"
    setup = (
        "if (location.pathname === " + json.dumps(capture.ISLAND) +
        ") history.replaceState(null, '', location.href + " + json.dumps(query) + ");"
    )
    capture.INIT = capture.INIT.replace("() => {", "() => {" + setup, 1)
    capture.FLAGS += ["--disable-gpu-compositing"]
    asyncio.run(capture.main(args))
    for game in args.games:
        log = args.output / game / "run.json"
        data = json.loads(log.read_text())
        data["qualityOverride"] = "low"
        log.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
