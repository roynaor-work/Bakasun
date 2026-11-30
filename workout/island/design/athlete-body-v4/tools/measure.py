#!/usr/bin/env python3
"""CC0-1.0. Offline triangle/plane measurements of v3 and v4 authored GLBs.

No build helpers, scene mutations, vertex-band approximations or external data.
Measures one labelled leg after applying the runtime's default role morphs.
"""
from pathlib import Path
import hashlib
import json
import struct
import numpy as np

HERE = Path(__file__).resolve().parents[1]
ISLAND = HERE.parents[1]
DTYPES = {5120: '<i1', 5121: '<u1', 5122: '<i2', 5123: '<u2',
          5125: '<u4', 5126: '<f4'}
SIZES = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
ROLES = {'soccer': 1.80, 'goalkeeper': 1.90, 'guard': 1.84,
         'wing': 1.98, 'center': 2.12}


def read_glb(path, morphs=None):
    raw = path.read_bytes()
    assert raw[:4] == b'glTF' and struct.unpack_from('<I', raw, 4)[0] == 2
    chunks = {}
    cursor = 12
    while cursor < len(raw):
        size, kind = struct.unpack_from('<I4s', raw, cursor)
        chunks[kind] = raw[cursor + 8:cursor + 8 + size]
        cursor += 8 + size
    doc = json.loads(chunks[b'JSON'])
    binary = chunks[b'BIN\0']

    def accessor(index):
        a = doc['accessors'][index]
        view = doc['bufferViews'][a['bufferView']]
        dtype = np.dtype(DTYPES[a['componentType']])
        count, width = a['count'], SIZES[a['type']]
        stride = view.get('byteStride', width * dtype.itemsize)
        array = np.ndarray((count, width), dtype=dtype, buffer=binary,
                           offset=view.get('byteOffset', 0) + a.get('byteOffset', 0),
                           strides=(stride, dtype.itemsize)).copy()
        if a.get('normalized') and a['componentType'] != 5126:
            array = array.astype(float) / np.iinfo(dtype).max
        return array

    node = next(n for n in doc['nodes'] if 'skin' in n and 'mesh' in n)
    mesh = doc['meshes'][node['mesh']]
    prim = mesh['primitives'][0]
    attrs = {k: accessor(v) for k, v in prim['attributes'].items()}
    positions = attrs['POSITION'].astype(float)
    for name, weight in (morphs or {}).items():
        names = mesh.get('extras', {}).get('targetNames', [])
        if name in names:
            delta = prim['targets'][names.index(name)]['POSITION']
            positions += weight * accessor(delta)
    skin = doc['skins'][node['skin']]
    names = [doc['nodes'][i]['name'] for i in skin['joints']]
    parents = {child: parent for parent, n in enumerate(doc['nodes'])
               for child in n.get('children', [])}
    bones = [{'name': doc['nodes'][i]['name'],
              'parent': doc['nodes'][parents[i]].get('name') if parents.get(i) in skin['joints'] else None,
              'rest': doc['nodes'][i].get('translation', [0, 0, 0]),
              'rotation': doc['nodes'][i].get('rotation', [0, 0, 0, 1]),
              'scale': doc['nodes'][i].get('scale', [1, 1, 1])}
             for i in skin['joints']]
    indices = accessor(prim['indices']).reshape(-1, 3)
    joints = attrs['JOINTS_0'].astype(int)
    weights = attrs['WEIGHTS_0']
    left = np.zeros(len(positions))
    for i, name in enumerate(names):
        if name in ['LeftUpLeg', 'LeftLeg', 'LeftFoot']:
            left += np.where(joints == i, weights, 0).sum(axis=1)
    return {'path': str(path.relative_to(ISLAND)), 'sha256': hashlib.sha256(raw).hexdigest(),
            'positions': positions, 'triangles': indices,
            'regions': attrs['_REGION'].reshape(-1), 'leftLegWeights': left,
            'floorY': float(doc['extras']['canonicalFloorY']),
            'canonicalHeight': float(doc['extras']['canonicalHeightMeters']),
            'measuredCanonicalHeight': float(np.ptp(positions[:, 1])),
            'canonicalBones': bones,
            'authoredWrapperScale': doc['nodes'][0].get('scale', [1, 1, 1]),
            'defaultMorphs': morphs or {}}


def leg_faces(model, clothed=False):
    idx, p = model['triangles'], model['positions']
    # Labels select the anatomical left leg. Check its positive-x centre as a
    # whole: dropping each negative-x face would truncate a thick medial thigh.
    leg = np.all(model['leftLegWeights'][idx] > .99, axis=1)
    assert float(p[idx[leg], 0].mean()) > 0
    allowed = [0, 3, 8] + ([2] if clothed else [])
    region = np.all(np.isin(model['regions'][idx], allowed), axis=1)
    return idx[leg & region]


def section(model, y, height, clothed=False):
    p = model['positions']
    faces = leg_faces(model, clothed)
    tri = p[faces]
    tri = tri[(tri[:, :, 1].min(axis=1) <= y + 1e-10) &
              (tri[:, :, 1].max(axis=1) >= y - 1e-10)]
    points = []
    for t in tri:
        for a, b in [(t[0], t[1]), (t[1], t[2]), (t[2], t[0])]:
            if abs(a[1] - y) < 1e-9:
                points.append(a)
            if (a[1] < y < b[1]) or (b[1] < y < a[1]):
                points.append(a + (b - a) * ((y - a[1]) / (b[1] - a[1])))
    if not points:
        return None
    points = np.array(points)
    scale = height / model['canonicalHeight']
    extent = np.ptp(points, axis=0) * scale * 100
    return {'canonicalY': round(float(y), 6),
            'worldYcm': round((y - model['floorY']) * scale * 100, 4),
            'widthCm': round(float(extent[0]), 4),
            'depthCm': round(float(extent[2]), 4),
            'intersectedTriangles': len(tri)}


def calf_max(model, height):
    faces = leg_faces(model)
    ys = model['positions'][faces, 1].reshape(-1)
    levels = np.unique(np.concatenate(([.18, .40], ys[(ys > .18) & (ys < .40)])))
    sections = [section(model, float(y), height) for y in levels]
    sections = [s for s in sections if s]
    width = max(sections, key=lambda s: s['widthCm'])
    depth = max(sections, key=lambda s: s['depthCm'])
    return {'widthCm': width['widthCm'], 'depthCm': depth['depthCm'],
            'widthCanonicalY': width['canonicalY'],
            'depthCanonicalY': depth['canonicalY'], 'planesEvaluated': len(sections)}


def eye(model, height):
    p = model['positions']
    selected = p[(model['regions'] == 6) & (p[:, 0] > 0)]
    extent = np.ptp(selected, axis=0) * (height / model['canonicalHeight']) * 100
    return {'widthCm': round(float(extent[0]), 4),
            'heightCm': round(float(extent[1]), 4),
            'method': 'positive-x eye-white region vertex bounding box; front projection, not a readability score'}


def measure(model, height):
    thigh = section(model, .68, height, clothed=True)
    skin_thigh = section(model, .68, height)
    knee, ankle = [section(model, y, height) for y in [.445, .11]]
    calf = calf_max(model, height)
    ratios = {}
    for axis in ['width', 'depth']:
        key = axis + 'Cm'
        ratios[axis + 'AnkleToCalf'] = round(ankle[key] / calf[key], 4)
        ratios[axis + 'CalfToClothedThigh'] = round(calf[key] / thigh[key], 4)
    return {'source': model['path'], 'sha256': model['sha256'],
            'targetHeightMeters': height,
            'canonicalHeightMeters': model['canonicalHeight'],
            'measuredCanonicalHeightMeters': model['measuredCanonicalHeight'],
            'authoredWrapperScale': model['authoredWrapperScale'],
            'scaleApplied': height / model['canonicalHeight'],
            'defaultMorphs': model['defaultMorphs'],
            'thighSkin': skin_thigh, 'thighClothed': thigh,
            'knee': knee, 'calfMaximum': calf, 'ankle': ankle,
            'ratios': ratios, 'eyeWhite': eye(model, height)}


def main():
    result = {'license': 'CC0-1.0',
              'baseCommit': '6806a715a5507a62b6e07193e89c91b2519187be',
              'method': {
                  'space': 'Canonical bind positions plus named morph deltas, uniformly scaled to identical role height in v3 and v4; floor translation does not change dimensions.',
                  'legSelection': 'All triangle vertices have >.99 cumulative LeftUpLeg/LeftLeg/LeftFoot weight; selected leg has positive mean x. Medial faces crossing x=0 are retained to avoid truncation. Footwear, soles, laces and nonleg faces excluded.',
                  'crossSections': 'Exact intersections of indexed triangles with canonical horizontal planes: thigh .68, knee .445, ankle .11 metres.',
                  'thighCaveat': 'No hidden skin thigh exists at .68: thighSkin is null. thighClothed is the exact outer shorts surface and calf/thigh ratios use that disclosed denominator.',
                  'footballCaveat': 'Football calf/ankle include sock thickness and sock trim. Basketball uses exposed skin at the measured calf planes.',
                  'calfMaximum': 'Maximum width/depth over .18..40 canonical metres, evaluated at interval bounds and every selected triangle vertex height. Within each such interval piecewise linear edges make width/depth convex, so an endpoint attains the maximum. The knee at .445 is excluded.',
                  'morphs': 'v4 guard slim=.75, center broad=.75, others neutral. v3 neutral baseline for all roles; both versions use identical target height for each row.',
                  'limits': 'Rest-pose mesh measurements, not clinical anthropometry or proof of readability. Hair excluded from body stature and eye dimensions.'},
              'roles': {}}
    for role, height in ROLES.items():
        baseline = ISLAND / 'assets/athlete-body-v3/models' / ('soccer.glb' if role in ['soccer', 'goalkeeper'] else 'hoops.glb')
        morphs = {'slim': .75} if role == 'guard' else {'broad': .75} if role == 'center' else {}
        v3 = read_glb(baseline)
        v4 = read_glb(HERE / 'runtime' / (role + '.glb'), morphs)
        assert v3['canonicalBones'] == v4['canonicalBones']
        if 'canonicalBonesFromGLBs' not in result:
            result['canonicalBonesFromGLBs'] = v4['canonicalBones']
        result['roles'][role] = {'v3': measure(v3, height), 'v4': measure(v4, height),
                                 'same18BoneRestTransforms': len(v4['canonicalBones']) == 18}
    out = HERE / 'verification/proportions.json'
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(result, indent=2) + '\n')
    for role, data in result['roles'].items():
        summary = {ver: {key: data[ver][key] for key in ['thighClothed', 'knee', 'calfMaximum', 'ankle', 'ratios', 'eyeWhite']} for ver in ['v3', 'v4']}
        print(role, json.dumps(summary, separators=(',', ':')))


if __name__ == '__main__':
    main()
