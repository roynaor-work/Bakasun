#!/usr/bin/env python3
"""Build the CC0 v5 GLBs offline from the pinned, read-only v4 generator."""

import hashlib
import json
from pathlib import Path
import subprocess
import sys
from types import ModuleType

import numpy as np

sys.dont_write_bytecode = True
PACKAGE = Path(__file__).resolve().parents[1]
REPO = PACKAGE.parents[3]
BASE = 'c59996e92114cbe2f5d1d7dae6c311126e6bef71'
V4 = 'acc90c1da8485b26e8f7ef94063be3d97a4bfba4'
SOURCE = 'workout/island/design/athlete-body-v4/tools/build.py'


def load_builder():
    source = subprocess.check_output(['git', 'show', f'{V4}:{SOURCE}'], cwd=REPO)
    builder = ModuleType('athlete_v4_builder')
    # Repository paths resolve against this package. The original entry point
    # stays inert, and we never write to the reference branch or source tree.
    builder.__file__ = __file__
    exec(compile(source, f'{V4}:{SOURCE}', 'exec'), vars(builder))
    return builder


v4 = load_builder()
v3 = v4.v
original_document = v4.document
original_shoe = v3.shoe


def hand(mesh, side, glove_seg=100):
    """One continuous, slightly curled palm with a rounded thumb shoulder."""
    joint = 'LeftHand' if side > 0 else 'RightHand'
    size = 1.12 if v4.KEEPER else 1.0
    rings = []
    for y, curl, z, thickness, width, contour in [
        (.807, 0, 0, .021, .026, 2.3),
        (.783, 0, .003, .023, .031, 2.5),
        (.754, -.001, .006, .023, .043, 2.6),
        (.721, -.005, .002, .021, .045, 2.8),
        (.678, -.014, -.004, .019, .039, 2.6),
        (.653, -.020, -.006, .015, .029, 2.4),
        (.641, -.021, -.006, .008, .015, 2.0),
    ]:
        rings.append(dict(c=(side * (.16 + curl * size), .79 + (y - .79) * size, z * size),
                          a=thickness * size, b=width * size, n=contour))
    v3.add_lofts(mesh, rings, 10, lambda *_: v3.R_SKIN,
                 lambda p: {joint: 1.0}, seg=glove_seg, cap_start=v3.R_SKIN, cap_end=v3.R_SKIN)


def shoe(mesh, side, mirror, sport):
    """Orient the heel and toe caps outward without moving a shoe vertex."""
    first = len(mesh.T)
    original_shoe(mesh, side, mirror, sport)
    for i in range(first, len(mesh.T)):
        a, b, c, region = mesh.T[i]
        if region != v3.R_SHOE:
            continue
        p, q, r = (mesh.P[index] for index in (a, b, c))
        if abs(p[2] - q[2]) < 1e-10 and abs(p[2] - r[2]) < 1e-10 and (
                abs(p[2] + .072) < 1e-10 or abs(p[2] - .224) < 1e-10):
            signed_z = np.cross(q - p, r - p)[2]
            if signed_z * p[2] < 0:
                mesh.T[i] = (a, c, b, region)


def shoe_support(full, lod, ibm):
    """Foot-local support points. Retain all rigid points from both mesh LODs."""
    inverse = np.frombuffer(ibm, dtype='<f4').reshape(18, 4, 4).transpose(0, 2, 1)
    result = {}
    for side in ['Left', 'Right']:
        joint = v3.BI[side + 'Foot']
        samples = []
        for mesh in (full, lod):
            rigid = (mesh['joints'][:, 0] == joint) & (mesh['weights'][:, 0] == 1)
            points = mesh['pos'][rigid]
            samples.append(points @ inverse[joint, :3, :3].T + inverse[joint, :3, 3])
        points = np.unique(np.round(np.concatenate(samples), 7), axis=0)
        if len(points) < 20:
            raise ValueError(f'Missing rigid shoe points for {side}')
        result[side] = [round(float(value), 7) for value in points.ravel()]
    return result


def document(buffer, nodes, meshes, roots):
    data = original_document(buffer, nodes, meshes, roots)
    data['asset']['generator'] = 'Original athlete-body-v5 offline CC0 builder'
    if len(meshes) == 2:
        data['scenes'][0]['extras'] = {'shoeSupport': support}
    return data


v3.hand = hand
v3.shoe = shoe
v4.document = document


def main():
    global support
    v4.OUT.mkdir(exist_ok=True)
    template, ibm = v3.read_template()
    shapes, models = {}, []
    for role in v4.HEIGHTS:
        sport = 'soccer' if role in ('soccer', 'goalkeeper') else 'hoops'
        keeper = role == 'goalkeeper'
        key = (sport, keeper)
        if key not in shapes:
            shapes[key] = tuple(v4.body(sport, quality, keeper) for quality in ('full', 'lod'))
        full, lod = shapes[key]
        support = shoe_support(full, lod, ibm)
        model = v4.write_body(role, full, lod, template, ibm)
        model['supportPointsPerFoot'] = {side: len(points) // 3 for side, points in support.items()}
        models.append(model)
    hair = v4.write_hair()
    for model in models:
        for field, src, limit in [('full', 'full', 6000), ('lod', 'lod', 2500)]:
            count = model[src + 'Triangles'] + max(style[src + 'Triangles'] for style in hair)
            if count > limit:
                raise ValueError(f'{model["id"]}/{field} has {count} triangles')
            model[field + 'WithLargestHair'] = count
    manifest = dict(version='athlete-body-v5', license='CC0-1.0', sourceCommit=BASE,
                    referenceV4=V4, canonicalBones=v3.BONES,
                    supportPointSpace='bone-local canonical metres', models=models,
                    hair=hair, hairFile='runtime/hair.glb',
                    hairSha256=hashlib.sha256((v4.OUT / 'hair.glb').read_bytes()).hexdigest(),
                    morphs=['slim', 'broad', 'athletic'])
    (PACKAGE / 'body-manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')


if __name__ == '__main__':
    main()
