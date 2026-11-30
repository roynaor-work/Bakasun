// SPDX-License-Identifier: CC0-1.0
import {makeBridge} from './player.mjs';
export const angleDegrees=(a,b)=>2*Math.acos(Math.min(1,Math.abs(a.reduce((s,v,i)=>s+v*b[i],0))/(Math.hypot(...a)*Math.hypot(...b))))*180/Math.PI;
/** Held-pose handoff. Target phase stays frozen until resumeTargetTime.
 * Zero endpoint velocity is deliberate. Moving C1 blends need engine IK/limits.
 * Duration bounds every native 30 Hz bridge step to 3 degrees with margin.
 */
export function boundedBridge(fromPose,toPose,{minimumDuration=.3}={}){
 const largest=Math.max(...Object.keys(fromPose.rotations).map(n=>angleDegrees(fromPose.rotations[n],toPose.rotations[n])));
 const duration=Math.ceil(Math.max(minimumDuration,largest*1.6/90)*30)/30;
 return makeBridge({from:()=>fromPose,to:()=>toPose,fromTime:0,toTime:0,duration});
}
