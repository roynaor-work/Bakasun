// SPDX-License-Identifier: CC0-1.0
// Measures the final float32 GLB at 120Hz, independently of author controls.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {unpack,readAccessor} from './glb.mjs';
import {bones,fk,point,rotate,add,sub,dot} from '../runtime/rig.mjs';
import {sampleMotion,makeBridge} from '../runtime/player.mjs';
import {strokeTime} from '../runtime/integration.mjs';
const base=new URL('../',import.meta.url),data=JSON.parse(await fs.readFile(new URL('runtime/motions.json',base))),glb=unpack(await fs.readFile(new URL('runtime/tennis-motion-v4.glb',base)));
const length=v=>Math.hypot(...v),dist=(a,b)=>length(sub(a,b)),angle=(a,b)=>2*Math.acos(Math.min(1,Math.abs(dot(a,b)/length(a)/length(b))))*180/Math.PI;
const positions=[[0,-.08,0],[-.055,-.08,-.09],[.055,-.08,-.09],[-.055,-.08,.14],[.055,-.08,.14]];
const motions=new Map();
for(const a of glb.document.animations){const tracks={};for(const c of a.channels){const s=a.samplers[c.sampler],name=glb.document.nodes[c.target.node].name;assert.equal(s.interpolation,'LINEAR');tracks[name+'.'+c.target.path]={times:readAccessor(glb,s.input),values:readAccessor(glb,s.output)};}
 const c=data.clips.find(c=>c.id===a.name),slice=(key,i,n)=>tracks[key].values.values.slice(i*n,(i+1)*n),frames=c.frames.map((_,i)=>({time:tracks['Hips.translation'].times.values[i],hips:slice('Hips.translation',i,3),ball:slice('Ball.translation',i,3),rotations:Object.fromEntries(bones.map(b=>[b.name,slice(b.name+'.rotation',i,4)]))}));
 motions.set(c.id,{...c,frames});
 for(let i=0;i<c.frames.length;i++){assert.deepEqual(frames[i].hips,c.frames[i].hips);for(const b of bones)assert.deepEqual(frames[i].rotations[b.name],c.frames[i].rotations[b.name]);}
}
const rows=[];let globalSamples=0,bridges=0,maximumSeam=0,maximumBridgeStep=0;
for(const c of motions.values()){
 let slip=0,floor=0,kneeMax=0,elbowMax=0,wristMax=0,hingeOffAxis=0,limbError=0,contactError=0,ballisticError=0,palmError=0,bridgeStep=0,nativeStep=0;
 for(let i=1;i<c.frames.length;i++)for(const b of bones)nativeStep=Math.max(nativeStep,angle(c.frames[i-1].rotations[b.name],c.frames[i].rotations[b.name]));
 for(const s of c.supports){const anchor=point(sampleMotion(c,s.start),s.bone,s.local);
  for(let t=s.start;t<=s.end+1e-9;t+=1/120){const p=sampleMotion(c,Math.min(t,s.end)),first=sampleMotion(c,s.start);
   for(const local of positions){const a=point(first,s.bone,local),b=point(p,s.bone,local);slip=Math.max(slip,Math.hypot(a[0]-b[0],a[2]-b[2]));}
   assert.ok(dist(anchor,s.anchor)<.000001,'support anchor');
  }
 }
 for(let n=0;n<=Math.round(c.duration*120);n++){
  const t=n/120,p=sampleMotion(c,t),w=fk(p);globalSamples++;
  assert.ok(p.hips.every(Number.isFinite));assert.deepEqual(p.rotations.Root,[0,0,0,1]);
  for(const b of bones){const q=p.rotations[b.name];assert.ok(q.every(Number.isFinite));assert.ok(Math.abs(length(q)-1)<.000001);
   if(b.parent&&b.name!=='Hips')limbError=Math.max(limbError,Math.abs(dist(w[b.name].position,w[b.parent].position)-length(b.rest)));}
  for(const b of ['LeftFoot','RightFoot'])for(const local of positions)floor=Math.max(floor,-point(p,b,local)[1]);
  for(const side of ['Left','Right']){
   const knee=p.rotations[side+'Leg'],elbow=p.rotations[side+'ForeArm'];
   assert.ok(knee[0]>=-1e-6,'knee flexes forward');assert.ok(elbow[0]<=1e-6,'elbow flexes backward');
   hingeOffAxis=Math.max(hingeOffAxis,Math.abs(knee[1]),Math.abs(knee[2]),Math.abs(elbow[1]),Math.abs(elbow[2]));
   kneeMax=Math.max(kneeMax,angle(knee,[0,0,0,1]));elbowMax=Math.max(elbowMax,angle(elbow,[0,0,0,1]));
   const hand=w[side+'Hand'],fore=w[side+'ForeArm'],axis=sub(hand.position,fore.position),forward=rotate(hand.rotation,[0,-1,0]);
   wristMax=Math.max(wristMax,Math.acos(Math.max(-1,Math.min(1,dot(axis,forward)/length(axis))))*180/Math.PI);
  }
 }
 const event=c.events.find(e=>e.type==='contact');
 if(event){const f=c.frames[event.frame],p=sampleMotion(c,event.time),w=fk(p)[event.bone],strings=add(w.position,rotate(w.rotation,event.local));contactError=Math.abs(dist(strings,f.ball)-.0335);
  assert.ok(Math.abs(strokeTime(c,.42,.42)-event.time)<1e-12);
 }
 if(c.toss){const toss=c.toss;for(const f of c.frames){
  if(f.time<=toss.releaseTime){const w=fk(f).LeftHand;palmError=Math.max(palmError,dist(f.ball,add(w.position,rotate(w.rotation,data.grip.palm))));}
  else if(f.time<=toss.contactTime){const t=f.time-toss.releaseTime,expected=add(add(toss.position,toss.velocity.map(v=>v*t)),[0,-.5*toss.gravity*t*t,0]);ballisticError=Math.max(ballisticError,dist(expected,f.ball));}
 }}
 const ref=motions.get(c.entry.reference),from=t=>sampleMotion(ref,t),to=t=>sampleMotion(c,t),move=t=>sampleMotion(motions.get('adjust_right'),t);
 const pairs=[[from,to,0,0],[to,from,c.duration,0]];
 if(c.hand==='Right')pairs.push([move,to,.28,0],[to,move,c.duration,.28]);
 for(const [src,dst,st,tt] of pairs){
  const b=makeBridge({from:src,to:dst,fromTime:st,toTime:tt,duration:.3});bridges++;
  for(const [a,z] of [[src(st),b.sample(0)],[b.sample(.3),dst(tt)]])for(const bone of bones)maximumSeam=Math.max(maximumSeam,angle(a.rotations[bone.name],z.rotations[bone.name]));
  for(let i=1;i<=36;i++){const a=b.sample((i-1)/120),z=b.sample(i/120);for(const bone of bones)bridgeStep=Math.max(bridgeStep,angle(a.rotations[bone.name],z.rotations[bone.name]));}
 }
 maximumBridgeStep=Math.max(maximumBridgeStep,bridgeStep);
 const row={id:c.id,frames:c.frameCount,duration:c.duration,supportWindows:c.supports.length,plantedSlipCm:slip*100,floorPenetrationCm:floor*100,kneeMaxDegrees:kneeMax,elbowMaxDegrees:elbowMax,wristMaxDegrees:wristMax,hingeOffAxis,limbLengthErrorM:limbError,contactErrorMm:contactError*1000,ballisticErrorMm:ballisticError*1000,palmErrorMm:palmError*1000,bridgeMaxStepDegrees120Hz:bridgeStep,maxNativeStepDegrees30Hz:nativeStep};rows.push(row);
}
// Interrupting an active bridge must retain the displayed pose and velocity.
const refs=[...motions.values()].filter(c=>c.hand==='Right');
for(const c of refs){const ready=motions.get('ready'),from=t=>sampleMotion(c,t),to=t=>sampleMotion(ready,t),first=makeBridge({from,to,fromTime:c.duration*.4,toTime:0,duration:.3}),t=.12;
 const next=makeBridge({from:s=>first.sample(s),to:from,fromTime:t,toTime:c.duration*.7,duration:.3});bridges++;
 for(const b of bones)maximumSeam=Math.max(maximumSeam,angle(first.sample(t).rotations[b.name],next.sample(0).rotations[b.name]));
}
const failures=rows.flatMap(r=>[
 [r.plantedSlipCm>2,'planted slip'],[r.floorPenetrationCm>.2,'floor penetration'],[r.kneeMaxDegrees>145,'knee limit'],
 [r.elbowMaxDegrees>160,'elbow limit'],[r.wristMaxDegrees>70,'wrist limit'],[r.hingeOffAxis>1e-5,'hinge axis'],
 [r.contactErrorMm>.1,'racket contact'],[r.ballisticErrorMm>.1,'toss gravity'],[r.palmErrorMm>.1,'palm release'],
 [r.bridgeMaxStepDegrees120Hz>3,'bridge step'],[r.maxNativeStepDegrees30Hz>90,'native bone flip']].filter(([bad])=>bad).map(([,metric])=>({id:r.id,metric})));
if(maximumSeam>3)failures.push({id:'bridges',metric:'seam'});
const result={status:failures.length?'fail':'pass',sampleRate:120,source:'final GLB float32 LINEAR channels',samples:globalSamples,bridges,maximumSeamDegrees:maximumSeam,maximumBridgeStepDegrees120Hz:maximumBridgeStep,thresholds:{plantedSlipCm:2,bridgeDegrees:3},rows,failures};
await fs.writeFile(new URL('verification/metrics.json',base),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({status:result.status,samples:globalSamples,bridges,maximumSeam,failures}));
if(failures.length)process.exitCode=1;
