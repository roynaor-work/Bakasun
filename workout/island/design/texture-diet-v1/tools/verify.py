"""Re-decode every accepted texture and check every rebuilt GLB without WASM."""
import io
import json
import subprocess
import time
import zipfile
from pathlib import Path
from PIL import Image
from audit import BASE, ROOT, HOME_DIR, ISLAND, SSIM, collect, glb_parts, sha, write_json
from materialize import materialize


def view_bytes(doc, chunks, index):
    view=doc['bufferViews'][index]
    binary=next(b for k,b in chunks if k==0x004E4942)
    start=view.get('byteOffset',0)
    return binary[start:start+view['byteLength']]


def main():
    start=time.monotonic()
    plan=json.loads((HOME_DIR/'verification/plan.json').read_text())
    rows,originals,_,references=collect()
    inventory={r['id']:r for r in rows}
    scores={};verified=[]
    with zipfile.ZipFile(HOME_DIR/'candidates.zip') as z:
        if z.testzip() is not None:raise ValueError('ZIP CRC failed')
        for row in plan:
            original=originals[row['id']];candidate=z.read(row['artifact'])
            assert sha(original)==row['sha256']
            assert sha(candidate)==row['output_sha256']
            assert len(candidate)==row['output_bytes']<len(original)
            key=(sha(original),sha(candidate))
            if key not in scores:
                scores[key]=SSIM(Image.open(io.BytesIO(original))).measure(Image.open(io.BytesIO(candidate)))
            score=scores[key]
            assert score>=.98 and abs(score-row['ssim'])<1e-12,(row['id'],score,row['ssim'])
            if row['effective_role']=='data':assert score==1
            with Image.open(io.BytesIO(candidate)) as im:
                assert im.size==(row['output_width'],row['output_height'])
                assert im.format==row['output_format']
            verified.append(dict(id=row['id'],ssim=score,bytes=len(candidate)))
    outputs=materialize()
    preserved_views=preserved_streams=0;models=0
    for name,data in outputs.items():
        if not name.endswith('.glb'):continue
        old,oc=glb_parts((ISLAND/name).read_bytes());new,nc=glb_parts(data)
        image_views={im['bufferView'] for im in old.get('images',[]) if 'bufferView' in im}
        for i,view in enumerate(old.get('bufferViews',[])):
            if i not in image_views and view.get('buffer',0)==0:
                assert view_bytes(old,oc,i)==view_bytes(new,nc,i),(name,i)
                preserved_views+=1
            ext=view.get('extensions',{}).get('EXT_meshopt_compression')
            if ext and ext.get('buffer',0)==0:
                ne=new['bufferViews'][i]['extensions']['EXT_meshopt_compression']
                ob=next(b for k,b in oc if k==0x004E4942);nb=next(b for k,b in nc if k==0x004E4942)
                assert ob[ext.get('byteOffset',0):ext.get('byteOffset',0)+ext['byteLength']]==nb[ne.get('byteOffset',0):ne.get('byteOffset',0)+ne['byteLength']]
                preserved_streams+=1
        # No scene, animation, accessor, skin or material semantics were rewritten.
        for key in set(old)|set(new):
            if key not in {'images','textures','bufferViews','buffers','extensionsUsed','extensionsRequired'}:
                assert old.get(key)==new.get(key),(name,key)
        def resolved_source(texture):
            return texture.get('extensions',{}).get('EXT_texture_webp',{}).get('source',texture.get('source'))
        assert len(old.get('textures',[]))==len(new.get('textures',[]))
        for ot,nt in zip(old.get('textures',[]),new.get('textures',[])):
            assert resolved_source(ot)==resolved_source(nt),(name,'texture source index changed')
            assert ot.get('sampler')==nt.get('sampler'),(name,'sampler changed')
        for i,img in enumerate(new.get('images',[])):
            if 'bufferView' in img:
                image=view_bytes(new,nc,img['bufferView'])
                decoded=Image.open(io.BytesIO(image));decoded.load()
                assert {'WEBP':'image/webp','PNG':'image/png','JPEG':'image/jpeg'}[decoded.format]==img['mimeType']
        models+=1
    diff=subprocess.check_output(['git','diff',BASE,'--name-status'],cwd=ROOT,text=True).splitlines()
    for line in diff:
        state,path=line.split('\t',1)
        assert state=='A' and path.startswith('workout/island/design/texture-diet-v1/'),line
    untracked=subprocess.check_output(['git','ls-files','--others','--exclude-standard'],cwd=ROOT,text=True).splitlines()
    assert all(p.startswith('workout/island/design/texture-diet-v1/') for p in untracked),untracked
    measurements=json.loads((HOME_DIR/'verification/summary.json').read_text())
    saving=0
    for name,data in outputs.items():
        if name.endswith('.glb'):saving+=(ISLAND/name).stat().st_size-len(data)
    saving+=measurements['standalone_saved_bytes']
    assert saving==measurements['total_saved_bytes']
    result=dict(base_commit=BASE,accepted_textures=len(verified),unique_comparisons=len(scores),
                minimum_ssim=min(v['ssim'] for v in verified),rebuilt_models=models,
                preserved_nonimage_views=preserved_views,preserved_meshopt_streams=preserved_streams,
                total_saved_bytes=saving,missing_local_references=[r for r in references if r['shipped'] and not r['exists']],
                scope_diff='only additions in allowed package',seconds=round(time.monotonic()-start,2),textures=verified)
    write_json(HOME_DIR/'verification/checks.json',result)
    print(json.dumps({k:v for k,v in result.items() if k!='textures'},indent=2))


if __name__=='__main__':main()
