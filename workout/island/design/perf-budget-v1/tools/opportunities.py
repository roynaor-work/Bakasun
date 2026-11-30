"""Estimate asset savings from local files. Encoded samples are kept in memory."""
from collections import defaultdict
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import struct
import sys

from PIL import Image, __version__ as pillow_version

root = Path(__file__).resolve().parents[3]
manifest = json.loads((root / "offline-manifest.json").read_text())
files = manifest["files"]
targets = [
    "assets/soccer-realism/turf-normal-gl-1k.jpg",
    "assets/soccer-realism/turf-albedo-1k.jpg",
    "assets/soccer-v24/pitch/atlas.png",
    "assets/hoops-v8/arena/parquet-orm.webp",
    "assets/alpine-rush/granite-v5.webp",
    "assets/textures/city-asphalt.jpg",
    "assets/textures/city-pavers.jpg",
    "assets/game-naval/fx/underwater-explosion.png",
    "assets/game-naval/fx/sonar-ring.png",
    "assets/game-naval/fx/bubble-trail.png",
    "assets/racing-v7/textures/asphalt-color.webp",
    "assets/textures/naval-waternormals.jpg",
]
DRACO = "KHR_draco_mesh_compression"


def read_glb(path):
    data = (root / path).read_bytes()
    magic, version, length, json_size, kind = struct.unpack_from("<IIIII", data)
    assert (magic, version, length, kind) == (0x46546C67, 2, len(data), 0x4E4F534A), path
    binary_offset = 20 + json_size
    meta = json.loads(data[20:binary_offset])
    binary = data[binary_offset + 8:] if binary_offset < length else b""
    return meta, binary


def view_bytes(view, binary):
    assert view["buffer"] == 0
    start = view.get("byteOffset", 0)
    end = start + view["byteLength"]
    assert end <= len(binary)
    return binary[start:end]


def resize_candidates():
    rows = []
    for path in targets:
        with Image.open(root / path) as art:
            width, height = art.size
            size = (width // 2, height // 2)
            resized = art.resize(size, Image.Resampling.LANCZOS)
            encoded = BytesIO()
            options = {"quality": 82, "subsampling": 0, "optimize": True}
            if art.format == "PNG":
                options = {"optimize": True}
            elif art.format == "WEBP":
                # ORM channels are data, so preserve their new sampled values.
                options = {"lossless": "parquet-orm" in path, "quality": 82, "method": 6}
            resized.save(encoded, format=art.format, **options)
            new_size = len(encoded.getbuffer())
        rows.append({
            "path": path, "beforePixels": [width, height], "afterPixels": list(size),
            "beforeBytes": files[path][1], "afterBytes": new_size,
            "savedBytes": files[path][1] - new_size,
            "logicalRgbaBaseLevelBytesSaved": (width * height - size[0] * size[1]) * 4,
        })
    return rows


def duplicate_images():
    groups = defaultdict(list)
    for path in files:
        if not path.endswith(".glb"):
            continue
        meta, binary = read_glb(path)
        for index, image in enumerate(meta.get("images", [])):
            if "bufferView" not in image:
                continue
            view = meta["bufferViews"][image["bufferView"]]
            pixels = view_bytes(view, binary)
            groups[sha256(pixels).hexdigest()].append({
                "path": path, "index": index, "bytes": len(pixels), "mime": image.get("mimeType")
            })
    return sorted(({
        "sha256": key, "copies": copies, "redundantBytes": copies[0]["bytes"] * (len(copies) - 1)
    } for key, copies in groups.items() if len(copies) > 1),
        key=lambda row: (-row["redundantBytes"], row["sha256"]))


def triangle_count(meta):
    count = 0
    for mesh in meta.get("meshes", []):
        for primitive in mesh["primitives"]:
            if primitive.get("mode", 4) == 4:
                index = primitive.get("indices", primitive["attributes"]["POSITION"])
                count += meta["accessors"][index]["count"] // 3
    return count


def simplify(path):
    meta, _ = read_glb(path)
    assert DRACO not in meta.get("extensionsUsed", [])
    primitives = [p for mesh in meta["meshes"] for p in mesh["primitives"]]
    index_accessors = {p["indices"] for p in primitives if "indices" in p}
    vertex_accessors = {i for p in primitives for i in p["attributes"].values()}
    index_views = {meta["accessors"][i]["bufferView"] for i in index_accessors}
    vertex_views = {meta["accessors"][i]["bufferView"] for i in vertex_accessors} - index_views
    index_bytes = sum(meta["bufferViews"][i]["byteLength"] for i in index_views)
    vertex_bytes = sum(meta["bufferViews"][i]["byteLength"] for i in vertex_views)
    triangles = triangle_count(meta)
    return {
        "path": path, "fileBytes": files[path][1], "triangles": triangles,
        "indexBytes": index_bytes, "vertexBytes": vertex_bytes,
        "targetTriangles": (triangles + 1) // 2, "savedTriangles": triangles // 2,
        "savedBytesLow": index_bytes // 2, "savedBytesHigh": (index_bytes + vertex_bytes) // 2,
    }


texture_rows = resize_candidates()
crowd_paths = [path for path in manifest["games"]["tennis"] if path.startswith("assets/tennis-crowd-v22/")]
other_paths = set(manifest["core"] + manifest["shell"]).union(
    *(values for game, values in manifest["games"].items() if game != "tennis")
)
crowd_exclusive = [path for path in crowd_paths if path not in other_paths]
report = {
    "pillow": pillow_version,
    "resize": texture_rows,
    "resizeSavedBytes": sum(row["savedBytes"] for row in texture_rows),
    "embeddedDuplicates": duplicate_images(),
    "simplify": simplify("assets/fire-levels-v1/interiors/building-floors.glb"),
    "tennisCrowdPack": {
        "paths": len(crowd_paths), "exclusivePaths": len(crowd_exclusive),
        "totalBytes": sum(files[path][1] for path in crowd_paths),
        "exclusiveBytes": sum(files[path][1] for path in crowd_exclusive),
    },
}
output = (Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "verification/opportunities.json")
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps({key: report[key] for key in ("resizeSavedBytes", "simplify", "tennisCrowdPack")}))
