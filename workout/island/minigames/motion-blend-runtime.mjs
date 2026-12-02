/** Motion blend v1 in the games (Codex package design/motion-blend-v1, runtime copies motion-blend.mjs + motion-blend-math.mjs).
 * `?motionBlend=1` only (off by default, nothing stored). The transitions that change are the classes whose pairs passed all four
 * limits of the package's measurement (verification/selection.json, `passedAllLimits:true`); every other clip change keeps the game's own
 * fade. Method in the games: `inertial` (offset of the displayed pose and of its velocity decaying over the live target, no IK):
 *  - soccer, action-ready (throw-in / keeper throw -> idle): the package selected inertial and both pairs passed.
 *  - basketball, ready-run / action-run / dribble-shot: the package selected `support` for the four passing pairs. Support aligns the target
 *    root on the shared sole and keeps that offset after the blend; in the games the simulation owns the root, so that offset cannot be
 *    applied without the body drifting away from the simulated player. Inertial is used instead: on those same four pairs it measured
 *    0.00-0.01 deg/s seam velocity (current 591-2352), penetration 0.00-0.86 cm (current 0.85-2.43) and foot slide 3.7-33.6 cm (current
 *    17.0-32.8: better on three pairs, +0.8 cm on hoops-ready-launch). The planted feet are left to `?hoopsFootContact=1`, which runs after
 *    the blend on the final pose: one foot solver, no double IK.
 * Pure except for three.js interpolants on the clips; no DOM, no network. */
import {createBlend} from './motion-blend.mjs';
import {BONES} from './motion-blend-math.mjs';

export const motionBlendEnabled=(search=globalThis.location?.search||'')=>{try{return new URLSearchParams(search).get('motionBlend')==='1';}catch{return false;}};

/** The 13 pairs of the package that passed every limit, with the package's method and duration (selection.json). Evidence only. */
export const MOTION_BLEND_PASSED=Object.freeze([
 ['hoops-ready-launch','hoops','ready-run','support',.24],['hoops-dribble-layup','hoops','dribble-shot','support',.3],
 ['hoops-layup-run','hoops','action-run','support',.3],['hoops-pass-run','hoops','action-run','support',.26],
 ['soccer-fast-medium','soccer','speed-change','crossfade',.26],['soccer-run-pass','soccer','run-kick','support',.28],
 ['soccer-feint-left-run','soccer','direction-change','crossfade',.26],['soccer-feint-right-run','soccer','direction-change','support',.26],
 ['soccer-run-turn','soccer','direction-change','inertial',.3],['soccer-receive-pass','soccer','receive-kick','support',.26],
 ['soccer-chest-volley','soccer','receive-kick','crossfade',.3],['soccer-throw-idle','soccer','action-ready','inertial',.28],
 ['soccer-keeper-throw-ready','soccer','action-ready','inertial',.28],
].map(([id,sport,type,method,duration])=>Object.freeze({id,sport,type,method,duration})));
/** The classes wired in the games: the method used and the package pairs that are the evidence. Pairs whose clips the games do not carry
 * (soccer-animation-v2 dribbles, feints, turns, receive / pass; the clips-v13 volley) stay on the game's fade. */
export const MOTION_BLEND_CLASSES=Object.freeze({
 hoops:Object.freeze({
  'ready-run':Object.freeze({method:'inertial',duration:.24,evidence:['hoops-ready-launch']}),
  'action-run':Object.freeze({method:'inertial',duration:.28,evidence:['hoops-layup-run','hoops-pass-run']}),
  'dribble-shot':Object.freeze({method:'inertial',duration:.3,evidence:['hoops-dribble-layup']}),
 }),
 soccer:Object.freeze({
  'action-ready':Object.freeze({method:'inertial',duration:.28,evidence:['soccer-throw-idle','soccer-keeper-throw-ready']}),
 }),
});

const LAYUP=/^layup_(?:left|right)$/,PASS=/^v8:pass_/;
/** Basketball: the class of a full-body clip change, from the previous frame's plan to this one (hoops-tall.mjs chooseTallMotion), or null.
 * ready-run = standing ready -> a gait without the ball; action-run = a layup or a v8 pass -> a gait without the ball; dribble-shot = a
 * dribbling loop -> a layup. Layered plans (upper / lower halves) are never blended here. */
export function hoopsBlendClass(prev,next){
 if(!prev||!next||prev.kind==='layer'||next.kind==='layer'||!prev.clip||!next.clip||prev.clip===next.clip)return null;
 const gait=next.kind==='loop'&&next.group==='gait'&&!next.dribble;
 if(gait&&prev.kind==='loop'&&prev.group==='idle')return 'ready-run';
 if(gait&&(LAYUP.test(prev.clip)||PASS.test(prev.clip)))return 'action-run';
 if(prev.kind==='loop'&&prev.dribble&&LAYUP.test(next.clip))return 'dribble-shot';
 return null;
}
const SOCCER_THROWS=new Set(['v24_throw_in','v24_keeper_throw']);
/** Soccer: the class of a state change (soccer-design-character.mjs change()), or null. action-ready = a v24 throw-in or keeper throw
 * (the Codex soccer-clips-v13 clips the package measured) -> a standing idle or the keeper's ready stance. */
export function soccerBlendClass(from,to){
 if(!SOCCER_THROWS.has(from)||!to||to===from)return null;
 return /(?:^|_)idle(?:_|$)|goalkeeper_ready|keeper_ready/.test(to)?'action-ready':null;
}

const ALIASES={Chest:'Spine1'};
/** The 18 canonical bones of a rig (by name, the athlete rig's Spine1 for Chest). Throws without Hips. */
export function canonicalBones(root){
 const byName={};root.traverse(o=>{if(o.isBone&&!(o.name in byName))byName[o.name]=o;});
 const out={};for(const b of BONES){const bone=byName[b.name]||(ALIASES[b.name]&&byName[ALIASES[b.name]]);if(bone)out[b.name]=bone;}
 if(!out.Hips)throw Error('motion blend: rig without Hips');
 return out;
}
const trackKey=name=>{const i=name.lastIndexOf('.');return [name.slice(0,i),name.slice(i+1)];};
const interps=new WeakMap();
/** Interpolants of a clip by canonical bone (cached per clip). */
function clipInterpolants(clip){
 let c=interps.get(clip);if(c)return c;c={q:{},hips:null};
 const inverse=Object.fromEntries(Object.entries(ALIASES).map(([a,b])=>[b,a]));
 for(const track of clip.tracks){const [bone,prop]=trackKey(track.name),name=BONES.some(b=>b.name===bone)?bone:inverse[bone];if(!name)continue;
  if(prop==='quaternion')c.q[name]=track.createInterpolant();else if(prop==='position'&&name==='Hips')c.hips=track.createInterpolant();}
 interps.set(clip,c);return c;
}

/** One blender per avatar. `bones` from canonicalBones. The caller: `record(dt)` after the final pose of every frame (the displayed pose and
 * the one before it give the source and its velocity), `begin()` at a selected clip change (the mixer then plays the target alone),
 * `restore()` before the mixer update and `apply(dt)` right after it (writes the blended pose over the live target). */
export function createMotionBlender(bones,{onBlend}={}){
 const names=BONES.map(b=>b.name),present=names.filter(n=>bones[n]);
 const read=()=>{const rotations={};for(const n of names){const b=bones[n];rotations[n]=b?[b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w]:[0,0,0,1];}
  const h=bones.Hips.position;return {hips:[h.x,h.y,h.z],rotations,root:{position:[0,0,0],yaw:0}};};
 const write=p=>{for(const n of present){const q=p.rotations[n];bones[n].quaternion.set(q[0],q[1],q[2],q[3]);}bones.Hips.position.set(p.hips[0],p.hips[1],p.hips[2]);};
 let last=null,before=null,lastDt=1/60,cur=null,live=null,dirty=null;const stats={started:0,finished:0,interrupted:0,byClass:{}};
 /** The target clip at clip time `time` (rate already applied); bones the clip does not animate keep their displayed value. */
 function clipPose(clip,time,loop,fallback){
  const c=clipInterpolants(clip),d=clip.duration,t=loop&&d>0?((time%d)+d)%d:Math.max(0,Math.min(d,time)),rotations={};
  for(const n of names){const i=c.q[n];rotations[n]=i?Array.from(i.evaluate(t)):[...fallback.rotations[n]];}
  return {hips:c.hips?Array.from(c.hips.evaluate(t)):[...fallback.hips],rotations,root:{position:[0,0,0],yaw:0}};
 }
 return {
  get active(){return !!cur;},get ready(){return !!(last&&before);},get stats(){return {...stats,active:cur?{cls:cur.cls,t:+cur.t.toFixed(3),duration:cur.duration}:null};},
  record(dt){before=last;last=read();lastDt=dt>0?dt:lastDt;},
  reset(){last=before=null;cur=null;},
  /** Before the mixer update: give the bones back the mixer's own last values. three.js skips writing a property whose mixed value did not
   * change, so a blended value left on a bone would otherwise stay there and be read back as the target. */
  restore(){if(dirty){write(dirty);dirty=null;}},
  /** Start a blend into `clip` played from clip time `at` at `rate` (`loop` wraps). Returns false without a displayed history. */
  begin({clip,at=0,rate=1,loop=false,cls,method='inertial',duration=.28}){
   if(!last||!before||!clip)return false;
   if(cur)stats.interrupted++;
   const a0=last,am=before,delta=lastDt,fallback=a0;
   const from={time:0,duration:1,loop:false,supports:[],events:[],sample:s=>s<-delta*.5?am:a0};
   const to={time:0,duration:clip.duration/Math.max(1e-6,Math.abs(rate)||1),loop,supports:[],events:[],sample:s=>live||clipPose(clip,at+s*rate,loop,fallback)};
   try{cur={blend:createBlend(from,to,{method,duration,velocityDelta:delta,phaseWindow:0}),t:0,duration,cls};}catch{cur=null;return false;}
   stats.started++;stats.byClass[cls]=(stats.byClass[cls]||0)+1;onBlend?.(cls);return true;
  },
  /** After the mixer has written the live target: the blended pose replaces it while the blend lasts. */
  apply(dt){
   if(!cur)return false;cur.t+=Math.max(0,dt);
   if(cur.t>=cur.duration){cur=null;stats.finished++;return false;}
   const pure=read();live=pure;let p;try{p=cur.blend.sample(cur.t);}finally{live=null;}
   write(p);dirty=pure;return true;
  },
 };
}
