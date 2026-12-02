// Runtime copy of design/motion-blend-v1/blend.mjs (Codex, motion blend v1, CC0). Only this header and the import path differ; tests/island-motion-blend.test.mjs keeps the two in step.
/** Original live-target transition library. CC0-1.0. No renderer, network or WASM. */
import {BONES,I,add,sub,scale,dot,normalize,clamp,qNorm,qMul,qInv,qExp,qLog,qSlerp,qRotate,qYaw,wrapAngle,clonePose,forwardPose,point,solveLeg} from './motion-blend-math.mjs';
const smooth=u=>(u=clamp(u),u*u*(3-2*u));
const smooth5=u=>(u=clamp(u),u*u*u*(10+u*(-15+6*u)));
const mix=(a,b,u)=>add(scale(a,1-u),scale(b,u));
const FEET=['LeftFoot','RightFoot'];
const sole=[0,-.08,0],heel=[0,-.08,-.08],toe=[0,-.08,.16];
const finiteArray=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
function checkedPose(p){if(!p||!finiteArray(p.hips,3))throw new TypeError('Pose needs finite hips.');for(const b of BONES)if(!finiteArray(p.rotations?.[b.name],4))throw new TypeError('Pose needs all 18 finite rotations.');if(p.root&&(!finiteArray(p.root.position,3)||!Number.isFinite(p.root.yaw)))throw new TypeError('Root needs finite position and yaw.');return clonePose(p);}
function endpoint(e){
 if(!e||typeof e.sample!=='function'||!Number.isFinite(e.time??0))throw new TypeError('Endpoint needs sample(seconds) and finite time.');
 if(!Array.isArray(e.supports??[])||!Array.isArray(e.events??[]))throw new TypeError('Supports and events must be arrays.');
 const supports=(e.supports??[]).map(s=>{if(!FEET.includes(s.bone)||!Number.isFinite(s.start)||!Number.isFinite(s.end)||s.end<s.start||!finiteArray(s.local??sole,3))throw new TypeError('Support needs a canonical foot, ordered finite span and finite sole offset.');return {...s,local:[...(s.local??sole)]};});
 if(e.loop&&(!(e.duration>0)||!Number.isFinite(e.duration)))throw new RangeError('Loop endpoints need a finite positive duration.');
 return {...e,time:e.time??0,supports,events:(e.events??[]).map(e=>({...e}))};
}
function localTime(e,time){return e.loop&&e.duration>0?((time%e.duration)+e.duration)%e.duration:time;}
function supportsAt(e,time){const t=localTime(e,time);return e.supports.filter(s=>s.end>s.start&&t>=s.start-1e-8&&t<s.end-1e-8).map(s=>({...s,remaining:s.end-t}));}
function protectedEvent(e){const type=e.type??e.event??e.name??'';return !['plant','foot_plant','lift','foot_lift','unplant','support_start','support_end'].includes(type)&&!(type==='release'&&FEET.includes(e.bone));}
function crossesEvent(e,start,end){if(start===end)return false;const a=Math.min(start,end),b=Math.max(start,end);const cycles=e.loop&&e.duration>0?[Math.floor(a/e.duration)-1,Math.floor(a/e.duration),Math.floor(b/e.duration),Math.floor(b/e.duration)+1]:[0];return e.events.some(event=>protectedEvent(event)&&cycles.some(c=>{const t=(event.time??event.timeSeconds)+c*(e.loop?e.duration:0);return t>a+1e-9&&t<=b+1e-9;}));}
function choosePhase(from,to,options){
 const source=supportsAt(from,from.time),window=options.phaseWindow??.2,minLock=options.minLockSeconds??1/30;
 if(!source.length||window===0)return {time:to.time,reason:source.length?'phase-search-disabled':'no-source-support',candidateCount:1};
 let best=null,count=0;const sourcePose=checkedPose(from.sample(from.time));
 const candidates=new Set([to.time]);for(let i=-Math.ceil(window*60);i<=Math.ceil(window*60);i++)if(Math.abs(i/60)<=window+1e-10)candidates.add(to.time+i/60);
 for(const t of candidates){if(!to.loop&&(t<0||Number.isFinite(to.duration)&&t>to.duration))continue;if(!options.allowEventShift&&crossesEvent(to,to.time,t))continue;
  const common=supportsAt(to,t).filter(s=>source.some(a=>a.bone===s.bone));if(!common.length)continue;count++;
  const p=checkedPose(to.sample(t)),overlap=Math.max(...common.map(s=>Math.min(s.remaining,source.find(a=>a.bone===s.bone).remaining,options.duration??.24)));let score=Math.abs(t-to.time)*2-common.length*.2-overlap*4+(overlap<minLock?10:0);
  for(const s of common){const a=sourcePose.rotations[s.bone],b=p.rotations[s.bone];score+=Math.acos(clamp(Math.abs(dot(a,b)),0,1));}
  if(!best||score<best.score-1e-12)best={time:t,score};
 }
 return {time:best?.time??to.time,reason:best?'compatible-support':'no-compatible-support',candidateCount:count};
}
/** Quintic offset decay: x(0)=x0, x'(0)=v0; x(D)=x'(D)=x''(D)=0. */
function decay(x,v,t,duration){const u=clamp(t/duration),u2=u*u,u3=u2*u,u4=u3*u,u5=u4*u,h0=1-10*u3+15*u4-6*u5,h1=u-6*u3+8*u4-3*u5;return add(scale(x,h0),scale(v,duration*h1));}
function alignedSampler(sample,alignment){return time=>{const p=checkedPose(sample(time));p.root.position=add(qRotate(qYaw(alignment.yaw),p.root.position),alignment.translation);p.root.yaw+=alignment.yaw;return p;};}
function residual(p,floorY){let min=Infinity;for(const bone of FEET)for(const local of [heel,toe])min=Math.min(min,point(p,bone,local)[1]);return Math.max(0,floorY-min);}
function legReference(p,bone){const side=bone.slice(0,-4),w=forwardPose(p),hip=w[side+'UpLeg'].position,axis=normalize(sub(w[bone].position,hip)),knee=sub(w[side+'Leg'].position,hip);let bend=sub(knee,scale(axis,dot(knee,axis)));if(Math.hypot(...bend)<1e-7){const forward=qRotate(w.Hips.rotation,[0,0,1]);bend=sub(forward,scale(axis,dot(forward,axis)));}const inverse=qInv(w.Hips.rotation);return {axis:qRotate(inverse,axis),bend:qRotate(inverse,normalize(bend))};}

/**
 * Endpoint: {sample(seconds),time,supports,events,duration,loop}.
 * Pose: {hips:[x,y,z],rotations:{18 canonical names:xyzw},root:{position,yaw}}.
 * Source/target clocks advance throughout; target alignment persists after D.
 * Caller owns event dispatch. Phase search never crosses action events by default.
 * An interrupted blend can be supplied as the next endpoint's sample callback.
 */
export function createBlend(rawFrom,rawTo,opts={}){
 const from=endpoint(rawFrom),to=endpoint(rawTo),duration=opts.duration??.24,method=opts.method??'inertial',delta=opts.velocityDelta??1e-5;
 if(!['crossfade','inertial','support'].includes(method))throw new RangeError('Unknown blend method.');
 if(!(duration>0)||!Number.isFinite(duration)||!(delta>0)||!Number.isFinite(delta))throw new RangeError('Duration and derivative interval must be finite and positive.');
 for(const name of ['phaseWindow','lockRelease','lockAcquire','minLockSeconds'])if(opts[name]!==undefined&&(!(opts[name]>=0)||!Number.isFinite(opts[name])))throw new RangeError('Phase window and release interval must be finite and nonnegative.');
 const phase=method==='support'?choosePhase(from,to,opts):{time:to.time,reason:'disabled',candidateCount:0},toTime=phase.time;
 const a0=checkedPose(from.sample(from.time)),bRaw=checkedPose(to.sample(toTime)),yaw=wrapAngle(a0.root.yaw-bRaw.root.yaw),alignment={yaw,translation:sub(a0.root.position,qRotate(qYaw(yaw),bRaw.root.position))};
 const sourceSupports=supportsAt(from,from.time),targetSupports=supportsAt(to,toTime);
 // Choose the most durable shared sole as a visual root-alignment constraint.
 // Root inertial offsets below keep the complete displayed source at t=0.
 let alignedFoot=null;
 if(method==='support'){
  const common=sourceSupports.flatMap(source=>targetSupports.filter(target=>target.bone===source.bone).map(target=>({source,target,overlap:Math.min(source.remaining,target.remaining)}))).sort((a,b)=>b.overlap-a.overlap);
  if(common.length){alignedFoot=common[0].source.bone;const aligned=alignedSampler(to.sample,alignment)(toTime),difference=sub(point(a0,alignedFoot,common[0].source.local),point(aligned,alignedFoot,common[0].target.local));alignment.translation=add(alignment.translation,difference);}
 }
 const sampleFrom=time=>checkedPose(from.sample(time)),sampleTo=alignedSampler(to.sample,alignment),b0=sampleTo(toTime),aMinus=sampleFrom(from.time-delta),bPlus=sampleTo(toTime+delta);
 const crossReferences=Object.fromEntries(BONES.map(b=>{const q=qNorm(qMul(b0.rotations[b.name],qInv(a0.rotations[b.name])));return [b.name,q[3]<0?scale(q,-1):q];}));
 const offsets={hips:sub(a0.hips,b0.hips),root:sub(a0.root.position,b0.root.position),yaw:[wrapAngle(a0.root.yaw-b0.root.yaw)],rotations:{}},velocities={hips:sub(scale(sub(a0.hips,aMinus.hips),1/delta),scale(sub(bPlus.hips,b0.hips),1/delta)),root:sub(scale(sub(a0.root.position,aMinus.root.position),1/delta),scale(sub(bPlus.root.position,b0.root.position),1/delta)),yaw:[(wrapAngle(a0.root.yaw-aMinus.root.yaw)-wrapAngle(bPlus.root.yaw-b0.root.yaw))/delta],rotations:{}};
 for(const b of BONES){const rawError=qNorm(qMul(a0.rotations[b.name],qInv(b0.rotations[b.name]))),error=rawError[3]<0?scale(rawError,-1):rawError,e0=qLog(error),em=qLog(qMul(aMinus.rotations[b.name],qInv(b0.rotations[b.name])),error),ep=qLog(qMul(a0.rotations[b.name],qInv(bPlus.rotations[b.name])),error);offsets.rotations[b.name]=e0;velocities.rotations[b.name]=scale(sub(ep,em),1/delta);}
 const release=Math.min(duration,opts.lockRelease??.06),locks=[];
 if(method==='support'){
  for(const source of sourceSupports){const target=targetSupports.find(a=>a.bone===source.bone);if(!target)continue;const end=Math.min(duration,target.remaining),fade=Math.min(release,end);locks.push({kind:'transferred',bone:source.bone,local:source.local,position:point(a0,source.bone,source.local),orientation:forwardPose(a0)[source.bone].rotation,reference:legReference(a0,source.bone),start:0,acquire:0,end,fade,hold:end-fade});}
  const firstCycle=to.loop?Math.floor(toTime/to.duration)-1:0,lastCycle=to.loop?Math.ceil((toTime+duration)/to.duration):0;
  for(let cycle=firstCycle;cycle<=lastCycle;cycle++)for(const support of to.supports){
   const absoluteStart=support.start+(to.loop?cycle*to.duration:0),absoluteEnd=support.end+(to.loop?cycle*to.duration:0),start=absoluteStart-toTime,end=Math.min(duration,absoluteEnd-toTime);
   if(start<=1e-8||start>=duration||end<=start||locks.some(lock=>lock.bone===support.bone&&start<lock.end-1e-8))continue;
   const span=end-start,fade=Math.min(release,span/2),acquire=Math.min(opts.lockAcquire??1/30,span/2),p=sampleTo(absoluteStart);
   locks.push({kind:'incoming',bone:support.bone,local:support.local,position:point(p,support.bone,support.local),orientation:forwardPose(p)[support.bone].rotation,reference:legReference(p,support.bone),start,acquire,end,fade,hold:end-fade});
  }
 }
 const diagnostics=Object.freeze({phaseReason:phase.reason,phaseCandidates:phase.candidateCount,phaseShift:toTime-to.time,contactMayChangeVelocity:locks.length>0,alignedFoot,lockCount:locks.length,locks:locks.map(({kind,bone,start,acquire,end,hold,fade})=>Object.freeze({kind,bone,start,acquire,end,hold,fade})),alignment:Object.freeze({yaw,translation:Object.freeze([...alignment.translation])})});
 function sample(t){
  if(!Number.isFinite(t))throw new RangeError('Blend time must be finite.');
  if(t<0)return sampleFrom(from.time+t);
  const target=sampleTo(toTime+t);let p;
  if(t>=duration)p=target;
  else if(method==='crossfade'){const source=sampleFrom(from.time+t),w=smooth(t/duration);p={hips:mix(source.hips,target.hips,w),rotations:Object.fromEntries(BONES.map(b=>[b.name,qNorm(qMul(qExp(scale(qLog(qMul(target.rotations[b.name],qInv(source.rotations[b.name])),crossReferences[b.name]),w)),source.rotations[b.name]))])),root:{position:mix(source.root.position,target.root.position,w),yaw:source.root.yaw+wrapAngle(target.root.yaw-source.root.yaw)*w}};}
  else {p=target;p.hips=add(target.hips,decay(offsets.hips,velocities.hips,t,duration));p.root.position=add(target.root.position,decay(offsets.root,velocities.root,t,duration));p.root.yaw+=decay(offsets.yaw,velocities.yaw,t,duration)[0];for(const b of BONES)p.rotations[b.name]=qNorm(qMul(qExp(decay(offsets.rotations[b.name],velocities.rotations[b.name],t,duration)),target.rotations[b.name]));}
  const contact=[];
  for(const lock of locks){
   if(t<lock.start||t>=lock.end)continue;
   const releaseWeight=lock.fade>0?1-smooth5((t-lock.hold)/lock.fade):1,weight=releaseWeight*(lock.acquire>0?smooth5((t-lock.start)/lock.acquire):1),solved=clonePose(p),ankle=sub(lock.position,qRotate(lock.orientation,lock.local)),result=solveLeg(solved,lock.bone,ankle,lock.orientation,lock.reference),side=lock.bone.slice(0,-4);
   // Weight the solved local rotations. Weighting only the ankle target still
   // invokes a full IK solve near zero and can select the opposite knee branch.
   for(const bone of [side+'UpLeg',side+'Leg',lock.bone])p.rotations[bone]=qSlerp(p.rotations[bone],solved.rotations[bone],weight);
   contact.push({kind:lock.kind,bone:lock.bone,weight,...result,anchorError:Math.hypot(...sub(point(p,lock.bone,lock.local),lock.position))});
  }
  p.diagnostics={contact,penetrationMeters:residual(p,opts.floorY??0)};return p;
 }
 return Object.freeze({sample,duration,method,fromTime:from.time,toTime,phaseShift:toTime-to.time,alignment:diagnostics.alignment,diagnostics});
}
/** Convenience wrapper; retain createBlend().sample for repeated frame sampling. */
export function sampleBlend(from,to,t,opts){return createBlend(from,to,opts).sample(t);}
