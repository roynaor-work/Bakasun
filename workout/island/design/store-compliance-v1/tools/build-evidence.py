#!/usr/bin/env python3
"""Inspect a generated Capacitor www tree, without starting the app or a server."""

import argparse
from collections import Counter
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import struct
from urllib.parse import urlsplit


class References(HTMLParser):
    def __init__(self, path, samples):
        super().__init__()
        self.path = path
        self.samples = samples

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key not in {"href", "src", "action", "poster", "data"} or not value:
                continue
            try:
                parts = urlsplit(value)
            except ValueError:
                continue
            if (parts.scheme in {"http", "https"} and parts.netloc) or (not parts.scheme and parts.netloc) or parts.scheme in {"mailto", "tel"}:
                self.samples.append((self.path, self.getpos()[0], tag, key, parts.scheme, parts.hostname or ""))


def model_resources(path):
    if path.suffix == ".glb":
        with path.open("rb") as model:
            magic, version, _, length, chunk_type = struct.unpack("<4sIIII", model.read(20))
            if (magic, version, chunk_type) != (b"glTF", 2, 0x4E4F534A):
                raise ValueError("unexpected GLB header")
            data = json.loads(model.read(length))
    else:
        data = json.loads(path.read_text(encoding="utf-8"))
    return [
        resource["uri"]
        for field in ("buffers", "images")
        for resource in data.get(field, [])
        if isinstance(resource.get("uri"), str)
    ]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("www", type=Path)
    args = parser.parse_args()
    paths = sorted(path for path in args.www.rglob("*") if path.is_file())
    assert paths and (args.www / "index.html").exists()
    html_refs = []
    camera_or_mic = re.compile(r"\b(?:getUserMedia|getDisplayMedia|MediaRecorder|(?:webkit)?SpeechRecognition|createMediaStreamSource)\b", re.I)
    database = re.compile(r"\b(?:indexedDB|sessionStorage)\s*\??\s*\.|\bdocument\.cookie\b", re.I)
    inline_url = re.compile(r"""\b(?:import\s*\(?|from\s+|fetch\(|url\()\s*['"]?\s*(?:https?:)?//[^\s'")]+""", re.I)
    query = re.compile(r"\blocation\s*(?:\?\.|\.)\s*search\b|\blocationRef\s*\.\s*search\b")
    counts = Counter()
    for path in paths:
        rel = path.relative_to(args.www).as_posix()
        if path.suffix not in {".js", ".mjs", ".css", ".html"}:
            continue
        counts["web_text_files"] += 1
        source = path.read_text(encoding="utf-8-sig", errors="replace")
        if path.suffix == ".html":
            References(rel, html_refs).feed(source)
        for name, pattern in (("camera_mic_tokens", camera_or_mic), ("database_cookie_tokens", database), ("literal_url_tokens", inline_url), ("query_reads", query)):
            for match in pattern.finditer(source):
                counts[name] += 1
                if name != "query_reads":
                    print(f"{name}: {rel}:{source.count(chr(10), 0, match.start()) + 1}")
    for row in html_refs:
        print("external HTML reference:", *row)
    print(f"files: {len(paths)}")
    print(f"bytes: {sum(path.stat().st_size for path in paths)}")
    for key in ("web_text_files", "camera_mic_tokens", "database_cookie_tokens", "literal_url_tokens", "query_reads"):
        print(f"{key}: {counts[key]}")
    print(f"external_html_attributes: {len(html_refs)}")
    for path in paths:
        if path.suffix == ".wasm":
            print(f"wasm file: {path.relative_to(args.www).as_posix()}")
        if path.suffix in {".glb", ".gltf"}:
            counts["gltf_models"] += 1
            try:
                resources = [urlsplit(uri) for uri in model_resources(path)]
            except (ValueError, struct.error) as error:
                counts["gltf_unreadable_models"] += 1
                print(f"unreadable glTF metadata: {path.relative_to(args.www).as_posix()}: {error}")
                continue
            for resource in resources:
                if resource.netloc or resource.scheme not in {"", "data"}:
                    counts["gltf_external_references"] += 1
                    print(f"external glTF resource: {path.relative_to(args.www).as_posix()}")
                elif not resource.scheme:
                    counts["gltf_relative_references"] += 1
    for key in ("gltf_models", "gltf_unreadable_models", "gltf_relative_references", "gltf_external_references"):
        print(f"{key}: {counts[key]}")


if __name__ == "__main__":
    main()
