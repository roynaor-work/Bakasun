"""Offline GLB decoding with the installed native codec, never WebAssembly.

No dependency downloads. The private C++ bridge is pinned to one verified
Debian libdraco binary and refuses every other binary. Output remains ordinary
uncompressed glTF 2.0. Nodes, skin/animation accessors and image bytes survive.
"""
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True

LIBRARY = Path('/usr/lib/x86_64-linux-gnu/libdraco.so.8.0.0')
LIBRARY_SHA256 = '39597dfa95a3d9951e3c1aaffffd4962c0e476072e3ddc2bf0f74ec2c0a81aaa'
TOOLS = Path(__file__).resolve().parent
TEMP = Path('/tmp/boar-diet-defense')
DIMENSIONS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
FORMATS = {5120: ('b', 1, 1), 5121: ('B', 1, 2), 5122: ('h', 2, 3),
           5123: ('H', 2, 4), 5125: ('I', 4, 6), 5126: ('f', 4, 9)}


def write_glb(path, document, binary):
    binary += b'\0' * (-len(binary) % 4)
    document['buffers'] = [{'byteLength': len(binary)}]
    encoded = json.dumps(document, separators=(',', ':'), ensure_ascii=False).encode()
    encoded += b' ' * (-len(encoded) % 4)
    data = struct.pack('<III', 0x46546c67, 2, 28 + len(encoded) + len(binary))
    data += struct.pack('<II', len(encoded), 0x4e4f534a) + encoded
    data += struct.pack('<II', len(binary), 0x004e4942) + binary
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_bytes(data)


def decode(source, target):
    if not LIBRARY.exists() or hashlib.sha256(LIBRARY.read_bytes()).hexdigest() != LIBRARY_SHA256:
        raise RuntimeError('Native codec ABI is pinned to the documented libdraco SHA-256')
    TEMP.mkdir(exist_ok=True)
    executable = TEMP / 'native-draco'
    if not executable.exists() or executable.stat().st_mtime < (TOOLS / 'native-draco.cpp').stat().st_mtime:
        subprocess.run(['g++', '-std=c++17', str(TOOLS / 'native-draco.cpp'), str(LIBRARY), '-o', str(executable)], check=True)
    blob = Path(source).read_bytes()
    magic, version, length = struct.unpack_from('<III', blob)
    if magic != 0x46546c67 or version != 2 or length != len(blob):
        raise ValueError('Invalid GLB header')
    json_length = struct.unpack_from('<I', blob, 12)[0]
    document = json.loads(blob[20:20 + json_length])
    binary = bytearray(blob[28 + json_length:])
    primitives = 0
    for mesh in document.get('meshes', []):
        for primitive in mesh['primitives']:
            extension = primitive.get('extensions', {}).get('KHR_draco_mesh_compression')
            if not extension:
                continue
            primitives += 1
            view = document['bufferViews'][extension['bufferView']]
            start = view.get('byteOffset', 0)
            with tempfile.TemporaryDirectory(prefix='decode-', dir=TEMP) as temporary:
                prefix = Path(temporary) / 'decoded'
                compressed = Path(temporary) / 'input.drc'
                compressed.write_bytes(binary[start:start + view['byteLength']])
                result = subprocess.run([str(executable), str(compressed), str(prefix),
                    *map(str, extension['attributes'].values())], check=True, capture_output=True, text=True)
                metadata = json.loads(result.stdout)
                index_accessor = document['accessors'][primitive['indices']]
                if metadata['indices'] != index_accessor['count']:
                    raise ValueError('Decoded index count differs from source declaration')
                raw_indices = Path(str(prefix) + '.indices').read_bytes()
                indices = struct.unpack('<%dI' % metadata['indices'], raw_indices)
                if max(indices) >= metadata['vertices']:
                    raise ValueError('Decoded index outside vertex range')
                format_char = FORMATS[index_accessor['componentType']][0]
                decoded = [(index_accessor, struct.pack('<%d%s' % (len(indices), format_char), *indices))]
                for name, id_value in extension['attributes'].items():
                    accessor = document['accessors'][primitive['attributes'][name]]
                    attr = next(x for x in metadata['attributes'] if x['id'] == id_value)
                    component_format, width, draco_type = FORMATS[accessor['componentType']]
                    if attr['dataType'] != draco_type or attr['components'] != DIMENSIONS[accessor['type']]:
                        raise ValueError('Decoded attribute component layout differs from glTF')
                    if accessor['count'] != metadata['vertices']:
                        raise ValueError('Decoded vertex count differs from glTF')
                    values = Path(str(prefix) + '.attr' + str(id_value)).read_bytes()
                    if len(values) != accessor['count'] * width * attr['components']:
                        raise ValueError('Decoded attribute byte length mismatch')
                    if name == 'POSITION':
                        floats = struct.unpack('<%df' % (len(values) // 4), values)
                        for axis in range(3):
                            low, high = min(floats[axis::3]), max(floats[axis::3])
                            if abs(low - accessor['min'][axis]) > .005 or abs(high - accessor['max'][axis]) > .005:
                                raise ValueError('Decoded position bounds differ from glTF')
                    decoded.append((accessor, values))
                for accessor, values in decoded:
                    binary += b'\0' * (-len(binary) % 4)
                    accessor['bufferView'] = len(document['bufferViews'])
                    accessor.pop('byteOffset', None)
                    document['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(values)})
                    binary += values
            del primitive['extensions']['KHR_draco_mesh_compression']
            if not primitive['extensions']:
                del primitive['extensions']
    for key in ['extensionsRequired', 'extensionsUsed']:
        if key in document:
            document[key] = [x for x in document[key] if x != 'KHR_draco_mesh_compression']
            if not document[key]:
                del document[key]
    write_glb(target, document, binary)
    return {'source': str(source), 'decoded': str(target), 'primitives': primitives,
            'librarySHA256': LIBRARY_SHA256, 'native': True, 'wasm': False}


if __name__ == '__main__':
    print(json.dumps(decode(sys.argv[1], sys.argv[2])))
