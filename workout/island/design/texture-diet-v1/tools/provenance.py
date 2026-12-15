"""Index existing local asset notices without downloading or relicensing inputs."""
import csv
from pathlib import Path
from audit import HOME_DIR, ISLAND, write_csv

ALIASES={
 'alien-v24':'alien-fx-v1','alien-v25':'alien-fx-v1',
 'athlete-body-v22':'athlete-body-v2','hoops-tall':'hoops-v7/characters',
 'hoops-v7':'hoops-v7/characters','hoops-v8':'hoops-arena-v8',
 'soccer-v24':'soccer-pitch-v1','hoops-v241':'hoops-v7/characters',
 'alpine-rush':'alpine-v5','alpine-runner-themes-v2':'alpine-runner-themes-v2',
 'racing-environment-v2':'racing-environment-v2',
 'ultra-hub':'screens', 'ultra-fire':'fire-v7',
}


def notices(path):
    found=[]
    original=ISLAND/path.split('#image=')[0]
    for parent in [original.parent,*original.parents]:
        if not parent.is_relative_to(ISLAND):break
        for name in ['LICENSES.md','LICENSE.md','LICENSE.txt','ASSETS.md']:
            p=parent/name
            if p.is_file():found.append(p.relative_to(ISLAND).as_posix())
        if found:break
    parts=Path(path.split('#image=')[0]).parts
    if len(parts)>1 and parts[0]=='assets':
        candidate=ISLAND/'design'/ALIASES.get(parts[1],parts[1])
        for name in ['LICENSES.md','LICENSE.md','LICENSE.txt']:
            p=candidate/name
            if p.is_file():found.append(p.relative_to(ISLAND).as_posix())
    if not found:found=['ASSETS.md']
    return sorted(set(found))


def main():
    with (HOME_DIR/'verification/inventory.csv').open() as f:rows=list(csv.DictReader(f))
    result=[]
    for r in rows:
        if r['shipped']!='True':continue
        docs=notices(r['id'])
        result.append(dict(id=r['id'],source_commit='54a94b1c17751b88581f8c91a0cc8697e1498e49',
                           source_sha256=r['sha256'],local_notices=';'.join(docs),
                           artifact=r.get('artifact',''),license_action='preserve_existing_notices'))
    write_csv(HOME_DIR/'verification/provenance.csv',result)
    print('Indexed',len(result),'existing source records')


if __name__=='__main__':main()
