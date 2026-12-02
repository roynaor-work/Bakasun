"""Verify evidence integrity, additive-only scope, and proposed target geometry offline."""
import hashlib
import json
import re
import subprocess
from pathlib import Path
from PIL import Image
H=Path(__file__).resolve().parent
P=H.parent
R=H.parents[4]
BASE='54a94b1c17751b88581f8c91a0cc8697e1498e49'
PREFIX=P.relative_to(R).as_posix()+'/'
def git(*args):return subprocess.check_output(['git',*args],cwd=R,text=True)
def overlap(a,b):return min(a[0]+a[2],b[0]+b[2])>max(a[0],b[0])+.5 and min(a[1]+a[3],b[1]+b[3])>max(a[1],b[1])+.5
m=json.loads((P/'verification/measurements.json').read_text())
a=json.loads((P/'verification/analysis.json').read_text())
p=json.loads((P/'patches.json').read_text())
errors=[];images=[];geometry=[]
for game,row in m['games'].items():
 for state in ['start','play','end']:
  item=row['states'].get(state)
  if not item:errors.append(f'{game}: missing {state}');continue
  file=P/'verification'/item['file']
  with Image.open(file) as im:
   if im.size!=(844,390):errors.append(f'{file.name}: wrong dimensions {im.size}')
  images.append({'file':file.name,'sha256':hashlib.sha256(file.read_bytes()).hexdigest()})
  for frame in item['frames']:
   if frame.get('wasm')!='undefined':errors.append(f'{game}/{state}: WebAssembly available in {frame.get("url")}')
   if frame.get('touch',0)<1:errors.append(f'{game}/{state}: missing touch capability')
   if not frame.get('nodes'):errors.append(f'{game}/{state}: no DOM measurements')
 if row['blocked']:errors.append(f'{game}: unexpected runtime requests blocked: {row["blocked"]}')
 # Verify every proposal has real geometry and report any collisions, without pretending it ran in-game.
 c=p['games'][game]['constants'];rects=[('pause',c['pauseRect']),('primary',c['primaryRect'])]+[(x['selector'],x['rect']) for x in c['secondaryRects']]+[(x['selector'],x['rect']) for x in c.get('utilityRects',[])]
 if c['joystick']:rects.append(('joystick',c['joystick']['rest']))
 for name,r in rects:
  if min(r[2:])<44 or min(r[:2])<0 or r[0]+r[2]>844 or r[1]+r[3]>390:errors.append(f'{game}/{name}: invalid proposed target {r}')
 if overlap(c['pauseRect'],c['returnOnStartAndEnd']):errors.append(f'{game}: navigation corners overlap')
 overlaps=[(n,nn) for i,(n,r) in enumerate(rects) for nn,rr in rects[i+1:] if overlap(r,rr)]
 if overlaps:errors.append(f'{game}: proposed overlaps {overlaps}')
 geometry.append({'game':game,'referenceOnly':True,'targets':len(rects),'overlaps':overlaps})
for line in git('diff','--name-status',BASE).splitlines():
 status,file=line.split('\t',1)
 if status!='A' or not file.startswith(PREFIX):errors.append('out of scope tracked change: '+line)
for file in git('ls-files','--others','--exclude-standard').splitlines():
 if not file.startswith(PREFIX):errors.append('out of scope new file: '+file)
base_files=set(git('ls-tree','-r','--name-only',BASE).splitlines())
files=[f for f in P.rglob('*') if f.is_file()]
for f in files:
 if f.relative_to(R).as_posix() in base_files:errors.append('existing base file: '+str(f))
 if f.suffix in ['.md','.json','.js','.mjs','.py']:
  text=f.read_text()
  if re.search('[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]',text):errors.append('forbidden script in '+f.name)
  if f.suffix=='.md' and '!' in text:errors.append('exclamation in prose '+f.name)
bytes_total=sum(f.stat().st_size for f in files)
if len(files)>50 or bytes_total>15_000_000:errors.append('package budget exceeded')
log=Path('/tmp/hud-consistency-npm-test.log')
tests={}
if log.exists():
 lines=log.read_text().splitlines()
 for line in lines:
  match=re.match(r'(?:# |ℹ )?(tests|suites|pass|fail|cancelled|skipped|todo|duration_ms)\s+([0-9.]+)',line)
  if match:tests[match[1]]=float(match[2]) if '.' in match[2] else int(match[2])
focused={}
focused_log=Path('/tmp/hud-consistency-focused-test.log')
if focused_log.exists():
 for line in focused_log.read_text().splitlines():
  match=re.match(r'# (tests|pass|fail|skipped) ([0-9]+)',line)
  if match:focused[match[1]]=int(match[2])
css_parse={}
if Path('/tmp/hud-css-parser.json').exists():css_parse=json.loads(Path('/tmp/hud-css-parser.json').read_text())
report={'base':BASE,'artifactChecksPass':not errors,'errors':errors,'files':len(files)+int(not (P/'verification/validation.json').exists()),'bytesBeforeThisRecord':bytes_total,'screenshots':images,'proposedGeometry':geometry,'observedSmallTargets':len(a['touchViolations']),'observedCornerOverlaps':len(a['cornerOverlaps']),'npmTest':tests,'npmFailure':{'file':'tests/workout-camera-v1.test.mjs:208','expected':'# pass 140','observed':'ℹ pass 140','explanation':'Existing test asserts the default reporter output format. The child suite reports all 140 passing.','sourceMatchesBase':git('show',BASE+':tests/workout-camera-v1.test.mjs')==(R/'tests/workout-camera-v1.test.mjs').read_text()},'focusedWithTapReporter':focused,'proposalCssParse':css_parse,'proposalIntegrated':False,'proposalBrowserTested':False}
(P/'verification/validation.json').write_text(json.dumps(report,ensure_ascii=False,indent=1)+'\n')
print(json.dumps({k:v for k,v in report.items() if k not in ['screenshots','proposedGeometry']},ensure_ascii=False,indent=1))
raise SystemExit(bool(errors))
