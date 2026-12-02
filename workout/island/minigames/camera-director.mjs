// Runtime copy of design/camera-director-v1/director.mjs (Codex, origin/codex/camera-director-v1, base island-v2-20261107-34).
// One change, for the wiring (camera-director-wire.mjs): an optional `framing` argument {yaw(frame,aspect), floor(aspect), limits}
// replaces the three hard-coded framing presets. Without it (the default) every line computes what the Codex module computes
// (tests/island-camera-director-wire.test.mjs compares the two outputs on a scripted run).
import {clamp,mix,pose,fit,subjects} from './camera-director-geometry.mjs';
/** No engine, rendering, clock, IO or global state. One instance per view. */
export function createCameraDirector({sport='hoops',aspect=16/9,reducedMotion=false,framing=null}={}){
 if(!['hoops','soccer'].includes(sport))throw Error('Unknown sport');
 if(!Number.isFinite(aspect)||aspect<=0)throw Error('Invalid aspect');
 let stages=null,output=null,lastBall=null;
 const rate=reducedMotion?2.8:4.2;
 const scale=sport==='soccer'?68/30:1;
 const limits=framing?.limits||{x:(sport==='hoops'?4:6)*scale,z:(sport==='hoops'?2:3)*scale};
 function update(frame,dt=1/60){
  if(!frame?.ball||!frame.active)throw Error('Ball and active player required');
  if(!Number.isFinite(dt)||dt<0||dt>1)throw Error('dt must be 0..1 seconds');
  const a=frame.active,b=frame.ball;
  if(![a.x,a.z,b.x,b.y,b.z].every(Number.isFinite))throw Error('Non-finite subject');
  // Engine snapshots can omit ball velocity. Velocity lead is bounded at resets.
  const v={x:b.vx??(lastBall&&dt?(b.x-lastBall.x)/dt:0),z:b.vz??(lastBall&&dt?(b.z-lastBall.z)/dt:0)};
  const limit=sport==='hoops'?2.8:4.5,lead=reducedMotion?.08:.22;
  const lx=clamp((v.x*.65+(a.vx||0)*.35)*lead,-limit,limit),lz=clamp((v.z*.65+(a.vz||0)*.35)*lead,-limit,limit);
  const goalDistance=Math.hypot(b.x-frame.goal.x,b.z-frame.goal.z);
  const wanted={x:clamp((b.x+a.x)*.5+lx,-limits.x,limits.x),y:1.1,z:clamp((b.z+a.z)*.5+lz,-limits.z,limits.z)};
  const yaw=framing?.yaw?framing.yaw(frame,aspect):aspect<1?Math.PI/2:0,elevation=.72,fov=50;
  // Reserve space for control switches and ordinary reset layouts before smoothing.
  // Values are camera design presets in metres; safetyFit reports an out-of-envelope input.
  const floor=framing?.floor?framing.floor(aspect):sport==='hoops'?(aspect<1?58:27):(aspect<1?88:35);
  const near=floor*scale*(aspect<.4621?.4621/aspect:1);
  const points=subjects(frame),spread=fit(points,wanted,aspect,yaw,elevation,fov,.94);
  const wantedD=Math.max(near+Math.min(12,goalDistance*.22),spread*1.25);
  const values=[wanted.x,wanted.z,wantedD];
  if(!stages)stages=[values.slice(),values.slice(),values.slice()];
  // Three cascaded low-pass stages: continuous acceleration for step inputs.
  const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps,k=1-Math.exp(-rate*h);
  for(let n=0;n<steps;n++)for(let j=0;j<3;j++)for(let i=0;i<3;i++)stages[j][i]=mix(stages[j][i],j?stages[j-1][i]:values[i],k);
  const target={x:stages[2][0],y:1.1,z:stages[2][1]};
  // Safety has priority over comfort on an unbounded teleport. Report every override.
  const required=fit(points,target,aspect,yaw,elevation,fov,.94),distance=Math.max(stages[2][2],required);
  output={...pose(target,distance,aspect,yaw,elevation,fov),mode:'live',safetyFit:required>stages[2][2]+1e-6,cut:false};
  lastBall={...b};return output;
 }
 return {update,get current(){return output;},setAspect(value){if(!Number.isFinite(value)||value<=0)throw Error('Invalid aspect');aspect=value;},reset(){stages=output=lastBall=null;}};
}
