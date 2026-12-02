"""Build role tables and inert CSS proposals from the recorded browser evidence."""
import collections
import hashlib
import json
import math
from pathlib import Path
HERE=Path(__file__).resolve().parent
OUT=HERE.parent/'verification'
ROOT=HERE.parents[4]
DATA=json.loads((OUT/'measurements.json').read_text())
NAMES={'soccer':'כדורגל','streetSlam':'כדורסל','alpineRush':'סקי','tennis':'טניס','islandRacing':'מרוצים','navalDuel':'קרב ספינות','fireRescue':'כיבוי אש','alienDefense':'הגנת חייזרים','boarDefense':'הגנת החווה','catchCriminal':'תפוס את הפושע'}
# Semantic roles are explicit: water, stamina, ammo and lap position are not lives.
MAP={
 'soccer':{'primary':['#shoot'],'joystick':['#joystick'],'score':['.soccer-scoreboard']},
 'streetSlam':{'primary':['@shoot'],'joystick':['.hoops-stick'],'score':['.hoops-bug']},
 'alpineRush':{'primary':['@alpine-runner-jump'],'score':['.alpine-runner-hud']},
 'tennis':{'primary':['#shoot'],'joystick':['#joystick','.tennis-stick-home'],'score':['.tennis-board']},
 'islandRacing':{'primary':['.racing-accelerate'],'joystick':['.racing-steer','.racing-steering'],'score':['.racing-hud']},
 'navalDuel':{'primary':['#shoot'],'joystick':['#joystick','.naval-stick-zone'],'life':['.naval-health']},
 'fireRescue':{'primary':['#shoot','.fv-spray','.fv-fire'],'joystick':['#joystick','.fv-stick'],'score':['.fire-hud','.fv-hud']},
 'alienDefense':{'primary':['#shoot'],'joystick':['#joystick']},
 'boarDefense':{'primary':['#fire-btn'],'joystick':['#aim-rest','#aim-zone'],'life':['#hp-fill','.health-block'],'score':['#coins','.coin-block']},
 'catchCriminal':{'primary':['.catch-fire','.catch-throw'],'score':['.catch-chase-top','.catch-gap']}
}
ROLES={'pause':'השהיה','return':'חזרה לעיר','primary':'פעולה ראשית','joystick':'ג׳ויסטיק','life':'חיים','score':'ניקוד או התקדמות'}
def match(n,s):
 if s.startswith('#'):return n['id']==s[1:]
 if s.startswith('@'):return n['action']==s[1:]
 return s[1:] in str(n['classes']).split()
def allnodes(row,state):
 return [dict(n,frame=f['url'],offset=f['offset']) for f in row.get('states',{}).get(state,{}).get('frames',[]) for n in f.get('nodes',[])]
def selector(n):
 if n['id']:return '#'+n['id']
 if n['action']:return '[data-action="'+n['action']+'"]' if n['action'].startswith(('game-','alpine-')) else '.'+'.'.join(str(n['classes']).split())
 return '.'+'.'.join(str(n['classes']).split())
def gap(a,b):
 x,y,w,h=a;xx,yy,ww,hh=b
 return round(math.hypot(max(xx-x-w,x-xx-ww,0),max(yy-y-h,y-yy-hh,0)),2)
def interactive(n):return n['tag'] in ['button','input','a'] or n['id'] in ['joystick','aim-zone'] or bool(set(str(n['classes']).split()) & {'soccer-joystick','hoops-stick','tennis-stick-home','soccer-stick-zone','racing-steering'})
def usable(n):return min(n['clipped'][2:])>0 and not n.get('inert')
def choose(nodes,selectors):
 for s in selectors:
  found=[n for n in nodes if match(n,s)]
  if found:return found
 return []
def value(n,others):
 r=n['rect'];x,y,w,h=r
 return {'selector':selector(n),'frame':n['frame'],'rect':r,'edgeGaps':[round(x,2),round(y,2),round(844-x-w,2),round(390-y-h,2)],'nearestButtonGap':min([gap(r,o['rect']) for o in others if o!=n and interactive(o) and usable(o)],default=None),'foreground':n['color'],'background':n['background'],'backgroundImage':n['image'],'radius':n['radius'],'evidence':'DOM computed style and getBoundingClientRect','centerHit':n['centerHit'],'geometryKind':'activation-zone' if 'zone' in str(n['classes']) or 'racing-steering' in str(n['classes']) or n['id']=='aim-zone' else 'rest-marker' if 'home' in str(n['classes']) or n['id']=='aim-rest' else 'element'}
summary={};checks={'base':DATA['base'],'captureCoverage':{},'touchViolations':[],'cornerOverlaps':[],'roles':{},'limitations':['No physical phone or child usability study','Terminal screens use declared fixtures; not a full play-through','Colors are computed CSS, not composited pixel contrast']}
for game,row in DATA['games'].items():
 play=allnodes(row,'play');pause=[dict(n,frame=f['url'],offset=[0,0]) for f in row.get('pauseFrames',[]) for n in f.get('nodes',[])]
 end=allnodes(row,'end');start=allnodes(row,'start');roles={}
 roles['pause']=[value(n,play) for n in play if n['action']=='game-pause']
 roles['return']=[value(n,pause) for n in pause if n['action']=='game-exit']
 for role in ['primary','joystick','life','score']:roles[role]=[value(n,play) for n in choose(play,MAP[game].get(role,[]))]

 # Canvas HUD measurements: calculate from unchanged draw constants and the captured viewport transform.
 def canvas_value(name,rect,fg,bg,source):
  x,y,w,h=rect
  return {'selector':name,'frame':'/workout/island/','rect':[round(v,2) for v in rect],'edgeGaps':[round(v,2) for v in [x,y,844-x-w,390-y-h]],'nearestButtonGap':min([gap(rect,n['rect']) for n in play if interactive(n) and usable(n)],default=None),'foreground':fg,'background':bg,'backgroundImage':'none','radius':'canvas','evidence':'source-derived geometry with captured transform: '+source,'centerHit':None}
 snap=row.get('states',{}).get('play',{}).get('snapshot') or {}
 cv=next((n for n in play if n['tag']=='canvas' and 'minigame-canvas' in str(n['classes'])),None)
 if game=='navalDuel' and cv:
  v=snap.get('viewport',{});sx=v.get('scale',1);sy=v.get('scaleY',sx);ox=cv['rect'][0]+v.get('offsetX',0);oy=cv['rect'][1]+v.get('offsetY',0)
  transform=lambda r:[ox+r[0]*sx,oy+r[1]*sy,r[2]*sx,r[3]*sy]
  roles['life']=[canvas_value('canvas: hull panel',transform([16,16,196,50]),'#8edcc7','#092a3c','minigames/naval-hud.mjs:187-192; outer panel, filled life bar is [88,34,104,8]')]
  modelwidth=v.get('modelWidth',844)
  roles['score']=[canvas_value('canvas: objective counter',transform([(modelwidth+96-112)/2,16,112,50]),'#f3e2b3','#092a3c','minigames/naval-hud.mjs:194-198; objective progress, not points')]
 if game=='alienDefense' and cv:
  config=json.loads((ROOT/'workout/island/data/config.json').read_text())['minigames']['alienDefense']
  r=config['render'];count=snap.get('maxLives',config['levels'][0]['lives']);size=r['hudHeartSize'];inset=r['hudInset'];heartgap=r['hudHeartGap']
  # Cubic Bezier extrema, rather than treating control points as painted bounds.
  def extrema(a,b,c,d):
   A=-a+3*b-3*c+d;B=2*(a-2*b+c);C=b-a;ts=[0,1]
   if abs(A)<1e-10:
    if abs(B)>1e-10:ts.append(-C/B)
   elif B*B-4*A*C>=0:
    q=math.sqrt(B*B-4*A*C);ts.extend([(-B+q)/(2*A),(-B-q)/(2*A)])
   return [((1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t*t*c+t**3*d) for t in ts if 0<=t<=1]
  xs=extrema(0,-2*size,-size,0)+extrema(0,size,2*size,0)
  ys=extrema(size,0,-size,-size/3)+extrema(-size/3,-size,0,size)
  rect=[cv['rect'][0]+inset+min(xs),cv['rect'][1]+inset+min(ys),(count-1)*heartgap+max(xs)-min(xs),max(ys)-min(ys)]
  roles['life']=[canvas_value('canvas: life hearts',rect,'#c5fff1','transparent','minigames/alien-session.mjs:174-180; Bezier bounds, no antialiasing fringe')]
  waves=config['levels'][0]['waves'];radius=r['hudDotRadius'];dotgap=r['hudDotGap']
  roles['score']=[canvas_value('canvas: wave dots',[cv['rect'][0]+cv['rect'][2]/2-(waves-1)*dotgap/2-radius,cv['rect'][1]+inset-radius,(waves-1)*dotgap+2*radius,2*radius],'#9bf8e4 / #38536e','transparent','minigames/alien-session.mjs:179; wave progress, no displayed point score')]
 summary[game]=roles
 checks['captureCoverage'][game]={'states':list(row['states']),'readiness':row.get('readiness'),'playBlocked':row.get('playBlocked'),'nativeModels':len(row.get('nativeDecoded',[])),'terminalMethod':row.get('states',{}).get('end',{}).get('method')}
 for state in ['start','play','end']:
  nodes=allnodes(row,state)
  targets=[n for n in nodes if interactive(n) and usable(n)]
  for n in targets:
   if min(n['clipped'][2:])<44:checks['touchViolations'].append({'game':game,'state':state,'selector':selector(n),'frame':n['frame'],'rect':n['rect'],'clipped':n['clipped'],'centerHit':n['centerHit'],'geometryKind':'activation-zone' if 'zone' in str(n['classes']) or 'racing-steering' in str(n['classes']) or n['id']=='aim-zone' else 'rest-marker' if 'home' in str(n['classes']) or n['id']=='aim-rest' else 'element'})
  # Offset from a frame is included for cross-document corner comparisons.
  corners=[]
  for n in targets:
   x,y,w,h=n['rect'];ox,oy=n['offset'];r=[x+ox,y+oy,w,h]
   if n['tag']=='button' and (r[0]<100 or r[0]+w>744) and (r[1]<80 or r[1]+h>310):corners.append((n,r))
  for i,(a,ar) in enumerate(corners):
   for b,br in corners[i+1:]:
    iw=min(ar[0]+ar[2],br[0]+br[2])-max(ar[0],br[0]);ih=min(ar[1]+ar[3],br[1]+br[3])-max(ar[1],br[1])
    if iw>.5 and ih>.5:checks['cornerOverlaps'].append({'game':game,'state':state,'a':selector(a),'b':selector(b),'intersection':[round(iw,2),round(ih,2)]})
# Property modes exclude absent roles. Ties are retained, never called a consensus.
modes={}
for role in ROLES:
 modes[role]={}
 for prop in ['rect','foreground','background','backgroundImage','radius']:
  values=[json.dumps(v[prop],ensure_ascii=False) for g in summary.values() for v in g[role] if role!='joystick' or v.get('geometryKind')!='activation-zone']
  counter=collections.Counter(values);top=max(counter.values(),default=0)
  modes[role][prop]={'values':[json.loads(v) for v,n in counter.items() if n==top], 'frequency':top,'observations':len(values)}
checks['roles']=summary;checks['modes']=modes
(OUT/'analysis.json').write_text(json.dumps(checks,ensure_ascii=False,indent=1)+'\n')
text=['# טבלאות מדידה שנוצרו מההרצה','', 'יחידות: פיקסלי CSS. `[x,y,w,h]` נמדד מהפינה השמאלית העליונה. מרחק קצה `[שמאל,מעלה,ימין,מטה]`. הצבעים הם ערכי CSS מחושבים, כולל שקיפות וגרדיאנט בקובץ הנתונים. גודל אייקון אינו גודל יעד המגע.','']
for role,title in ROLES.items():
 text+=['## '+title,'','| משחק | רכיב ומיקום וגודל | מרחק מהקצוות | מרווח לכפתור הקרוב | צבע סמל / רקע | סטייה מהערך הנפוץ |','|---|---|---|---|---|---|']
 for game in NAMES:
  vals=summary.get(game,{}).get(role,[])
  if not vals:
   desc=('לא חל, המשחק אינו מציג מד חיים' if role=='life' and game not in ['navalDuel','alienDefense','boarDefense'] else 'ללא ג׳ויסטיק אנלוגי במצב שנדגם' if role=='joystick' and game in ['alpineRush','islandRacing','catchCriminal'] else 'לא נמצא רכיב DOM בדגימה' if role in ['life','score','joystick'] else 'לא נמדד')
   text.append(f'| {NAMES[game]} | {desc} | — | — | — | לא נכלל בחישוב השכיח |');continue
  for v in vals:
   dev=[]
   for prop,he in [('rect','מיקום או גודל'),('foreground','צבע סמל'),('background','רקע'),('radius','עיגול פינות')]:
    if v[prop] not in modes[role][prop]['values']:dev.append(he)
   text.append(f"| {NAMES[game]} | `{v['selector']}` `{v['rect']}`{' · חישוב מקוד' if v['evidence'].startswith('source') else ' · אזור הפעלה' if v.get('geometryKind')=='activation-zone' else ' · סמן מנוחה' if v.get('geometryKind')=='rest-marker' else ''} | `{v['edgeGaps']}` | {v['nearestButtonGap']} | `{v['foreground']}` / `{v['background']}`{' + גרדיאנט, הפירוט ב־analysis.json' if v['backgroundImage'] != 'none' else ''} | {', '.join(dev) or 'ללא סטייה מהשכיח במדדים אלה'} |")
 text+=['','ערכים נפוצים במדגם, עם מספר הופעות. שוויון מוצג במפורש:','']
 for prop,he in [('rect','מיקום וגודל'),('foreground','סמל'),('background','רקע'),('backgroundImage','תמונת רקע או גרדיאנט'),('radius','פינות')]:
  m=modes[role][prop];text.append(f"- {he}: `{m['values']}`, {m['frequency']} מתוך {m['observations']}.")
 text.append('')
(OUT/'TABLES.md').write_text('\n'.join(text).rstrip()+'\n')
print('Generated tables for',len(summary),'games;',len(checks['touchViolations']),'small targets;',len(checks['cornerOverlaps']),'corner overlaps')
