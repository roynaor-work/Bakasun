"""Recreate all measured replacements locally in one ZIP in this package.

No original file or application reference is changed. Native image decoding only.
"""
import argparse
import csv
import io
import json
import zipfile
from pathlib import Path
from PIL import Image
from audit import BASE, HOME_DIR, ISLAND, collect, rebuild_glb, sha, write_json


def materialize():
    plan = json.loads((HOME_DIR/'verification/plan.json').read_text())
    rows, originals, containers, references = collect()
    by_id = {r['id']:r for r in rows}
    outputs, changes = {}, {}
    with zipfile.ZipFile(HOME_DIR/'candidates.zip') as bundle:
        for entry in plan:
            if by_id[entry['id']]['sha256'] != entry['sha256']:
                raise ValueError('Source changed: '+entry['id'])
            data = bundle.read(entry['artifact'])
            if sha(data) != entry['output_sha256']:raise ValueError('Candidate checksum mismatch')
            if entry['owner']:
                changes.setdefault(entry['owner'],{})[entry['image_index']] = data
            else:
                ext = {'PNG':'.png','JPEG':'.jpg','WEBP':'.webp'}[entry['output_format']]
                path = Path(entry['id']).with_suffix(ext).as_posix()
                if path in outputs and outputs[path] != data:raise ValueError('Output filename collision')
                outputs[path] = data
    measurements = {r['path']:r for r in json.loads((HOME_DIR/'verification/containers.json').read_text())}
    for path, images in changes.items():
        original = (ISLAND/path).read_bytes()
        result = rebuild_glb(original, images)
        m = measurements[path]
        if sha(original) != m['original_sha256'] or sha(result) != m['output_sha256']:
            raise ValueError('GLB checksum mismatch: '+path)
        if m['accepted']:outputs[path] = result
    return outputs


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=HOME_DIR/'replacements.zip')
    args=parser.parse_args()
    target=args.output.resolve()
    if not target.is_relative_to(HOME_DIR) or target.suffix!='.zip':parser.error('Output must be a ZIP inside texture-diet-v1')
    if target==HOME_DIR/'candidates.zip':parser.error('The candidate source archive cannot be overwritten')
    target.parent.mkdir(exist_ok=True,parents=True)
    outputs=materialize()
    pending=target.with_suffix('.pending')
    with zipfile.ZipFile(pending,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for name,data in sorted(outputs.items()):
            info=zipfile.ZipInfo(name,date_time=(2026,12,2,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED
            z.writestr(info,data)
    total=sum(p.stat().st_size for p in HOME_DIR.rglob('*') if p.is_file() and p not in (target,pending)) + pending.stat().st_size
    count=sum(1 for p in HOME_DIR.rglob('*') if p.is_file() and p not in (target,pending))+1
    if total>30_000_000 or count>40:
        pending.unlink()
        raise ValueError(f'Package budget would be exceeded: {count} files, {total} bytes')
    pending.replace(target)
    result={'base_commit':BASE,'archive':target.relative_to(HOME_DIR).as_posix(),
            'files_inside_archive':len(outputs),'unpacked_bytes':sum(map(len,outputs.values())),
            'archive_bytes':target.stat().st_size,'archive_sha256':sha(target.read_bytes())}
    write_json(HOME_DIR/'verification/materialized.json',result)
    print(json.dumps(result,indent=2))


if __name__=='__main__':main()
