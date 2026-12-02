"""Read-only scope, size, licence/text and syntax audit; writes only its own evidence."""
import json,hashlib,re,subprocess
from pathlib import Path
from PIL import Image
HERE=Path(__file__).resolve().parent.parent
ROOT=HERE.parents[3];BASE='54a94b1c17751b88581f8c91a0cc8697e1498e49'
PREFIX='workout/island/design/render-quality-v1/'
changes=subprocess.check_output(['git','diff','--name-status',BASE],cwd=ROOT,text=True).splitlines()
untracked=subprocess.check_output(['git','ls-files','--others','--exclude-standard'],cwd=ROOT,text=True).splitlines()
for line in changes:
 state,p=line.split('\t',1)
 assert state=='A' and p.startswith(PREFIX),(state,p)
assert all(p.startswith(PREFIX) for p in untracked),untracked
files=sorted(p for p in HERE.rglob('*') if p.is_file())
assert len(files)<=60,len(files)
assert sum(p.stat().st_size for p in files)<10_000_000
checks=[]
for p in files:
 if p.suffix in {'.md','.html','.mjs','.js','.py','.json'}:
  text=p.read_text();assert not re.search('[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]',text),p
  if p.suffix=='.md':assert '!' not in text,p
 if p.suffix in {'.mjs','.js'}:
  check=subprocess.run(['node','--check',str(p)],capture_output=True,text=True);assert check.returncode==0,check.stderr;checks.append(str(p.relative_to(HERE)))
subprocess.run(['git','diff','--check'],cwd=ROOT,check=True)
manifest={'base':BASE,'newFilesOnly':True,'underAllowedDirectoryOnly':True,'files':len(files),'bytesExcludingThisAuditUpdate':sum(p.stat().st_size for p in files),'maxFiles':60,'maxBytes':10_000_000,'syntaxChecked':checks,'arabicCharacters':0,'markdownExclamationMarks':0,'assets':[]}
photos=[]
for sport in ['hoops','soccer']:
 for index in range(1,7):
  for level in ['before','mid']:
   stem=f'{sport}-{index}-{level}';im=Image.open(HERE/'verification'/f'{stem}.webp').convert('RGB');original=Image.open(Path('/tmp/render-quality-v1')/f'{stem}.png').convert('RGB')
   assert im.size==(844,390) and im.tobytes()==original.tobytes(),stem
   photos.append(stem+'.webp')
manifest['fullResolutionPhotos']=len(photos);manifest['photoDimensions']=[844,390];manifest['photoPixelsMatchSourcePNG']=True
for p in files:
 if p.name=='package.json' and p.parent.name=='verification':continue
 manifest['assets'].append({'path':str(p.relative_to(HERE)),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
(HERE/'verification/package.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(json.dumps({k:v for k,v in manifest.items() if k!='assets' and k!='syntaxChecked'},indent=2))
