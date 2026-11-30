/** Renderer-free canonical player and support-aware integration adapter. CC0. */
import {bones,I,mix,slerp,euler,solve,clamp,smooth,rotate} from './math.mjs';
export function sampleMotion(clip,time,{loop=clip.loop??false}={}) {
 const duration=clip.duration,cycles=loop?Math.floor(Math.max(0,time)/duration):0;
 const t=loop?((time%duration)+duration)%duration:clamp(time,0,duration);
 const frames=clip.frames;let lo=0,hi=frames.length-1;
 while(hi-lo>1){const m=(lo+hi)>>1;if(frames[m].time>t)hi=m;else lo=m;}
 const a=frames[lo],b=frames[hi],u=clamp((t-a.time)/(b.time-a.time||1));
 const delta=frames.at(-1).root.map((v,i)=>v-frames[0].root[i]);
 return {time:t,cycles,hips:mix(a.hips,b.hips,u),root:mix(a.root,b.root,u).map((v,i)=>v+cycles*delta[i]),rotations:Object.fromEntries(bones.map(bone=>[bone.name,slerp(a.rotations[bone.name]??I,b.rotations[bone.name]??I,u)]))};
}
export function activeSupports(clip,time) {
 const n=clip.loop?Math.floor(Math.max(0,time)/clip.duration):0,t=clip.loop?((time%clip.duration)+clip.duration)%clip.duration:time;
 const delta=clip.frames.at(-1).root.map((v,i)=>v-clip.frames[0].root[i]);
 return clip.supports.filter(s=>t>=s.start-1e-9&&t<=s.end+1e-9).map(s=>({...s,anchor:s.anchor.map((v,i)=>v+n*delta[i])}));
}
/** anchors: {LeftFoot:{position:[worldX,soleY,worldZ],yaw:radians},...}.
 * Caller owns lifecycle. Only live supports are auto-pinned; explicit anchors
 * may also carry a support across a bridge. Root/yaw share the anchors' frame.
 */
export function pinPose(p,anchors={}) {
 let reachError=0;
 for(const [bone,a] of Object.entries(anchors)){
  const side=bone.replace('Foot',''),target=[a.position[0],a.position[1]+.08,a.position[2]];
  const result=solve(p,side+'UpLeg',side+'Leg',bone,target,rotate(p.rotations.Root,[0,0,1]),euler(0,(a.yaw??0)*180/Math.PI,0));
  reachError=Math.max(reachError,result.error);
 }
 p.reachError=reachError;return p;
}
export function sampleForEngine(clip,time,{root,yaw,anchors}={}) {
 const p=sampleMotion(clip,time);
 if(root)p.root=[...root];
 if(yaw!==undefined)p.rotations.Root=euler(0,yaw*180/Math.PI,0);
 const pins=anchors??Object.fromEntries(activeSupports(clip,time).map(s=>[s.bone,{position:s.anchor,yaw:s.yaw}]));
 return pinPose(p,pins);
}
/** C0 pose bridge. Both endpoints are frozen at selected source/target phases.
 * Resume target at resumeTargetTime. No events or physics are advanced here.
 * Supply the current engine root/yaw/anchors to sample() when rendering.
 */
export function makeBridge({from,to,fromTime=0,toTime=0,duration=.12}) {
 if(typeof from!=='function'||typeof to!=='function'||duration<=0)throw Error('Invalid bridge');
 const a=from(fromTime),b=to(toTime);
 return {duration,fromTime,toTime,resumeTargetTime:toTime,startPose:a,endPose:b,sample(time,engine={}){
  const u=smooth(clamp(time/duration)),p={hips:mix(a.hips,b.hips,u),root:mix(a.root??[0,0,0],b.root??[0,0,0],u),rotations:Object.fromEntries(bones.map(bone=>[bone.name,slerp(a.rotations[bone.name],b.rotations[bone.name],u)]))};
  if(engine.root)p.root=[...engine.root];if(engine.yaw!==undefined)p.rotations.Root=euler(0,engine.yaw*180/Math.PI,0);
  return pinPose(p,engine.anchors);
 }};
}

export const bridgeEdges=[
 ['stop_sprint','ready'],['stop_sprint_long','ready'],['stop_run','ready'],['slow_jog','ready'],
 ['slide_left','defense_stop_left'],['slide_right','defense_stop_right'],
 ['defense_stop_left','ready'],['defense_stop_right','ready'],
 ['ready','launch'],['ready','pivot_left'],['ready','pivot_right'],
 ['pivot_left','launch'],['pivot_right','launch'],
 ...['cut_left_45','cut_left_90','cut_right_45','cut_right_90'].flatMap(id=>[['launch',id],[id,'stop_run']]),
];
