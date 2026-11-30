#!/usr/bin/env python3
"""Audit the foot bind, heel winding and welded palm patches in the two assets."""

from collections import Counter, defaultdict
import json
from pathlib import Path
import struct
import subprocess

import numpy as np

PACKAGE = Path(__file__).resolve().parents[1]
REPO = PACKAGE.parents[3]
MODELS = json.loads((PACKAGE / 'body-manifest.json').read_text())
REF = MODELS['referenceV4']
FORMATS = {5121: 'u1', 5123: '<u2', 5126: '<f4'}
SIZES = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def unpack(blob):
    magic, version, size = struct.unpack_from('<4sII', blob)
    assert (magic, version, size) == (b'glTF', 2, len(blob))
    js, = struct.unpack_from('<I', blob, 12)
    return json.loads(blob[20:20 + js]), blob[28 + js:]


def view(doc, data, idx):
    a = doc['accessors'][idx]
    b = doc['bufferViews'][a['bufferView']]
    dtype = np.dtype(FORMATS[a['componentType']])
    n = SIZES[a['type']]
    return np.ndarray((a['count'], n), dtype, buffer=data, offset=b.get('byteOffset', 0) + a.get('byteOffset', 0),
                      strides=(b.get('byteStride', n * dtype.itemsize), dtype.itemsize))


def attributes(asset, mesh):
    j, data = asset
    g = j['meshes'][mesh]['primitives'][0]
    result = {name: view(j, data, idx) for name, idx in g['attributes'].items()}
    result['indices'] = view(j, data, g['indices']).reshape(-1, 3)
    return result


def sole(g, joint):
    matched = (g['JOINTS_0'][:, 0] == joint) & (g['WEIGHTS_0'][:, 0] == 255)
    return np.unique(g['POSITION'][matched], axis=0)


def cap_directions(g, joint):
    tris = g['indices']
    take = np.all(g['JOINTS_0'][tris, 0] == joint, axis=1)
    take &= np.all(g['_REGION'][tris, 0] == 4, axis=1)
    tri = g['POSITION'][tris[take]]
    result = {}
    for name, z, sign in [('heel', -.072, -1), ('toe', .224, 1)]:
        flat = tri[np.all(np.abs(tri[:, :, 2] - z) < 1e-6, axis=1)]
        face_z = np.cross(flat[:, 1] - flat[:, 0], flat[:, 2] - flat[:, 0])[:, 2]
        result[name] = {'faces': len(flat), 'outward': int(np.count_nonzero(face_z * sign > 0))}
    return result


def hand_topology(g, joint):
    ids = g['indices']
    ids = ids[np.all((g['_SEG'][:, 0] == 100)[ids], axis=1)]
    ids = ids[np.all(g['JOINTS_0'][ids, 0] == joint, axis=1)]
    assert np.all(g['WEIGHTS_0'][ids, 0] == 255)
    points, welded = np.unique(np.round(g['POSITION'][ids].reshape(-1, 3), 6),
                               axis=0, return_inverse=True)
    edges = Counter()
    graph = defaultdict(set)
    for tri in welded.reshape(-1, 3):
        for i, j in zip(tri, np.roll(tri, 1)):
            edges[tuple(sorted((i, j)))] += 1
            graph[i].add(j)
            graph[j].add(i)
    unseen = set(range(len(points)))
    count = 0
    while unseen:
        stack = [unseen.pop()]
        while stack:
            neighbours = graph[stack.pop()] & unseen
            unseen -= neighbours
            stack.extend(neighbours)
        count += 1
    return {'triangles': len(ids), 'weldedComponents': count,
            'boundaryEdges': sum(n == 1 for n in edges.values()),
            'nonManifoldEdges': sum(n > 2 for n in edges.values())}


results = []
for model in MODELS['models']:
    role = model['id']
    relative = f'workout/island/design/athlete-body-v4/runtime/{role}.glb'
    before = unpack(subprocess.check_output(['git', 'show', f'{REF}:{relative}'], cwd=REPO))
    after = unpack((PACKAGE / model['path']).read_bytes())
    before_doc, before_data = before
    after_doc, after_data = after
    assert before_doc['nodes'][:19] == after_doc['nodes'][:19]
    for doc in (before_doc, after_doc):
        assert len(doc['skins'][0]['joints']) == 18
    bind = [view(d, b, d['skins'][0]['inverseBindMatrices']).tobytes() for d, b in (before, after)]
    assert bind[0] == bind[1]
    inverse = np.frombuffer(bind[1], dtype='<f4').reshape(18, 4, 4).transpose(0, 2, 1)
    role_result = {'role': role, 'bindByteIdenticalToV4': True, 'renderedMeshes': []}
    for side in ('Left', 'Right'):
        bone = MODELS['canonicalBones'].index(side + 'Foot')
        local = []
        for n in (0, 1):
            old, new = (attributes(asset, n) for asset in (before, after))
            orig, changed = (sole(g, bone) for g in (old, new))
            assert np.array_equal(orig, changed), (role, side, n, 'rigid shoe points changed')
            local.append(changed @ inverse[bone, :3, :3].T + inverse[bone, :3, 3])
            a, b = (cap_directions(g, bone) for g in (old, new))
            assert all(v['faces'] == v['outward'] == 14 for v in b.values()), (role, side, n, a, b)
            hand = MODELS['canonicalBones'].index(side + 'Hand')
            patch = [hand_topology(g, hand) for g in (old, new)]
            assert patch[1]['weldedComponents'] == 1 and patch[1]['boundaryEdges'] == patch[1]['nonManifoldEdges'] == 0
            role_result['renderedMeshes'].append({'lod': n, 'side': side, 'rigidShoeVerticesIdentical': True,
                                                  'v4Caps': a, 'v5Caps': b, 'v4Hand': patch[0], 'v5Hand': patch[1]})
        sample = np.array(after_doc['scenes'][0]['extras']['shoeSupport'][side]).reshape(-1, 3)
        expected = np.unique(np.round(np.concatenate(local), 7), axis=0)
        assert len(sample) == len(expected) and np.allclose(sample, expected, rtol=0, atol=6e-8)
    results.append(role_result)

(PACKAGE / 'verification/geometry.json').write_text(json.dumps({'results': results}, indent=2) + '\n')
print(f'Geometry passed on {len(results)} roles, both LODs')
