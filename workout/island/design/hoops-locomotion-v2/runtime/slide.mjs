// SPDX-License-Identifier: CC0-1.0
// Live distance clock: speed changes preserve phase and planted world anchors.
import {instantiate} from './planner.mjs';
import {sampleMotion,pinPose,activeSupports} from './player.mjs';
import {point,euler,clamp} from './math.mjs';

export function createSlidePlayer({side='left',phase=0}={}) {
 let previous=null,turns=phase,anchors={},lastPose=null;
 const cache=new Map();
 return {
  reset(){previous=null;turns=phase;anchors={};lastPose=null;},
  /** root is the ACTUAL physical root after this physics tick. speed is SI.
   * The phase clock consumes distance; at rest it does not advance. Use a new
   * player for a reversal and bridge from the currently displayed pose.
   */
  step({root,yaw=0,speed,dt=1/60}) {
   const actualSpeed=clamp(speed,.8,5.3),key=Math.round(actualSpeed*1000)/1000;
   let clip=cache.get(key);if(clip==null){clip=instantiate('slide_'+side,{entrySpeed:key});cache.set(key,clip);if(cache.size>64)cache.delete(cache.keys().next().value);}
   const traveled=previous?Math.hypot(root[0]-previous[0],root[2]-previous[2]):0;
   turns+=traveled/clip.strideMeters;previous=[...root];
   const t=((turns%1)+1)%1*clip.duration,p=sampleMotion(clip,t,{loop:false});
   p.root=[...root];p.rotations.Root=euler(0,yaw*180/Math.PI,0);
   const active=activeSupports(clip,t),next={};
   for(const s of active){
    // Capture from the current display when a support starts, never from a
    // regenerated clip-space origin. Existing anchors survive speed changes.
    const a=anchors[s.bone];
    const sole=point(p,s.bone,[0,-.08,0]);sole[1]=0;
    next[s.bone]=a??{position:sole,yaw};
   }
   anchors=next;pinPose(p,anchors);lastPose=p;
   return {pose:p,phase:((turns%1)+1)%1,cadenceHz:clip.cadenceHz,anchors:structuredClone(anchors),reachError:p.reachError,dt};
  },
  get pose(){return lastPose;},
 };
}
