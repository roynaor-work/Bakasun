"""Local, read-only inventory probe. No package installation or network access."""
import collections
import json
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[5]
ISLAND = ROOT / "workout/island"


def manifest_paths():
    manifest = json.loads((ISLAND / "offline-manifest.json").read_text())
    result = set(manifest["core"]) | set(manifest["shell"])
    for pack in manifest["games"].values():
        result.update(pack)
    return result


def glb_parts(data):
    magic, version, length = struct.unpack_from("<4sII", data)
    if magic != b"glTF" or version != 2 or length != len(data):
        raise ValueError("Invalid GLB header")
    chunks = []
    offset = 12
    while offset < length:
        size, kind = struct.unpack_from("<II", data, offset)
        chunks.append((kind, data[offset + 8:offset + 8 + size]))
        offset += 8 + size
    if offset != length or chunks[0][0] != 0x4E4F534A:
        raise ValueError("Invalid GLB chunks")
    return json.loads(chunks[0][1]), chunks[1:]


if __name__ == "__main__":
    paths = manifest_paths()
    counts = collections.Counter()
    image_bytes = 0
    for name in sorted(paths):
        path = ISLAND / name
        counts[path.suffix] += 1
        if path.suffix == ".glb":
            doc, chunks = glb_parts(path.read_bytes())
            for image in doc.get("images", []):
                counts["embedded_images"] += 1
                if "bufferView" in image:
                    image_bytes += doc["bufferViews"][image["bufferView"]]["byteLength"]
    print(json.dumps({"manifest_paths": len(paths), "counts": counts,
                      "embedded_image_bytes": image_bytes}, indent=2))
