"""Offline texture audit: Pillow native codecs, NumPy and SciPy only.

Writes only inside texture-diet-v1; never modifies sources or app manifests.
"""
import argparse
import concurrent.futures
import pickle
import sqlite3
import base64
import csv
import hashlib
import io
import json
import re
import struct
import subprocess
import time
import zipfile
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree

import numpy as np
import scipy
from scipy.ndimage import uniform_filter
from PIL import Image, features
from discover import ROOT, ISLAND, manifest_paths, glb_parts

HOME_DIR = Path(__file__).resolve().parents[1]
BASE = '54a94b1c17751b88581f8c91a0cc8697e1498e49'
RASTER = {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.tif', '.tiff', '.avif'}
VECTOR = {'.svg'}
THRESHOLD = .98


def sha(data):
    return hashlib.sha256(data).hexdigest()


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def write_csv(path, rows):
    keys = list(dict.fromkeys(k for row in rows for k in row))
    with path.open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=keys, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def safe_path(name, relative_to=ISLAND):
    parts = urlsplit(name)
    if parts.scheme or parts.netloc or parts.query or parts.fragment:
        raise ValueError('Only local image paths without URL components are supported')
    path = (relative_to / unquote(parts.path)).resolve()
    if not path.is_relative_to(ISLAND):
        raise ValueError('Path escapes island directory')
    return path


def texture_roles(doc):
    roles = {}
    def assign(index, role):
        texture = doc.get('textures', [])[index]
        image = texture.get('source', texture.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))
        if image is not None:
            roles.setdefault(image, set()).add(role)
    def walk(value, key=''):
        if isinstance(value, dict):
            if key.endswith('Texture') and 'index' in value:
                role = 'color' if key in ('baseColorTexture', 'emissiveTexture') else 'data'
                assign(value['index'], role)
            for k, v in value.items():
                walk(v, k)
        elif isinstance(value, list):
            for v in value:
                walk(v, key)
    walk(doc.get('materials', []))
    return roles


def collect():
    shipped = manifest_paths()
    # Include all assets for coverage, and only manifest-connected design packages.
    names = {p.relative_to(ISLAND).as_posix() for p in (ISLAND / 'assets').rglob('*')
             if p.is_file() and p.suffix.lower() in RASTER | VECTOR | {'.glb', '.gltf'}}
    names |= {n for n in shipped if n.startswith(('assets/', 'design/'))
              and Path(n).suffix.lower() in RASTER | VECTOR | {'.glb', '.gltf'}}
    rows, payloads, containers, references = {}, {}, {}, []
    def image_row(key, data, active, owner='', index='', role='color'):
        if key in rows:
            rows[key]['shipped'] |= active
            if role == 'data': rows[key]['role'] = 'data'
            return
        with Image.open(io.BytesIO(data)) as im:
            rgba = im.convert('RGBA')
            alpha = rgba.getchannel('A').getextrema()
            row = dict(id=key, owner=owner, image_index=index, shipped=active,
                       original_bytes=len(data), width=im.width, height=im.height,
                       format=im.format, mode=im.mode, frames=getattr(im, 'n_frames', 1),
                       alpha_min=alpha[0], alpha_max=alpha[1],
                       redundant_alpha=('A' in im.mode or 'transparency' in im.info) and alpha == (255,255),
                       role=role, sha256=sha(data),
                       pixel_sha256=sha(struct.pack('<II', im.width, im.height) + rgba.tobytes() + im.info.get('icc_profile',b'')),
                       has_icc=bool(im.info.get('icc_profile')), has_exif=bool(im.getexif()))
        rows[key] = row
        payloads[key] = data
    for name in sorted(names):
        p = safe_path(name)
        active = name in shipped
        suffix = p.suffix.lower()
        if suffix in RASTER:
            role = 'data' if re.search(r'(normal|roughness|metallic|occlusion|[-_]orm|[-_]mask|[-_]ao[.\-_])', name, re.I) else 'color'
            image_row(name, p.read_bytes(), active, role=role)
        elif suffix in VECTOR:
            root = ElementTree.fromstring(p.read_bytes())
            rows[name] = dict(id=name, owner='', image_index='', shipped=active,
                              original_bytes=p.stat().st_size, width=root.get('width', ''),
                              height=root.get('height', ''), viewBox=root.get('viewBox', ''),
                              format='SVG', mode='vector', sha256=sha(p.read_bytes()),
                              recommendation='keep_vector', output_bytes=p.stat().st_size,
                              saved_bytes=0, ssim='not_rasterized')
        elif suffix == '.glb':
            data = p.read_bytes()
            doc, chunks = glb_parts(data)
            binary = next((b for k, b in chunks if k == 0x004E4942), b'')
            roles = texture_roles(doc)
            containers[name] = dict(bytes=len(data), images=len(doc.get('images', [])),
                                    shipped=active, sha256=sha(data))
            for i, image in enumerate(doc.get('images', [])):
                role = 'data' if 'data' in roles.get(i, set()) else 'color'
                if 'bufferView' in image:
                    view = doc['bufferViews'][image['bufferView']]
                    if view.get('buffer', 0) != 0: raise ValueError('External image buffer')
                    start = view.get('byteOffset', 0)
                    image_row(f'{name}#image={i}', binary[start:start+view['byteLength']],
                              active, name, i, role)
                elif image.get('uri', '').startswith('data:'):
                    header, content = image['uri'].split(',', 1)
                    if not header.endswith(';base64'): raise ValueError('Unsupported data URI')
                    image_row(f'{name}#image={i}', base64.b64decode(content), active, name, i, role)
                else:
                    target = safe_path(image['uri'], p.parent)
                    key = target.relative_to(ISLAND).as_posix()
                    literal_key = key
                    override = ''
                    if not target.is_file() and name.startswith(('assets/hoops-v241/body/', 'assets/soccer-v24/body/')) and target.name == 'athlete-atlas.png':
                        # Explicit URL remaps in the pinned runtime; no general missing-file guess.
                        runtime = 'minigames/hoops-body-v2.mjs' if '/hoops-' in '/'+name else 'minigames/athlete-body-v2.mjs'
                        code = (ISLAND/runtime).read_text()
                        if 'setURLModifier' not in code or 'V22_BASE' not in code or '../assets/athlete-body-v22/' not in (ISLAND/'minigames/athlete-body-v22.mjs').read_text():
                            raise ValueError('Pinned runtime URL remap changed')
                        target = ISLAND/'assets/athlete-body-v22/textures/athlete-atlas.png'
                        key = target.relative_to(ISLAND).as_posix()
                        override = runtime
                    references.append(dict(owner=name, image_index=i, literal_target=literal_key,
                                           target=key, runtime_override=override, shipped=active,
                                           exists=target.is_file(), manifest=key in shipped))
                    if target.is_file():
                        image_row(key, target.read_bytes(), key in shipped, role=role)
        else:
            raise ValueError('glTF JSON coverage must be implemented before continuing')
    return list(rows.values()), payloads, containers, references


class SSIM:
    """Wang SSIM, uniform 7x7 windows, sample covariance, encoded 8-bit RGB.

    Minimum mean channel SSIM across raw RGBA and black/white composites.
    Resize candidates are reconstructed to ORIGINAL dimensions before scoring.
    """
    def __init__(self, source):
        self.source = source.convert('RGBA')
        arr = np.asarray(self.source, dtype=np.float64)
        self.channels = [arr[:, :, c] for c in range(4)]
        self.alpha = arr[:, :, 3:4] / 255
        if np.min(self.alpha) < 1:
            for bg in (0, 255):
                composite = arr[:, :, :3] * self.alpha + bg * (1-self.alpha)
                self.channels.extend(composite[:, :, c] for c in range(3))
        self.size = min(7, source.width, source.height)
        if self.size % 2 == 0: self.size -= 1
        self.size = max(1, self.size)
        n = self.size**2
        self.cov = n/(n-1) if n > 1 else 1
        self.stats = []
        for a in self.channels:
            mean = uniform_filter(a, size=self.size)
            var = self.cov * (uniform_filter(a*a, size=self.size) - mean*mean)
            self.stats.append((a, mean, var))

    def measure(self, decoded, reject_below=None):
        self.last_exact = True
        if decoded.size != self.source.size:
            decoded = decoded.resize(self.source.size, Image.Resampling.LANCZOS)
        if decoded.convert('RGBA').tobytes() == self.source.tobytes(): return 1.0
        b = np.asarray(decoded.convert('RGBA'), dtype=np.float64)
        channels = [b[:, :, c] for c in range(4)]
        if len(self.channels) > 4:
            alpha = b[:, :, 3:4]/255
            for bg in (0,255):
                composite = b[:, :, :3]*alpha + bg*(1-alpha)
                channels.extend(composite[:, :, c] for c in range(3))
        scores = []
        pad = self.size//2
        for (a, ua, va), bb in zip(self.stats, channels):
            ub = uniform_filter(bb, size=self.size)
            vb = self.cov*(uniform_filter(bb*bb, size=self.size)-ub*ub)
            vab = self.cov*(uniform_filter(a*bb, size=self.size)-ua*ub)
            s = ((2*ua*ub+6.5025)*(2*vab+58.5225))/((ua*ua+ub*ub+6.5025)*(va+vb+58.5225))
            scores.append(float((s[pad:-pad,pad:-pad] if pad else s).mean()))
            if reject_below is not None and scores[-1] < reject_below and len(scores) < len(channels):
                self.last_exact = False
                return min(scores)
        return min(scores)


def encode(im, fmt, quality=None, lossless=False):
    buf = io.BytesIO()
    opts = dict(icc_profile=im.info['icc_profile']) if im.info.get('icc_profile') else {}
    if fmt == 'WEBP': opts.update(method=4, lossless=lossless, exact=True, quality=(quality or 60) if lossless else (quality or 100))
    elif fmt == 'JPEG': opts.update(quality=quality, subsampling=0, optimize=True)
    elif fmt == 'PNG': opts.update(optimize=True)
    im.save(buf, format=fmt, **opts)
    return buf.getvalue()


def optimize(row, data):
    im = Image.open(io.BytesIO(data))
    im.load()
    if row['frames'] > 1 or row['has_exif']:
        return data, [], dict(recommendation='keep_animation_or_exif', ssim=1.0, output_format=im.format,
                            output_width=im.width, output_height=im.height)
    opaque = row['alpha_min'] == 255
    original = im.convert('RGB' if opaque else 'RGBA')
    original.info = im.info.copy()
    scorer = SSIM(original)
    attempts = []
    best = data
    choice = dict(recommendation='keep_original', ssim=1.0, output_format=im.format,
                  output_width=im.width, output_height=im.height, quality='', scale=1)
    # Data maps remain pixel-exact and same size to protect normal vectors and masks.
    for scale in ([1] if row['role']=='data' else [1, .75, .5]):
        variant = original if scale == 1 else original.resize((max(1,round(im.width*scale)),max(1,round(im.height*scale))),Image.Resampling.LANCZOS)
        recipes = [('WEBP',None,True),('PNG',None,True)] if scale == 1 else [('WEBP',None,True)]
        if row['role'] != 'data':
            recipes += [('WEBP', q, False) for q in ((100,95,85) if scale == 1 else (95,))]
            if opaque and scale == 1: recipes += [('JPEG',95,False)]
        for fmt, q, lossless in recipes:
            candidate = encode(variant,fmt,q,lossless)
            # Measure every attempted recipe, including rejected and non-saving ones.
            with Image.open(io.BytesIO(candidate)) as decoded:
                score = scorer.measure(decoded, reject_below=THRESHOLD)
            accepted = score >= THRESHOLD and len(candidate) < len(data)
            if row['role']=='data' and score != 1.0: accepted = False
            name = f'{fmt.lower()}_{"lossless" if lossless else q}_s{scale}'
            attempts.append(dict(recipe=name, bytes=len(candidate), ssim=score,
                                 accepted=accepted, ssim_is_exact=scorer.last_exact, format=fmt, quality=q, scale=scale))
            if accepted and len(candidate) < len(best):
                best = candidate
                choice = dict(recommendation=name,ssim=score,output_format=fmt,
                              output_width=variant.width,output_height=variant.height,quality=q,scale=scale)
    return best, attempts, choice


def normalize_cache(row, original_data, cached):
    if not cached[1]: return cached
    # A resumable run uses exactly the same bounded recipe set as a fresh run.
    # This also migrates earlier experimental recipe grids without rescoring.
    allowed={'webp_lossless_s1','png_lossless_s1'}
    if row['role']!='data':
        allowed |= {'webp_100_s1','webp_95_s1','webp_85_s1','webp_lossless_s0.75',
                    'webp_95_s0.75','webp_lossless_s0.5','webp_95_s0.5'}
        if row['alpha_min']==255:allowed.add('jpeg_95_s1')
    attempts=[dict(a,ssim_is_exact=a.get('ssim_is_exact',True)) for a in cached[1] if a['recipe'] in allowed]
    passing=[a for a in attempts if a['accepted']]
    if not passing:
        return original_data,attempts,dict(recommendation='keep_original',ssim=1.0,
            output_format=row['format'],output_width=row['width'],output_height=row['height'],quality='',scale=1)
    best=min(passing,key=lambda a:a['bytes'])
    if len(attempts)==len(cached[1]) and cached[2]['recommendation']==best['recipe']:
        return cached[0],attempts,cached[2]
    im=Image.open(io.BytesIO(original_data));im.load()
    converted=im.convert('RGB' if row['alpha_min']==255 else 'RGBA');converted.info=im.info.copy()
    size=(max(1,round(im.width*best['scale'])),max(1,round(im.height*best['scale'])))
    if best['scale']!=1:converted=converted.resize(size,Image.Resampling.LANCZOS)
    data=encode(converted,best['format'],best['quality'],'lossless' in best['recipe'])
    if len(data)!=best['bytes']:raise ValueError('Cached codec result changed')
    return data,attempts,dict(recommendation=best['recipe'],ssim=best['ssim'],output_format=best['format'],
        output_width=size[0],output_height=size[1],quality=best['quality'],scale=best['scale'])


def rebuild_glb(original, changes):
    """Replace only image spans. Preserve geometry bytes and adjust known offsets.

    Supports plain glTF buffers, Draco views and EXT_meshopt_compression offsets;
    refuses overlaps and unknown offset-bearing extensions rather than guessing.
    """
    doc, chunks = glb_parts(original)
    binary = next((b for k,b in chunks if k == 0x004E4942), b'')
    replacements = {}
    uri_changes = {}
    for index, data in changes.items():
        image = doc['images'][index]
        fmt = Image.open(io.BytesIO(data)).format
        mime = {'PNG':'image/png','JPEG':'image/jpeg','WEBP':'image/webp'}[fmt]
        if 'bufferView' in image:
            vi = image['bufferView']; v = doc['bufferViews'][vi]
            start = v.get('byteOffset',0); end = start+v['byteLength']
            if vi in replacements and replacements[vi][2] != data: raise ValueError('Shared image view conflict')
            replacements[vi] = (start,end,data)
        else:
            uri_changes[index] = f'data:{mime};base64,' + base64.b64encode(data).decode()
        image['mimeType'] = mime
        if fmt == 'WEBP':
            for texture in doc.get('textures',[]):
                old = texture.get('extensions',{}).get('EXT_texture_webp',{}).get('source',texture.get('source'))
                if old == index:
                    texture.setdefault('extensions',{})['EXT_texture_webp'] = {'source':index}
                    texture.pop('source',None)
            for field in ('extensionsUsed','extensionsRequired'):
                if 'EXT_texture_webp' not in doc.setdefault(field,[]):doc[field].append('EXT_texture_webp')
        else:
            # Remove stale WebP routing when a smaller PNG/JPEG replaces a WebP image.
            for texture in doc.get('textures',[]):
                ext = texture.get('extensions',{})
                if ext.get('EXT_texture_webp',{}).get('source') == index:
                    texture['source'] = index; del ext['EXT_texture_webp']
                    if not ext:texture.pop('extensions',None)
    if not any('EXT_texture_webp' in t.get('extensions',{}) for t in doc.get('textures',[])):
        for field in ('extensionsUsed','extensionsRequired'):
            if 'EXT_texture_webp' in doc.get(field,[]):doc[field].remove('EXT_texture_webp')
            if field in doc and not doc[field]:del doc[field]
    for i, uri in uri_changes.items(): doc['images'][i]['uri'] = uri
    spans = sorted(replacements.values())
    def mapped(offset):
        delta = 0
        for start,end,data in spans:
            if offset >= end: delta += (len(data)+3)//4*4-(end-start)
            elif offset > start: raise ValueError('Offset inside replaced image')
        return offset+delta
    # Existing image views need not have padded byteLength. Consume only image
    # bytes; padding is included in the replacement delta to retain 4-byte alignment.
    for vi,(start,end,data) in replacements.items():
        if start % 4: raise ValueError('Unaligned image view')
        pad = (-end)%4
        if binary[end:end+pad] != b'\0'*pad: raise ValueError('Nonzero image padding')
        replacements[vi]=(start,end+pad,data)
    spans=sorted(replacements.values())
    for a,b in zip(spans,spans[1:]):
        if a[1]>b[0]:raise ValueError('Overlapping images')
    for i,v in enumerate(doc.get('bufferViews',[])):
        if v.get('buffer',0)==0:
            start=v.get('byteOffset',0);end=start+v['byteLength']
            if i not in replacements and any(start<e and end>s for s,e,_ in spans):raise ValueError('Image overlaps another bufferView')
            v['byteOffset']=mapped(start)
            if i in replacements:v['byteLength']=len(replacements[i][2])
        for key,ext in v.get('extensions',{}).items():
            if key=='EXT_meshopt_compression' and ext.get('buffer',0)==0:
                start=ext.get('byteOffset',0);end=start+ext['byteLength']
                if any(start<e and end>s for s,e,_ in spans):raise ValueError('Image overlaps meshopt stream')
                ext['byteOffset']=mapped(start)
            elif key!='EXT_meshopt_compression' and 'byteOffset' in ext:raise ValueError('Unknown offset extension')
    newbin=bytearray();cursor=0
    for start,end,data in spans:
        newbin.extend(binary[cursor:start]);newbin.extend(data);newbin.extend(b'\0'*((-len(data))%4));cursor=end
    newbin.extend(binary[cursor:])
    if spans:doc['buffers'][0]['byteLength']=len(newbin)
    j=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode();j+=b' '*((-len(j))%4)
    out=struct.pack('<II',len(j),0x4E4F534A)+j
    for kind,chunk in chunks:
        b=bytes(newbin) if kind==0x004E4942 else chunk
        out+=struct.pack('<II',len(b),kind)+b
    return struct.pack('<4sII',b'glTF',2,len(out)+12)+out


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    if subprocess.check_output(['git','rev-parse',f'{BASE}^{{commit}}'],cwd=ROOT,text=True).strip()!=BASE:raise ValueError('Missing base')
    # Pin source content, even when this tool runs on a descendant commit.
    changed=subprocess.check_output(['git','diff',BASE,'--name-only','--','workout/island'],cwd=ROOT,text=True).splitlines()
    if any(not n.startswith('workout/island/design/texture-diet-v1/') for n in changed):raise ValueError('App differs from pinned base')
    start=time.monotonic();rows,payloads,containers,refs=collect()
    verification=HOME_DIR/'verification';verification.mkdir(exist_ok=True)
    chosen={};attempt_rows=[];cache={}
    # A payload used by any data-map consumer inherits the stricter lossless policy.
    data_hashes={r['sha256'] for r in rows if r.get('role')=='data' and r['shipped']}
    shipped_raster=[r for r in rows if r['shipped'] and r['format']!='SVG']
    db=sqlite3.connect(HOME_DIR/'.audit-cache.sqlite')
    db.execute('CREATE TABLE IF NOT EXISTS results (key TEXT PRIMARY KEY, value BLOB)')
    work={}
    for row in shipped_raster:
        key=(row['sha256'],'data' if row['sha256'] in data_hashes else row['role'])
        work.setdefault(key,dict(row,role=key[1]))
    pending={}
    with concurrent.futures.ProcessPoolExecutor(max_workers=4) as pool:
        for key,row in work.items():
            saved=db.execute('SELECT value FROM results WHERE key=?',('|'.join(key),)).fetchone()
            if saved:cache[key]=normalize_cache(row,payloads[row['id']],pickle.loads(saved[0]))
            else:pending[pool.submit(optimize,row,payloads[row['id']])]=key
        for number,future in enumerate(concurrent.futures.as_completed(pending),1):
            key=pending[future];cache[key]=future.result()
            db.execute('INSERT OR REPLACE INTO results VALUES (?,?)',('|'.join(key),pickle.dumps(cache[key])))
            db.commit()
            if number%10==0:print(f'{number}/{len(pending)} unique payloads, {time.monotonic()-start:.1f}s',flush=True)
    db.close()
    for row in shipped_raster:
        key=(row['sha256'],'data' if row['sha256'] in data_hashes else row['role'])
        data,attempts,choice=cache[key]
        row.update(choice,output_bytes=len(data),saved_bytes=row['original_bytes']-len(data),
                   output_sha256=sha(data),effective_role=key[1])
        for attempt in attempts:attempt_rows.append(dict(id=row['id'],selected=attempt['recipe']==choice['recommendation'],**attempt))
        chosen[row['id']]=data
    for row in rows:
        if not row['shipped']:row.update(recommendation='outside_offline_set',saved_bytes=0,output_bytes=row['original_bytes'],ssim='not_tested')
    # Duplicate savings stay separate from independently measured codec savings.
    groups={}
    for r in shipped_raster:groups.setdefault(r['pixel_sha256'],[]).append(r)
    for r in rows:
        if r['shipped'] and r['format']=='SVG':groups.setdefault('svg:'+r['sha256'],[]).append(r)
    duplicates=[]
    for group in groups.values():
        if len(group)>1:
            canonical=min(group,key=lambda r:(r['output_bytes'],r['id']))
            for r in group:
                r['duplicate_of']='' if r is canonical else canonical['id']
            duplicates.append(dict(kind='svg_bytes' if canonical['format']=='SVG' else 'raster_pixels',canonical=canonical['id'],members=[r['id'] for r in group],
                                   original_duplicate_bytes=sum(r['original_bytes'] for r in group if r is not canonical),
                                   additional_payload_upper_bound=sum(r['output_bytes'] for r in group if r is not canonical)))
    outputs={};container_results=[]
    for r in shipped_raster:
        if not r['owner'] and r['saved_bytes']>0:
            ext={'PNG':'.png','JPEG':'.jpg','WEBP':'.webp'}[r['output_format']]
            outputs['files/'+str(Path(r['id']).with_suffix(ext))]=chosen[r['id']]
    for name,meta in containers.items():
        if not meta['shipped']:continue
        changes={r['image_index']:chosen[r['id']] for r in shipped_raster if r['owner']==name and r['saved_bytes']>0}
        if not changes:continue
        original=(ISLAND/name).read_bytes()
        candidate=rebuild_glb(original,changes)
        accepted=len(candidate)<len(original)
        before_doc,before_chunks=glb_parts(original)
        after_doc,after_chunks=glb_parts(candidate)
        binary_before=sum(len(b) for k,b in before_chunks if k==0x004E4942)
        binary_after=sum(len(b) for k,b in after_chunks if k==0x004E4942)
        image_saving=sum(len(payloads[f'{name}#image={i}'])-len(data) for i,data in changes.items())
        container_results.append(dict(path=name,original_bytes=len(original),output_bytes=len(candidate),
                                      image_payload_saved_bytes=image_saving,
                                      binary_saved_bytes=binary_before-binary_after,
                                      metadata_saved_bytes=(len(original)-len(candidate))-(binary_before-binary_after),
                                      saved_bytes=max(0,len(original)-len(candidate)),accepted=accepted,
                                      original_sha256=sha(original),output_sha256=sha(candidate)))
        if accepted:outputs['files/'+name]=candidate
    # Retain compressed texture payloads, not repeated model geometry, in one artifact.
    archive=HOME_DIR/'candidates.zip'
    unique={}
    for r in shipped_raster:
        if r['saved_bytes']>0:
            data=chosen[r['id']]; ext={'PNG':'.png','JPEG':'.jpg','WEBP':'.webp'}[r['output_format']]
            unique[sha(data)+ext]=data
            r['artifact']='textures/'+sha(data)+ext
    with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for name,data in sorted(unique.items()):
            info=zipfile.ZipInfo('textures/'+name,date_time=(2026,12,2,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED
            z.writestr(info,data)
    manifest=manifest_paths()
    standalone=sum(r['saved_bytes'] for r in shipped_raster if not r['owner'])
    glb_savings=sum(r['saved_bytes'] for r in container_results)
    baseline=sum((ISLAND/n).stat().st_size for n in manifest if (ISLAND/n).is_file())
    assets_baseline=sum((ISLAND/n).stat().st_size for n in manifest if n.startswith(('assets/','design/')) and (ISLAND/n).is_file())
    raw_manifest=json.loads((ISLAND/'offline-manifest.json').read_text())
    game_paths=set().union(*map(set,raw_manifest['games'].values()))
    game_bytes=sum((ISLAND/n).stat().st_size for n in game_paths if n and (ISLAND/n).is_file())
    game_saving=sum(r['saved_bytes'] for r in shipped_raster if not r['owner'] and r['id'] in game_paths)
    game_saving+=sum(r['saved_bytes'] for r in container_results if r['path'] in game_paths)
    summary=dict(base_commit=BASE,release=json.loads((ISLAND/'release.json').read_text())['version'],
                 pillow=Image.__version__,numpy=np.__version__,scipy=scipy.__version__,
                 codecs={k:features.version(k) for k in ['webp','jpg','zlib']},threshold=THRESHOLD,
                 manifest_paths=len(manifest),manifest_bytes=baseline,assets_design_bytes=assets_baseline,
                 budget_games_bytes=game_bytes,budget_games_saved_bytes=game_saving,
                 budget_games_mib=game_bytes/1_048_576,budget_games_after_mib=(game_bytes-game_saving)/1_048_576,
                 inventory_rows=len(rows),shipped_raster=len(shipped_raster),shipped_svg=sum(r['shipped'] and r['format']=='SVG' for r in rows),
                 raster_original_bytes=sum(r['original_bytes'] for r in shipped_raster),
                 raster_payload_saved_bytes=sum(r['saved_bytes'] for r in shipped_raster),
                 standalone_saved_bytes=standalone,glb_saved_bytes=glb_savings,total_saved_bytes=standalone+glb_savings,
                 saved_percent_manifest=100*(standalone+glb_savings)/baseline,
                 saved_percent_assets_design=100*(standalone+glb_savings)/assets_baseline,
                 generated_files=len(outputs),archive_bytes=archive.stat().st_size,
                 duplicate_groups=len(duplicates),duplicate_payload_upper_bound=sum(g['additional_payload_upper_bound'] for g in duplicates),
                 recipes=len(attempt_rows),unique_payloads=len(cache),unique_recipes=sum(len(v[1]) for v in cache.values()),rejected_ssim=sum(a['ssim']<THRESHOLD for a in attempt_rows),
                 changed_raster=sum(r['saved_bytes']>0 for r in shipped_raster),
                 smallest_accepted_ssim=min(r['ssim'] for r in shipped_raster if r['saved_bytes']>0),
                 cache_hits=len(work)-len(pending),cache_misses=len(pending),seconds=round(time.monotonic()-start,2))
    write_csv(verification/'inventory.csv',rows);write_csv(verification/'trials.csv',attempt_rows)
    write_json(verification/'summary.json',summary);write_json(verification/'containers.json',container_results)
    write_json(verification/'duplicates.json',duplicates);write_json(verification/'references.json',refs)
    write_json(verification/'plan.json',[r for r in shipped_raster if r['saved_bytes']>0])
    (HOME_DIR/'.audit-cache.sqlite').unlink(missing_ok=True)
    print(json.dumps(summary,indent=2))


if __name__=='__main__':main()
