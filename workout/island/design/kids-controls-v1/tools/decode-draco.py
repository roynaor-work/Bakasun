# From this repository's engine-bots-v1 at c58394eb488221e6cf9a06a142ec0153b5ac5a71.
import ctypes
import json
import struct
import sys


class ExportBlob(ctypes.Structure):
    _fields_ = [("size", ctypes.c_size_t), ("data", ctypes.c_void_p)]


def decode_native(source):
    library = ctypes.CDLL("libassimp.so.5")
    library.aiGetErrorString.restype = ctypes.c_char_p
    library.aiImportFileFromMemory.argtypes = [ctypes.c_char_p, ctypes.c_uint, ctypes.c_uint, ctypes.c_char_p]
    library.aiImportFileFromMemory.restype = ctypes.c_void_p
    library.aiExportSceneToBlob.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_uint]
    library.aiExportSceneToBlob.restype = ctypes.POINTER(ExportBlob)
    library.aiReleaseImport.argtypes = [ctypes.c_void_p]
    library.aiReleaseExportBlob.argtypes = [ctypes.POINTER(ExportBlob)]
    scene = library.aiImportFileFromMemory(source, len(source), 0, b"glb")
    if not scene:
        raise RuntimeError(library.aiGetErrorString().decode())
    try:
        blob = library.aiExportSceneToBlob(scene, b"glb2", 0)
        if not blob:
            raise RuntimeError(library.aiGetErrorString().decode())
        try:
            return ctypes.string_at(blob.contents.data, blob.contents.size)
        finally:
            library.aiReleaseExportBlob(blob)
    finally:
        library.aiReleaseImport(scene)


def compatible_draco_indices(source):
    """Present narrow declarations to Assimp where every decoded index fits."""
    if len(source) < 20:
        return None
    magic, version, length, json_length, chunk_type = struct.unpack_from("<4sIII4s", source)
    json_end = 20 + json_length
    if magic != b"glTF" or version != 2 or length != len(source) or chunk_type != b"JSON" or json_end > length:
        return None
    document = json.loads(source[20:json_end])
    accessors = document.get("accessors", [])
    fits_by_index = {}
    for mesh in document.get("meshes", []):
        for primitive in mesh.get("primitives", []):
            index = primitive.get("indices")
            if index is None:
                continue
            position = primitive.get("attributes", {}).get("POSITION")
            compressed = "KHR_draco_mesh_compression" in primitive.get("extensions", {})
            fits = compressed and position is not None and 1 <= accessors[position]["count"] <= 65536
            fits_by_index[index] = fits_by_index.get(index, True) and fits

    changed = False
    for index, fits in fits_by_index.items():
        accessor = accessors[index]
        if (fits and accessor.get("componentType") == 5125 and accessor.get("type") == "SCALAR"
                and "bufferView" not in accessor and "sparse" not in accessor
                and max(accessor.get("max", [0])) < 65536):
            # The compressed bytes stay identical. Assimp 5 rejects the u32
            # placeholder even though the payload here contains only u16-sized indices.
            accessor["componentType"] = 5123
            changed = True
    if not changed:
        return None
    packed = json.dumps(document, separators=(",", ":")).encode()
    packed += b" " * (-len(packed) % 4)
    remaining = source[json_end:]
    header = struct.pack("<4sIII4s", magic, version, 20 + len(packed) + len(remaining), len(packed), chunk_type)
    return header + packed + remaining


def decode(source):
    try:
        return decode_native(source)
    except RuntimeError as error:
        if "GLTF: Invalid accessor without data" not in str(error):
            raise
        compatible = compatible_draco_indices(source)
        if compatible is None:
            raise
        return decode_native(compatible)


if __name__ == "__main__":
    with open(sys.argv[1], "rb") as compressed:
        sys.stdout.buffer.write(decode(compressed.read()))
