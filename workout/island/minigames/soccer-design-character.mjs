import {createGaitLayer, createSoccerGaitClock, gaitEnabled} from './gait-v2.mjs?v=island-v2-20261107-41';
import {createGroundFix} from './ground-v2.mjs?v=island-v2-20261107-41';
import {createGaitV3, gaitV3Enabled, soccerGaitV3Frame} from './gait-v3.mjs?v=island-v2-20261107-41';
import * as T from '../vendor/three.module.js';
import {cloneSoccerRig} from './soccer-rig.mjs';
import {createSoccerDesignLoader} from './soccer-design-loader.mjs';
import {loadSoccerRestartMotion} from './soccer-athlete-motion.mjs';
import {soccerMetreScale,createSoccerCharacterLod} from './soccer-scale.mjs';
import {regionForTriangle} from '../design/variants/apply-variant.js';
import {armSwingPose,armSwingState,createArmSwingApplier} from './soccer-arm-swing.mjs';
import {soccerMotionV9Enabled,armStandPose,armStandState,armStandWeight,slideRecoverTime} from './soccer-motion-v9.mjs';
import {soccerV7ClipsUrl,soccerV7Url,SOCCER_V7_FILES,soccerV7Map,soccerV7Rig,validateSoccerV7Bind,soccerV7Variation,joinSoccerV7Meshes,applySoccerV7HueShift,SOCCER_V7_KEEPER_HUE} from './soccer-v7.mjs';
import {SOCCER_CODEX_BOUNDS,SOCCER_CODEX_BRAKE_FROM,SOCCER_CODEX_CELEBRATIONS,SOCCER_CODEX_IDLES,SOCCER_CODEX_LADDER,SOCCER_CODEX_RUN_BOUNDS,SOCCER_CODEX_RUN_LADDER,SOCCER_V10_CUT_MIN_SPEED,SOCCER_V10_CUT_MIN_STEP,SOCCER_V10_IDLES,soccerCodexClipsUrl,soccerCodexHeld,soccerCodexIdleHold,soccerCodexKeeperCatch,soccerCodexKickClip,soccerCodexMotionEnabled,soccerCodexNextIdle,soccerCodexRunEnabled,soccerCodexStates,soccerKeeperV11Enabled,soccerLadderRung,soccerMotionLoadSummary,soccerMotionV10Enabled,soccerMotionV12Enabled,soccerRunLadder,soccerV10ClipsUrl,soccerV10CutClip,soccerV10FirstTouchClip,soccerV10Held,soccerV10States,soccerV11ClipsUrl,soccerV11DiveClip,soccerV11DivePlan,soccerV11States,soccerV12ClipsUrl,soccerV12Overlay} from './soccer-codex-motion.mjs';
import {soccerHeadersEnabled,soccerHeaderClipsUrl,soccerHeaderStates,soccerHeaderState,soccerHeaderClip,soccerHeaderIsClear,soccerHeaderPlan,soccerHeaderEvents,soccerHeaderPhase,SOCCER_HEADER_ENTRY_FADE,SOCCER_HEADER_EXIT_FADE,SOCCER_HEADER_FOLLOW,soccerKeeperCrowdEnabled,soccerKeeperClipsUrl,soccerKeeperStates,soccerKeeperDejectedNext,SOCCER_KEEPER_AFTER_GOAL_FADE} from './soccer-headers.mjs';
import {soccerV8Enabled,soccerV8ClipsUrl,soccerV8States,soccerV8KickClip,soccerV8DiveClip,soccerV8DivePlan} from './soccer-v8.mjs';
import {soccerFeelEnabled,soccerFeelDiveClip,soccerFeelDivePlan,soccerFeelSlidePlan,slideFeelCursor,slideFeelRecoverRate} from './soccer-feel.mjs';
import {soccerCharacterSet,SOCCER_V5_FILES,SOCCER_V5_REGIONS,SOCCER_V5_RIG_URL,soccerV5Url,soccerV5Map,assignSoccerV5Regions} from './soccer-v5.mjs';
import {loadAthleteSource,athleteRetargetMap,createAthleteInstance,athleteKitFor,athleteHeight,ATHLETE_ALIASES} from './athlete-body.mjs';
import {motionBlendEnabled,createMotionBlender,canonicalBones,soccerBlendClass,MOTION_BLEND_CLASSES} from './motion-blend-runtime.mjs';
import {createAthleteMaterials,athleteSources} from './soccer-athlete.mjs';
import {LEAK_FIX} from './leak-fix.mjs';
import {createLocomotionGate,heldClipRelease,soccerSwitchVersion,soccerGlitchVersion,capYawStep,softenCut} from './soccer-v23.mjs?v=island-v2-20261107-41'; // v23 (13/11): locomotion gate (?soccerGlitch=v22), selected player leaves held clips (?soccerSwitch=v22)
import {applySoccerLook249} from './soccer-look249.mjs';
import {athleteBodyV22Enabled,loadAthleteV22,createAthleteV22Instance,v22Triangles,v22HairFor,v22Height,V22_MAP} from './athlete-body-v22.mjs?v=island-v2-20261107-41';
import {athleteV3Enabled,loadAthleteV3,createAthleteV3Instance} from './athlete-body-v3.mjs?v=island-v2-20261107-41';
import {kitsV1Enabled,loadKitsV1Bodies,createKitsV1Wardrobe,kitsV1Outfit} from './kits-v1.mjs';
import {kitsRoute,athleteKitV2} from './kits-v2.mjs?v=island-v2-20261107-41';
import {athleteLodGeometries,loadAthleteLodAssets} from './soccer-full-lod.mjs?v=island-v2-20261107-41';
import {loadAthleteV2,decorateAthleteV2} from './athlete-body-v2.mjs?v=island-v2-20261107-41';
import {GLTFLoader} from '../vendor/GLTFLoader.js';
// v24 (13/11): Codex body v2 (?athleteBodyV2=0), clips v13 (?soccerClipsV13=0)
import {athleteBodyV2Enabled,soccerClipsV13Enabled,soccerV24ClipsUrl,soccerV24ClipStates,soccerV24RestartClip,SOCCER_V24_SLIDE,soccerV24SlideTime,soccerV24LobClip,soccerV24ChestClip,SOCCER_V24_CHEST,SOCCER_V24_HELD,soccerV24Held} from './soccer-v24.mjs?v=island-v2-20261107-41';
// v24.1 (14/11): Codex tackle-keeper-v2 (?soccerTackleV2=0), volley-scissor-v1 (?soccerAirChoice=0), kicks-v2 (?soccerKicksV2=0); `?soccerV241=0` = all off
import {soccerLocoV2Enabled,SOCCER_V241_IDLES,SOCCER_V241_WALK,soccerTackleV2Enabled,soccerKicksV2Enabled,soccerAirChoiceEnabled,soccerV241Url,soccerV241ClipStates,SOCCER_V241_CLIP_FILES,SOCCER_V241_EXPECTED,SOCCER_V241_SLIDE,soccerV241SlideTime,SOCCER_V241_FALL,SOCCER_V241_STUMBLE,soccerV241DiveClip,SOCCER_V241_AIR_CLIPS,soccerVolleyFoot,soccerV241KickClip,SOCCER_V241_KICK,soccerV241Held} from './soccer-r241.mjs?v=island-v2-20261107-41';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=v=>Math.atan2(Math.sin(v),Math.cos(v));
const Q=a=>new T.Quaternion().fromArray(a).normalize();
const asset=path=>new URL(`../design/${path}`,import.meta.url).href;
/** Mobile networks drop single requests; one failure must not demote a whole match
 * to the fallback figures. Three attempts with a short backoff, then a named error. */
export async function retrying(task,label,attempts=3){
  let error;
  for(let attempt=0;attempt<attempts;attempt++){
    try{return await task(attempt);}catch(e){error=e;if(attempt<attempts-1)await new Promise(r=>setTimeout(r,250*(attempt+1)));}
  }
  throw Error(`${label}: ${error?.message||error}`);
}
const json=path=>retrying(async()=>{const response=await fetch(asset(path));if(!response.ok)throw Error(`HTTP ${response.status}`);return response.json();},`Soccer asset ${path}`);
const regions=['preserve','skin','hair','shirt','shorts','socks','shoes','soles','gloves','accent','equipment','helmet'];

function assignRegions(geometry,spec,map){
  const p=geometry.attributes.position,c=geometry.attributes.color,index=geometry.index,labels=new Uint8Array(p.count);
  for(let first=0;first<(index?.count||p.count);first+=3){
    const face=[0,1,2].map(k=>index?index.getX(first+k):first+k),centroid=[0,0,0];
    for(const vertex of face){centroid[0]+=p.getX(vertex)/3;centroid[1]+=p.getY(vertex)/3;centroid[2]+=p.getZ(vertex)/3;}
    const vertex=face[0],region=regionForTriangle([c.getX(vertex),c.getY(vertex),c.getZ(vertex)],centroid,spec,map.maxColorError),label=regions.indexOf(region);
    if(label<0)throw Error(`Unknown soccer character region ${region}`);
    for(const vertex of face)labels[vertex]=label;
  }
  geometry.setAttribute('soccerRegion',new T.BufferAttribute(labels,1));
}

function characterGeometry(source,palette){
  // Share positions, indices, normals and skin buffers between actors. Only
  // vertex colours vary; all actors still own independent skeleton matrices.
  const geometry=new T.BufferGeometry();geometry.setIndex(source.index);
  for(const [name,attribute]of Object.entries(source.attributes))geometry.setAttribute(name,name==='color'?attribute.clone():attribute);
  const colors=geometry.attributes.color,labels=geometry.attributes.soccerRegion;
  for(let vertex=0;vertex<colors.count;vertex++){
    const tint=palette[regions[labels.getX(vertex)]];if(tint)colors.setXYZ(vertex,tint.r,tint.g,tint.b);
  }
  geometry.boundingBox=source.boundingBox?.clone()||null;geometry.boundingSphere=source.boundingSphere?.clone()||null;
  return geometry;
}

function validateBind(source,rig) {
  const meshes=[];source.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
  for(const j of rig.joints) {
    const bone=source.getObjectByName(j.name);
    if(!bone?.isBone||bone.position.distanceTo(new T.Vector3().fromArray(j.translation))>1e-5||bone.quaternion.clone().normalize().angleTo(Q(j.rotation))>1e-5||bone.scale.distanceTo(new T.Vector3().fromArray(j.scale))>1e-5)throw Error(`Soccer GLB bind mismatch: ${j.name}`);
    for(const mesh of meshes) {
      const i=mesh.skeleton.bones.indexOf(bone);
      if(i<0||mesh.skeleton.boneInverses[i].elements.some((v,k)=>Math.abs(v-j.inverseBindMatrix[k])>1e-5))throw Error(`Soccer GLB inverse bind mismatch: ${j.name}`);
    }
  }
}

/** Compile the calibrated world-basis retarget once. Reference locomotion is
 * deliberately excluded: only the simulation may move a player in the world. */
export function compileSoccerDesignClips(data,rig,map) {
  const targets=new Map(map.bones.map(b=>[b.target,b]));
  if(targets.size!==rig.joints.length||data.skeleton.bones.some(b=>!map.bones.some(m=>m.source===b.name)))throw Error('Incomplete soccer retarget map');
  const clips=[];
  for(const [name,state] of Object.entries(data.states)) {
    const times=state.keyframes.map(k=>k.time*state.durationSeconds),values=Object.fromEntries(rig.joints.map(j=>[j.name,[]])),hips=[],root=[];
    for(const frame of state.keyframes) {
      const source={},world={};
      for(const b of data.skeleton.bones)source[b.name]=(b.parent?source[b.parent].clone():new T.Quaternion()).multiply(Q(frame.rotations[b.name]));
      for(const joint of rig.joints) {
        const entry=targets.get(joint.name);
        if(!entry||!source[entry.source||entry.inheritSource])throw Error(`Missing soccer target ${joint.name}`);
        world[joint.name]=source[entry.source||entry.inheritSource].clone().multiply(Q(entry.targetBasisWorldQuaternion));
        const local=joint.parent?world[joint.parent].clone().invert().multiply(world[joint.name]):world[joint.name].clone();
        // Keep adjacent keys on the same quaternion hemisphere for interpolation.
        const previous=values[joint.name],n=previous.length;
        if(n&&local.x*previous[n-4]+local.y*previous[n-3]+local.z*previous[n-2]+local.w*previous[n-1]<0)local.set(-local.x,-local.y,-local.z,-local.w);
        previous.push(local.x,local.y,local.z,local.w);
      }
      const h=rig.joints.find(j=>j.name==='Hips').translation,offset=frame.hipsOffsetMeters||[0,0,0];
      hips.push(...h.map((v,i)=>v+offset[i]*map.motionScale));
      root.push(0,0,0);
    }
    const tracks=rig.joints.map(j=>new T.QuaternionKeyframeTrack(`${j.name}.quaternion`,times,values[j.name]));
    tracks.push(new T.VectorKeyframeTrack('Hips.position',times,hips),new T.VectorKeyframeTrack('Root.position',times,root));
    const clip=new T.AnimationClip(name,state.durationSeconds,tracks);
    clip.userData={loop:state.loop};clips.push(clip);
  }
  return clips;
}

/** The lowest skinned vertex of a posed limb is always an extreme vertex of that
 * limb's bind-space hull. Keep, per bone, the vertices extremal along 26
 * directions (dominant weight), so the floor bake evaluates a few hundred
 * vertices per pose instead of every vertex (13,700 per character; measured
 * 01/11/2026: 4.3 s per character for 27 clips on desktop, 0.25 s with this). */
const floorCandidates=new WeakMap();
const hullDirections=[];
for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1])if(x||y||z){const l=Math.hypot(x,y,z);hullDirections.push([x/l,y/l,z/l]);}
export function soccerFloorCandidates(mesh){
  const cached=floorCandidates.get(mesh.geometry);if(cached)return cached;
  const geometry=mesh.geometry,position=geometry.attributes.position,skinIndex=geometry.attributes.skinIndex,skinWeight=geometry.attributes.skinWeight,count=position.count;
  const bones=mesh.skeleton.bones.length,best=new Int32Array(bones*hullDirections.length).fill(-1),bestDot=new Float64Array(bones*hullDirections.length).fill(-Infinity);
  const local=new T.Vector3(),toBone=mesh.skeleton.boneInverses.map(inverse=>new T.Matrix4().multiplyMatrices(inverse,mesh.bindMatrix));
  for(let i=0;i<count;i++){
    let bone=0,weight=-1;
    for(let k=0;k<4;k++){const w=skinWeight.getComponent(i,k);if(w>weight){weight=w;bone=skinIndex.getComponent(i,k);}}
    if(bone>=bones)continue;
    local.fromBufferAttribute(position,i).applyMatrix4(toBone[bone]);
    for(let d=0;d<hullDirections.length;d++){const dir=hullDirections[d],dot=local.x*dir[0]+local.y*dir[1]+local.z*dir[2],slot=bone*hullDirections.length+d;if(dot>bestDot[slot]){bestDot[slot]=dot;best[slot]=i;}}
  }
  const unique=new Set();for(const i of best)if(i>=0)unique.add(i);
  const candidates=Uint32Array.from(unique).sort((a,b)=>a-b);floorCandidates.set(geometry,candidates);return candidates;
}
/** Floor correction is baked at load time, never evaluated by CPU skinning in a
 * live frame. Each character asset can have its own sole/glove geometry. */
export function bakeSoccerDesignFloor(source,clips,{exhaustive=false}={}) {
  const bones={},meshes=[],saved=[];
  source.traverse(o=>{if(o.isBone){bones[o.name]=o;saved.push({bone:o,q:o.quaternion.clone(),p:o.position.clone()});}if(o.isSkinnedMesh)meshes.push(o);});
  const point=new T.Vector3(),out=[];
  source.updateMatrixWorld(true);
  const inverse=new T.Matrix4().copy(source.matrixWorld).invert();
  const samples=meshes.map(mesh=>exhaustive?null:soccerFloorCandidates(mesh));
  const minY=()=>{
    source.updateMatrixWorld(true);for(const mesh of meshes)mesh.skeleton.update();
    let low=Infinity;
    for(let m=0;m<meshes.length;m++){
      const mesh=meshes[m],candidates=samples[m],total=candidates?candidates.length:mesh.geometry.attributes.position.count;
      for(let k=0;k<total;k++){
        mesh.getVertexPosition(candidates?candidates[k]:k,point).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);low=Math.min(low,point.y);
      }
    }
    return low;
  };
  const bindLift=-minY();
  for(const input of clips) {
    const clip=input.clone(),positions=clip.tracks.find(t=>t.name==='Root.position');
    for(let key=0;key<positions.times.length;key++) {
      for(const track of clip.tracks) {
        const [name,property]=track.name.split('.');
        if(property==='quaternion')bones[name].quaternion.fromArray(track.values,key*4);
        else bones[name].position.fromArray(track.values,key*3);
      }
      positions.values[key*3+1]=Math.max(bindLift,-minY())+.002+(exhaustive?0:.0025);
    }
    clip.userData=input.userData;out.push(clip);
  }
  for(const {bone,q,p} of saved){bone.quaternion.copy(q);bone.position.copy(p);}source.updateMatrixWorld(true);
  return out;
}

/** Lightweight presentation state machine. Authored transitions determine fade
 * lengths; animation events never dispatch physics, ownership or scoring. */
/** GPT v7 speed ladder (clips are stride-matched to these speeds; all share the same foot phase:
 * left strike at 0, right strike at .5, so a rung change keeps the phase and the feet do not pop). */
export const SOCCER_V7_LADDER=Object.freeze([['run_1',1.6],['run_2',2.4],['run_3',3.2],['run_4',4.2],['run_5',5.4],['sprint',7.2]]);
export function soccerV7Rung(speed,current=-1){
  const bounds=SOCCER_V7_LADDER.slice(1).map((rung,i)=>(SOCCER_V7_LADDER[i][1]+rung[1])/2);
  let index=bounds.findIndex(b=>speed<b);if(index<0)index=bounds.length;
  // Hysteresis: stay on the current rung until the speed is clearly past the boundary.
  if(current>=0&&Math.abs(index-current)===1){const edge=bounds[Math.min(index,current)];if(Math.abs(speed-edge)<.25)index=current;}
  return index;
}
// v9: the aeroplane holds both arms straight out for 2.2 s, which Roy saw as a T-pose after a goal.
/** The beaten keeper after a goal (soccerShow v1): the first clip that exists. No shipped pack has keeper_after_goal or disappointed (11/11/2026), so a
 * restless idle stands in; the list is the place a Codex clip plugs in. */
export const SOCCER_SHOW_DEJECTED=Object.freeze(['v22_keeper_after_goal','v11_keeper_after_goal','disappointed','v10_idle_weight_shift','v9_idle_weight_shift','v10_idle_relaxed','v9_idle_relaxed','idle']);
const SOCCER_V7_CELEBRATIONS=soccerMotionV9Enabled()?['celebrate_arms_up','celebrate_fist_pump','celebrate_victory_leap']:['celebrate_arms_up','celebrate_fist_pump','celebrate_victory_leap','celebrate_aeroplane'];
/** Feel v2: seconds until a rolling pass reaches the player (straight line at the ball's speed), Infinity for a ball that is not coming. */
export const FEEL_TOUCH_LEAD=.33;
export function feelTouchEta(p,ball){
  const dx=p.x-ball.x,dz=p.z-ball.z,dist=Math.hypot(dx,dz),speed=Math.hypot(ball.vx||0,ball.vz||0);
  if(!(speed>.5)||(dx*(ball.vx||0)+dz*(ball.vz||0))<=0)return Infinity;
  return Math.max(0,dist-.6)/speed;
}
export function createSoccerDesignMotion(mixer,clips,data,config) {
  const actions=Object.fromEntries(clips.map(clip=>{
    const a=mixer.clipAction(clip);a.setLoop(data.states[clip.name].loop?T.LoopRepeat:T.LoopOnce,Infinity);a.clampWhenFinished=true;return [clip.name,a];
  }));
  // Codex v9: walk and jog replace the slowed-down runs of the v7 ladder when the library loaded.
  const codexRuns=Boolean(actions.v9_walk&&actions.v9_jog&&actions.v9_run&&actions.v9_sprint)&&soccerCodexRunEnabled(config),codex=codexRuns||Boolean(actions.v9_walk&&actions.v9_jog&&actions.run_4&&actions.run_5&&actions.sprint);
  const v10=codexRuns&&Boolean(actions.v10_run&&actions.v10_idle_relaxed);
  // v24.1 (`?soccerLocoV2=0`): Codex locomotion-v2 idles and walk (natural arms) in place of the v10 idles and the v9 walk, same speeds.
  const loco241=codexRuns&&soccerLocoV2Enabled()&&SOCCER_V241_IDLES.every(n=>actions[n])&&Boolean(actions[SOCCER_V241_WALK]);
  const idles=loco241?SOCCER_V241_IDLES:v10?SOCCER_V10_IDLES:SOCCER_CODEX_IDLES,idleHome=loco241?SOCCER_V241_IDLES[0]:v10?'v10_idle_relaxed':'v9_idle_relaxed';
  const ladderDef=codexRuns?(loco241?Object.freeze(soccerRunLadder(v10).map(([name,speed])=>[name==='v9_walk'?SOCCER_V241_WALK:name,speed])):soccerRunLadder(v10)):codex?SOCCER_CODEX_LADDER:SOCCER_V7_LADDER,ladderBounds=codexRuns?SOCCER_CODEX_RUN_BOUNDS:codex?SOCCER_CODEX_BOUNDS:null;
  const ladder=ladderDef.map(([name])=>name),hasLadder=Boolean(actions.sprint&&actions.run_3)||codex,isLadder=name=>ladder.includes(name);
  // Codex header clips (v22, see soccer-headers.mjs): present only when the pack loaded and `?soccerHeaders` is not 0.
  const headersOn=soccerHeadersEnabled(config)&&Boolean(actions.v22_header_stand_goal&&actions.v22_header_jump_goal);
  let idleAge=0,cutAccum=0,touchTimer=0,recentSpeed=0;const gate=createLocomotionGate(),switchFast=soccerSwitchVersion()==='v23';
  // Codex clips v13 (v24, see soccer-v24.mjs): present only when the pack loaded and `?soccerClipsV13` is not 0.
  const clipsV24=soccerClipsV13Enabled()&&Boolean(actions.v24_goal_kick&&actions.v24_slide_tackle&&actions.v24_lob_pass),has=n=>Boolean(actions[n]);
  // v24.1 (soccer-r241.mjs): present only when the pack loaded and its switch is on; otherwise every branch below is v24's.
  const tackle241=soccerTackleV2Enabled()&&has(SOCCER_V241_SLIDE.clip)&&has(SOCCER_V241_FALL.clip),air241=has(SOCCER_V241_AIR_CLIPS.volley.right)&&has(SOCCER_V241_AIR_CLIPS.scissor.clip),kicks241=soccerKicksV2Enabled()&&has('v241_placed_kick');
  const contactAt=name=>{const st=data.states[name],c=st?.ballContacts?.find(c=>/strike|contact/.test(c.event));return c?c.time*st.durationSeconds:null;};
  const eventAt=(name,event)=>data.states[name]?.events?.find(e=>e.name===event)?.timeSeconds??null;
  /** Clip time after which a moving player leaves a v24.1 one-shot: the stumble after its balance is back, a kick or volley after its follow,
   * the scissor kicker only once he is up from his back. */
  const v241Release=name=>name===SOCCER_V241_STUMBLE.clip?SOCCER_V241_STUMBLE.follow:name===SOCCER_V241_AIR_CLIPS.scissor.clip?(eventAt(name,'visual_getup_complete')??3):(contactAt(name)??0)+(name.startsWith('v241_volley')?SOCCER_V241_AIR_CLIPS.volley.follow:SOCCER_V241_KICK.follow);
  let fall=null;
  let rung=-1,state=data.initialState,previousMode=null,previousSpeed=0,previousYaw=null,kickTimer=0,stealTimer=0,headerTimer=0,headerPrevTime=0,headerEvents=[],headerPlan=null,lastTransition=null,slide=null,dive=null,restartV24=null;
  // soccer-feel v2 (see soccer-feel.mjs): repaired slide and dive clips on the simulation's clocks, first touch armed before the ball arrives.
  const feel=soccerFeelEnabled(),feelSlide=feel?soccerFeelSlidePlan(data.states):null,feelSlideOn=Boolean(feelSlide&&actions.v8_slide);let armedTouch=null,armed=false,nextFade=null;
  // The run and the crouch before the push-off are far apart: a 0.14 s ramp keeps the crossfade under 25 degrees per frame (measured 28 at 0.1 s).
  const FEEL_SLIDE_BLEND=.14;
  /** Feel v2 slide: one virtual time axis over the repaired clips (soccerFeelSlidePlan). Slide = slideTime, recover = the recovery clock,
   * then the standing player finishes the clip; a moving player blends into the run. Returns true when over. */
  const slideTimelineV2=(p,mode,moving,dt)=>{
    const grace=config.view.slideGraceSeconds??.35;
    if(mode==='slide'){const part=slide.plan.slide,u=1-clamp((p.slideTime||0)/slide.slideSeconds,0,1);slide.cursor={clip:part.clip,time:part.from+u*(part.to-part.from),done:false};}
    else if(mode==='recover'){
      if(slide.recoverSeconds===null){
        // The result of the duel is known now: a lost slide continues on the miss clip at the same point of its fall.
        if(p.slideWon===false&&feelSlide.lost!==feelSlide.won){slide.plan=feelSlide.lost;}
        slide.recoverSeconds=Math.max(.05,p.recover||config.slide?.recoverSeconds||.6);slide.rate=slideFeelRecoverRate(slide.plan.recover,slide.recoverSeconds,grace);
      }
      slide.cursor=slideFeelCursor(slide.plan.recover,slide.plan.tail,(slide.recoverSeconds-clamp(p.recover||0,0,slide.recoverSeconds))*slide.rate);
    }
    else{
      // Rising into a run from the half-up pose: the next locomotion change gets a longer fade (0.12 s popped 25+ degrees per frame, measured).
      if(moving||slide.cursor.done){if(moving&&!slide.cursor.done)nextFade=.22;slide=null;return true;}
      slide.follow=true;slide.progress=(slide.progress??(slide.recoverSeconds??0)*slide.rate)+dt*slide.rate;slide.cursor=slideFeelCursor(slide.plan.recover,slide.plan.tail,slide.progress);
    }
    const {clip,time}=slide.cursor;
    if(state!==clip){change(clip,mode==='slide'?'fall_confirmed':'recovery_allowed',true,{rate:0,fadeSeconds:FEEL_SLIDE_BLEND});slide.age=0;}
    // The clip is scrubbed (time scale 0), so its weight is ramped by hand over SLIDE_BLEND_IN while the previous action fades out.
    slide.age=(slide.age||0)+dt;slide.name=clip;slide.time=time;const action=actions[clip];action.stopFading().setEffectiveWeight(clamp(slide.age/FEEL_SLIDE_BLEND,0,1)).setEffectiveTimeScale(0);action.time=clamp(time,0,data.states[clip].durationSeconds);
    if(slide.cursor.done&&mode!=='slide'&&mode!=='recover'){slide=null;return true;}
    return false;
  };
  /** v24 slide (Codex slide_tackle, one second: contact 0.4, on the ground to 0.6, up by 0.9): the slide clock runs the clip to its
   * contact, the recovery clock the rest; once released, a standing player finishes it at real time and a moving one blends into the run.
   * Scrubbed like feel v2 (time scale 0, weight ramped by hand). Returns true when over. */
  const slideTimelineV24=(p,mode,moving,dt)=>{
    let t;
    if(mode==='slide')t=soccerV24SlideTime('slide',1-clamp((p.slideTime||0)/slide.slideSeconds,0,1));
    else if(mode==='recover'){if(slide.recoverSeconds===null)slide.recoverSeconds=Math.max(.05,p.recover||config.slide?.recoverSeconds||.6);t=soccerV24SlideTime('recover',1-clamp((p.recover||0)/slide.recoverSeconds,0,1));}
    else{
      if(moving||slide.time>=SOCCER_V24_SLIDE.end-1e-5){if(moving)nextFade=.2;slide=null;return true;}
      slide.follow=true;t=Math.min(SOCCER_V24_SLIDE.end,slide.time+dt);
    }
    t=Math.max(t,slide.time);
    if(state!==slide.name){change(slide.name,mode==='slide'?'fall_confirmed':'recovery_allowed',true,{rate:0,fadeSeconds:.08});slide.age=0;}
    slide.age=(slide.age||0)+dt;slide.time=t;const action=actions[slide.name];action.stopFading().setEffectiveWeight(clamp(slide.age/.08,0,1)).setEffectiveTimeScale(0);action.time=clamp(t,0,data.states[slide.name].durationSeconds);
    return false;
  };
  /** v24.1 slide (Codex slide_tackle + getup_fast, one 1.6 s timeline: contact 0.5, on the side 0.8, up at 1.6): the slide clock runs it to
   * the contact, the (0.25 s shorter) recovery clock the fall and the quick get-up; then a standing player finishes at real time and a moving
   * one blends into the run. Scrubbed like v24 (time scale 0, weight ramped by hand). Returns true when over. */
  const slideTimelineV241=(p,mode,moving,dt)=>{
    let t;const S=SOCCER_V241_SLIDE;
    if(mode==='slide')t=soccerV241SlideTime('slide',1-clamp((p.slideTime||0)/slide.slideSeconds,0,1));
    else if(mode==='recover'){if(slide.recoverSeconds===null)slide.recoverSeconds=Math.max(.05,p.recover||config.slide?.recoverSeconds||.6);t=soccerV241SlideTime('recover',1-clamp((p.recover||0)/slide.recoverSeconds,0,1));}
    else{
      if(moving||slide.time>=S.end-1e-5){if(moving)nextFade=.2;slide=null;return true;}
      slide.follow=true;t=Math.min(S.end,slide.time+dt);
    }
    t=Math.max(t,slide.time);
    if(state!==slide.name){change(slide.name,mode==='slide'?'fall_confirmed':'recovery_allowed',true,{rate:0,fadeSeconds:.08});slide.age=0;}
    slide.age=(slide.age||0)+dt;slide.time=t;const action=actions[slide.name];action.stopFading().setEffectiveWeight(clamp(slide.age/.08,0,1)).setEffectiveTimeScale(0);action.time=clamp(t,0,data.states[slide.name].durationSeconds);
    return false;
  };
  /** v24.1 fouled carrier: fall_foul + getup_foul (2 s of clip) scrubbed on the simulation's fouled clock, so he is on his feet when it ends. */
  const fallTimelineV241=(p,dt)=>{
    const F=SOCCER_V241_FALL,total=Math.max(.05,fall?.seconds||p.fouledTime||1),t=F.end*(1-clamp((p.fouledTime||0)/total,0,1));
    if(state!==F.clip){fall={seconds:Math.max(.05,p.fouledTime||1),age:0};change(F.clip,'fall_confirmed',true,{rate:0,fadeSeconds:.08});}
    fall.age+=dt;const action=actions[F.clip];action.stopFading().setEffectiveWeight(clamp(fall.age/.08,0,1)).setEffectiveTimeScale(0);action.time=clamp(Math.max(t,action.time),0,data.states[F.clip].durationSeconds);
  };
  /** Map the simulation's slide and recovery clocks onto the composite slide clip.
   * The slide part follows slideTime exactly; the fall and the getting up are
   * given the recovery plus `slideGraceSeconds` so they are not rushed, and keep
   * playing while the player stands still. Returns true when the timeline is over. */
  const slideTimeline=(p,mode,moving,dt)=>{
    const clip=data.states[slide.name],action=actions[slide.name],total=clip.durationSeconds,slideDur=clip.slideSeconds;
    let t=slide.time;
    if(mode==='slide'){t=Math.max(t,(1-clamp((p.slideTime||0)/slide.slideSeconds,0,1))*slideDur);}
    else if(mode==='recover'){
      if(slide.recoverSeconds===null){slide.recoverSeconds=Math.max(.05,p.recover||config.slide?.recoverSeconds||.6);slide.rate=Math.max(1,(total-slideDur)/(slide.recoverSeconds+(config.view.slideGraceSeconds??.35)));}
      // The simulation's 0.6 s recovery used to play the whole fall and get-up (2.5 s of clip) at up to 2.7x: measured pops of 53-57 degrees per
      // frame. The v9 timeline is now stretched over recovery + SLIDE_SLOW_SECONDS; once the simulation lets go, a standing player finishes the
      // get-up at the rate it had (a moving player interrupts it into the run, as before). `?soccerSlideSlow=1` turns this on (default off).
      const slow=soccerSlideSlowEnabled()&&slide.recoverSeconds>=SLIDE_SLOW_MIN_RECOVER,stretch=soccerSlideSlowEnabled()&&!slow?SLIDE_SLOW_SECONDS*0:0,span=slide.recoverSeconds+stretch;
      const v9=soccerMotionV9Enabled()?slideRecoverTime(clip.parts,span,clamp((slide.recoverSeconds-clamp(p.recover||0,0,slide.recoverSeconds))/span,0,1),slow?{fallMaxSpeed:SLIDE_FALL_MAX_SPEED}:{}):null;
      if(v9!==null&&clip.parts?.length>=3){const rise=clip.parts[2];slide.rate=Math.max(1,rise.durationSeconds*.78/(Math.max(.05,span)*(1-clamp(clip.parts[1].durationSeconds/((slow?SLIDE_FALL_MAX_SPEED:3)*span),.15,.45))));}
      t=v9!==null?Math.max(t,v9):Math.max(t,slideDur+(slide.recoverSeconds-clamp(p.recover||0,0,slide.recoverSeconds))*slide.rate);
    }
    else{
      // The simulation has released the player. Finish the getting up only while
      // they stand; the first step blends straight into locomotion.
      if(moving||t>=total-1e-5){slide=null;return true;}
      slide.follow=true;t=Math.min(total,t+dt*Math.max(1,slide.rate));
    }
    slide.age=(slide.age||0)+dt;slide.time=t;action.stopFading().setEffectiveWeight(soccerSlideSlowEnabled()?clamp(slide.age/SLIDE_BLEND_IN,0,1):1).setEffectiveTimeScale(0);action.time=clamp(t,0,total);
    if(t>=total-1e-5&&mode!=='slide'&&mode!=='recover'){slide=null;return true;}
    return false;
  };
  const clean=[],boneByName={};let cleanSaved=false;
  mixer.getRoot().traverse(bone=>{if(bone.isBone){clean.push({bone,q:bone.quaternion.clone(),p:bone.position.clone()});boneByName[bone.name]=bone;}});
  for(const [alias,name] of Object.entries(ATHLETE_ALIASES))if(!boneByName[alias]&&boneByName[name])boneByName[alias]=boneByName[name]; // the athlete rig names the chest Spine1
  // Procedural arm swing over the locomotion clips (see soccer-arm-swing.mjs).
  const standLayer={weight:0,breath:0},standPose={},standOn=soccerMotionV9Enabled();
  const arm={phase:0,weight:0,sprint:0,carry:0},armPose={},applyArms=createArmSwingApplier(T,mixer.getRoot(),boneByName);
  const LOCOMOTION=new Set(['run','dribble_run','turn_left','turn_right','decelerate']),ARM_PHASE={run:0,dribble_run:0}; // both authored cycles start with the left foot in front
  // motion blend v1 (`?motionBlend=1`, motion-blend-runtime.mjs): a v24 throw-in or keeper throw into a standing idle is an inertial blend
  // over the live target instead of the crossfade. Written over the mixer's pose before the clean copy, so the arm layers run on it as usual.
  let blender=null,pendingBlend=null;
  if(motionBlendEnabled()){try{blender=createMotionBlender(canonicalBones(mixer.getRoot()));}catch{blender=null;}}
  const updateMixer=dt=>{
    if(cleanSaved)for(const pose of clean){pose.bone.quaternion.copy(pose.q);pose.bone.position.copy(pose.p);}
    blender?.restore();
    mixer.update(dt);
    if(blender){if(pendingBlend){blender.begin(pendingBlend);pendingBlend=null;}blender.apply(dt);blender.record(dt);}
    for(const pose of clean){pose.q.copy(pose.bone.quaternion);pose.p.copy(pose.bone.position);}cleanSaved=true;
  };
  const distanceGait=gaitEnabled()?createSoccerGaitClock():null;
  const gaitNames=[...new Set([...ladder,'run','dribble_run'])];
  actions[state].play();
  const change=(name,event,force=false,{at=0,rate=1,fadeSeconds}={})=>{
    if(!actions[name]||name===state&&!force)return;
    const transition=data.transitions.find(t=>(t.source===state||t.source==='*')&&t.target===name&&(!event||t.on===event));
    const fade=fadeSeconds??nextFade??(soccerHeaderState(state)?SOCCER_HEADER_EXIT_FADE:null)??transition?.visualBlendSeconds??.12;nextFade=null;
    const outgoing=actions[state],incoming=actions[name];
    const cls=blender&&blender.ready&&incoming!==outgoing?soccerBlendClass(state,name):null;
    if(cls){
      // motion blend: the target plays alone at full weight; the blend starts in the next mixer update from the displayed pose
      for(const a of Object.values(actions))if(a!==incoming)a.stopFading().setEffectiveWeight(0);
      incoming.reset().setEffectiveWeight(1).setEffectiveTimeScale(rate);incoming.time=at;incoming.play();
      const C=MOTION_BLEND_CLASSES.soccer[cls];pendingBlend={clip:incoming.getClip(),at,rate,loop:Boolean(data.states[name]?.loop),cls,method:C.method,duration:C.duration};
    }else{
    if(incoming!==outgoing)outgoing.fadeOut(fade);
    incoming.reset().setEffectiveWeight(1).setEffectiveTimeScale(rate);incoming.time=at;
    if(incoming!==outgoing)incoming.fadeIn(fade);incoming.play();
    }
    state=name;lastTransition=event||name;gate?.changed();
  };
  return {
    actions,/** Seconds into a state at which its authored ball contact happens (null if it has none). */contactTime(name){const st=data.states[name],c=st?.ballContacts?.find(c=>/strike|contact/.test(c.event));return c?c.time*st.durationSeconds:null;},get state(){return state;},get lastTransition(){return lastTransition;},get armSwing(){return arm;},get slide(){return slide?{name:slide.name,time:slide.time,rate:slide.rate,follow:slide.follow,v2:Boolean(slide.plan||slide.v24)||Boolean(slide.v241),v24:Boolean(slide.v24),v241:Boolean(slide.v241)}:null;},
    /** v24: the clip a restart is scrubbing, when it is one of the Codex v13 clips (the view eases the held ball onto the simulation's). */
    get restartClip(){return restartV24;},
    /** motion blend v1 (`?motionBlend=1` only): counts and the blend in progress; null without the flag. */
    get motionBlend(){return blender?blender.stats:null;},
    /** The Codex header clip is playing: its hips carry the jump, so the view must not lift the body a second time. */
    get ownsHeight(){return headersOn&&soccerHeaderState(state);},
    get header(){return soccerHeaderState(state)&&actions[state]?{name:state,time:actions[state].time,contact:headerPlan?.contact??null,phase:soccerHeaderPhase(data.states[state],actions[state].time),events:headerEvents.map(e=>e.name)}:null;},
    /** Feel v2: the dive clip has landed and is not yet back on its feet; the view holds the body where it landed meanwhile. */
    get diveGround(){return Boolean(dive?.v2&&state===dive.name&&actions[state].time>=dive.land&&actions[state].time<dive.stand);},
    get dive(){return dive?{name:dive.name,time:actions[dive.name]?.time??0,contact:dive.contact,land:dive.land,stand:dive.stand,rate:dive.rate,v2:Boolean(dive.v2)}:null;},
    update(p,s,animation,dt) {
      if(dt>0||p.restartMotion)distanceGait?.restore();
      const restart=p.restartMotion;
      // v24: a goal kick, a keeper's throw or a throw-in plays the Codex v13 clip on the simulation's own restart clock (soccerV24RestartClip).
      const v24r=clipsV24&&restart?soccerV24RestartClip(restart,s.restart?.player===p.id?s.restart.type:null,has):null;restartV24=v24r?.name??null;
      const restartName=v24r?v24r.name:restart&&actions[restart.kind]?restart.kind:null;
      if(restartName){
        distanceGait?.update(actions,state,gaitNames,p,dt,false);
        if(state!==restartName){for(const action of Object.values(actions))action.stopFading().setEffectiveWeight(0);change(restartName,'restart-action',true,{rate:0,fadeSeconds:0});}
        const action=actions[restartName];action.stopFading().setEffectiveWeight(1).setEffectiveTimeScale(0);action.time=clamp(v24r?v24r.time:restart.elapsed,0,data.states[restartName].durationSeconds);
        kickTimer=p.kickTime||0;stealTimer=p.stealTime||0;previousMode=animation.mode;
        updateMixer(0);return state;
      }
      if(dt<=0)return state;
      const speed=Math.hypot(p.vx,p.vz),yaw=Math.atan2(p.fx,p.fz),mode=animation.mode,turn=previousYaw===null?0:wrap(yaw-previousYaw);
      cutAccum=cutAccum*Math.exp(-dt/.2)+turn;recentSpeed=Math.max(speed,recentSpeed*Math.exp(-dt/.3));
      const moving=gate?gate.update(speed,dt):speed>(config.view.animation.idleSpeed||.2),edge=mode!==previousMode,mine=switchFast&&p.id===s.controlled&&p.team===0;
      const kick=(p.kickTime||0)>kickTimer+1e-6||(p.stealTime||0)>stealTimer+1e-6;
      // A new header (the simulation has just set headerTime): which clip, from the ball's height, the player's speed, the turn of the body and clearance.
      const headerClip=headersOn&&(p.headerTime||0)>headerTimer+1e-6&&mode==='header'?soccerHeaderClip({clear:soccerHeaderIsClear(p,s),ballHeight:s.ball.y||0,speed:recentSpeed,turn:cutAccum},n=>Boolean(actions[n])):null;
      // v24.1: a volley or a backward scissor kick the simulation has just struck (headerTime rose with aerialKind set); the fouled carrier is up.
      const airStrike=air241&&(p.headerTime||0)>headerTimer+1e-6&&(mode==='volley'||mode==='scissor')?mode:null;
      if(fall&&mode!=='fouled'){fall=null;if(state===SOCCER_V241_FALL.clip)nextFade=.25;}
      if(slide&&state!==slide.name)slide=null;
      // soccerShow v1 may name the clip (team-mates clap / hop, winners cycle the pack); otherwise the scorer's pick by id as before.
      if(mode==='celebrate'&&edge){const hint=animation.clipHint,variants=[...SOCCER_V7_CELEBRATIONS,...SOCCER_CODEX_CELEBRATIONS].filter(n=>actions[n]);change(hint&&actions[hint]?hint:variants.length?variants[(p.id||0)%variants.length]:'celebrate','result_success');}
      else if(mode==='dejected'&&edge){const name=SOCCER_SHOW_DEJECTED.find(n=>actions[n]);if(name)change(name,'result_fail');}
      else if(mode==='dejected'&&soccerKeeperDejectedNext(state,actions[state]?.time??0,data.states[state]?.durationSeconds??0,n=>Boolean(actions[n]))){change('v22_disappointed','result_fail',false,{fadeSeconds:SOCCER_KEEPER_AFTER_GOAL_FADE});}
      else if(mode==='slide'&&edge&&tackle241){
        // v24.1: Codex slide + quick get-up on the simulation's slide and (shorter) recovery clocks (slideTimelineV241); the yaw lock of feel v2 applies.
        slide={v241:true,name:SOCCER_V241_SLIDE.clip,kind:p.slideKind||'straight',time:0,slideSeconds:Math.max(.05,p.slideTime||config.slide?.seconds||.35),recoverSeconds:null,rate:1,follow:false};
        slideTimelineV241(p,mode,moving,dt);
      }
      else if(mode==='slide'&&edge&&clipsV24&&actions[SOCCER_V24_SLIDE.clip]){
        // v24: Codex slide_tackle on the simulation's slide and recovery clocks (slideTimelineV24); the yaw lock of feel v2 applies (slide.v2).
        slide={v24:true,name:SOCCER_V24_SLIDE.clip,kind:p.slideKind||'straight',time:0,slideSeconds:Math.max(.05,p.slideTime||config.slide?.seconds||.35),recoverSeconds:null,rate:1,follow:false};
        slideTimelineV24(p,mode,moving,dt);
      }
      else if(mode==='slide'&&edge&&feelSlideOn){
        // Feel v2: the repaired v8 slide (won) or v9 miss + quick get-up (lost), see slideTimelineV2(). Entered just before the push-off so the
        // run crosses into the crouch within the 0.08 s fade; the yaw is locked to the slide direction by the character update.
        slide={plan:feelSlide.won,name:feelSlide.won.slide.clip,kind:p.slideKind||'straight',time:0,slideSeconds:Math.max(.05,p.slideTime||config.slide?.seconds||.35),recoverSeconds:null,rate:1,follow:false,cursor:null};
        slideTimelineV2(p,mode,moving,dt);
      }
      else if(mode==='slide'&&edge&&actions['slide-'+(p.slideKind||'straight')]){
        // One continuous authored timeline (slide, fall, get up) driven by the
        // simulation's own slide and recovery clocks; see slideTimeline().
        const name='slide-'+(p.slideKind||'straight');slide={name,kind:p.slideKind||'straight',time:0,slideSeconds:Math.max(.05,p.slideTime||config.slide?.seconds||.35),recoverSeconds:null,rate:1,follow:false};
        change(name,'fall_confirmed',true,{rate:0,fadeSeconds:.08});
      }
      else if(mode==='slide'&&edge){
        // The authored variant plays through the simulation's slide and the first
        // part of its recovery; the getting-up clip fills the remaining recovery.
        const kind=p.slideKind&&actions['slide_'+p.slideKind]?'slide_'+p.slideKind:'fall',clip=data.states[kind],total=Math.max(.2,(p.slideTime||0)+(config.slide?.variants?.[p.slideKind]?.recoverSeconds??config.slide?.recoverSeconds??.6)*.45);
        change(kind,'fall_confirmed',true,{rate:Math.max(1,clip.durationSeconds/total)});
      }
      else if(mode==='recover'&&edge&&slide&&state===slide.name){
        // A missed tackle continues on the miss timeline from the same instant (feel v2 switches clips inside slideTimelineV2).
        if(slide.v241)slideTimelineV241(p,mode,moving,dt);
        else if(slide.v24)slideTimelineV24(p,mode,moving,dt);
        else if(slide.plan)slideTimelineV2(p,mode,moving,dt);
        else if(p.slideWon===false&&actions[slide.name+'-miss']){const name=slide.name+'-miss';change(name,'recovery_allowed',true,{rate:0,fadeSeconds:0});actions[name].time=slide.time;slide.name=name;}
      }
      else if(mode==='fouled'&&tackle241)fallTimelineV241(p,dt);
      else if(mode==='dive'&&edge){
        // GPT v7 keeper dives: the side comes from the dive direction against the keeper's facing
        // (anatomical left is (cos yaw, -sin yaw) in x,z), the high clip from the ball height.
        const left=-Math.sin(yaw)*(p.diveZ||1)>0,high=(s.ball.y||0)>1.1&&left;
        // Feel v2: repaired v11 dives for a reachable ball, repaired v8 rows otherwise, contact at 70% of the simulated dive, landing and
        // getting up near real time with the body held where it landed (diveGround). The ball's own side decides left/right as before.
        // v24.1: Codex dives low / middle / high by the ball's height, each with its own get-up (soccerV241DiveClip), on the feel v2 plan.
        const v241Dive=tackle241?soccerV241DiveClip(left,s.ball.y||0,has):null,plan241=v241Dive&&soccerFeelDivePlan(data.states[v241Dive],config.goalkeeping?.diveSeconds||.65);
        const feelName=!plan241&&feel?soccerFeelDiveClip(left,s.ball.y||0,n=>Boolean(actions[n])):null,feelPlan=feelName&&soccerFeelDivePlan(data.states[feelName],config.goalkeeping?.diveSeconds||.65);
        if(plan241){dive={name:v241Dive,v2:true,...plan241};change(v241Dive,'fall_confirmed',true,{at:plan241.at,rate:plan241.rate,fadeSeconds:.1});}
        else if(feelPlan){dive={name:feelName,v2:true,...feelPlan};change(feelName,'fall_confirmed',true,{at:feelPlan.at,rate:feelPlan.rate,fadeSeconds:.1});}
        else{
        const v11=soccerKeeperV11Enabled()?soccerV11DiveClip(left,s.ball.y||0,n=>Boolean(actions[n])):null,plan11=v11&&soccerV11DivePlan(data.states[v11]);
        const v8=plan11?null:soccerV8DiveClip(left,s.ball.y||0,n=>Boolean(actions[n])),plan=plan11||(v8&&soccerV8DivePlan(data.states[v8])),diveName=plan11?v11:v8;
        if(plan){dive={name:diveName,contact:plan.contact,settleRate:plan.settleRate,rate:plan.rate};change(diveName,'fall_confirmed',true,{at:plan.at,rate:plan.rate,fadeSeconds:soccerSlideSlowEnabled()?.12:.06});}
        else{
          const chosen=actions.keeper_dive_left?(high?'keeper_dive_high':left?'keeper_dive_left':'keeper_dive_right'):'fall';
          change(chosen,'fall_confirmed',true,{rate:chosen==='fall'?1:data.states[chosen].durationSeconds/1.05});
        }
        }
      }
      else if(dive?.v2&&state===dive.name&&actions[state].time<dive.stand&&((tackle241&&mode==='dive')||mode==='catch'||mode==='recover'||mode==='idle'||mode==='run')){/* feel v2: the dive lands and gets up on its own clip; v24.1 also keeps it during the simulated dive after its first frame */}
      else if(mode==='recover'&&edge){
        const kind=p.slideKind&&actions['slide_'+p.slideKind+'_recover']?(p.slideWon===false&&actions.slide_miss?'slide_miss':'slide_'+p.slideKind+'_recover'):'recover',clip=data.states[kind],total=Math.max(.2,(p.recover||0)*(kind==='slide_miss'?.5:.75));
        change(kind,'recovery_allowed',true,{rate:Math.max(1,clip.durationSeconds/total)});
      }
      else if(airStrike==='volley'){
        // v24.1: the foot on the ball's side (where the ball was a tick before the strike), entered just before its authored contact
        const A=SOCCER_V241_AIR_CLIPS.volley,name=A[soccerVolleyFoot(p,{x:s.ball.x-(s.ball.vx||0)/30,z:s.ball.z-(s.ball.vz||0)/30})],c=contactAt(name)??1.3;
        change(name,'action',true,{at:Math.max(0,c-A.lead),rate:A.rate,fadeSeconds:.08});
      }
      else if(airStrike==='scissor'){const A=SOCCER_V241_AIR_CLIPS.scissor,c=contactAt(A.clip)??1.3;change(A.clip,'action',true,{at:Math.max(0,c-A.lead),rate:A.rate,fadeSeconds:.1});}
      else if(mode==='stumble'&&edge&&tackle241&&has(SOCCER_V241_STUMBLE.clip))change(SOCCER_V241_STUMBLE.clip,'reaction',true,{fadeSeconds:.08});
      else if(headerClip){
        // Entered just before the clip's own contact, so it meets the strike the simulation has already made; the way out is a 6 frame fade.
        headerPlan=soccerHeaderPlan(data.states[headerClip]);
        change(headerClip,'action',true,{at:headerPlan.at,rate:1,fadeSeconds:SOCCER_HEADER_ENTRY_FADE});headerPrevTime=headerPlan.at;
      }
      else if((mode==='kick'||mode==='steal')&&kick) {
        // The simulation has already released the ball. Enter immediately before
        // the authored contact, then fit only the follow-through to its existing
        // countdown. No physics release, countdown or result is delayed.
        // v24: a lofted pass (the `loft` event, also the v23 lob button) plays the Codex v13 lob pass.
        const v24lob=clipsV24?soccerV24LobClip(s,p,has):null;
        // v24.1: Codex kicks-v2 by situation (soccerV241KickClip); the child's lob keeps the v24 lob pass unless it is a cross from the wing.
        const k241raw=kicks241&&mode==='kick'?soccerV241KickClip({event:s.event,player:p,ball:s.ball,attackDir:s.attackDir,pitch:config.pitch,speed,keeper:s.players?.find(q=>q.team!==p.team&&q.role==='keeper')},has):null,k241=k241raw&&!(v24lob&&k241raw!=='v241_wing_cross')?k241raw:null;
        if(k241){const c=contactAt(k241)??.4,K=SOCCER_V241_KICK,m=config.view.athlete?.motion||{};change(k241,'action',true,{at:Math.max(0,c-K.lead),rate:K.rate,fadeSeconds:m.kickFadeIn??.025});}
        else{
        const v9k=!v24lob&&codex?soccerCodexKickClip(s,speed,n=>Boolean(actions[n])):null,v8=v24lob||v9k||soccerV8KickClip(s,n=>Boolean(actions[n])),requested=v8||(s.event?.type==='shot'?'kick_power':s.ball.flight?'pass_long':'pass_short'),name=actions[requested]?requested:'kick';
        const clip=data.states[name],contact=clip.ballContacts?.find(c=>/strike|contact/.test(c.event));
        const contactTime=(contact?.time??.35)*clip.durationSeconds,m=config.view.athlete?.motion||{};
        const at=Math.max(0,contactTime-(m.contactLead??.03));
        const remaining=Math.max(.08,(mode==='steal'?p.stealTime:p.kickTime)||config.ai?.kickAnimationSeconds||.42);
        change(name,'action',true,{at,rate:(clip.durationSeconds-at)/remaining,fadeSeconds:m.kickFadeIn??.025});
        }
      }
      else if(soccerHeaderState(state)&&actions[state]&&actions[state].time<data.states[state].durationSeconds-.05&&!(moving&&actions[state].time>(headerPlan?.contact??0)+SOCCER_HEADER_FOLLOW)){/* a Codex header plays through its contact and follow-through */}
      else if(feel&&v10&&p.role!=='keeper'&&s.passTarget&&s.passTarget.player===p.id&&s.ball.owner===null&&!s.ball.flight&&armedTouch!==s.passTarget&&!(['kick','steal','slide','recover','celebrate','dive'].includes(mode))&&feelTouchEta(p,s.ball)<=FEEL_TOUCH_LEAD&&soccerV10FirstTouchClip(s.ball.y||0,speed,p.id||0,n=>Boolean(actions[n]))){
        // Feel v2: the pass is about to reach him. The first touch starts now so its authored contact (0.33 s in) meets the ball instead of
        // starting when the ball is already at his feet; the arrival itself (receiveTime) then does not retrigger it.
        armedTouch=s.passTarget;armed=true;change(soccerV10FirstTouchClip(s.ball.y||0,speed,p.id||0,n=>Boolean(actions[n])),'receive',true,{at:Math.max(0,.33-feelTouchEta(p,s.ball)),rate:1,fadeSeconds:.06});
      }
      else if(clipsV24&&p.role!=='keeper'&&(p.receiveTime||0)>touchTimer+1e-6&&!(['kick','steal','slide','recover','celebrate'].includes(mode))&&!armed&&soccerV24ChestClip(p.receiveHeight||0,p.receiveSpeed||0,has)){
        // v24: a high pass met standing at chest height: the Codex v13 chest control, entered just before its receive (0.6 s).
        change('v24_chest_control','receive',true,{at:SOCCER_V24_CHEST.receive-SOCCER_V24_CHEST.lead,rate:1,fadeSeconds:.08});
      }
      else if(v10&&p.role!=='keeper'&&(p.receiveTime||0)>touchTimer+1e-6&&!(['kick','steal','slide','recover','celebrate'].includes(mode))&&!armed&&soccerV10FirstTouchClip(p.receiveHeight||0,p.receiveSpeed||0,p.id||0,n=>Boolean(actions[n]))){
        // The ball has just reached him: the short first touch, entered just before its receive event (0.33 s into the clip).
        change(soccerV10FirstTouchClip(p.receiveHeight||0,p.receiveSpeed||0,p.id||0,n=>Boolean(actions[n])),'receive',true,{at:.2,rate:1.1,fadeSeconds:.06});
      }
      else if(v10&&p.role!=='keeper'&&(isLadder(state)||state==='turn_left'||state==='turn_right')&&recentSpeed>=SOCCER_V10_CUT_MIN_SPEED&&Math.abs(turn)>SOCCER_V10_CUT_MIN_STEP&&soccerV10CutClip(cutAccum,n=>Boolean(actions[n]),turn/dt)){
        const raw=soccerV10CutClip(cutAccum,n=>Boolean(actions[n]),turn/dt),name=gate?softenCut(raw,n=>Boolean(actions[n])):raw;cutAccum=0;change(name,'cut',true,{fadeSeconds:.06});
      }
      else if(mode==='catch'&&edge)change((p.role==='keeper'&&soccerCodexKeeperCatch(s.ball.y||0,n=>Boolean(actions[n])))||(p.role==='keeper'&&actions.keeper_catch?'keeper_catch':'catch'),'receive');
      else if(soccerV241Held(state)&&actions[state]&&actions[state].time<data.states[state].durationSeconds-.05&&!(moving&&actions[state].time>v241Release(state))){/* a v24.1 one-shot (kick, volley, scissor, stumble) plays through its contact */}
      else if(soccerV24Held(state)&&actions[state]&&actions[state].time<data.states[state].durationSeconds-.05&&!(moving&&actions[state].time>SOCCER_V24_HELD[state].contact+SOCCER_V24_HELD[state].follow)){/* a v24 one-shot (lob pass, chest control) plays through its contact */}
      else if(state==='v9_run_brake'&&!(moving&&actions[state].time>(mine?heldClipRelease(state,true):.2))&&actions[state].time<data.states[state].durationSeconds-.05){/* the brake plays to its end unless the player clearly sets off again */}
      else if((soccerCodexHeld(state)||soccerV10Held(state))&&actions[state]&&actions[state].time<data.states[state].durationSeconds-.05&&!(moving&&actions[state].time>(mine?heldClipRelease(state,true):.7))){/* a Codex once-clip plays to its end */}
      else if(slide&&state===slide.name&&!(slide.v241?slideTimelineV241:slide.v24?slideTimelineV24:slide.plan?slideTimelineV2:slideTimeline)(p,mode,speed>(config.view.animation.idleSpeed||.2),dt)){/* the slide timeline is still playing */}
      else if(!['celebrate','fall','recover','kick','kick_power','pass_short','pass_long','catch','keeper_catch','slide_miss'].includes(state)&&!state.startsWith('slide_')&&!state.startsWith('keeper_dive')&&!state.startsWith('v8_keeper_dive')&&!state.startsWith('v11_keeper_dive')&&state!=='v8_shot'&&!state.startsWith('v8_pass')&&!state.startsWith('celebrate_')||actions[state].time>=data.states[state].durationSeconds-1e-5) {
        const running=['run','dribble_run','defensive_jockey'].includes(state)||isLadder(state);
        let locomotion=s.ball.owner===p.id&&actions.dribble_run?'dribble_run':s.mode==='defense'&&actions.defensive_jockey&&speed<config.view.animation.runSpeed?'defensive_jockey':'run';
        if(hasLadder&&locomotion==='run'){rung=soccerLadderRung(ladderDef,speed,isLadder(state)?ladder.indexOf(state):rung,ladderBounds);locomotion=ladder[rung];}
        if(mode==='celebrate'||mode==='dejected'){/* Hold the authored celebration (or the beaten keeper's stance) until the goal phase ends. */}
        else if(gate&&!gate.canChange()&&!(mine&&moving)&&(running||idles.includes(state)||state==='idle'||state==='v9_goalkeeper_ready'||state==='v8_keeper_ready'||state==='turn_left'||state==='turn_right'||state==='decelerate')){/* v23: a locomotion clip is kept SOCCER_LOCOMOTION_DWELL before the next one */}
        else if(!moving&&running)change(codex&&actions.v9_run_brake?(previousSpeed>=SOCCER_CODEX_BRAKE_FROM?'v9_run_brake':(p.role==='keeper'&&actions.v9_goalkeeper_ready?'v9_goalkeeper_ready':actions[idleHome]?idleHome:'idle')):'decelerate','slowing');
        else if(!moving)change(p.role==='keeper'&&actions.v9_goalkeeper_ready?'v9_goalkeeper_ready':p.role==='keeper'&&actions.v8_keeper_ready?'v8_keeper_ready':actions[idleHome]?(idles.includes(state)?state:idleHome):'idle','stopped');
        else if(running&&Math.abs(turn)>.16&&(!gate||gate.turnAllowed(speed)))change(turn<0?'turn_left':'turn_right',turn<0?'turn_left':'turn_right');
        else if((gate?gate.decelerating:speed<previousSpeed-.15)&&running)change('decelerate','slowing');
        else if(!['turn_left','turn_right','decelerate'].includes(state)||actions[state].time>=data.states[state].durationSeconds-1e-5){
          // Rung to rung keeps the foot phase; every other entry starts the cycle.
          const phase=isLadder(state)&&isLadder(locomotion)?(actions[state].time/data.states[state].durationSeconds)%1:0;
          change(locomotion,'moving',false,{at:phase*(data.states[locomotion]?.durationSeconds||0)});
        }
      }
      if(dive&&state===dive.name)actions[state].setEffectiveTimeScale(actions[state].time>=dive.contact?dive.settleRate:dive.rate);
      else if(dive&&state!==dive.name)dive=null;
      if(['run','dribble_run','defensive_jockey'].includes(state))actions[state].setEffectiveTimeScale(clamp(speed/(config.view.animation.runSpeed||4.5),.55,1.7));
      else if(isLadder(state)){const walk=state==='v9_walk'||state===SOCCER_V241_WALK;actions[state].setEffectiveTimeScale(clamp(speed/ladderDef[ladder.indexOf(state)][1],walk?.6:.5,walk?1.6:1.4));}
      if(codex&&p.role!=='keeper'&&idles.includes(state)&&!moving){idleAge+=dt;if(idleAge>=soccerCodexIdleHold(p.id||0)){idleAge=0;change(idles[(idles.indexOf(state)+1)%idles.length],'idle_variety',true,{fadeSeconds:.35});}}else idleAge=0;
      previousMode=mode;previousSpeed=speed;previousYaw=yaw;kickTimer=p.kickTime||0;stealTimer=p.stealTime||0;headerTimer=p.headerTime||0;touchTimer=p.receiveTime||0;
      // An armed touch is spent by the arrival (or by any other clip taking over); the next pass arms again.
      if(armed&&((p.receiveTime||0)>touchTimer+1e-6||!state.startsWith('v10_first_touch_')))armed=false;
      if(armedTouch&&s.passTarget!==armedTouch&&!armed)armedTouch=null;
      distanceGait?.update(actions,state,gaitNames,p,dt,s.phase==='playing'&&moving&&['run','sprint'].includes(mode));
      updateMixer(dt);
      // takeoff / contact / land passed during this step (for tests and the dev overlay; the simulation never waits for them).
      if(soccerHeaderState(state)&&actions[state]){const t=actions[state].time;headerEvents=t>=headerPrevTime?soccerHeaderEvents(data.states[state],headerPrevTime,t):[];headerPrevTime=t;}else headerEvents=[];
      const runSpeed=config.view.animation.runSpeed||4.5,idle=config.view.animation.idleSpeed||.2,locomotion=LOCOMOTION.has(state)&&moving;
      const clipPhase=state==='run'||state==='dribble_run'?(actions[state].time/data.states[state].durationSeconds+ARM_PHASE[state])%1:NaN;
      armSwingState(arm,dt,{locomotion,clipPhase,speed01:(speed-idle)/(runSpeed-idle),sprint01:Math.max(mode==='sprint'?1:0,(speed-runSpeed)/2),carrying:s.ball.owner===p.id});
      if(arm.weight>0)applyArms(armSwingPose(arm.phase,1,arm.sprint,arm.carry,undefined,armPose),arm.weight);
      // v9: natural arms while standing, turning or shadowing (the authored clips hold them out like a T-pose).
      if(standOn){armStandState(standLayer,dt,armStandWeight(state)*(1-clamp(arm.weight,0,1)*(moving?1:0)));if(standLayer.weight>0)applyArms(armStandPose(state,standLayer.breath,standLayer.weight,standPose),1);}
      return state;
    },
  };
}

/** After an AI keeper's throw/punt leaves the hand the simulation walks him back to goal at once, while the
 * authored clip is still swinging the arm/leg forward (it read as a follow-through backwards). The view keeps him
 * standing where he released, facing the ball's way, until the clip ends, then eases him to his real place.
 * Presentation only: positions in the simulation are untouched. `?keeperKick=0` restores the old look. */
const KEEPER_KICKS=new Set(['keeperThrow','keeperPunt']),KEEPER_EASE=.3;
const keeperKickOn=new URLSearchParams(globalThis.location?.search||'').get('keeperKick')!=='0';
export function keeperStand(character,p,s,dt){
  const m=p.restartMotion;
  if(keeperKickOn&&m&&KEEPER_KICKS.has(m.kind)&&m.released&&p.id!==s.controlled){
    return character.stand||(character.stand={x:p.x,z:p.z,yaw:Math.atan2(p.fx,p.fz),ease:0});
  }
  // Feel v2: a dived keeper lies where he landed until the clip has him back on his feet (the simulation may already be walking him
  // back to goal; the lying body must not glide over the grass), then eases to his real place like after a throw.
  if(character.motion?.diveGround){const st=character.stand||(character.stand={x:p.x,z:p.z,yaw:character.yaw??Math.atan2(p.fx,p.fz),ease:0});st.hold=true;st.ease=0;return st;}
  if(character.stand){
    const st=character.stand;st.hold=false;st.ease+=dt/KEEPER_EASE;
    if(st.ease>=1){character.stand=null;return null;}
    const u=st.ease*st.ease*(3-2*st.ease);return {x:st.x+(p.x-st.x)*u,z:st.z+(p.z-st.z)*u,yaw:Math.atan2(p.fx,p.fz)};
  }
  return null;
}

/** Feel v2: the body faces the slide direction for the whole slide and recovery (the simulation keeps the pre-slide facing; the authored
 * clip slides forward). Locked on the first slide frame, released when the slide timeline is over. Returns null when not sliding. */
export function feelSlideYaw(character,p,motion){
  if(!motion?.slide?.v2){character.slideYaw=null;return null;}
  if(p.slideTime>0&&(character.slideYaw==null||!character.slideLocked)){character.slideYaw=Math.atan2(p.slideX||p.fx,p.slideZ||p.fz);character.slideLocked=true;}
  if(!(p.slideTime>0))character.slideLocked=false;
  return character.slideYaw;
}
/** Compile actions that have a live simulation mapping. Other extension
 * states remain in the merged library without an expensive unused floor bake. */
const ACTIVE_CLIPS=['idle','run','decelerate','turn_left','turn_right','kick','catch','celebrate','fall','recover','throwIn','corner','goalKick','keeperThrow','keeperPunt','dribble_run','defensive_jockey','pass_short','pass_long','kick_power','slide_straight','slide_straight_recover','slide_lateral','slide_lateral_recover','slide_fast','slide_fast_recover','slide_miss'];
let designSources=null,lastAthleteV22Error=null,lastAthleteV2Error=null,lastAthleteV3Error=null,lastDesignError=null,lastV5Error=null,lastV7Error=null,lastV8Error=null,lastAthleteError=null;
/** Why the Codex athlete body (v22) was skipped in favour of the previous shared athlete (null when it loaded or was not asked for). */
export function soccerAthleteV22FallbackReason(){return lastAthleteV22Error;}
/** Why the shared athlete body was skipped in favour of v7 (null when it loaded or was not asked for). */
export function soccerAthleteFallbackReason(){return lastAthleteError;}
/** Why the Codex v9 motion clips were skipped (null when loaded or not asked for). */
let lastKeeperClipsError=null,lastHeadersError=null,lastV11Error=null,lastV12=null,lastCodexError=null,lastV10Error=null,lastV24ClipsError=null,motionCounts={v8:0,v9:0,v10:0};
/** Why a Codex v24.1 pack was skipped (null when loaded or not asked for). */
let lastV241Error=null;export function soccerV241ClipsError(){return lastV241Error;}
/** Why the Codex v13 clips (v24) were skipped (null when loaded or not asked for). */
export function soccerV24ClipsError(){return lastV24ClipsError;}
export function soccerMotionCounts(){return {...motionCounts};}
export function soccerCodexMotionError(){return lastCodexError;}
/** Why the Codex header clips (v22) were skipped (null when loaded or not asked for). */
export function soccerHeaderMotionError(){return lastHeadersError;}
/** Why the Codex beaten-keeper clips (v22) were skipped (null when loaded or not asked for). */
export function soccerKeeperClipsError(){return lastKeeperClipsError;}
/** One line for the load report / debug: which motion packs are in this match, and why one was skipped. */
export const SLIDE_SLOW_SECONDS=.8,SLIDE_FALL_MAX_SPEED=1.5,SLIDE_SLOW_MIN_RECOVER=1,SLIDE_BLEND_IN=.1;
/** On by default; `?soccerSlideSlow=0` restores the old timing. It only changes anything when the simulated recovery is 1 s or longer (the product
 * preset sets 1.1 s): the fall then plays at most 1.5x instead of 3x and the body is still upright when control returns. A 0.6 s recovery
 * (`?soccerTeams=6`) keeps the old timeline, which the upright-at-control tests pin. */
export const soccerSlideSlowEnabled=(search=globalThis.location?.search||'')=>new URLSearchParams(search).get('soccerSlideSlow')!=='0';
export function soccerMotionLoadReport(){return soccerMotionLoadSummary(motionCounts,[lastV8Error&&'v8: '+lastV8Error,lastCodexError&&'v9: '+lastCodexError,lastV10Error&&'v10: '+lastV10Error,lastV11Error&&'v11: '+lastV11Error,lastV12?.error&&'v12: '+lastV12.error].filter(Boolean));}
/** Why the v8 motion clips were skipped (null when loaded or not asked for). */
export function soccerV8MotionError(){return lastV8Error;}
/** Why the authored characters last failed to prepare (for the load report). */
export function soccerDesignCharacterError(){return lastDesignError;}
/** Why the v5 set was skipped in favour of v4 (null when v5 loaded or was not asked for). */
export function soccerV5FallbackReason(){return lastV5Error;}
/** Why the v7 set was skipped in favour of v5/v4 (null when v7 loaded or was not asked for). */
export function soccerV7FallbackReason(){return lastV7Error;}
const fetchJson=url=>retrying(async()=>{const response=await fetch(url);if(!response.ok)throw Error(`HTTP ${response.status}`);return response.json();},`Soccer asset ${url}`);
/** Shared CPU pipeline for both character sets: retarget the motion library,
 * validate the bind pose, bake the floor, label recolour regions and build LODs. */
function finishSources({scenes,rig,map,data,assign,set,outfield,keeper,validate=null,lodFor=null,extra={},extraClips=[]}){
  globalThis.performance?.mark?.('soccer:prepare-cpu-start');
  const active=new Set([...ACTIVE_CLIPS,...extraClips,...Object.keys(data.slideSequences||{})]);
  const compiled=compileSoccerDesignClips({...data,states:Object.fromEntries(Object.entries(data.states).filter(([name])=>active.has(name)))},rig,map);
  for(const source of scenes)(validate||(s=>validateBind(s,rig)))(source);
  const clipSets=scenes.map(source=>bakeSoccerDesignFloor(source,compiled));
  const sourceHeights=scenes.map(source=>{
    source.updateMatrixWorld(true);source.traverse(o=>{if(o.isSkinnedMesh){o.skeleton.update();o.computeBoundingBox();}});
    const bounds=new T.Box3().setFromObject(source);return bounds.max.y-bounds.min.y;
  });
  const lodGeometry=new Map();
  scenes.forEach((source,sourceIndex)=>source.traverse(o=>{
    if(!o.isMesh)return;
    if(lodFor){lodGeometry.set(o.geometry,lodFor(o,sourceIndex));return;}
    assign(o.geometry,sourceIndex);
    // Keep the medium mesh; a separate 28-cell mobile mesh offsets the larger
    // squad. Both retain source colour/skin boundaries and the same height.
    lodGeometry.set(o.geometry,[createSoccerCharacterLod(o.geometry,sourceHeights[sourceIndex]/40),createSoccerCharacterLod(o.geometry,sourceHeights[sourceIndex]/28)]);
  }));
  globalThis.performance?.mark?.('soccer:prepare-cpu-end');
  return {sources:scenes,clipSets,sourceHeights,lodGeometry,data,map,clips:compiled.map(c=>c.name),set,outfield,keeper,...extra};
}
async function prepareV4(loader){
  const [player,keeper,rig,map,data,regionMap]=await Promise.all([
    retrying(()=>loader.loadAsync(asset('characters2/soccer-player.glb')),'characters2/soccer-player.glb'),retrying(()=>loader.loadAsync(asset('characters2/goalkeeper.glb')),'characters2/goalkeeper.glb'),
    json('characters/rig.json'),json('viewer/retarget-map.json'),retrying(()=>loadSoccerRestartMotion(),'motion library'),json('characters2/regions.json'),
  ]);
  return finishSources({scenes:[player.scene,keeper.scene],rig,map,data,set:'v4',outfield:[0],keeper:1,
    assign:(geometry,index)=>assignRegions(geometry,regionMap.models[index?'goalkeeper':'soccer-player'],regionMap)});
}
async function prepareV5(loader){
  const files=[...SOCCER_V5_FILES.outfield,SOCCER_V5_FILES.keeper];
  const [rig,map,data,...glbs]=await Promise.all([fetchJson(SOCCER_V5_RIG_URL),json('viewer/retarget-map.json'),retrying(()=>loadSoccerRestartMotion(),'motion library'),
    ...files.map(file=>retrying(()=>loader.loadAsync(soccerV5Url(file)),'soccer-v5/'+file))]);
  return finishSources({scenes:glbs.map(g=>g.scene),rig,map:soccerV5Map(map),data,set:'v5',outfield:SOCCER_V5_FILES.outfield.map((_,i)=>i),keeper:files.length-1,
    assign:(geometry,index)=>assignSoccerV5Regions(geometry,SOCCER_V5_REGIONS[files[index]])});
}
/** The optional motion packs every body plays (v7 extras, v8, Codex v9, v10, the v11 keeper dives, the v12 repairs); failures are recorded for the load report. */
async function loadMotionPacks(){
  const extra=await fetchJson(soccerV7ClipsUrl());
  let v8={};lastV8Error=null;
  if(soccerV8Enabled(null,'motion')){try{v8=soccerV8States(await fetchJson(soccerV8ClipsUrl()));}catch(error){lastV8Error=String(error?.message||error);}}
  lastV10Error=null;let v9={};lastCodexError=null;
  if(soccerCodexMotionEnabled(null)){try{v9=soccerCodexStates(await fetchJson(soccerCodexClipsUrl()));}catch(error){lastCodexError=String(error?.message||error);}}
  let v10={};
  if(soccerMotionV10Enabled(null)){try{v10=soccerV10States(await fetchJson(soccerV10ClipsUrl()));}catch(error){lastV10Error=String(error?.message||error);}}
  let v11={};lastV11Error=null;
  if(soccerKeeperV11Enabled()){try{v11=soccerV11States(await fetchJson(soccerV11ClipsUrl()));}catch(error){lastV11Error=String(error?.message||error);}}
  lastV12=null;
  if(soccerMotionV12Enabled()&&(Object.keys(v9).length||Object.keys(v10).length||soccerFeelEnabled())){try{const o=soccerV12Overlay(await fetchJson(soccerV12ClipsUrl()),{v9,v10,v8,v11});v9=o.v9;v10=o.v10;v8=o.v8;v11=o.v11;lastV12=o.counts;}catch(error){lastV12={error:String(error?.message||error)};}}
  // Codex soccer-header-v1 (v22): six header clips. `?soccerHeaders=0` leaves the state set exactly as before.
  let v22={};lastHeadersError=null;
  if(soccerHeadersEnabled(null)){try{v22=soccerHeaderStates(await fetchJson(soccerHeaderClipsUrl()));}catch(error){lastHeadersError=String(error?.message||error);}}
  // Codex soccer-keeper-crowd-v1 (v22): the beaten keeper's two clips. `?soccerKeeperCrowd=0` leaves the state set as before.
  let v22k={};lastKeeperClipsError=null;
  if(soccerKeeperCrowdEnabled(null)){try{v22k=soccerKeeperStates(await fetchJson(soccerKeeperClipsUrl()));}catch(error){lastKeeperClipsError=String(error?.message||error);}}
  v22={...v22,...v22k};
  // Codex soccer-clips-v13 (v24): goal kick, keeper throw, throw-in, slide, lob pass, chest control. `?soccerClipsV13=0` = the state set as before.
  let v24={};lastV24ClipsError=null;
  if(soccerClipsV13Enabled()){try{v24=soccerV24ClipStates(await fetchJson(soccerV24ClipsUrl()));}catch(error){lastV24ClipsError=String(error?.message||error);}}
  // Codex v24.1 packs (soccer-r241.mjs): tackle-keeper-v2, volley-scissor-v1, kicks-v2, each behind its own switch; a failure keeps v24's clips.
  let v241={};lastV241Error=null;
  const v241Packs=[['tackle',soccerTackleV2Enabled()],['aerial',soccerAirChoiceEnabled()],['kicks',soccerKicksV2Enabled()],['loco',soccerLocoV2Enabled()]].filter(([,on])=>on);
  await Promise.all(v241Packs.map(async([key])=>{try{Object.assign(v241,soccerV241ClipStates(await fetchJson(soccerV241Url(SOCCER_V241_CLIP_FILES[key])),SOCCER_V241_EXPECTED[key]));}catch(error){lastV241Error=(lastV241Error?lastV241Error+'; ':'')+key+': '+String(error?.message||error);}}));
  motionCounts={v8:Object.keys(v8).length,v9:Object.keys(v9).length,v10:Object.keys(v10).length,v11:Object.keys(v11).length,v12:lastV12,headers:Object.keys(v22).length,v24:Object.keys(v24).length,v241:Object.keys(v241).length};
  const states={...extra.states,...v8,...v9,...v10,...v11,...v22,...v24};Object.assign(states,v241);
  return {extra,v8,v9,v10,v11,v22,v24,states,extraClips:Object.keys(states)};
}
/** The shared athlete body (athlete-body.mjs, 11/11): one realistic MakeHuman body for soccer and basketball, retargeted from the canonical
 * library through the world-basis map. LOD1 is the GLB's own economy mesh (same skeleton). Kits, numbers and faces come per player at
 * instantiation (loadDesignCharacters). `?soccerChars=v7` keeps the GPT v7 bodies. */
async function prepareAthlete(loader){
  const [source,library,packs]=await Promise.all([
    loadAthleteSource(url=>retrying(()=>loader.loadAsync(url),'athlete/athlete.glb'),{T,prepare:scene=>athleteSources(T,scene)}),
    retrying(()=>loadSoccerRestartMotion(),'motion library'),loadMotionPacks(),
  ]);
  const data={...library,states:{...library.states,...packs.states}};
  const map=athleteRetargetMap(source.rig,data.skeleton.bones);
  // LOD1 meshes exist in the scene as their own skinned meshes; lodFor pairs each full mesh with the economy mesh of the same material.
  const lows=new Map();source.scene.traverse(o=>{if(o.isSkinnedMesh&&/LOD1/.test(o.name+' '+(o.parent?.name||'')))lows.set(o.material.name,o.geometry);});
  return finishSources({scenes:[source.scene],rig:source.rig,map,data,set:'athlete',outfield:[0],keeper:0,validate:()=>{},assign:()=>{},extraClips:packs.extraClips,
    lodFor:mesh=>{const low=lows.get(mesh.material.name)||mesh.geometry;return [low,low];},extra:{athlete:source}});
}
/** The Codex shared body (athlete-body-v22.mjs, v22): canonical 18-bone rig, so the identity map retargets every clip without re-aiming a joint.
 * One 5.1K-triangle body, one material for all players; kits, skin and hair are painted per player at instantiation. `?athleteBodyV22=0` keeps the
 * previous MakeHuman athlete (prepareAthlete). */
async function prepareAthleteV22(loader){
  // v24: the Codex body v2 (hands, keeper gloves, shirt numbers) on the same rig; a failure keeps the v22 body (`?athleteBodyV2=0` too).
  lastAthleteV2Error=null;
  const v22Body=()=>loadAthleteV22(url=>retrying(()=>loader.loadAsync(url),'athlete-body-v22/'+url.split('/').pop()),{T,bodies:['soccer']});
  const previous=()=>athleteBodyV2Enabled()?loadAthleteV2({T,GLTFLoader,retry:fn=>retrying(fn,'soccer-v24/body')}).catch(error=>{lastAthleteV2Error=String(error?.message||error);return v22Body();}):v22Body();
  // v3 (athlete-body-v3.mjs, 28/11): the new body on the same rig; `?athleteV3=0` or any failure keeps the previous body exactly
  lastAthleteV3Error=null;
  const v3Body=()=>athleteV3Enabled()?loadAthleteV3(url=>retrying(()=>loader.loadAsync(url),'athlete-body-v3/'+url.split('/').pop()),{T,bodies:['soccer']}).catch(error=>{lastAthleteV3Error=String(error?.message||error);return previous();}):previous();
  // kits v1 (kits-v1.mjs, `?kitsV1=1` only): the kits pack's body (v3 family, atlas coordinates on the clothes); any failure keeps the chain above exactly
  lastKitsV1Error=null;
  const body2=kitsV1Enabled()&&kitsRoute()!=='v2'?loadKitsV1Bodies(url=>retrying(()=>loader.loadAsync(url),'kits-v1/'+url.split('/').pop()),{T,bodies:['soccer']}).catch(error=>{lastKitsV1Error=String(error?.message||error);return v3Body();}):v3Body();
  const [source,library,packs]=await Promise.all([body2,retrying(()=>loadSoccerRestartMotion(),'motion library'),loadMotionPacks()]);
  const data={...library,states:{...library.states,...packs.states}},body=source.bodies.soccer;
  const map=athleteRetargetMap(body.rig,data.skeleton.bones,V22_MAP,{tweaks:{}});
  return finishSources({scenes:[body.scene],rig:body.rig,map,data,set:'athlete',outfield:[0],keeper:0,validate:()=>{},assign:()=>{},extraClips:packs.extraClips,
    lodFor:mesh=>[mesh.geometry,mesh.geometry],extra:{athlete:source,v22:true,v2:source.v2===true,v3:source.v3===true,kitsV1:source.kitsV1===true}});
}
/** Why the v24 body v2 was skipped for the v22 body (null when it loaded or was not asked for). */
export function soccerAthleteV2FallbackReason(){return lastAthleteV2Error;}
/** Why the v3 body was skipped for the previous one (null when it loaded or was not asked for). */
export function soccerAthleteV3FallbackReason(){return lastAthleteV3Error;}
/** Why the kits v1 body was skipped (null when it loaded or `?kitsV1=1` was not asked for). */
let lastKitsV1Error=null;export function soccerKitsV1FallbackReason(){return lastKitsV1Error;}
/** Why the full match's bodies use the runtime clustering instead of Codex athlete-lod-v1 (null when the pack loaded or the match is small). */
let lastFullLodError=null;export function soccerFullLodFallbackReason(){return lastFullLodError;}
/** GPT v7: player-01 (team A), player-04 (team B), goalkeeper. LOD0 and LOD1 come from the files; LOD1
 * reuses the LOD0 material (it has no textures of its own). Skeleton = canonical source rest, identity retarget. */
async function prepareV7(loader){
  const names=[...SOCCER_V7_FILES.outfield,SOCCER_V7_FILES.keeper];
  const [map,library,packs,...glbs]=await Promise.all([json('viewer/retarget-map.json'),retrying(()=>loadSoccerRestartMotion(),'motion library'),loadMotionPacks(),
    ...names.flatMap(name=>[0,1].map(lod=>retrying(()=>loader.loadAsync(soccerV7Url(name,lod)),`soccer-v7/${name}-lod${lod}`)))]);
  const extra=packs.extra,v8=packs.v8,v9=packs.v9,v10=packs.v10,v11=packs.v11;
  const data={...library,states:{...library.states,...packs.states}};
  const lod0=names.map((_,i)=>glbs[i*2].scene),lod1=names.map((_,i)=>glbs[i*2+1].scene);
  for(const scene of lod0)joinSoccerV7Meshes(scene);for(const scene of lod1)joinSoccerV7Meshes(scene,{doubleSided:false});
  const firstMesh=scene=>{let m=null;scene.traverse(o=>{if(!m&&o.isSkinnedMesh)m=o;});return m;};
  return finishSources({scenes:lod0,rig:soccerV7Rig(lod0[0]),map:soccerV7Map(map),data,set:'v7',outfield:SOCCER_V7_FILES.outfield.map((_,i)=>i),keeper:names.length-1,
    validate:scene=>validateSoccerV7Bind(scene,data.skeleton.bones),assign:()=>{},extraClips:packs.extraClips,
    lodFor:(mesh,sourceIndex)=>{const low=firstMesh(lod1[sourceIndex]);if(!low||low.skeleton.bones.some((b,i)=>b.name!==mesh.skeleton.bones[i]?.name))throw Error('Soccer v7 LOD1 skeleton mismatch');return [low.geometry,low.geometry];}});
}
/** Decode, retarget, floor-bake and LOD the authored characters once per
 * page. Every match clones rigs from these shared sources, so a reopened game
 * (or one opened after the soccer menu warmed the cache) skips the whole CPU
 * pipeline. The shared sources are never disposed; sessions own only their clones.
 * The v5 cartoon set is tried first (see soccer-v5.mjs); if any of it fails the
 * v4 set loads instead, silently for the player and recorded for the load report.
 * A failed preparation is forgotten so the next opening retries it. */
export function prepareSoccerDesignSources(){
  if(designSources)return designSources;
  const loader=createSoccerDesignLoader();
  designSources=(async()=>{
    try{
      globalThis.performance?.mark?.('soccer:prepare-fetch-start');
      lastV5Error=null;lastV7Error=null;
      const wanted=soccerCharacterSet();
      if(wanted==='athlete'){
        lastAthleteV22Error=null;
        if(athleteBodyV22Enabled()){try{return await prepareAthleteV22(loader);}catch(error){lastAthleteV22Error=String(error?.message||error);}}
        try{return await prepareAthlete(loader);}
        catch(error){lastAthleteError=String(error?.message||error);}
      }
      if(wanted==='v7'||wanted==='athlete'){
        try{return await prepareV7(loader);}
        catch(error){lastV7Error=String(error?.message||error);}
      }
      if(wanted==='v5'||wanted==='v7'){
        try{return await prepareV5(loader);}
        catch(error){lastV5Error=String(error?.message||error);}
      }
      return await prepareV4(loader);
    }catch(error){designSources=null;lastDesignError=String(error?.message||error);throw error;}
    finally{loader.dispose();}
  })();
  return designSources;
}
/** Optional authored GLB path for comparison/fallback. The realistic athlete
 * remains the game's default; no textures or decoding are added to that path. */
export async function loadDesignCharacters({config,roster,scene,track=x=>x,selectedKit=null,numbers=null}) {
  const resources=new Set(),characters=[];
  const own=value=>(resources.add(value),track(value),value);
  let disposed=false;
  const dispose=()=>{
    if(disposed)return;disposed=true;for(const c of characters)c.dispose();
    for(const r of resources)r.dispose?.();resources.clear();
  };
  try {
    const {sources,clipSets,sourceHeights,lodGeometry,data,map,clips,set,outfield,keeper:keeperSource,athlete:athleteSource,v22:athleteV22,v2:athleteV2,v3:athleteV3,kitsV1:kitsV1Body}=await prepareSoccerDesignSources();
    // kits v1: one textured material per team outfit for this match (outfield players only; keepers keep their vertex-colour kit)
    const wardrobe=kitsV1Body?own(createKitsV1Wardrobe(T,{track:own})):null;
    // v25.10: the shared body is cached across matches; each match draws its own copy of the material and map so this
    // renderer never registers a dispose listener on the cached ones (images stay shared). `?leakFix=0` = the cached ones.
    let matchAthlete=athleteSource;
    if(LEAK_FIX&&athleteV22&&athleteSource?.material){
      const material=own(athleteSource.material.clone());
      if(material.map)material.map=own(material.map.clone());
      matchAthlete={...athleteSource,material};
    }
    globalThis.performance?.mark?.('soccer:characters-instance-start');
    const height=config.view.animation.characterHeight||1.8,yawCapped=soccerGlitchVersion()==='v23';
    // Soccer full (soccer-full.mjs, config.full.lod): the 1.4K and 0.4K copies of the shared body for players away from the camera (v22 / v2 body
    // only): Codex athlete-lod-v1 first, the load-time clustering of soccer-full-lod.mjs if it cannot be loaded; hair caps are clustered (110).
    let codexLods=null;lastFullLodError=null;
    if(config.full?.lod&&set==='athlete'&&athleteV22&&!athleteV3){try{codexLods=await loadAthleteLodAssets({T,GLTFLoader,retry:fn=>retrying(fn,'athlete-lod-v1')});}catch(error){lastFullLodError=String(error?.message||error);}}
    const fullLods=config.full?.lod?{body:g=>codexLods||athleteLodGeometries(T,g,'body'),hair:g=>athleteLodGeometries(T,g,'hair'),farShadows:Boolean(config.full.lod.lowShadows),source:codexLods?'codex-athlete-lod-v1':'runtime-cluster'}:null;
    let triangles=0,lowTriangles=0,mobileTriangles=0;
    const a=config.view.athlete||{};
    for(let id=0;id<roster.length;id++) {
      const slot=roster[id],isKeeper=slot.role==='keeper';
      if(set==='athlete'&&athleteV22){
        // the Codex body: the team's colours painted into this player's vertex colours, skin tone and hairstyle per slot, no per-player material
        const team=slot.team===0?config.team:config.opponent,profile=(a.profiles||[{skin:'#c08a68',hair:'#1f1712'}])[id%(a.profiles?.length||1)];
        const kitV2=config.kitsV2?(isKeeper?config.kitsV2.keepers?.[slot.team===0?0:1]:config.kitsV2.kits[slot.team===0?0:1]):null;   // kits v2 (`?kitsV2=1`): the match's home/away (and keeper) outfit
        const kit=athleteKitFor('soccer',team.colors,{keeper:isKeeper,keeperColor:a.keeperColors?.[slot.team]||'#cf9d2e',selected:kitV2?athleteKitV2(kitV2,'soccer'):slot.team===0&&!isKeeper?selectedKit:null});
        const instanceOptions={bodyId:'soccer',cloneRig:cloneSoccerRig,appearance:{skin:profile.skin,hair:profile.hair,hairStyle:v22HairFor(profile,id)},kit,style:'soccer',track:own,height:v22Height('soccer','field',isKeeper?(a.keeperHeight||height*1.033):height),lods:fullLods};
        const inst=athleteV3?createAthleteV3Instance(T,matchAthlete,{...instanceOptions,number:slot.matchNumber??null,gloves:isKeeper}):createAthleteV22Instance(T,matchAthlete,instanceOptions);
        // v24 body v2: gloves on the keepers, the card's number on every back (set each frame from the player, see update)
        const dressed=wardrobe&&!isKeeper?wardrobe.dress(inst,kitsV1Outfit('soccer',slot.team)):null;
        const decoration=athleteV3?inst.v3:athleteV2?decorateAthleteV2(T,inst,{number:slot.matchNumber??null,gloves:isKeeper,kit,appearance:{skin:profile.skin,hair:profile.hair}}):null;
        // v24.9 look (soccer-look249.mjs, `?soccerLook=0`): wider shoulders, longer and thicker arms, a smaller head and boots, as rest scales of the joints
        if(config.v249Look&&!athleteV3)applySoccerLook249(inst.bones);   // v3 has its own proportions
        const pivot=new T.Group();pivot.add(inst.root);scene.add(pivot);
        triangles+=v22Triangles(inst);lowTriangles+=v22Triangles(inst,fullLods?1:0);mobileTriangles+=v22Triangles(inst,fullLods?2:0);
        const mixer=new T.AnimationMixer(inst.root),motion=createSoccerDesignMotion(mixer,clipSets[0],data,config);
        const gait=gaitEnabled()?createGaitLayer(T,mixer.getRoot(),{actor:pivot}):null;
        // gait v3 (design/gait-polish-v2, only with ?gaitV2=1&gaitV3=1): pose smoothing, planted ankles and arm swing after the v2 layer; the clip clock, the pivot and the ball stay with the code below
        const gait3=gait&&gaitV3Enabled()?createGaitV3(T,mixer.getRoot(),{actor:pivot,sport:'soccer'}):null;
        // ball-sports grounding (design/ball-sports-grounding-v1, only with ?gaitV2=1): the lowest boot vertex kept on the turf by a vertical
        // offset of the pivot after the pose, in standing, running and sprinting only; reset by a stoppage, a jump, a dive, a slide or a jump in position.
        const groundFix=gait?createGroundFix(T,inst.root,{actor:pivot,floor:0,maxLift:.13,maxDrop:.13,responseRate:32,maxSpeed:3,preventDeepPenetration:false,pelvisStep:.079}):null;let groundX,groundZ;
        let characterDisposed=false;
        const character={design:true,v7:false,athleteBody:true,athleteV22:true,athleteV2:Boolean(decoration),root:inst.root,pivot,mixer,motion,team:slot.team,keeper:isKeeper,active:data.initialState,mode:'idle',yaw:null,restartContactMap:map,materials:inst.materials,kit,profile,instance:inst,
          setLod(level){return inst.setLod(level);},
          update(p,s,animation,dt,allowGaitV3=true){
            if(characterDisposed)return;
            if(gait3&&(dt>0||p.restartMotion))gait3.restore();
            decoration?.setNumber(p.card?.number??slot.matchNumber??null);
            const stand=keeperStand(this,p,s,dt),wanted=stand?stand.yaw:feelSlideYaw(this,p,motion)??Math.atan2(p.fx,p.fz);
            // v23 yaw cap (`?soccerGlitch=v22` = as before) on the v22 body too: main's v22.1 body path was written before v23 and skipped it.
            if(this.yaw===null)this.yaw=wanted;else if(dt>0){const turnStep=wrap(wanted-this.yaw)*(1-Math.exp(-dt*(this.slideYaw!=null?40:18)));this.yaw+=yawCapped&&this.slideYaw==null?capYawStep(turnStep,dt):turnStep;}
            pivot.position.set(stand?stand.x:p.x,motion.ownsHeight?0:Math.max(0,animation.height||0),stand?stand.z:p.z);pivot.rotation.set(0,this.yaw,0);
            this.active=motion.update(p,s,animation,dt);this.mode=animation.mode;
            gait?.apply(p,dt,{live:s.phase==='playing'&&!p.restartMotion,locomotion:false,upright:/^(?:(?:v9_|v10_)?(?:jog|run|sprint)(?:_[1-5])?|dribble_run)$/.test(this.active)&&['run','sprint'].includes(animation.mode)});
            if(gait3)gait3.apply(soccerGaitV3Frame(p,s,animation,this.active,dt,pivot.visible&&allowGaitV3));
            if(groundFix){const moved=Math.hypot(p.x-(groundX??p.x),p.z-(groundZ??p.z));groundX=p.x;groundZ=p.z;const grounded=s.phase==='playing'&&!p.restartMotion&&pivot.position.y<.025&&['run','sprint','idle'].includes(this.mode)&&!/dive|slide|header|jump|tackle|restart|aerial|save|fall|get_up/i.test(this.active||'');if(!grounded||moved>=.4)groundFix.reset();if(grounded)pivot.position.y+=groundFix.solve(dt,true);}
          },
          metrics:()=>({...(dressed?{kitsV1:{texture:dressed.outfit.texture,ready:dressed.ready()}}:{}),kind:athleteV3?'athlete-body-v3':decoration?'athlete-body-v2':'athlete-body-v22',set:'athlete-v22',state:motion.state,lastTransition:motion.lastTransition,keeper:isKeeper,lod:inst.lod,heightMetres:inst.height,armSwing:motion.armSwing.weight,slide:motion.slide,header:motion.header,number:decoration?.number??null,gloves:decoration?.gloves??false}),
          dispose(){if(characterDisposed)return;characterDisposed=true;mixer.stopAllAction();mixer.uncacheRoot(inst.root);decoration?.dispose();inst.dispose();pivot.removeFromParent();},
        };
        mixer.update(0);characters.push(character);continue;
      }
      if(set==='athlete'){
        // the shared body: kit shader per team (selected kit for the child's outfield players), face/skin profile per slot, number from the roster
        const team=slot.team===0?config.team:config.opponent,profile=(a.profiles||[{skin:'#c08a68',hair:'#1f1712'}])[id%(a.profiles?.length||1)];
        const kitV2=config.kitsV2?(isKeeper?config.kitsV2.keepers?.[slot.team===0?0:1]:config.kitsV2.kits[slot.team===0?0:1]):null;   // kits v2 (`?kitsV2=1`): the match's home/away (and keeper) outfit
        const kit=athleteKitFor('soccer',team.colors,{keeper:isKeeper,keeperColor:a.keeperColors?.[slot.team]||'#cf9d2e',selected:kitV2?athleteKitV2(kitV2,'soccer'):slot.team===0&&!isKeeper?selectedKit:null});
        const inst=createAthleteInstance(T,athleteSource,{createMaterials:createAthleteMaterials,cloneRig:cloneSoccerRig,profile,kit,number:id,numbers,track:own,style:'soccer',height:athleteHeight('soccer',isKeeper?'keeper':'field',isKeeper?(a.keeperHeight||height*1.033):height)});
        const pivot=new T.Group();pivot.add(inst.root);scene.add(pivot);
        triangles+=inst.meshes.full.reduce((n,o)=>n+(o.geometry.index?.count||o.geometry.attributes.position.count)/3,0);const lowCount=inst.meshes.low.reduce((n,o)=>n+(o.geometry.index?.count||o.geometry.attributes.position.count)/3,0);lowTriangles+=lowCount;mobileTriangles+=lowCount;
        const mixer=new T.AnimationMixer(inst.root),motion=createSoccerDesignMotion(mixer,clipSets[0],data,config);
        const gait=gaitEnabled()?createGaitLayer(T,mixer.getRoot(),{actor:pivot}):null;
        // gait v3 (design/gait-polish-v2, only with ?gaitV2=1&gaitV3=1): pose smoothing, planted ankles and arm swing after the v2 layer; the clip clock, the pivot and the ball stay with the code below
        const gait3=gait&&gaitV3Enabled()?createGaitV3(T,mixer.getRoot(),{actor:pivot,sport:'soccer'}):null;
        // ball-sports grounding (design/ball-sports-grounding-v1, only with ?gaitV2=1): the lowest boot vertex kept on the turf by a vertical
        // offset of the pivot after the pose, in standing, running and sprinting only; reset by a stoppage, a jump, a dive, a slide or a jump in position.
        const groundFix=gait?createGroundFix(T,inst.root,{actor:pivot,floor:0,maxLift:.13,maxDrop:.13,responseRate:32,maxSpeed:3,preventDeepPenetration:false,pelvisStep:.079}):null;let groundX,groundZ;
        let characterDisposed=false;
        const character={design:true,v7:false,athleteBody:true,root:inst.root,pivot,mixer,motion,team:slot.team,keeper:isKeeper,active:data.initialState,mode:'idle',yaw:null,restartContactMap:map,materials:inst.materials,kit,profile,
          setLod(level){return inst.setLod(level);},
          update(p,s,animation,dt,allowGaitV3=true){
            if(characterDisposed)return;
            if(gait3&&(dt>0||p.restartMotion))gait3.restore();
            const stand=keeperStand(this,p,s,dt),wanted=stand?stand.yaw:feelSlideYaw(this,p,motion)??Math.atan2(p.fx,p.fz);
            if(this.yaw===null)this.yaw=wanted;else if(dt>0){const turnStep=wrap(wanted-this.yaw)*(1-Math.exp(-dt*(this.slideYaw!=null?40:18)));this.yaw+=yawCapped&&this.slideYaw==null?capYawStep(turnStep,dt):turnStep;}
            pivot.position.set(stand?stand.x:p.x,motion.ownsHeight?0:Math.max(0,animation.height||0),stand?stand.z:p.z);pivot.rotation.set(0,this.yaw,0);
            this.active=motion.update(p,s,animation,dt);this.mode=animation.mode;
            gait?.apply(p,dt,{live:s.phase==='playing'&&!p.restartMotion,locomotion:false,upright:/^(?:(?:v9_|v10_)?(?:jog|run|sprint)(?:_[1-5])?|dribble_run)$/.test(this.active)&&['run','sprint'].includes(animation.mode)});
            if(gait3)gait3.apply(soccerGaitV3Frame(p,s,animation,this.active,dt,pivot.visible&&allowGaitV3));
            if(groundFix){const moved=Math.hypot(p.x-(groundX??p.x),p.z-(groundZ??p.z));groundX=p.x;groundZ=p.z;const grounded=s.phase==='playing'&&!p.restartMotion&&pivot.position.y<.025&&['run','sprint','idle'].includes(this.mode)&&!/dive|slide|header|jump|tackle|restart|aerial|save|fall|get_up/i.test(this.active||'');if(!grounded||moved>=.4)groundFix.reset();if(grounded)pivot.position.y+=groundFix.solve(dt,true);}
          },
          metrics:()=>({kind:'athlete-body',set,state:motion.state,lastTransition:motion.lastTransition,keeper:isKeeper,lod:inst.lod,heightMetres:inst.height,armSwing:motion.armSwing.weight,slide:motion.slide,header:motion.header}),
          dispose(){if(characterDisposed)return;characterDisposed=true;mixer.stopAllAction();mixer.uncacheRoot(inst.root);inst.dispose();pivot.removeFromParent();},
        };
        mixer.update(0);characters.push(character);continue;
      }
      const isV7=set==='v7',index=isKeeper?keeperSource:isV7?outfield[slot.team===0?0:1]:outfield[roster.slice(0,id).filter(other=>other.role!=='keeper').length%outfield.length],source=sources[index],root=cloneSoccerRig(source),pivot=new T.Group();
      const variation=isV7?soccerV7Variation(id):null;
      root.scale.setScalar(soccerMetreScale(sourceHeights[index],height)*(variation?.scale||1));pivot.add(root);scene.add(pivot);
      const team=slot.team===0?config.team:config.opponent;
      const appearance=config.view.appearance||{},pick=(name,fallback)=>appearance[name]?.[id%(appearance[name]?.length||1)]||fallback;
      const kit=slot.team===0&&!isKeeper?selectedKit:null;
      const palette=Object.fromEntries(Object.entries({skin:pick('skin','#bf8054'),hair:pick('hair','#263443'),shirt:isKeeper?(config.view.athlete?.keeperColors?.[slot.team]||(slot.team===0?'#dfbb48':'#339d91')):(kit?.primary||team.colors[0]),shorts:kit?.shorts||team.colors[1],socks:kit?.socks||pick('socks','#f2f4ee')}).map(([name,hex])=>[name,new T.Color(hex)]));
      const fullMeshes=[],lowMeshes=[],mobileMeshes=[];root.traverse(o=>{if(o.isMesh)fullMeshes.push(o);});
      for(const o of fullMeshes){
        const originalGeometry=o.geometry,original=Array.isArray(o.material)?o.material[0]:o.material;
        if(isV7){
          // Textured atlas, shared geometry (never disposed by a session), one cloned material per actor for the tint.
          o.material=own(original.clone());o.material.color.setRGB(...variation.tint);
          if(isKeeper)applySoccerV7HueShift(o.material,SOCCER_V7_KEEPER_HUE[slot.team]||0);
          o.frustumCulled=false;o.castShadow=o.receiveShadow=true;
          triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;
          const low=o.clone(false);low.name=o.name+'LOD1';low.geometry=lodGeometry.get(originalGeometry)[0];low.visible=false;o.parent.add(low);lowMeshes.push(low);
          const lowCount=(low.geometry.index?.count||low.geometry.attributes.position.count)/3;lowTriangles+=lowCount;mobileTriangles+=lowCount;
          continue;
        }
        const geometry=own(characterGeometry(originalGeometry,palette));
        o.geometry=geometry;o.material=own(original.clone());o.material.vertexColors=true;o.material.roughness=.78;o.material.metalness=0;
        o.frustumCulled=false;o.castShadow=o.receiveShadow=true;
        triangles+=(geometry.index?.count||geometry.attributes.position.count)/3;
        const low=o.clone(false);low.name=o.name+'LOD1';low.geometry=own(characterGeometry(lodGeometry.get(originalGeometry)[0],palette));low.visible=false;o.parent.add(low);lowMeshes.push(low);
        lowTriangles+=(low.geometry.index?.count||low.geometry.attributes.position.count)/3;
        const mobile=o.clone(false);mobile.name=o.name+'LOD2';mobile.geometry=own(characterGeometry(lodGeometry.get(originalGeometry)[1],palette));mobile.visible=false;o.parent.add(mobile);mobileMeshes.push(mobile);
        mobileTriangles+=(mobile.geometry.index?.count||mobile.geometry.attributes.position.count)/3;
      }
      const mixer=new T.AnimationMixer(root),motion=createSoccerDesignMotion(mixer,clipSets[index],data,config);
      const gait=gaitEnabled()?createGaitLayer(T,mixer.getRoot(),{actor:pivot}):null;
        // gait v3 (design/gait-polish-v2, only with ?gaitV2=1&gaitV3=1): pose smoothing, planted ankles and arm swing after the v2 layer; the clip clock, the pivot and the ball stay with the code below
        const gait3=gait&&gaitV3Enabled()?createGaitV3(T,mixer.getRoot(),{actor:pivot,sport:'soccer'}):null;
        // ball-sports grounding (design/ball-sports-grounding-v1, only with ?gaitV2=1): the lowest boot vertex kept on the turf by a vertical
        // offset of the pivot after the pose, in standing, running and sprinting only; reset by a stoppage, a jump, a dive, a slide or a jump in position.
        const groundFix=gait?createGroundFix(T,root,{actor:pivot,floor:0,maxLift:.13,maxDrop:.13,responseRate:32,maxSpeed:3,preventDeepPenetration:false,pelvisStep:.079}):null;let groundX,groundZ;
        let characterDisposed=false;
      let lod=0;
      const fullTriangleCount=isV7?fullMeshes.reduce((n,o)=>n+(o.geometry.index.count/3),0):0;
      const character={design:true,v7:isV7,root,pivot,mixer,motion,team:slot.team,keeper:isKeeper,active:data.initialState,mode:'idle',yaw:null,restartContactMap:map,
        setLod(level){const next=isV7?(level>0?1:0):level>=2?2:level>0?1:0;if(next===lod)return lod;lod=next;fullMeshes.forEach(o=>o.visible=lod===0);lowMeshes.forEach(o=>o.visible=lod===1);mobileMeshes.forEach(o=>o.visible=lod===2);return lod;},
        update(p,s,animation,dt,allowGaitV3=true){
          if(characterDisposed)return;
          if(gait3&&(dt>0||p.restartMotion))gait3.restore();
          const stand=keeperStand(this,p,s,dt),wanted=stand?stand.yaw:feelSlideYaw(this,p,motion)??Math.atan2(p.fx,p.fz);
          if(this.yaw===null)this.yaw=wanted;else if(dt>0){const turnStep=wrap(wanted-this.yaw)*(1-Math.exp(-dt*(this.slideYaw!=null?40:18)));this.yaw+=yawCapped&&this.slideYaw==null?capYawStep(turnStep,dt):turnStep;}
          pivot.position.set(stand?stand.x:p.x,motion.ownsHeight?0:Math.max(0,animation.height||0),stand?stand.z:p.z);pivot.rotation.set(0,this.yaw,0);
          this.active=motion.update(p,s,animation,dt);this.mode=animation.mode;
            gait?.apply(p,dt,{live:s.phase==='playing'&&!p.restartMotion,locomotion:false,upright:/^(?:(?:v9_|v10_)?(?:jog|run|sprint)(?:_[1-5])?|dribble_run)$/.test(this.active)&&['run','sprint'].includes(animation.mode)});
            if(gait3)gait3.apply(soccerGaitV3Frame(p,s,animation,this.active,dt,pivot.visible&&allowGaitV3));
            if(groundFix){const moved=Math.hypot(p.x-(groundX??p.x),p.z-(groundZ??p.z));groundX=p.x;groundZ=p.z;const grounded=s.phase==='playing'&&!p.restartMotion&&pivot.position.y<.025&&['run','sprint','idle'].includes(this.mode)&&!/dive|slide|header|jump|tackle|restart|aerial|save|fall|get_up/i.test(this.active||'');if(!grounded||moved>=.4)groundFix.reset();if(grounded)pivot.position.y+=groundFix.solve(dt,true);}
        },
        metrics:()=>({kind:'design-glb-v2',set,fullTriangles:isV7?fullTriangleCount:undefined,state:motion.state,lastTransition:motion.lastTransition,keeper:isKeeper,lod,heightMetres:height,armSwing:motion.armSwing.weight,slide:motion.slide,header:motion.header}),
        dispose(){if(characterDisposed)return;characterDisposed=true;mixer.stopAllAction();mixer.uncacheRoot(root);root.traverse(o=>o.skeleton?.dispose());pivot.removeFromParent();},
      };
      mixer.update(0);characters.push(character);
    }
    globalThis.performance?.mark?.('soccer:characters-instance-end');
    return {characters,metrics:{fullLod:fullLods?{source:fullLods.source,error:lastFullLodError,triangles:[0,1,2].map(level=>characters[0]?.instance?v22Triangles(characters[0].instance,level):null)}:null,kind:set==='athlete'?(athleteV2?'athlete-body-v2':athleteV22?'athlete-body-v22':'athlete-body'):'design-glb-v2',characterSet:set,bodyVersion:athleteV2?'v2':athleteV22?'v22':undefined,bodyV2Fallback:lastAthleteV2Error,source:set==='athlete'?(athleteV2?'assets/soccer-v24/body':athleteV22?'assets/athlete-body-v22':'assets/athlete'):set==='v7'?'assets/soccer-v7':set==='v5'?'assets/soccer-v5':'design/characters2',triangles:triangles/roster.length,eightCharacterTriangles:triangles,economyCharacterTriangles:lowTriangles/roster.length,mobileCharacterTriangles:mobileTriangles/roster.length,meshes:1,lod:0,lodCount:athleteV22?1:set==='v7'||set==='athlete'?2:3,independentSkeletons:true,clips:[...clips],retarget:'calibrated-world-basis',floor:'baked-at-load',referenceRootMotion:false,heightMetres:height},dispose};
  }catch(error){dispose();throw error;}
}
