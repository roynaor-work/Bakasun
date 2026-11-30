#!/usr/bin/env python3
"""CC0-1.0. Audit v4 without changing any input or importing its builder.

Also execute the original v2 retained-vertex checker through an in-memory
path adapter. Its equality assertion is expected to reject new topology;
that result is recorded, never relabelled as an animation failure or pass.
"""
import hashlib
import importlib.util
import json
from pathlib import Path
import struct
import sys
import traceback
import types

import numpy as np

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parents[1]
ISLAND = HERE.parents[1]
V2 = ISLAND / 'design/athlete-body-v2'
ROLES = ['soccer', 'goalkeeper', 'guard', 'wing', 'center']
DTYPES = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
SIZES = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path):
    blob = Path(path).read_bytes()
    assert blob[:4] == b'glTF' and struct.unpack_from('<I', blob, 8)[0] == len(blob)
    length = struct.unpack_from('<I', blob, 12)[0]
    doc = json.loads(blob[20:20 + length])
    return doc, blob[28 + length:]


def accessor(doc, binary, index):
    a = doc['accessors'][index]
    view = doc['bufferViews'][a['bufferView']]
    dtype = np.dtype(DTYPES[a['componentType']])
    width = SIZES[a['type']]
    values = np.ndarray((a['count'], width), dtype, buffer=binary,
                      offset=view.get('byteOffset', 0) + a.get('byteOffset', 0),
                      strides=(view.get('byteStride', dtype.itemsize * width), dtype.itemsize)).copy()
    if a.get('normalized'):
        if a['componentType'] in (5121, 5123):
            values = values.astype(float) / np.iinfo(dtype).max
        elif a['componentType'] in (5120, 5122):
            values = np.maximum(values.astype(float) / np.iinfo(dtype).max, -1)
    return values


def joint_signature(doc):
    joints = doc['skins'][0]['joints']
    parent = {child: i for i, node in enumerate(doc['nodes']) for child in node.get('children', [])}
    return [{'name': doc['nodes'][i]['name'],
             'parent': doc['nodes'][parent[i]]['name'] if parent.get(i) in joints else None,
             **{k: doc['nodes'][i].get(k, default) for k, default in
                [('translation', [0, 0, 0]), ('rotation', [0, 0, 0, 1]), ('scale', [1, 1, 1])]}}
            for i in joints]


def main():
    reference, binary = read_glb(ISLAND / 'assets/athlete-body-v22/models/soccer.glb')
    canonical = joint_signature(reference)
    bind = accessor(reference, binary, reference['skins'][0]['inverseBindMatrices'])
    hair, _ = read_glb(HERE / 'runtime/hair.glb')
    hair_counts = {m.get('name', str(i)): sum(hair['accessors'][p['indices']]['count'] // 3
                   for p in m['primitives']) for i, m in enumerate(hair['meshes'])}
    results = []
    for role in ROLES:
        path = HERE / 'runtime' / (role + '.glb')
        doc, buf = read_glb(path)
        signature = joint_signature(doc)
        current_bind = accessor(doc, buf, doc['skins'][0]['inverseBindMatrices'])
        record = {'role': role, 'bytes': path.stat().st_size,
                  'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
                  'canonicalBones': signature,
                  'canonicalRestAndParentsIdentical': signature == canonical,
                  'inverseBindMatricesByteIdentical': current_bind.tobytes() == bind.tobytes(),
                  'extensionsUsed': doc.get('extensionsUsed', []), 'meshes': []}
        assert record['canonicalRestAndParentsIdentical'], (role, 'canonical rest transform mismatch')
        assert record['inverseBindMatricesByteIdentical'], (role, 'inverse bind mismatch')
        assert len(signature) == 18
        assert not any(any(t in x.lower() for t in ['draco', 'meshopt', 'basisu']) for x in doc.get('extensionsUsed', []))
        for mesh in doc['meshes']:
            count, vertices, maximum_weight_error = 0, 0, 0
            for primitive in mesh['primitives']:
                attrs = primitive['attributes']
                for index in attrs.values():
                    assert np.isfinite(accessor(doc, buf, index)).all(), (role, 'nonfinite attribute', index)
                pos = accessor(doc, buf, attrs['POSITION'])
                weights = accessor(doc, buf, attrs['WEIGHTS_0'])
                joints = accessor(doc, buf, attrs['JOINTS_0'])
                indices = accessor(doc, buf, primitive['indices'])
                assert np.isfinite(pos).all() and np.isfinite(weights).all()
                assert indices.max() < len(pos) and joints.max() < 18
                error = float(np.max(np.abs(weights.sum(1) - 1)))
                assert error < 2e-6
                maximum_weight_error = max(maximum_weight_error, error)
                for target in primitive.get('targets', []):
                    for index in target.values():
                        values = accessor(doc, buf, index)
                        assert len(values) == len(pos) and np.isfinite(values).all()
                count += len(indices) // 3
                vertices += len(pos)
            name = mesh.get('name', '')
            budget = 2500 if 'LOD' in name.upper() else 6000
            low_detail = 'LOD' in name.upper()
            matching_hair = [triangles for hair_name, triangles in hair_counts.items()
                             if hair_name.endswith('-lod') == low_detail]
            total = count + max(matching_hair, default=0)
            record['meshes'].append({'name': name, 'vertices': vertices, 'bodyTriangles': count,
                                     'withLargestHairTriangles': total, 'budget': budget,
                                     'withinBudget': total <= budget,
                                     'maxWeightSumError': maximum_weight_error,
                                     'morphTargets': mesh.get('extras', {}).get('targetNames', [])})
            assert total <= budget, (role, name, total, budget)
        results.append(record)
    # No monkeypatching of assertions: only adapt read paths in memory. The
    # original checker assumes runtime/models and retained original vertices.
    original_path = V2 / 'tools/measure.py'
    source = original_path.read_text()
    original_build_path = V2 / 'tools/build.py'
    specification = importlib.util.spec_from_file_location('original_v2_builder', original_build_path)
    original_build = importlib.util.module_from_spec(specification)
    specification.loader.exec_module(original_build)
    build_adapter = types.ModuleType('build')
    build_adapter.HERE = HERE
    build_adapter.SOURCE = ISLAND / 'assets/athlete-body-v22'
    build_adapter.accessor = original_build.accessor
    def adapted_read(path):
        path = Path(path)
        if path.parent == HERE / 'runtime/models':
            path = HERE / 'runtime' / path.name
        return original_build.read_glb(path)
    build_adapter.read_glb = adapted_read
    sys.modules['build'] = build_adapter
    namespace = {'__name__': 'original_v2_measure', '__file__': str(original_path)}
    exec(compile(source, str(original_path), 'exec'), namespace)
    original = []
    for role in ['soccer', 'guard', 'wing', 'center']:
        try:
            value = namespace['measure'](role)
            original.append({'role': role, 'status': 'pass', 'result': value})
        except Exception as error:
            original.append({'role': role, 'status': 'failed', 'exception': type(error).__name__,
                             'message': str(error), 'traceback': traceback.format_exc(limit=2)})
    output = {'schema': 1, 'baseCommit': '6806a715a5507a62b6e07193e89c91b2519187be',
              'reference': 'assets/athlete-body-v22/models/soccer.glb',
              'hairTriangles': hair_counts, 'results': results,
              'originalV2Measure': {'path': str(original_path.relative_to(ISLAND)),
                  'sha256': hashlib.sha256(original_path.read_bytes()).hexdigest(),
                  'originalBuildDependencySha256': hashlib.sha256(original_build_path.read_bytes()).hexdigest(),
                  'sourceUnchanged': True, 'pathAdapterOnly': True, 'results': original,
                  'limitation': 'v2 requires original vertices and morphs byte-for-byte. '
                                'New v4 geometry intentionally does not satisfy that invariant; '
                                'the separate rest/bind/weights/budget assertions above apply to v4.'}}
    (HERE / 'verification').mkdir(exist_ok=True)
    (HERE / 'verification/geometry.json').write_text(json.dumps(output, indent=2) + '\n')
    print(json.dumps({'roles': len(results), 'originalV2Statuses': [x['status'] for x in original]}))


if __name__ == '__main__':
    main()
