/** Camera director v1 (Codex, design/camera-director-v1; wired 02/12/2026, v25.12 branch). Live camera only: velocity lead, three
 * cascaded low-pass stages, a dolly by distance to the goal / rim and a hard fit of the ball and the active player (camera-director.mjs,
 * a runtime copy of the pack's director; camera-director-geometry.mjs and camera-director-adapters.mjs are verbatim copies).
 *
 * Off unless `?cameraDirector=1` (read once per view). Off = nothing is created and every camera line runs as before.
 * On: the director replaces cameraFor (basketball) and soccerFullCamera / soccerCamera (soccer) while the match is live. The existing
 * replays (basketball instant / show / dunk replays, the soccer show and design replay) keep their own cameras: the pack's 2.8 s replay
 * (replay.mjs) is not wired, so there are never two replay managers. Basketball: the feel camera kick (FOV punch, shake) and the 0.4 s
 * baseline cut on a made basket are skipped while the director owns the camera; the joystick follows the drawn camera (screenBasis).
 *
 * Soccer needs two things the pack did not have:
 *  - the side the camera stands on follows the attack direction (yaw), because the soccer controls map the stick by attackDir and
 *    assume that camera side (soccer-design-controls.mjs: moveX = stick x * direction). The pack's fixed yaw would mirror the stick in
 *    one half of every match, and in portrait it looked down the length of the pitch;
 *  - the framing. The pack's preset (a 79 m floor and a target held within 13.6 m of the centre spot) draws a 2.5 m player about 8-9 px
 *    tall in 844x390 (its own report). `?cameraDirectorFit=codex` keeps that preset; the default `near` follows the play over the whole
 *    pitch with a closer floor (SOCCER_NEAR) and glides the framed subject over SWITCH_GLIDE s on a control switch (a switch to a far
 *    player otherwise fired the director's instant safety zoom). Measured over 40 s, 60 Hz (tools/wire-camera.py, verification/
 *    wire-camera-v25-12/long40s.json): 2.5 m player 59.8 px today, 9.1 px Codex preset, 20.2 px `near`; camera jerk 337845 /
 *    185 / 267 m/s^3; no safety zoom; ball always in frame. Closer floors (6..12) gave taller players but safety zooms and jumps.
 *    The portrait floor (35) is the landscape ratio applied to the pack's portrait preset: not measured. */
import {createCameraDirector} from './camera-director.mjs';
import {hoopsFrame,soccerFrame} from './camera-director-adapters.mjs';

export const cameraDirectorEnabled=(search=globalThis.location?.search||'')=>new URLSearchParams(search).get('cameraDirector')==='1';
export const cameraDirectorFit=(search=globalThis.location?.search||'')=>new URLSearchParams(search).get('cameraDirectorFit')==='codex'?'codex':'near';
/** Soccer `near` framing: the floor distance in metres (before the pack's x68/30 pitch scale) and the target box in metres. */
export const SOCCER_NEAR=Object.freeze({floor:Object.freeze({landscape:14,portrait:35}),limits:Object.freeze({x:44,z:24})});
/** Soccer: the camera stands on the attackDir side, as soccerFullCamera does (attackDir 1: camera at +z looking -z, screen right = +x). */
export const soccerYaw=frame=>(frame.attack??1)>0?Math.PI:0;
/** Seconds a soccer control switch takes to move the framed subject (smootherstep). */
export const SWITCH_GLIDE=1.2;
const smootherU=u=>(u=Math.max(0,Math.min(1,u)))*u*u*(u*(u*6-15)+10);
export function soccerFraming(fit='near'){
  if(fit==='codex')return {yaw:soccerYaw};
  return {yaw:soccerYaw,floor:aspect=>aspect<1?SOCCER_NEAR.floor.portrait:SOCCER_NEAR.floor.landscape,limits:{...SOCCER_NEAR.limits}};
}

/** One per view. apply() puts the director's pose on the THREE camera; dt = presentation seconds (0 while paused). */
export function createDirectorCamera({sport,aspect=16/9,reducedMotion=false,court=null,pitch=null,fit=cameraDirectorFit()}){
  const framing=sport==='soccer'?soccerFraming(fit):null;
  const director=createCameraDirector({sport,aspect,reducedMotion,framing});
  const glideOn=sport==='soccer'&&fit!=='codex';
  let previous=null,frames=0,safety=0,last=null,glide=null,shownActive=null,switches=0;const log=[];
  return {
    apply(camera,s,dt,ball){
      const t=Math.min(1,Math.max(0,Number.isFinite(dt)?dt:0));
      const frame=sport==='hoops'
        ?hoopsFrame(s.controlled==null?{...s,controlled:s.players.find(p=>p.controlled)?.id}:s,{previous,dt:t,ball:ball||s.ball,court:{rimX:court.rimX}})
        :soccerFrame(s,{ball:ball||s.ball,pitch:pitch||{length:105}});
      const jump=previous?Math.hypot(frame.ball.x-previous.ball.x,frame.ball.z-previous.ball.z):0,switched=previous&&previous.active!==frame.active.id;
      // soccer `near`: a control switch glides the framed subject from the old player to the new one (SWITCH_GLIDE s), so the closer
      // framing re-centres smoothly instead of the director's instant safety zoom (presentation only; the engine's player is unchanged)
      if(glideOn){
        if(switched&&shownActive){glide={x:shownActive.x,z:shownActive.z,t:0};switches++;}
        if(glide){glide.t+=t;const u=smootherU(glide.t/SWITCH_GLIDE);if(u>=1)glide=null;else frame.active={...frame.active,x:glide.x+(frame.active.x-glide.x)*u,z:glide.z+(frame.active.z-glide.z)*u};}
        shownActive={x:frame.active.x,z:frame.active.z};
      }
      const pose=director.update(frame,t);
      if(pose.safetyFit){safety++;if(log.length<40)log.push([frames,frame.phase,+jump.toFixed(2),switched?1:0]);}
      previous={ball:{...frame.ball},active:frame.active.id};frames++;last=pose;
      camera.position.set(pose.position.x,pose.position.y,pose.position.z);camera.lookAt(pose.target.x,pose.target.y,pose.target.z);
      camera.fov=pose.fov;camera.near=pose.near;camera.far=pose.far;camera.updateProjectionMatrix();camera.updateMatrixWorld();
      return pose;
    },
    setAspect(value){if(Number.isFinite(value)&&value>0)director.setAspect(value);},
    reset(){director.reset();previous=glide=shownActive=null;},
    get pose(){return last;},
    metrics:()=>({enabled:true,sport,fit:sport==='soccer'?fit:'codex',frames,switches,safetyFit:safety,safetyLog:log.slice(),distance:last?+last.distance.toFixed(2):null,yaw:last?+last.yaw.toFixed(3):null})
  };
}
