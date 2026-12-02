import {clamp,mix,smoother,pose,fit,subjects} from './geometry.mjs';
import {interpolateFrame} from './recordings.mjs';
const copy=f=>structuredClone(f);
/** Presentation-only ring buffer. Host must honour hold, never replay engine steps or events. */
export function createDirectorReplay({aspect=16/9,reducedMotion=false}={}){
 const buffer=[],seen=new Set();let run=null,last=null,clock=0;
 function record(frame){
  if(run||buffer.at(-1)?.time===frame.time)return;
  if(buffer.at(-1)?.time>frame.time)buffer.length=0;
  buffer.push(copy(frame));while(buffer.length>240||buffer.length>1&&frame.time-buffer[0].time>3.2)buffer.shift();
 }
 function start(frame,liveCamera,score=frame.score){
  if(reducedMotion||run||!frame.dead||!score||!['score','goal'].includes(score.kind)||seen.has(score.id)||buffer.length<2||buffer.at(-1).time-buffer[0].time<.8)return false;
  seen.add(score.id);while(seen.size>128)seen.delete(seen.values().next().value);
  const frames=buffer.map(copy);if(frames.at(-1).time<frame.time)frames.push(copy(frame));
  run={frames,elapsed:0,entry:structuredClone(liveCamera),live:copy(frame),end:frames.at(-1).time,playerId:score.playerId??frame.active.id,start:Math.max(frames[0].time,frames.at(-1).time-1.8),focus:null,skip:null};clock=0;return true;
 }
 function sample(time){
  const frames=run.frames;let i=0;while(i<frames.length-2&&frames[i+1].time<time)i++;
  const a=frames[i],b=frames[Math.min(i+1,frames.length-1)],u=clamp((time-a.time)/Math.max(1e-6,b.time-a.time),0,1);const frame=interpolateFrame(a,b,u);frame.active=frame.players.find(p=>p.id===run.playerId)||frame.active;return frame;
 }
 function update(dt,liveFrame,liveCamera){
  if(!Number.isFinite(dt)||dt<0||dt>1)throw Error('Invalid replay dt');
  if(!run)return {frame:liveFrame,camera:liveCamera,active:false,hold:false,angle:'live'};
  if(!liveFrame.dead&&!run.skip)skip();
  clock+=dt;run.elapsed+=dt;
  let frame,camera,angle;
  if(run.skip){
   run.skip.t+=dt;const u=smoother(run.skip.t/.55),from=run.skip.last;
   frame=interpolateFrame(from.frame,liveFrame,u);
   const target={x:mix(from.camera.target.x,liveCamera.target.x,u),y:mix(from.camera.target.y,liveCamera.target.y,u),z:mix(from.camera.target.z,liveCamera.target.z,u)};
   const yaw=mix(from.camera.yaw,liveCamera.yaw,u),elevation=mix(from.camera.elevation,liveCamera.elevation,u),fov=mix(from.camera.fov,liveCamera.fov,u);
   camera=pose(target,Math.max(mix(from.camera.distance,liveCamera.distance,u),fit(subjects(frame),target,aspect,yaw,elevation,fov)),aspect,yaw,elevation,fov);angle='return';
   if(run.skip.t>=.55)run=null;
  }else{
   const t=run.elapsed,entry=smoother(t/.85),exit=smoother((t-1.95)/.85),weight=entry*(1-exit),turn=smoother((t-.6)/1.5);
   const recorded=sample(mix(run.start,run.end,clamp((t-.35)/2.1,0,1)));
   const liveCopy={...run.live,active:run.live.players.find(p=>p.id===run.playerId)||run.live.active};frame=interpolateFrame(liveCopy,recorded,weight);
   const limit=run.live.sport==='hoops'?2:4,wanted=[clamp((recorded.ball.x+recorded.active.x)/2,run.entry.target.x-limit,run.entry.target.x+limit),clamp((recorded.ball.z+recorded.active.z)/2,run.entry.target.z-limit,run.entry.target.z+limit)];
   if(!run.focus)run.focus=[wanted.slice(),wanted.slice(),wanted.slice()];
   const steps=Math.max(1,Math.ceil(dt*120)),k=1-Math.exp(-4.2*dt/steps);for(let n=0;n<steps;n++)for(let j=0;j<3;j++)for(let i=0;i<2;i++)run.focus[j][i]=mix(run.focus[j][i],j?run.focus[j-1][i]:wanted[i],k);
   const target={x:mix(run.entry.target.x,run.focus[2][0],weight),y:mix(run.entry.target.y,1.2,weight),z:mix(run.entry.target.z,run.focus[2][1],weight)};
   // Both angles stay on the same side of the action; no axis crossing or hard cut.
   const yaw=mix(run.entry.yaw,run.entry.yaw+mix(-.22,.22,turn),weight),elevation=mix(run.entry.elevation,.66,weight),fov=mix(run.entry.fov,45,weight);
   const required=fit(subjects(frame),target,aspect,yaw,elevation,fov);
   camera=pose(target,Math.max(required,run.entry.distance*(1+.10*weight)),aspect,yaw,elevation,fov);angle=exit>0?'return':turn<.5?'A':'B';
   if(t>=2.8)run=null;
  }
  camera={...camera,mode:run?'replay':'live',cut:false};
  last={frame,camera,active:!!run,hold:!!run,angle};return last;
 }
 function skip(){if(run&&!run.skip)run.skip={t:0,last:last?structuredClone(last):{frame:copy(run.live),camera:structuredClone(run.entry)}};}
 return {record,start,update,skip,setAspect(value){if(!Number.isFinite(value)||value<=0)throw Error('Invalid aspect');if(value!==aspect)skip();aspect=value;},get active(){return !!run;},get buffered(){return buffer.length;},get seconds(){return clock;},reset(){buffer.length=0;run=last=null;seen.clear();}};
}
