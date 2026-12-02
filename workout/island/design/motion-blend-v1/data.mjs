/** Frozen native canonical clips and a fixed benchmark schedule. CC0-1.0. */
import {createBlend} from './blend.mjs';
import {I, qSlerp, forwardPose, point} from './math.mjs';
import {createFootContactState, stepFootContact} from './foot-contact-v1.mjs';
let library, byId;
export async function loadData() {
  if (library) return library;
  const url = new URL('./sources.json', import.meta.url);
  library = typeof process !== 'undefined' && process.versions?.node
    ? JSON.parse(await (await import('node:fs/promises')).readFile(url, 'utf8'))
    : await (await fetch(url)).json();
  byId = new Map(library.clips.map(c => [c.id, c]));
  return library;
}
export function getClip(id) {
  if (!byId) throw new Error('Call loadData first.');
  const c = byId.get(id); if (!c) throw new Error(`Unknown clip ${id}`); return c;
}
const lerp = (a,b,u) => a.map((v,i)=>v+(b[i]-v)*u);
const clamp = (v,a,b)=>Math.min(b,Math.max(a,v));
function pair(frames,time) {
  let lo=0,hi=frames.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(frames[m].time>time)hi=m;else lo=m;}
  const a=frames[lo],b=frames[hi];return [a,b,b.time>a.time?clamp((time-a.time)/(b.time-a.time),0,1):0];
}
/** Root translation is applied once. Root yaw moves out of the bone channel. */
export function sampleClip(clip,time) {
  const frames=clip.frames, start=frames[0].time,end=frames.at(-1).time,span=end-start;
  const cycles=clip.loop&&span>0?Math.floor((time-start)/span):0;
  const nativeTime=clip.loop&&span>0?start+((time-start)%span+span)%span:clamp(time,start,end);
  const [a,b,u]=pair(frames,nativeTime);
  const rotations=Object.fromEntries(Object.keys(a.rotations).map(n=>[n,qSlerp(a.rotations[n],b.rotations[n],u)]));
  let rootPosition=lerp(a.root??[0,0,0],b.root??[0,0,0],u);
  let yaw=2*Math.atan2(rotations.Root[1],rotations.Root[3]);
  if(clip.referenceTravel?.samples?.length){
    const [x,y,s]=pair(clip.referenceTravel.samples,nativeTime);
    rootPosition=lerp(x.position,y.position,s);
    yaw=x.yawRadians+Math.atan2(Math.sin((y.yawRadians??0)-x.yawRadians),Math.cos((y.yawRadians??0)-x.yawRadians))*s;
  }
  if(clip.loop&&cycles){
    const first=frames[0].root??[0,0,0], last=frames.at(-1).root??first;
    rootPosition=rootPosition.map((v,i)=>v+cycles*(last[i]-first[i]));
  }
  rotations.Root=[...I];
  return {hips:lerp(a.hips,b.hips,u),rotations,root:{position:rootPosition,yaw}};
}
/** Position in the simulation-owned world; the requested switch shares an origin. */
const inferredSupports=new WeakMap();
/** Preserve authored supports. Missing metadata uses the pinned contact FSM,
 * measuring the uncorrected canonical FK at 120 Hz, never its IK output.
 * These derived windows remain separately labelled and are not source assets.
 */
export function contactSupports(clip){
  if(clip.supports?.length)return {supports:clip.supports,source:'catalog'};
  if(inferredSupports.has(clip))return inferredSupports.get(clip);
  const supports=[],active=new Map(),end=clip.frames.at(-1).time,dt=1/120;
  let state=createFootContactState();
  for(let i=0;i<=Math.ceil(end/dt);i++){
    const t=Math.min(end,i*dt),p=sampleClip(clip,t),fk=forwardPose(p);
    const legs=Object.fromEntries(['Left','Right'].map(side=>[side.toLowerCase(),{
      hip:fk[side+'UpLeg'].position,knee:fk[side+'Leg'].position,
      ankle:fk[side+'Foot'].position,sole:point(p,side+'Foot',[0,-.08,0]),
      upperLength:.41,lowerLength:.37
    }]));
    const step=stepFootContact(state,{dt,groundY:0,bodySpeed:0,legs});state=step.state;
    for(const side of ['Left','Right']){
      const bone=side+'Foot',planted=step.legs[side.toLowerCase()]?.phase==='planted';
      if(planted&&!active.has(bone))active.set(bone,t);
      if((!planted||t===end)&&active.has(bone)){
        const start=active.get(bone);if(t-start>=dt-1e-8)supports.push({bone,start,end:t,local:[0,-.08,0],derived:true});active.delete(bone);
      }
    }
  }
  const result={supports,source:'foot-contact-v1-derived'};inferredSupports.set(clip,result);return result;
}
export function endpoint(clip,time,{origin=[0,0,0]}={}){
  if(typeof clip==='string')clip=getClip(clip);
  const initial=sampleClip(clip,time).root.position;
  const contact=contactSupports(clip);
  return {time,duration:clip.duration??clip.durationSeconds,loop:clip.loop??false,
    supports:contact.supports,supportSource:contact.source,events:clip.events??[],clip,
    sample:s=>{const p=sampleClip(clip,s);p.root.position=p.root.position.map((v,i)=>v-initial[i]+origin[i]);return p;}};
}
const H='hoops-locomotion-v2/', B='hoops-motion-v14/', S='soccer-animation-v2/', C='soccer-clips-v13/';
const rows=[
 ['hoops-run-stop','hoops','run-stop',H+'launch',H+'stop_sprint',.43,0,.28],
 ['hoops-run-stop-long','hoops','run-stop',H+'launch',H+'stop_sprint_long',.45,.02,.3],
 ['hoops-jog-stop','hoops','run-stop',H+'slow_jog',H+'stop_run',.08,0,.24],
 ['hoops-stop-ready','hoops','stop-ready',H+'stop_sprint',H+'ready',.39,0,.24],
 ['hoops-stop-shot','hoops','stop-shot',H+'stop_run',B+'free_throw_release',.22,.25,.28],
 ['hoops-stop-fadeaway','hoops','stop-shot',H+'stop_run',B+'fadeaway',.22,.65,.28],
 ['hoops-ready-launch','hoops','ready-run',H+'ready',H+'launch',.18,0,.24],
 ['hoops-slide-left-stop','hoops','defense-stop',H+'slide_left',H+'defense_stop_left',.17,0,.24],
 ['hoops-slide-right-stop','hoops','defense-stop',H+'slide_right',H+'defense_stop_right',.17,0,.24],
 ['hoops-slide-switch','hoops','direction-change',H+'slide_left',H+'slide_right',.19,.02,.24],
 ['hoops-run-cut-left','hoops','direction-change',H+'launch',H+'cut_left_90',.4,.1,.28],
 ['hoops-run-cut-right','hoops','direction-change',H+'launch',H+'cut_right_45',.4,.1,.28],
 ['hoops-cut-stop','hoops','direction-change',H+'cut_left_90',H+'stop_run',.38,0,.28],
 ['hoops-pivot-launch','hoops','ready-run',H+'pivot_right',H+'launch',.4,.03,.26],
 ['hoops-dribble-pass','hoops','dribble-pass',B+'dribble_between',B+'pass_chest',.62,.55,.28],
 ['hoops-dribble-layup','hoops','dribble-shot',B+'dribble_behind',B+'layup_right',.7,.65,.3],
 ['hoops-layup-run','hoops','action-run',B+'layup_left',H+'launch',2.65,.05,.3],
 ['hoops-block-ready','hoops','action-ready',B+'block_jump',H+'ready',2.55,0,.28],
 ['hoops-pass-run','hoops','action-run',B+'pass_chest',H+'launch',1.55,.03,.26],
 ['hoops-steal-run','hoops','action-run',B+'steal_sprint',H+'launch',1.8,.1,.3],
 ['soccer-run-stop','soccer','run-stop',S+'dribble_fast',S+'stop_sprint',1.13,.35,.28],
 ['soccer-run-jog','soccer','speed-change',S+'dribble_fast',S+'decelerate_jog',1.13,.35,.28],
 ['soccer-slow-fast','soccer','speed-change',S+'dribble_slow',S+'dribble_fast',1.03,.47,.26],
 ['soccer-fast-medium','soccer','speed-change',S+'dribble_fast',S+'dribble_medium',1.13,.63,.26],
 ['soccer-stop-pass','soccer','stop-kick',S+'stop_sprint',S+'pass_inside',1.77,.42,.28],
 ['soccer-run-pass','soccer','run-kick',S+'dribble_medium',S+'pass_deep',1.13,.47,.28],
 ['soccer-kick-run','soccer','kick-run',C+'goal_kick',C+'run',1.13,.13,.28],
 ['soccer-lob-run','soccer','kick-run',C+'lob_pass',C+'run',.83,.17,.28],
 ['soccer-volley-run','soccer','kick-run',C+'volley',C+'run',.83,.13,.3],
 ['soccer-feint-left-run','soccer','direction-change',S+'feint_left',S+'dribble_medium',1.13,.47,.26],
 ['soccer-feint-right-run','soccer','direction-change',S+'feint_right',S+'dribble_fast',1.13,.47,.26],
 ['soccer-run-turn','soccer','direction-change',S+'dribble_fast',S+'turn_180',1.13,.37,.3],
 ['soccer-turn-run','soccer','direction-change',S+'turn_180',S+'dribble_medium',1.83,.47,.3],
 ['soccer-receive-pass','soccer','receive-kick',S+'receive_foot',S+'pass_inside',1.13,.43,.26],
 ['soccer-chest-volley','soccer','receive-kick',C+'chest_control',C+'volley',.77,.23,.3],
 ['soccer-thigh-run','soccer','receive-run',S+'receive_thigh',C+'run',1.2,.17,.28],
 ['soccer-slide-run','soccer','recover-run',C+'slide_tackle',C+'run',.83,.13,.3],
 ['soccer-recover-run','soccer','recover-run',S+'slide_tackle_rise',S+'dribble_slow',2.27,.43,.3],
 ['soccer-throw-idle','soccer','action-ready',C+'throw_in',C+'idle_relaxed',1.13,.1,.28],
 ['soccer-keeper-throw-ready','soccer','action-ready',C+'keeper_throw',C+'idle_relaxed',.93,.1,.28]
];
export const transitions=rows.map(([id,sport,type,from,to,fromTime,toTime,duration])=>({id,sport,type,from,to,fromTime,toTime,duration}));
export const methods=['cut','current','crossfade','inertial','support'];
/** Canonical two-action reproduction of the primary game's actual weight curve. */
function mix(a,b,w){
  return {hips:lerp(a.hips,b.hips,w),rotations:Object.fromEntries(Object.keys(a.rotations).map(n=>[n,qSlerp(a.rotations[n],b.rotations[n],w)])),
    root:{position:lerp(a.root.position,b.root.position,w),yaw:a.root.yaw+Math.atan2(Math.sin(b.root.yaw-a.root.yaw),Math.cos(b.root.yaw-a.root.yaw))*w}};
}
export function makeScenario(transitionOrId,method){
  const tr=typeof transitionOrId==='string'?transitions.find(r=>r.id===transitionOrId):transitionOrId;
  if(!tr||!methods.includes(method))throw new Error('Unknown transition or method.');
  const from=endpoint(tr.from,tr.fromTime),to=endpoint(tr.to,tr.toTime),duration=tr.duration;
  const tau=to.loop?.12:.07;
  const fadeSeconds=.12;
  const baseline={formula:tr.sport==='hoops'?'1-exp(-t/tau)':'clamp(t/fadeSeconds)',tau,fadeSeconds,scope:'primary two-action weight curve on frozen canonical data; not live game A/B'};
  if(method==='cut'||method==='current')return {transition:tr,method,from,to,duration,baseline,
    sample:t=>{
      if(t<0)return from.sample(from.time+t);
      if(method==='cut')return to.sample(to.time+t);
      const source=from.sample(from.time+t);
      // hoops-tall stops advancing the outgoing one-shot's local clock.
      // World travel is a separately supplied canonical fixture trajectory.
      if(tr.sport==='hoops'&&!from.loop){const held=from.sample(from.time);source.hips=held.hips;source.rotations=held.rotations;}
      return mix(source,to.sample(to.time+t),tr.sport==='hoops'?1-Math.exp(-t/tau):clamp(t/fadeSeconds,0,1));
    }};
  const blend=createBlend(from,to,{method,duration,phaseWindow:.2,allowEventShift:false,lockRelease:.06});
  return {transition:tr,method,from,to,duration,blend,sample:t=>blend.sample(t)};
}
