"""Expand the two Draco-only venue sources using Blender's installed native bridge."""
import ctypes as c
import json
import os
from pathlib import Path
import struct


def load_bridge(path):
    path = Path(path).resolve()
    if os.name == "nt":
        for parent in path.parents:
            if (parent / "blender.shared").is_dir():
                with os.add_dll_directory(str(parent / "blender.shared")):
                    return c.CDLL(str(path))
    return c.CDLL(str(path))


def expand(raw, path):
    lib = load_bridge(path)
    ptr, size, uint = c.c_void_p, c.c_size_t, c.c_uint32
    signatures = {
        "Create": (ptr, []), "Release": (None, [ptr]), "Decode": (c.c_bool, [ptr,ptr,size]),
        "ReadIndices": (c.c_bool, [ptr,size]), "GetIndicesByteLength": (size,[ptr]),
        "GetIndexCount": (uint,[ptr]), "GetVertexCount": (uint,[ptr]),
        "CopyIndices": (None,[ptr,ptr]), "ReadAttribute": (c.c_bool,[ptr,uint,size,c.c_char_p]),
        "GetAttributeByteLength": (size,[ptr,uint]), "CopyAttribute": (None,[ptr,uint,ptr])
    }
    for name,(result,arguments) in signatures.items():
        func = getattr(lib, "decoder"+name)
        func.restype, func.argtypes = result,arguments

    length, = struct.unpack_from("<I",raw,12)
    doc = json.loads(raw[20:20+length])
    binary = raw[28+length:]
    views = doc["bufferViews"]
    chunks = [binary[v.get("byteOffset",0):v.get("byteOffset",0)+v["byteLength"]] for v in views]
    ext = "KHR_draco_mesh_compression"

    def attach(accessor, payload):
        accessor["bufferView"] = len(views)
        accessor["byteOffset"] = 0
        views.append({"buffer":0, "byteLength":len(payload)})
        chunks.append(payload)

    discarded = set()
    for mesh in doc["meshes"]:
        for primitive in mesh["primitives"]:
            opts = primitive["extensions"].pop(ext)
            if not primitive["extensions"]:
                del primitive["extensions"]
            index = opts["bufferView"]
            blob = chunks[index]
            decoder = lib.decoderCreate()
            try:
                if not lib.decoderDecode(decoder,blob,len(blob)):
                    raise ValueError("Failed to decode native geometry")
                acc = doc["accessors"][primitive["indices"]]
                if lib.decoderGetIndexCount(decoder) != acc["count"] or not lib.decoderReadIndices(decoder,acc["componentType"]):
                    raise ValueError("Unexpected index data")
                result = c.create_string_buffer(lib.decoderGetIndicesByteLength(decoder))
                lib.decoderCopyIndices(decoder,result)
                attach(acc,result.raw)
                for name,attr in opts["attributes"].items():
                    acc = doc["accessors"][primitive["attributes"][name]]
                    if lib.decoderGetVertexCount(decoder) != acc["count"] or not lib.decoderReadAttribute(decoder,attr,acc["componentType"],acc["type"].encode()):
                        raise ValueError("Unexpected attribute data")
                    result = c.create_string_buffer(lib.decoderGetAttributeByteLength(decoder,attr))
                    lib.decoderCopyAttribute(decoder,attr,result)
                    attach(acc,result.raw)
            finally:
                lib.decoderRelease(decoder)
            discarded.add(index)
    for key in ("extensionsUsed","extensionsRequired"):
        doc[key].remove(ext)
        if not doc[key]:
            del doc[key]
    # Keep indices of all existing views stable, including images and sparse morph targets.
    for i in discarded:
        chunks[i] = bytes(4)
        views[i]["byteLength"] = 4
    body = bytearray()
    for view,payload in zip(views,chunks,strict=True):
        body.extend(bytes(-len(body)%4))
        view["byteOffset"] = len(body)
        body.extend(payload)
    doc["buffers"][0]["byteLength"] = len(body)
    body.extend(bytes(-len(body)%4))
    header = json.dumps(doc,separators=(",",":")).encode()
    header += b" " * (-len(header)%4)
    return struct.pack("<4sIII4s",b"glTF",2,28+len(header)+len(body),len(header),b"JSON") + header + struct.pack("<I4s",len(body),b"BIN\0") + body
