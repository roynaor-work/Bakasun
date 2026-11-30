import ctypes
import sys


class ExportBlob(ctypes.Structure):
    _fields_ = [("size", ctypes.c_size_t), ("data", ctypes.c_void_p)]


def decode(source):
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


if __name__ == "__main__":
    with open(sys.argv[1], "rb") as compressed:
        sys.stdout.buffer.write(decode(compressed.read()))
