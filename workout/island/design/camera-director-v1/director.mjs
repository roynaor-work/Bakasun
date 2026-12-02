import {clamp,mix,pose,fit,subjects} from './geometry.mjs';
/** No engine, rendering, clock, IO or global state. One instance per view. */
export function createCameraDirector({sport='hoops',aspect=16/9,reducedMotion=false}={}){
 if(!['hoops','soccer'].includes(sport))throw Error('Unknown sport');
 let stages=null,output=null,lastBall=null;
 const rate=reducedMotion?2.8:4.2,near=sport==='hoops'?20:32;
 function update(frame,dt=1/60){
  if(!frame?.ball||!frame.active)throw Error('Ball and active player required');
  if(!Number.isFinite(dt)||dt<0||dt>1)throw Error('dt must be 0..1 seconds');
  const a=frame.active,b=frame.ball;
  if(![a.x,a.z,b.x,b.y,b.z].every(Number.isFinite))throw Error('Non-finite subject');
  // Engine snapshots can omit ball velocity. Measured velocity excludes reset teleports.
  const v={x:b.vx??(lastBall&&dt?(b.x-lastBall.x)/dt:0),z:b.vz??(lastBall&&dt?(b.z-lastBall.z)/dt:0)};
  const limit=sport==='hoops'?2.8:4.5,lead=reducedMotion?.08:.22;
  const lx=clamp((v.x*.65+(a.vx||0)*.35)*lead,-limit,limit),lz=clamp((v.z*.65+(a.vz||0)*.35)*lead,-limit,limit);
  const goalDistance=Math.hypot(b.x-frame.goal.x,b.z-frame.goal.z);
  const wanted={x:(b.x+a.x)*.5+lx,y:1.1,z:(b.z+a.z)*.5+lz};
  const points=subjects(frame),spread=fit(points,wanted,aspect);
  const wantedD=Math.max(near+Math.min(12,goalDistance*.22),spread*1.25);
  const values=[wanted.x,wanted.z,wantedD];
  if(!stages)stages=[values.slice(),values.slice(),values.slice()];
  // Three cascaded low-pass stages: continuous acceleration for step inputs.
  const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps,k=1-Math.exp(-rate*h);
  for(let n=0;n<steps;n++)for(let j=0;j<3;j++)for(let i=0;i<3;i++)stages[j][i]=mix(stages[j][i],j?stages[j-1][i]:values[i],k);
  const target={x:stages[2][0],y:1.1,z:stages[2][1]};
  // Safety has priority over comfort on an unbounded teleport. Report every override.
  const required=fit(points,target,aspect),distance=Math.max(stages[2][2],required);
  output={...pose(target,distance,aspect),mode:'live',safetyFit:required>stages[2][2]+1e-6,cut:false};
  lastBall={...b};return output;
 }
 return {update,get current(){return output;},setAspect(value){if(!Number.isFinite(value)||value<=0)throw Error('Invalid aspect');aspect=value;},reset(){stages=output=lastBall=null;}};
}
