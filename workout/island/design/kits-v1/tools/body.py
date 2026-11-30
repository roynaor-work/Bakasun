"""CC0-1.0. Add UVs to the pinned v4 body without changing its skeleton or morphs."""
from copy import deepcopy
from pathlib import Path
import json
import struct
import subprocess

import numpy as np

from atlas import mesh_uv

ROOT = Path(__file__).resolve().parents[1]
BODY_COMMIT = 'acc90c1da8485b26e8f7ef94063be3d97a4bfba4'
BODY_PATH = 'workout/island/design/athlete-body-v4/runtime'
COMPONENT = {5121: 'u1', 5123: '<u2', 5126: '<f4'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class Body:
    def __init__(self, content):
        magic, version, total, size, tag = struct.unpack_from('<4sIII4s', content)
        if (magic, version, total, tag) != (b'glTF', 2, len(content), b'JSON'):
            raise ValueError('Expected a local GLB 2.0')
        self.doc = json.loads(content[20:20 + size])
        self.data = content[28 + size:]
        if self.doc.get('extensionsRequired'):
            raise ValueError('Expected an uncompressed mesh')

    def array(self, index):
        a = self.doc['accessors'][index]
        v = self.doc['bufferViews'][a['bufferView']]
        t = np.dtype(COMPONENT[a['componentType']])
        w = WIDTH[a['type']]
        return np.ndarray((a['count'], w), dtype=t, buffer=self.data,
                          offset=v.get('byteOffset', 0) + a.get('byteOffset', 0),
                          strides=(v.get('byteStride', w * t.itemsize), t.itemsize))

    def draw_parts(self, lod):
        for prim in self.doc['meshes'][lod]['primitives']:
            attr = prim['attributes']
            yield (
                self.array(attr['POSITION']), self.array(attr['NORMAL']),
                self.array(attr['COLOR_0']), self.array(attr['_REGION']).ravel(),
                self.array(prim['indices']).reshape(-1, 3),
                self.array(attr['_SEG']).ravel(),
                self.array(attr['TEXCOORD_0']) if 'TEXCOORD_0' in attr else None,
            )


class Writer:
    def __init__(self, body):
        self.source = body
        self.doc = deepcopy(body.doc)
        self.data = bytearray()
        self.doc.update(accessors=[], bufferViews=[], buffers=[])

    def accessor(self, array, component, kind, target=None, **metadata):
        view = {'buffer': 0, 'byteOffset': len(self.data), 'byteLength': array.nbytes}
        if target:
            view['target'] = target
        self.doc['bufferViews'].append(view)
        self.data.extend(array.tobytes())
        self.data.extend(b'\0' * (-len(self.data) % 4))
        self.doc['accessors'].append({'bufferView': len(self.doc['bufferViews']) - 1,
                                      'componentType': component, 'count': len(array),
                                      'type': kind, **metadata})
        return len(self.doc['accessors']) - 1

    def copy_accessor(self, index, ids=slice(None), target=None):
        old = self.source.doc['accessors'][index]
        values = self.source.array(index)[ids]
        metadata = {key: old[key] for key in ('normalized',) if key in old}
        if 'min' in old:
            metadata.update(min=values.min(axis=0).tolist(), max=values.max(axis=0).tolist())
        return self.accessor(values, old['componentType'], old['type'], target, **metadata)

    def part(self, source, triangles, position, regions, garment):
        if garment:
            original = triangles.ravel()
            uv = mesh_uv(position, triangles, regions[triangles[:, 0]]).reshape(-1, 2)
            keys = np.column_stack((original, uv))
            unique, order, remap = np.unique(keys, axis=0, return_index=True, return_inverse=True)
            ids = unique[:, 0].astype(int)
        else:
            ids, remap = np.unique(triangles.ravel(), return_inverse=True)
        a = {name: self.copy_accessor(index, ids, 34962) for name, index in source['attributes'].items()
             if not (garment and name == 'COLOR_0')}
        if garment:
            a['TEXCOORD_0'] = self.accessor(uv[order], 5126, 'VEC2', 34962)
            # White vertex albedo lets the texture supply the exact authored colours.
            a['COLOR_0'] = self.accessor(np.ones((len(ids), 3), '<f4'), 5126, 'VEC3', 34962)
        return {'attributes': a, 'indices': self.accessor(remap.astype('<u2'), 5123, 'SCALAR', 34963),
                'material': int(garment),
                'targets': [{name: self.copy_accessor(index, ids, 34962) for name, index in t.items()}
                            for t in source['targets']]}

    def adapt(self, default_texture, default_number):
        for mesh in self.doc['meshes']:
            prim, = mesh['primitives']
            attr = prim['attributes']
            regions = self.source.array(attr['_REGION']).ravel()
            segments = self.source.array(attr['_SEG']).ravel()
            position = self.source.array(attr['POSITION'])
            triangles = self.source.array(prim['indices']).reshape(-1, 3)
            keep = ~np.any((segments[triangles] >= 1) & (segments[triangles] <= 42), axis=1)
            garment = np.isin(regions[triangles[:, 0]], [1, 2, 3, 8])
            mesh['primitives'] = [self.part(prim, triangles[keep & ~garment], position, regions, False),
                                  self.part(prim, triangles[keep & garment], position, regions, True)]
        for skin in self.doc['skins']:
            skin['inverseBindMatrices'] = self.copy_accessor(skin['inverseBindMatrices'])
        self.doc['materials'][0]['name'] = 'body_vertex_color'
        self.doc['materials'].append({
            'name': 'kits_v1_textile',
            'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': .88},
        })
        self.doc['images'] = [{'uri': default_texture}]
        self.doc['textures'] = [{'sampler': 0, 'source': 0}]
        self.doc['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}]
        self.doc['asset']['generator'] = 'Original CC0 kits-v1 UV adaptation'
        self.doc['extras'].update({'kitAtlas': 'kits-v1', 'sourceCommit': BODY_COMMIT, 'defaultNumber': default_number})
        self.doc['buffers'] = [{'byteLength': len(self.data)}]
        doc = json.dumps(self.doc, separators=(',', ':')).encode()
        doc += b' ' * (-len(doc) % 4)
        header = struct.pack('<4sIII4s', b'glTF', 2, 28 + len(doc) + len(self.data), len(doc), b'JSON')
        return header + doc + struct.pack('<I4s', len(self.data), b'BIN\0') + self.data


def read_body(role, source_dir=None):
    if source_dir:
        content = (source_dir / f'{role}.glb').read_bytes()
    else:
        content = subprocess.check_output(['git', '-C', str(ROOT), 'show', f'{BODY_COMMIT}:{BODY_PATH}/{role}.glb'])
    return Body(content)


def build_body(body, role, sport, default_number):
    adapted = Writer(body).adapt(f'../textures/{sport}-01-a.png', default_number)
    (ROOT / 'models' / f'{role}.glb').write_bytes(adapted)
    return Body(adapted)
