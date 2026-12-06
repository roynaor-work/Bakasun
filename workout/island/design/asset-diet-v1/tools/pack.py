"""Build lossless candidates, measuring several layouts per source, entirely offline."""
import argparse
import gzip
import hashlib
import json
import struct
from pathlib import Path

from inventory import ISLAND, PACKAGE, ranked
from venue import expand

# These source-specific restrictions are independent of the pixel test.
def hold_reason(path):
    if path == "assets/athlete/athlete.glb":
        return "cmu"
    if path.startswith("assets/hoops-v7/"):
        return "draco-provenance"
    if path in ("design/hoops-v5/models/crowd.glb", "design/hoops/lod-v4/hoops-v4-arena-lod.glb"):
        return "draco"
    if path == "assets/hoops-v241/referee/referee.glb":
        return "provenance"
    return None


def sha(data):
    return hashlib.sha256(data).hexdigest()


def source(path, digest, size):
    raw = (ISLAND / path).read_bytes()
    if path.endswith(".json") and len(raw) > size:
        raw = raw.replace(b"\r\n", b"\n")
    if len(raw) == size and sha(raw).startswith(digest):
        return raw
    raise ValueError(f"Manifest mismatch: {path}")


def compress(raw):
    return gzip.compress(raw, compresslevel=9, mtime=0)


def by_context(raw):
    # The previous original byte selects the stream for the next original byte.
    streams = [bytearray() for _ in range(256)]
    previous = 0
    for current in raw:
        streams[previous].append(current)
        previous = current
    return struct.pack("<256I", *map(len, streams)) + b"".join(streams)


def bin_start(raw):
    return 28 + struct.unpack_from("<I", raw, 12)[0]


# Every dependent and its anchor are requested together in these specific loaders.
ANCHORS = {
    "assets/hoops-tall/wing.glb": "assets/hoops-tall/guard.glb",
    "assets/hoops-tall/center.glb": "assets/hoops-tall/guard.glb",
    "assets/hoops-v241/body/models/center.glb": "assets/hoops-v241/body/models/wing.glb",
    "assets/hoops-v241/body/models/guard.glb": "assets/hoops-v241/body/models/wing.glb",
    "assets/racing-pit-v1/models/wheel_front_right.glb": "assets/racing-pit-v1/models/wheel_front_left.glb",
}


def xor_body(body, anchor):
    shared = min(len(body), len(anchor))
    return bytes(a ^ b for a,b in zip(body, anchor)) + body[shared:]


def trials(raw, anchor):
    yield "gzip", 0, compress(raw)
    if raw.startswith(b"glTF"):
        # Leave the GLB header and JSON chunk intact. Group BIN bytes by word lane.
        start = bin_start(raw)
        if anchor:
            delta = xor_body(raw[start:], anchor[bin_start(anchor):])
            yield "paired", start, compress(raw[:start] + delta)
        for width in (2, 4, 8, 12, 16):
            body = raw[start:]
            lanes = b"".join(body[lane::width] for lane in range(width))
            yield f"lanes-{width}", start, compress(raw[:start] + lanes)
    else:
        yield "context", 0, compress(by_context(raw))


def unpack(candidate, anchor=None):
    magic, mode, start = struct.unpack_from("<4sBI", candidate)
    if magic != b"ADI1":
        raise ValueError("Wrong file")
    body = gzip.decompress(candidate[9:])
    if mode == 0:
        return body
    if mode == 32:
        return body[:start] + xor_body(body[start:], anchor[bin_start(anchor):])
    if mode == 1:
        counts = struct.unpack_from("<256I", body)
        cursor, indexes = 1024, []
        for count in counts:
            indexes.append(cursor)
            cursor += count
        previous, out = 0, bytearray()
        for _ in range(sum(counts)):
            cursor = indexes[previous]
            indexes[previous] += 1
            previous = body[cursor]
            out.append(previous)
        return bytes(out)
    out = bytearray(body)
    cursor = start
    for lane in range(mode):
        length = len(range(start + lane, len(out), mode))
        out[start + lane::mode] = body[cursor:cursor + length]
        cursor += length
    return bytes(out)


def build(bridge, scratch=None):
    assets = PACKAGE / "assets"
    assets.mkdir(exist_ok=True)
    rows = []
    anchors = {}
    for rank, (path, digest, size, games) in enumerate(ranked()[:30], 1):
        raw = source(path, digest, size)
        anchor = anchors.get(ANCHORS.get(path))
        reason = hold_reason(path)
        decoded = expand(raw, bridge) if reason == "draco" else raw
        choices = list(trials(decoded, anchor))
        layout, start, payload = min(choices, key=lambda row: len(row[2]))
        mode = {"gzip": 0, "context": 1, "paired": 32}.get(layout)
        if mode is None:
            mode = int(layout.split("-")[1])
        candidate = struct.pack("<4sBI", b"ADI1", mode, start) + payload
        restored = unpack(candidate, anchor)
        if restored != decoded:
            raise ValueError(f"Round trip failed: {path}")
        name = f"{rank:02d}-{Path(path).stem}.bin"
        hold = reason
        if reason == "draco":
            hold = None if len(candidate) < size else "larger"
        if path in ANCHORS.values():
            anchors[path] = raw
        publish_candidate = hold in (None, "larger")
        if publish_candidate:
            (assets / name).write_bytes(candidate)
        if scratch:
            scratch.mkdir(parents=True, exist_ok=True)
            (scratch / name).write_bytes(candidate)
            (scratch / f"{rank:02d}.before{Path(path).suffix}").write_bytes(raw)
            target = scratch / f"{rank:02d}.after{Path(path).suffix}"
            stage = target.with_suffix(".tmp")
            stage.write_bytes(restored)
            stage.replace(target)
        rows.append(dict(rank=rank, path=path, games=games, sourceBytes=size,
                         sha256=sha(raw), candidateBytes=len(candidate), candidateSha256=sha(candidate),
                         asset=None if hold else "assets/" + name, hold=hold, layout=layout,
                         reviewFile=("assets/" + name) if publish_candidate else None,
                         decodedBytes=len(decoded), decodedSha256=sha(decoded),
                         anchor=ANCHORS[path] if layout == "paired" else None,
                         gzipBaseline=len(compress(raw)), trials={k:9+len(v) for k,_,v in choices}))
    directory = PACKAGE / "verification"
    directory.mkdir(exist_ok=True)
    (directory / "sizes.json").write_text(json.dumps(rows, indent=2) + "\n", encoding="utf-8")
    index = {}
    for row in rows:
        if row["asset"]:
            item = {key:row[key] for key in ("candidateBytes","decodedBytes","decodedSha256","anchor")}
            item["file"] = Path(row["asset"]).name
            index[row["path"]] = item
    (assets / "index.json").write_bytes((json.dumps(index, separators=(",",":")) + "\n").encode())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--scratch", type=Path, help="Optional working directory for the render inputs")
    parser.add_argument("--draco-bridge", type=Path, required=True, help="Native Blender Draco bridge library")
    args = parser.parse_args()
    build(args.draco_bridge, args.scratch)
