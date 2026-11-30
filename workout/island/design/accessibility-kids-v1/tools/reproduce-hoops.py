"""Reproduce the supplementary no-WASM basketball capture using local Assimp."""

import argparse
import asyncio
import ctypes
import ctypes.util
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

import capture

ASSETS = (
    "design/models/basketball-arena.glb",
    "design/models/basketball-hoop.glb",
    "design/models2/basketball-arena.glb",
)
QUERY = "&hoopsQuality=0&hoopsV4=0&hoopsV7=0&hoopsTall=0"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def convert_models(repo, scratch):
    library = ctypes.util.find_library("assimp")
    if not library:
        raise RuntimeError("Native Assimp is required for this supplementary capture")
    assimp = ctypes.CDLL(library)
    assimp.aiImportFile.argtypes = [ctypes.c_char_p, ctypes.c_uint]
    assimp.aiImportFile.restype = ctypes.c_void_p
    assimp.aiExportScene.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_char_p, ctypes.c_uint]
    assimp.aiExportScene.restype = ctypes.c_int
    assimp.aiReleaseImport.argtypes = [ctypes.c_void_p]
    assimp.aiReleaseImport.restype = None
    assimp.aiGetErrorString.restype = ctypes.c_char_p
    changes = {}
    for i, asset in enumerate(ASSETS):
        url = capture.ISLAND + asset
        source, dest = repo / url.lstrip("/"), scratch / f"model-{i}.glb"
        imported = assimp.aiImportFile(bytes(source), 0)
        if not imported:
            raise RuntimeError(assimp.aiGetErrorString().decode())
        try:
            if assimp.aiExportScene(imported, b"glb2", bytes(dest), 0) != 0:
                raise RuntimeError(assimp.aiGetErrorString().decode())
        finally:
            assimp.aiReleaseImport(imported)
        glb = dest.read_bytes()
        length = int.from_bytes(glb[12:16], "little")
        if "KHR_draco_mesh_compression" in json.loads(glb[20:20 + length]).get("extensionsRequired", []):
            raise RuntimeError(f"Decoder still required: {asset}")
        changes[url] = dest
    return changes


def run(args):
    args.games = ["streetSlam"]
    default_route = capture.file_route
    with TemporaryDirectory(prefix="island-assimp-") as work:
        models = convert_models(args.repo, Path(work))

        async def serve(route, repo, blocked):
            url = urlsplit(route.request.url)
            if f"{url.scheme}://{url.netloc}" == capture.ORIGIN:
                if url.path in models:
                    await route.fulfill(path=models[url.path], content_type="model/gltf-binary")
                    return
            await default_route(route, repo, blocked)

        initial_script = capture.INIT
        query_setup = (
            "if (location.pathname === " + json.dumps(capture.ISLAND) +
            ") history.replaceState(null, '', location.href + " + json.dumps(QUERY) + ");"
        )
        capture.INIT = initial_script.replace("() => {", "() => {" + query_setup, 1)
        capture.file_route = serve
        try:
            asyncio.run(capture.main(args))
            log = {
                "query": "?dev=1" + QUERY,
                "converted": [
                    {"repoPath": path.lstrip("/"), "baseSha256": digest(args.repo / path.lstrip("/")),
                     "uncompressedSha256": digest(model)}
                    for path, model in models.items()
                ],
            }
            (args.output / "streetSlam" / "offline-models.json").write_text(json.dumps(log, indent=2) + "\n")
        finally:
            capture.INIT = initial_script
            capture.file_route = default_route


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True, type=lambda p: Path(p).resolve())
    parser.add_argument("--output", required=True, type=lambda p: Path(p).resolve())
    parser.add_argument("--chromium", default="/usr/bin/chromium")
    run(parser.parse_args())
