#!/usr/bin/env python3
"""Hash bundled web files and locate selected static privacy indicators."""
import argparse
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import urlsplit


PATTERNS = {
    "sensitive_browser_api": re.compile(
        r"\b(?:getUserMedia|SpeechRecognition|webkitSpeechRecognition|"
        r"geolocation|PaymentRequest)\b"
    ),
    "outbound_api": re.compile(
        r"\b(?:sendBeacon|XMLHttpRequest|WebSocket|EventSource|"
        r"openExternal|window\.open)\s*\("
    ),
    "ads_or_telemetry_sdk": re.compile(
        r"\b(?:admob|adsbygoogle|googletagmanager|firebase\.analytics|"
        r"gtag\s*\(|sentry\.init\s*\()", re.IGNORECASE
    ),
}


class ExternalHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.hits = []

    def handle_starttag(self, tag, attrs):
        for attribute, value in attrs:
            if value and attribute in {"href", "src", "action"}:
                parsed = urlsplit(value)
                if parsed.scheme in {"http", "https", "mailto", "tel"} or parsed.netloc:
                    self.hits.append({"line": self.getpos()[0], "tag": tag, "url": value})


def inspect(bundle):
    file_index = hashlib.sha256()
    counts = {"files": 0, "bytes": 0, "scanned_scripts": 0, "scanned_html": 0}
    wasm = []
    hits = {key: [] for key in PATTERNS}
    external_html = []
    for file in sorted(bundle.rglob("*")):
        if not file.is_file():
            continue
        relative = file.relative_to(bundle)
        data = file.read_bytes()
        file_index.update(f"{relative.as_posix()}\0{hashlib.sha256(data).hexdigest()}\n".encode())
        counts["files"] += 1
        counts["bytes"] += len(data)
        if file.suffix.lower() == ".wasm" or data.startswith(b"\x00asm"):
            wasm.append(relative.as_posix())
        if "vendor" in relative.parts or file.suffix not in {".html", ".js", ".mjs"}:
            continue
        text = data.decode("utf-8")
        if file.suffix == ".html":
            counts["scanned_html"] += 1
            parser = ExternalHTML()
            parser.feed(text)
            external_html.extend({"file": relative.as_posix(), **row} for row in parser.hits)
            continue
        counts["scanned_scripts"] += 1
        for number, line in enumerate(text.splitlines(), start=1):
            for key, pattern in PATTERNS.items():
                if match := pattern.search(line):
                    hits[key].append(
                        {"file": relative.as_posix(), "line": number, "match": match[0]}
                    )
    return {
        **counts,
        "path_content_sha256": file_index.hexdigest(),
        "wasm": wasm,
        "external_html": external_html,
        "static_matches": hits,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    args = parser.parse_args()
    if not (args.bundle / "index.html").is_file():
        parser.error("expected a staged store/www directory")
    print(json.dumps(inspect(args.bundle), indent=2, ensure_ascii=False))
