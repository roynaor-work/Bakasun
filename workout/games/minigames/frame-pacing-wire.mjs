/** Frame pacing v1 (Codex, design/frame-pacing-v1; wired 02/12/2026, v25.12 branch). Presentation only: the final camera of the
 * basketball and soccer views is low-pass filtered by real elapsed time (frame-pacing.mjs, a verbatim runtime copy of the pack's
 * module), and in basketball the live camera controller reads the same prev/cur interpolation the player bodies are drawn with.
 * Nothing here touches the engines, the input, the events, the score, the replay recording or the bodies.
 *
 * Off unless `?smoothFrames=1` (read once per view). Off = this module is still imported but nothing is created and no camera is
 * changed. Parameters are the measured envelope (design/frame-pacing-v1/tools/scenarios.mjs): tau .08 s, 30 m/s, look 40 m/s,
 * FOV 45 deg/s; basketball adds the first-order-hold target and the long-gap budget (gap > 40 ms: at most 90% of the target's travel).
 * A camera snap, the planned score cut, an override or any replay reset the filter, so the camera never glides across a planned cut.
 * A phase / half / quarter / direction change arms a cut for CUT_WINDOW s: the first frame in it where the controller camera jumps
 * more than CUT_JUMP metres (a restart teleport, the half-time side change) passes through unfiltered. Measured 02/12 (tools/
 * wire-camera.py, 40 s): the pack's harness cut on every key change, and in basketball every basket and inbound then snapped the
 * lagging camera onto the target in one frame (jerk 247 -> 1816 against 2568 unfiltered); a jump alone is not a cut either, because
 * the soccer controller's own hard fit jumps several metres between frames during play, which is the shake being filtered. */
import {interpolateRenderState,smoothCamera} from './frame-pacing.mjs';

export const smoothFramesEnabled=(search=globalThis.location?.search||'')=>{
  const q=new URLSearchParams(search);
  return (q.get('smoothFrames') ?? q.getAll('gamesHome').at(-1))==='1';
};
export const PACING_CAMERA=Object.freeze({tau:.08,maxSpeed:30,lookSpeed:40,scalarSpeeds:Object.freeze({fov:45})});
export const PACING_HOOPS=Object.freeze({...PACING_CAMERA,gapThreshold:.04,gapMotionScale:.9});
/** The look target is rebuilt this far along the view direction (the measured harness did the same). */
export const LOOK_AHEAD=20;

/** Basketball: positions and facing between the last two physics states, for the camera controller only (bodies keep their own). */
export const hoopsCameraState=(prev,cur,alpha)=>interpolateRenderState(prev,cur,alpha,{maxPlayerDistance:1.5,maxBallDistance:3});
/** The discrete keys whose change arms a cut (see CUT_JUMP / CUT_WINDOW). */
export const CUT_JUMP=4,CUT_WINDOW=.5;
export const pacingCutKey=s=>[s?.phase,s?.half,s?.quarter,s?.attackDir].join('/');

/** One pacer per view. `foh` = first-order hold on the target (basketball). `dir` is a scratch THREE.Vector3. */
export function createCameraPacer({foh=false,dir}){
  const options=foh?PACING_HOOPS:PACING_CAMERA;
  let shown=null,previousTarget=null,lastKey=null,cuts=0,keyChanges=0,frames=0,armed=0;
  return {
    /** Filters the camera in place (position, look, FOV) and returns the record drawn. dt = real seconds since the last frame. */
    apply(camera,dt,key){
      camera.updateMatrixWorld();camera.getWorldDirection(dir);
      const p=camera.position,target={x:p.x,y:p.y,z:p.z,tx:p.x+dir.x*LOOK_AHEAD,ty:p.y+dir.y*LOOK_AHEAD,tz:p.z+dir.z*LOOK_AHEAD,fov:camera.fov};
      const q=previousTarget,jump=q?Math.max(Math.hypot(target.x-q.x,target.y-q.y,target.z-q.z),Math.hypot(target.tx-q.tx,target.ty-q.ty,target.tz-q.tz)):0;
      const seconds=Math.max(0,Number.isFinite(dt)?dt:0);
      if(lastKey!==null&&key!==lastKey){keyChanges++;armed=CUT_WINDOW;}else armed=Math.max(0,armed-seconds);lastKey=key;
      const cut=armed>0&&jump>CUT_JUMP;if(cut){cuts++;armed=0;}frames++;
      shown=smoothCamera(shown,target,seconds,{...options,...(foh?{previousTarget}:{}),cut});
      previousTarget=target;
      camera.position.set(shown.x,shown.y,shown.z);camera.fov=shown.fov;camera.lookAt(shown.tx,shown.ty,shown.tz);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
      return shown;
    },
    reset(){shown=previousTarget=lastKey=null;armed=0;},
    metrics:()=>({enabled:true,foh,frames,cuts,keyChanges,active:!!shown})
  };
}
