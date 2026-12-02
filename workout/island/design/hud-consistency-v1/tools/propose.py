"""Produce inert per-game CSS/constants proposals; never patch runtime files."""
import json
from pathlib import Path
H=Path(__file__).resolve().parent
A=json.loads((H.parent/'verification/analysis.json').read_text())
M=json.loads((H.parent/'verification/measurements.json').read_text())
shared={
 'coordinateSystem':'CSS pixels, physical left/right, landscape 844x390 reference; safe areas added at runtime',
 'minimumTouch':44,'preferredNavigation':56,'primarySize':64,'secondarySize':56,'minimumGap':8,'preferredGap':12,
 'navigation':{'pause':[776,12,56,56],'returnDuringPlay':'existing pause sheet only','returnOnStartAndEnd':[12,12,56,56],'background':'rgba(20,33,46,0.9)','foreground':'#ecf4fc','radius':14,'iconBox':24},
 'joystick':{'rest':[12,274,104,104],'activationZone':[12,208,180,170],'floatingAnchor':'preserve existing floating input behavior and clamp within activation zone'},
 'score':{'anchor':'top-center','top':12,'maxWidth':368,'maxHeight':64,'preserveMetricAndDigits':True},
 'life':{'anchor':[12,12],'maxWidth':196,'maxHeight':56,'addIfAbsent':False},
 'palette':'only shared navigation changes colors; courts, jerseys, primary actions and game meters preserve computed colors',
 'words':'icons and numbers on play surface; accessible Hebrew names outside visual flow; no new visible words',
 'integration':'proposal only; Claude must wire a disabled-by-default feature flag and test before connecting',
 'safeAreas':'use max(12px, env(safe-area-inset-*)); inset reference rectangles by measured device safe areas',
}
patch={'format':'hud-consistency-proposal-v1','base':A['base'],'enabled':False,'flag':'hudConsistencyV1','shared':shared,'games':{}}
for gid,roles in A['roles'].items():
 scope=f'.game-screen[data-hud-consistency-v1][data-game="{gid}"]'
 css=[{'selector':scope+' .game-header .game-pause','declarations':{'position':'fixed','left':'auto','right':'max(12px, env(safe-area-inset-right))','top':'max(12px, env(safe-area-inset-top))','width':'56px','height':'56px','min-width':'56px','min-height':'56px','padding':'0','margin':'0','box-sizing':'border-box','border-radius':'14px','background':'rgba(20,33,46,0.9)','color':'#ecf4fc','z-index':'10'}}]
 css.append({'selector':scope+' .game-header .game-pause::before','declarations':{'display':'block','content':'""','width':'24px','height':'24px','border':'0','background':'currentColor','mask-image':"url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M8 5v14M16 5v14' fill='none' stroke='black' stroke-width='3' stroke-linecap='round'/%3E%3C/svg%3E\")",'mask-size':'contain','mask-repeat':'no-repeat'}})
 css.append({'selector':scope+' .game-header .game-pause::after','declarations':{'display':'none','content':'none'}})
 css.append({'selector':scope+' .game-header .game-pause svg, '+scope+' .game-header .game-pause img','declarations':{'display':'none','width':'24px','height':'24px'}})
 css.append({'selector':scope+' .game-pause-actions .shell-icon','declarations':{'flex':'0 0 80px','width':'80px','height':'80px','min-width':'80px','min-height':'80px','box-sizing':'border-box'}})
 css.append({'selector':scope+' .game-pause-actions [data-action="game-exit"]','declarations':{'min-width':'56px','min-height':'56px','border-radius':'14px','background':'rgba(20,33,46,0.9)','color':'#ecf4fc'},'reason':'navigation palette only; retain existing pause confirmation and handler'})
 constants={'pauseRect':[776,12,56,56],'returnOnStartAndEnd':[12,12,56,56],'primaryRect':[768,314,64,64],'secondaryRects':[],'joystick':shared['joystick'] if roles['joystick'] and gid!='islandRacing' else None,'score':shared['score'] if roles['score'] else None,'life':shared['life'] if roles['life'] else None}
 for p in roles['primary'][:1]:
  targetScope='#game[data-hud-consistency-v1]' if '/boar-island/' in p['frame'] else scope
  css.append({'selector':targetScope+' '+p['selector'],'frame':p['frame'],'declarations':{'position':'fixed','left':'auto','right':'max(12px, env(safe-area-inset-right))','bottom':'max(12px, env(safe-area-inset-bottom))','top':'auto','width':'64px','height':'64px','min-width':'64px','min-height':'64px','padding':'0','margin':'0','box-sizing':'border-box','transform':'none'},'preserve':['background','color','icon','input handler','gesture mapping']})
 # Keep all other action buttons in a separate measured cluster. Top-row utility controls remain above it.
 nodes=[n for f in M['games'][gid]['states'].get('play',{}).get('frames',[]) for n in f.get('nodes',[])]
 primarySelectors={v['selector'] for v in roles['primary'][:1]}
 constants['utilityRects']=[]
 def selector(n):
  if n['id']:return '#'+n['id']
  if n['action'] and n['action'].startswith(('game-','alpine-')):return '[data-action="'+n['action']+'"]'
  return '.'+'.'.join(str(n['classes']).split())
 utilities=[n for n in nodes if n['tag']=='button' and n['rect'][1]<72 and n['action']!='game-pause' and not n.get('inert')]
 utilitySlots=[(708,12),(640,12),(12,12),(80,12),(148,12)]
 for n,(x,y) in zip(utilities,utilitySlots):
  sel=selector(n);constants['utilityRects'].append({'selector':sel,'rect':[x,y,56,56]})
  css.append({'selector':scope+' '+sel,'declarations':{'position':'fixed','left':str(x)+'px','right':'auto','top':'max(12px, env(safe-area-inset-top))','bottom':'auto','width':'56px','height':'56px','min-width':'56px','min-height':'56px','box-sizing':'border-box','margin':'0','padding':'0','transform':'none'},'reason':'reserve pause corner and preserve the utility handler and palette'})
 others=[n for n in nodes if n['tag']=='button' and n['rect'][1]>195 and n['action']!='game-pause' and selector(n) not in primarySelectors and not n.get('inert')]
 seen=set()
 for i,n in enumerate(others):
  sel=selector(n)
  if sel in seen:continue
  seen.add(sel);column=(i+1)%3;row=(i+1)//3;x=768-column*68;y=322-row*76
  constants['secondaryRects'].append({'selector':sel,'frame':next((f['url'] for f in M['games'][gid]['states']['play']['frames'] if n in f.get('nodes',[])),None),'rect':[x,y,56,56]})
  targetFrame=next((f['url'] for f in M['games'][gid]['states']['play']['frames'] if n in f.get('nodes',[])),None)
  targetScope='#game[data-hud-consistency-v1]' if targetFrame and '/boar-island/' in targetFrame else scope
  css.append({'selector':targetScope+' '+sel,'frame':targetFrame,'declarations':{'position':'fixed','left':'auto','right':f'calc(max(12px, env(safe-area-inset-right)) + {column*68}px)','bottom':f'calc(max(12px, env(safe-area-inset-bottom)) + {row*76}px)','top':'auto','width':'56px','height':'56px','min-width':'56px','min-height':'56px','margin':'0','padding':'0','box-sizing':'border-box','transform':'none'},'preserve':['palette','icon','handler']})
 repairs=[]
 for v in A['touchViolations']:
  if v['game']!=gid:continue
  repairs.append({'state':v['state'],'frame':v['frame'],'selector':v['selector'],'declarations':{'min-width':'44px','min-height':'44px','box-sizing':'border-box'},'requires':'reflow the containing menu; minimum dimensions alone do not repair viewport clipping'})
 notes=['All rules are inert JSON, not injected into the application.','Apply parent game flag only after adapter review; embedded frames require the same flag on their root and selector scope adjusted.','Absolute reference rectangles require input bounds and HUD keep-out rectangles to use the same constants.','End/start return affordance uses the existing exit handler; no new navigation behavior is proposed.']
 if gid=='boarDefense':notes.append('Iframe: keep one shell pause; remove the duplicate in-frame pause only when the shared shell is available. Use #island-back for city exit; #exit is base/menu, not city.')
 if gid=='alpineRush':notes.append('Lane actions are discrete buttons; do not add an analog joystick.')
 if gid=='islandRacing':notes.append('Keep steering pad semantics; do not replace with a movement joystick.')
 for rule in css:rule['priority']='important'
 patch['games'][gid]={'scope':scope,'baseline':roles,'cssRules':css,'constants':constants,'smallTargetRepairs':repairs,'notes':notes}
(H.parent/'patches.json').write_text(json.dumps(patch,ensure_ascii=False,indent=2)+'\n')
print('Inert per-game proposals:',len(patch['games']))
