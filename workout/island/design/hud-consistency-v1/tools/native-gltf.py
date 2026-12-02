"""Decode existing Draco GLB with native Assimp, never WebAssembly or a download.
Only the supplied scratch output is written; original repository files are read-only.
The result is supplementary audit input, never a proposed runtime asset.
"""
import ctypes
import ctypes.util
import json
import sys
from pathlib import Path
source, target = map(Path, sys.argv[1:])
lib = ctypes.CDLL(ctypes.util.find_library('assimp'))
lib.aiImportFile.argtypes = [ctypes.c_char_p, ctypes.c_uint]
lib.aiImportFile.restype = ctypes.c_void_p
lib.aiExportScene.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_char_p, ctypes.c_uint]
lib.aiExportScene.restype = ctypes.c_int
lib.aiReleaseImport.argtypes = [ctypes.c_void_p]
lib.aiGetErrorString.restype = ctypes.c_char_p
scene = lib.aiImportFile(bytes(source), 0)
if not scene:
    raise RuntimeError(lib.aiGetErrorString().decode())
try:
    if lib.aiExportScene(scene, b'glb2', bytes(target), 0):
        raise RuntimeError(lib.aiGetErrorString().decode())
finally:
    lib.aiReleaseImport(scene)
b = target.read_bytes()
meta = json.loads(b[20:20+int.from_bytes(b[12:16], 'little')])
assert 'KHR_draco_mesh_compression' not in meta.get('extensionsRequired', [])
