#!/usr/bin/env python3
"""CC0-1.0. Extract pinned canonical motion data using only local Git objects.

No motion is authored, resampled or quantized. JSON floats retain their parsed
binary64 value. Reference GLB channel FLOAT values retain their binary32 value.
The output intentionally contains neither meshes nor third-party runtime code.
"""
import hashlib
import json
import pathlib
import struct
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[1]
REPO = ROOT.parents[3]
BASE = '54a94b1c17751b88581f8c91a0cc8697e1498e49'
FOOT_COMMIT = '8176ebbc4be1604c3d676bd229a5ef7169ecfc9b'
FOOT_PATH = 'workout/island/design/foot-contact-v1/foot-contact.mjs'
SOURCES = [
    ('hoops-locomotion-v2', '0d3c3cfd43bbaf4e609e08dbcac6da5175482d6e'),
    ('hoops-motion-v14', '8650faa60ba23ae1f3e12c9d7ed54cc60e239f3f'),
    ('soccer-animation-v2', '2215b2e8fa4fead5e90bb79b67b0bdfdcae09cd3'),
    ('soccer-clips-v13', BASE),
]
KEEP = ('label', 'category', 'kind', 'role', 'duration', 'durationSeconds',
        'nativeRate', 'frameCount', 'loop', 'rootMotion', 'coreRange', 'core',
        'supports', 'events', 'frames', 'path', 'referenceTravel', 'speed',
        'speedMps', 'cadenceHz', 'strideMeters', 'headingDeltaDegrees',
        'entry', 'exit', 'locomotion', 'transitionContract')


def packed(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'),
                      allow_nan=False).encode('utf-8')


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def git_blob(commit, path):
    return subprocess.check_output(['git', 'show', commit + ':' + path], cwd=REPO)


def raw_record(commit, path, raw, purpose):
    return {'commit': commit, 'path': path, 'sha256': sha(raw),
            'bytes': len(raw), 'purpose': purpose}


def reference_glb(raw, clip_id, skeleton):
    magic, version, length = struct.unpack_from('<III', raw)
    assert magic == 0x46546c67 and version == 2 and length == len(raw)
    offset, doc, binary = 12, None, None
    while offset < length:
        size, kind = struct.unpack_from('<II', raw, offset)
        payload = raw[offset + 8:offset + 8 + size]
        if kind == 0x4e4f534a:
            doc = json.loads(payload)
        elif kind == 0x004e4942:
            binary = payload
        offset += size + 8
    assert doc is not None and binary is not None

    def accessor(index):
        a = doc['accessors'][index]
        view = doc['bufferViews'][a['bufferView']]
        assert a['componentType'] == 5126 and 'sparse' not in a
        components = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = view.get('byteStride', 4 * components)
        return [list(struct.unpack_from('<' + 'f' * components, binary,
                                        start + row * stride))
                for row in range(a['count'])]

    nodes = {n['name']: n for n in doc['nodes'] if 'name' in n}
    parents = {}
    for node in doc['nodes']:
        for child in node.get('children', []):
            parents[doc['nodes'][child].get('name')] = node.get('name')
    for bone in skeleton:
        node = nodes[bone['name']]
        assert node.get('translation', [0, 0, 0]) == bone['rest']
        assert parents.get(bone['name']) == bone['parent']
        assert node.get('rotation', [0, 0, 0, 1]) == [0, 0, 0, 1]

    animation = doc['animations'][0]
    tracks, frame_times = {}, None
    for channel in animation['channels']:
        sampler = animation['samplers'][channel['sampler']]
        assert sampler.get('interpolation', 'LINEAR') == 'LINEAR'
        times = [t[0] for t in accessor(sampler['input'])]
        if frame_times is None:
            frame_times = times
        assert times == frame_times
        node = doc['nodes'][channel['target']['node']]['name']
        tracks[node, channel['target']['path']] = accessor(sampler['output'])
    assert len(tracks) == len(skeleton) + 1
    frames = []
    for index, time in enumerate(frame_times):
        frames.append({'time': time,
                       'hips': tracks['Hips', 'translation'][index],
                       'rotations': {b['name']: tracks[b['name'], 'rotation'][index]
                                     for b in skeleton}})
    extras = animation.get('extras', {})
    return {'id': 'soccer-clips-v13/' + clip_id, 'kit': 'soccer-clips-v13',
            'sourceId': clip_id, 'duration': frame_times[-1],
            'durationSeconds': frame_times[-1], 'nativeRate': 30,
            'frameCount': len(frames), 'loop': extras.get('loop', False),
            'rootMotion': extras.get('rootMotion', False), 'license': 'CC0-1.0',
            'events': extras.get('events', []), 'supports': [], 'frames': frames,
            'supportMetadata': 'No support windows in the source GLB; only original events are retained.',
            'sourceEncoding': 'glTF 2.0 FLOAT LINEAR native channel keys'}


def main():
    raw_sources, clips, derived = [], [], []
    skeleton = None
    for kit, commit in SOURCES:
        prefix = 'workout/island/design/' + kit + '/'
        path = prefix + 'runtime/motions.json'
        raw = git_blob(commit, path)
        source = json.loads(raw)
        if skeleton is None:
            skeleton = source['skeleton']
        assert source['skeleton'] == skeleton, 'Canonical rig differs: ' + kit
        raw_sources.append(raw_record(commit, path, raw, 'motion input'))
        license_path = prefix + 'LICENSES.md'
        raw_sources.append(raw_record(commit, license_path,
                                      git_blob(commit, license_path), 'CC0 evidence'))
        for original in source['clips']:
            clip = {key: original[key] for key in KEEP if key in original}
            clip.update(id=kit + '/' + original['id'], sourceId=original['id'],
                        kit=kit, license='CC0-1.0')
            clip.setdefault('nativeRate', 30)
            clip.setdefault('loop', False)
            clip.setdefault('rootMotion', source.get('rootMotion', False))
            clip.setdefault('supports', [])
            clip.setdefault('events', [])
            assert all(set(f['rotations']) == {b['name'] for b in skeleton}
                       for f in clip['frames'])
            assert clip['nativeRate'] == 30
            clips.append(clip)
            derived.append({'id': clip['id'], 'sourceCommit': commit,
                            'sourcePath': path, 'sha256': sha(packed(clip)),
                            'frames': len(clip['frames']),
                            'supports': len(clip['supports']),
                            'events': len(clip['events']), 'derivation': 'field selection only; no numerical transform'})

    for clip_id in ('run', 'idle_relaxed'):
        path = 'workout/island/design/soccer-clips-v13/runtime/reference/' + clip_id + '.glb'
        raw = git_blob(BASE, path)
        clip = reference_glb(raw, clip_id, skeleton)
        clips.append(clip)
        raw_sources.append(raw_record(BASE, path, raw, 'native FLOAT channel input; no mesh copied'))
        derived.append({'id': clip['id'], 'sourceCommit': BASE, 'sourcePath': path,
                        'sha256': sha(packed(clip)), 'frames': len(clip['frames']),
                        'supports': 0, 'events': len(clip['events']),
                        'derivation': 'native FLOAT channel decoding; no resampling or normalization'})

    payload = {'schemaVersion': 1, 'version': 'motion-blend-v1-sources',
               'baseCommit': BASE, 'license': 'CC0-1.0', 'nativeRate': 30,
               'units': 'meters', 'hipsConvention': 'absolute local Hips translation; canonical rest [0,.86,0]',
               'axes': {'up': '+Y', 'forward': '+Z', 'anatomicalLeft': '+X'},
               'skeleton': skeleton, 'clips': clips}
    output = packed(payload) + b'\n'
    (ROOT / 'sources.json').write_bytes(output)
    foot_raw = git_blob(FOOT_COMMIT, FOOT_PATH)
    (ROOT / 'foot-contact-v1.mjs').write_bytes(foot_raw)
    raw_sources.append(raw_record(FOOT_COMMIT, FOOT_PATH, foot_raw,
                                  'byte-identical pure ESM contact FSM reused as foot-contact-v1.mjs'))
    foot_license_path = 'workout/island/design/foot-contact-v1/LICENSES.md'
    raw_sources.append(raw_record(FOOT_COMMIT, foot_license_path,
                                  git_blob(FOOT_COMMIT, foot_license_path), 'CC0 evidence for reused contact FSM'))
    contexts = []
    for kit, commit, name in (
        ('athlete-body-v5', 'aca7ef59d3938a78a36e3f70d4b92c9db6b566a2', 'runtime/contact-motion.mjs'),
        ('foot-contact-v1', '8176ebbc4be1604c3d676bd229a5ef7169ecfc9b', 'canonical-foot-contact.mjs'),
    ):
        path = 'workout/island/design/' + kit + '/' + name
        contexts.append(raw_record(commit, path, git_blob(commit, path),
                                   'read-only contact-method reference; no asset or source copied'))
    provenance = {'schemaVersion': 1, 'baseCommit': BASE,
                  'extractor': 'tools/extract-sources.py',
                  'offline': True, 'rigComparison': {'bones': 18,
                      'sourceSkeletonsEqual': True, 'referenceGlbRestHierarchyEqual': True,
                      'rigOrAnimationModified': False},
                  'sourceBlobs': raw_sources, 'methodReferences': contexts,
                  'derivedClips': derived,
                  'output': {'path': 'sources.json', 'bytes': len(output),
                             'sha256': sha(output), 'clips': len(clips)},
                  'reusedModules': [{'path': 'foot-contact-v1.mjs',
                      'sourceCommit': FOOT_COMMIT, 'sourcePath': FOOT_PATH,
                      'sha256': sha(foot_raw), 'bytes': len(foot_raw),
                      'license': 'CC0-1.0', 'byteIdentical': True,
                      'derivation': 'verbatim bytes; all FSM thresholds and functions unchanged',
                      'exports': ['FOOT_CONTACT_DEFAULTS', 'createFootContactState',
                                  'solveTwoBoneIK', 'adaptPlaybackRate', 'stepFootContact']}],
                  'omittedFields': ['ball trajectories', 'notes', 'authoring curves', 'actionGeometry',
                                    'mesh', 'skin', 'materials', 'textures'],
                  'referenceSupportPolicy': 'Reference GLBs have no support windows. Empty supports remain empty; events are not converted to invented windows.'}
    (ROOT / 'provenance.json').write_text(json.dumps(provenance, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps(provenance['output']))


if __name__ == '__main__':
    main()
