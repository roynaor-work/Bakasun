"""Analyze literal raster coverage and sRGB luminance. No asset downloads."""
import json,hashlib,statistics
from pathlib import Path
import numpy as np
from PIL import Image,ImageFilter,ImageDraw
HERE=Path(__file__).resolve().parent.parent
OUT=HERE/'verification';TMP=Path('/tmp/render-quality-v1')
raw=json.loads((OUT/'measurements.json').read_text())
assert {(s['sport'],s['index']) for s in raw['scenes']}=={(sport,i) for sport in ['hoops','soccer'] for i in range(6)}
def area_axis(a,size,axis):
 a=np.moveaxis(a,axis,-1);n=a.shape[-1];edges=np.linspace(0,n,size+1);index=np.floor(edges).astype(int);weight=edges-index;index=np.minimum(index,n-1);weight[-1]=1
 cumulative=np.concatenate([np.zeros((*a.shape[:-1],1)),np.cumsum(a,axis=-1)],axis=-1)
 integral=cumulative[...,index]+a[...,index]*weight
 return np.moveaxis(np.diff(integral,axis=-1)/(n/size),-1,axis)
def resample(a):return area_axis(area_axis(a,844,1),390,0)
def rgb(p):return resample(np.asarray(Image.open(p).convert('RGB'),dtype=np.float64)/255)
def coverage(p):return resample(np.asarray(Image.open(p).convert('L'),dtype=np.float64)/255)
def lum(c):return (np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)*[.2126,.7152,.0722]).sum(-1)
def contrast(a,b):return (np.maximum(a,b)+.05)/(np.minimum(a,b)+.05)
def filt(a,minimum=False,r=1):
 out=np.full(a.shape,np.inf if minimum else -np.inf);p=np.pad(a,r,mode='edge')
 for y in range(2*r+1):
  for x in range(2*r+1):
   f=np.minimum if minimum else np.maximum;f(out,p[y:y+a.shape[0],x:x+a.shape[1]],out=out)
 return out
def edge_error(m,reference):
 band=(filt(reference,r=1)>0)&(filt(reference,minimum=True,r=1)<1)
 return {'coverageRmse':float(np.sqrt(np.mean((m[band]-reference[band])**2))),'edgePixels':int(band.sum()),'meanAbsoluteCoverageError':float(np.mean(np.abs(m[band]-reference[band])))}
def time_stats(v):
 a=np.array(v['samples']);return {'n':len(a),'meanMs':float(a.mean()),'medianMs':float(np.median(a)),'p95Ms':float(np.quantile(a,.95))}
summary={'method':{'edge':'RMSE of body-only coverage against box-downsampled 4x reference, on a one-pixel boundary band. Lower is better. All masks resampled by box to 844x390. Contours excluded.','contrastCore':'WCAG sRGB relative luminance ratio to a matching player-hidden background pass at the same pixel. Mask eroded by one CSS pixel.','contrastBoundary':'WCAG ratio of max/min relative luminance in a 7x7 CSS-pixel neighborhood centred on each geometric boundary pixel. Includes the new neutral contours and their immediate background. This local visibility diagnostic does not certify the entire game for WCAG.','time':'Warm, frozen scene drawing plus gl.finish, ABBA order. Includes GPU completion on SwiftShader. Excludes simulation, input, HUD, startup and compositor pacing.','supersampling':'Test deviceScaleFactor 1. Before buffer 844x390. Mid uses native-DPR rendering (supersample=1), capped by the profile. Both variants use the same CSS size and device DPR. DRS is held at scale 1 for raster measurements.'},'scenes':[],'aa':{},'sourceHashes':{}}
for s in raw['scenes']:
 sport=s['sport'];i=s['index']+1;ref=coverage(TMP/f'{sport}-{i}-before-reference.png');row={'sport':sport,'scene':i,'tick':s['tick'],'players':s['players'],'camera':s['camera'],'variants':{}}
 for level,v in s['variants'].items():
  name=f'{sport}-{i}-{level}';photo=TMP/f'{name}.png';dest=OUT/f'{name}.webp'
  Image.open(photo).save(dest,'WEBP',lossless=True,method=6)
  image=rgb(photo);bg=rgb(TMP/f'{name}-background.png');mask=coverage(TMP/f'{name}-mask.png');core=filt(mask,minimum=True)>.995
  ratios=contrast(lum(image),lum(bg))[core]
  body=ref>=.5;boundary=body&(filt(body.astype(float),minimum=True)<1)
  y=lum(image);r=contrast(filt(y,r=3),filt(y,minimum=True,r=3))[boundary]
  stats={'frame':time_stats(v),'coverage':edge_error(mask,ref),'coreContrast':{'pixels':int(core.sum()),'min':float(ratios.min()),'p10':float(np.quantile(ratios,.1)),'median':float(np.median(ratios)),'fractionAtLeast3':float(np.mean(ratios>=3))},'boundaryContrast':{'pixels':int(boundary.sum()),'min':float(r.min()),'p10':float(np.quantile(r,.1)),'median':float(np.median(r)),'fractionAtLeast3':float(np.mean(r>=3))},'pose':v['pose'],'buffer':v['buffer'],'drawCalls':v['calls'],'triangles':v['triangles'],'sha256':hashlib.sha256(dest.read_bytes()).hexdigest()}
  focus_path=TMP/f'{name}-focus.png'
  if level=='mid' and focus_path.exists():
   fm=coverage(focus_path)>=.5;fb=fm&(filt(fm.astype(float),minimum=True)<1);fr=contrast(filt(y,r=3),filt(y,minimum=True,r=3))[fb]
   stats['focusBoundaryContrast']={'pixels':int(fb.sum()),'min':float(fr.min()),'p10':float(np.quantile(fr,.1)),'median':float(np.median(fr)),'fractionAtLeast3':float(np.mean(fr>=3))}
  row['variants'][level]=stats
  summary['sourceHashes'][photo.name]=hashlib.sha256(photo.read_bytes()).hexdigest()
 b=row['variants']['before'];a=row['variants']['mid'];row['frameIncreasePercent']=(a['frame']['meanMs']/b['frame']['meanMs']-1)*100;row['frameBudgetPass']=row['frameIncreasePercent']<=15;row['poseUnchanged']=a['pose']==b['pose'];row['coverageErrorChangePercent']=(a['coverage']['coverageRmse']/b['coverage']['coverageRmse']-1)*100
 rng=np.random.default_rng(4242);av=np.asarray(s['variants']['mid']['samples']);bv=np.asarray(s['variants']['before']['samples']);ratios=(rng.choice(av,(2000,len(av))).mean(axis=1)/rng.choice(bv,(2000,len(bv))).mean(axis=1)-1)*100;row['relativeMeanBootstrap95']=list(map(float,np.quantile(ratios,[.025,.975])))
 row['tiers']={k:{**time_stats(v),'buffer':v['buffer'],'increasePercent':(time_stats(v)['meanMs']/b['frame']['meanMs']-1)*100} for k,v in s.get('tiers',{}).items()}
 summary['scenes'].append(row)
 if 'aa' in s:
  summary['aa'][sport]={}
  for mode,v in s['aa'].items():
   assert v.get('timingMode')=='readPixelsCompletion','Run repeat-frames and verify-aa before analysis: AA costs must be GPU-completed timings'
   p=TMP/f'{sport}-aa-{mode}.png';ac=coverage(p)
   # Native canvas MSAA resolves coverage to 0/64/128/192/255. Our optional
   # filter operates linearly and encodes its result to sRGB, so decode that
   # output to recover coverage before comparing it with the geometric reference.
   if mode=='fxaa':ac=np.where(ac<=.04045,ac/12.92,((ac+.055)/1.055)**2.4)
   summary['aa'][sport][mode]={'frame':time_stats(v),'coverage':edge_error(ac,ref),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
# Compact image evidence, labels outside the game screenshots.
for sport in ['hoops','soccer']:
 rows=[s for s in summary['scenes'] if s['sport']==sport];sheet=Image.new('RGB',(844,6*218),(16,21,30));d=ImageDraw.Draw(sheet)
 for i,s in enumerate(rows):
  for col,level in enumerate(['before','mid']):
   im=Image.open(OUT/f'{sport}-{s["scene"]}-{level}.webp').resize((422,195),Image.Resampling.LANCZOS)
   sheet.paste(im,(col*422,i*218+23));d.text((col*422+8,i*218+5),f'{s["scene"]}  {level}',fill='white')
 sheet.save(OUT/f'{sport}-pairs.webp',lossless=True,method=6)
 if sport in summary['aa']:
  board=Image.new('RGB',(844,3*413),(16,21,30));d=ImageDraw.Draw(board)
  for i,mode in enumerate(['none','msaa','fxaa']):
   im=Image.open(TMP/f'{sport}-aa-{mode}.png')
   board.paste(im,(0,i*413+23));d.text((8,i*413+5),mode,fill='white')
  board.save(OUT/f'{sport}-aa.webp',lossless=True,method=6)
summary['gates']={'relativeRenderBudget':all(s['frameBudgetPass'] for s in summary['scenes']),'poseAndGeometryInvariant':all(s['poseUnchanged'] for s in summary['scenes']),'boundaryContrastMin3':all(s['variants']['mid']['boundaryContrast']['min']>=3 for s in summary['scenes']),'coreContrastMin3':all(s['variants']['mid']['coreContrast']['min']>=3 for s in summary['scenes']),'coverageImprovesAllScenes':all(s['coverageErrorChangePercent']<0 for s in summary['scenes']),'zeroBrowserErrors':not raw['errors'],'zeroForbiddenRequests':not raw['blocked']}
summary['gates']['focusBoundaryMin3']=all(s['variants']['mid'].get('focusBoundaryContrast',s['variants']['mid']['boundaryContrast'])['min']>=3 for s in summary['scenes'])
summary['method']['focusBoundary']='Additional diagnostic only: selected bodies are isolated for segmentation, so their mask can include portions hidden by other players in the full image. Not a visible-silhouette contrast guarantee.'
summary['gates']['lowHighSampleMeansWithin15']=all(v['increasePercent']<=15 for s in summary['scenes'] for v in s['tiers'].values())
summary['method']['time']='Primary measurements.json samples are submission plus gl.finish only. A control proved gl.finish does not synchronize this SwiftShader. They do NOT establish completed drawing cost. Use repeatedFrames and AA results for synchronous 1x1 readPixels completion, including fixed readback latency. Both exclude simulation, input, HUD, startup and compositor pacing.'
summary['gates']['submissionMeansWithin15']=summary['gates'].pop('relativeRenderBudget')
summary['gates']['lowHighSubmissionMeansWithin15']=summary['gates'].pop('lowHighSampleMeansWithin15')
repeat_path=OUT/'repeated-frames.json'
if repeat_path.exists():
 repeat=json.loads(repeat_path.read_text());assert len(repeat['scenes'])==12
 summary['repeatedFrames']=[];summary['completedTiers']=[]
 for s in repeat['scenes']:
  b=time_stats({'samples':s['variants']['before']});a=time_stats({'samples':s['variants']['mid']})
  # Resample whole AB/BA pairs, preserving their shared short-term load.
  rng=np.random.default_rng(4242);bi=np.array([np.mean(v['before']) for v in s['blocks']]);ai=np.array([np.mean(v['mid']) for v in s['blocks']]);indices=rng.integers(0,len(bi),(2000,len(bi)))
  ci=np.quantile((ai[indices].mean(1)/bi[indices].mean(1)-1)*100,[.025,.975]);delta=(a['meanMs']/b['meanMs']-1)*100
  original=Image.open(TMP/f"{s['sport']}-{s['index']+1}-mid.png").convert('RGB');again=Image.open(TMP/f"{s['sport']}-{s['index']+1}-repeat-mid.png").convert('RGB')
  difference=np.abs(np.asarray(original,dtype=int)-np.asarray(again,dtype=int));changed=int(np.any(difference,axis=2).sum());identical=changed==0
  summary['repeatedFrames'].append({'sport':s['sport'],'scene':s['index']+1,'before':b,'mid':a,'increasePercent':delta,'pass':delta<=15,'pairedBootstrap95':list(map(float,ci)),'capturePixelsUnchanged':identical,'changedPixelsBetweenIndependentRuns':changed,'maxChannelDifferenceBetweenRuns':int(difference.max())})
  if 'tiers' in s:
   tb=time_stats(s['tiers']['before']);tr={'sport':s['sport'],'scene':s['index']+1,'before':tb}
   for level in ['low','high']:
    ta=time_stats(s['tiers'][level]);change=(ta['meanMs']/tb['meanMs']-1)*100;tr[level]={'frame':ta,'increasePercent':change,'pass':change<=15,'buffer':s['tiers'][level]['buffer'],'shadowSize':s['tiers'][level]['shadowSize']}
   summary['completedTiers'].append(tr)
 summary['gates']['repeatRenderBudget']=all(s['pass'] for s in summary['repeatedFrames'])
 summary['gates']['relativeRenderBudget']=summary['gates']['repeatRenderBudget']
 summary['gates']['repeatZeroBrowserErrors']=not repeat['errors'] and not repeat['blocked']
 summary['gates']['repeatCapturePixelsUnchanged']=all(s['capturePixelsUnchanged'] for s in summary['repeatedFrames'])
 summary['gates']['lowHighCompletedBudget']=len(summary['completedTiers'])==12 and all(s[level]['pass'] for s in summary['completedTiers'] for level in ['low','high'])
 summary['gates']['allTierRenderBudgets']=summary['gates']['relativeRenderBudget'] and summary['gates']['lowHighCompletedBudget']
(OUT/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')
print(json.dumps(summary['gates'],indent=2))
for s in summary['scenes']:
 b,a=[s['variants'][x] for x in ['before','mid']]
 print(s['sport'],s['scene'],'submission-only ms',round(b['frame']['meanMs'],2),round(a['frame']['meanMs'],2),'delta%',round(s['frameIncreasePercent'],1),'edge%',round(s['coverageErrorChangePercent'],1),'boundary min/p10',round(a['boundaryContrast']['min'],2),round(a['boundaryContrast']['p10'],2))
for s in summary.get('repeatedFrames',[]):
 print(s['sport'],s['scene'],'completed GPU + readback ms',round(s['before']['meanMs'],2),round(s['mid']['meanMs'],2),'delta%',round(s['increasePercent'],1))
