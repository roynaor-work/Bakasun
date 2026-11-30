"""Prepare a local test-only GLB overlay with the installed native Assimp library."""
import ctypes
from ctypes.util import find_library
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

ARENAS = tuple(f"assets/hoops-v8/arena/arena-lod{lod}.glb" for lod in range(3))
LEGACY = ("design/models/basketball-arena.glb", "design/models2/basketball-arena.glb",
          "design/models/basketball-hoop.glb")


def convert(island):
    name = find_library("assimp")
    if not name:
        raise RuntimeError("Native hoops requires an installed Assimp shared library")
    lib = ctypes.CDLL(name)
    lib.aiImportFile.argtypes = [ctypes.c_char_p, ctypes.c_uint]
    lib.aiImportFile.restype = ctypes.c_void_p
    lib.aiExportScene.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_char_p, ctypes.c_uint]
    lib.aiExportScene.restype = ctypes.c_int
    lib.aiReleaseImport.argtypes = [ctypes.c_void_p]
    lib.aiReleaseImport.restype = None
    lib.aiGetErrorString.restype = ctypes.c_char_p
    overrides, manifest = {}, {}
    with TemporaryDirectory(prefix="island-native-hoops-") as tmp:
        target = Path(tmp) / "export.glb"
        for name in ARENAS + LEGACY:
            source = island / name
            scene = lib.aiImportFile(bytes(source), 0)
            if not scene:
                raise RuntimeError(f"Assimp import {name}: {lib.aiGetErrorString().decode()}")
            try:
                if lib.aiExportScene(scene, b"glb2", bytes(target), 0):
                    raise RuntimeError(f"Assimp export {name}: {lib.aiGetErrorString().decode()}")
                data = target.read_bytes()
            finally:
                lib.aiReleaseImport(scene)
            overrides[f"/workout/island/{name}"] = data
            manifest[name] = {"sourceSha256": sha256(source.read_bytes()).hexdigest(),
                              "servedSha256": sha256(data).hexdigest()}
    return overrides, manifest
