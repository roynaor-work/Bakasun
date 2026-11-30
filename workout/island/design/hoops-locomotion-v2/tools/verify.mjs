// SPDX-License-Identifier: CC0-1.0
// Independent Node-only GLB/FK measurements. No browser, packages or network.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createHoopsEngine, NO_INPUT} from '../../../minigames/hoops-engine.mjs';
import {initialHoops, matchTeams} from '../../../minigames/hoops-franchise.mjs';
import {definitions, instantiate} from '../runtime/planner.mjs';
import * as player from '../runtime/player.mjs';
import {createSlidePlayer} from '../runtime/slide.mjs';
import {sampleCurve} from './engine-curves.mjs';

const base = new URL('../', import.meta.url);
const read = p => fs.readFile(new URL(p, base));
const json = async p => JSON.parse(await read(p));
const hash = b => createHash('sha256').update(b).digest('hex');
const I = [0,0,0,1], RATE = 120, LIMIT = .02;
const expectedRig = [
  ['Root',null,[0,0,0]],['Hips','Root',[0,.86,0]],['Spine','Hips',[0,.2,0]],['Chest','Spine',[0,.18,0]],['Neck','Chest',[0,.1,0]],['Head','Neck',[0,.13,0]],
  ['LeftArm','Chest',[.16,.06,0]],['LeftForeArm','LeftArm',[0,-.27,0]],['LeftHand','LeftForeArm',[0,-.24,0]],['RightArm','Chest',[-.16,.06,0]],['RightForeArm','RightArm',[0,-.27,0]],['RightHand','RightForeArm',[0,-.24,0]],
  ['LeftUpLeg','Hips',[.1,0,0]],['LeftLeg','LeftUpLeg',[0,-.41,0]],['LeftFoot','LeftLeg',[0,-.37,0]],['RightUpLeg','Hips',[-.1,0,0]],['RightLeg','RightUpLeg',[0,-.41,0]],['RightFoot','RightLeg',[0,-.37,0]],
];
const names = expectedRig.map(b => b[0]);
const solePoints = [[0,-.08,-.08],[0,-.08,.16]];
const add = (a,b) => a.map((v,i)=>v+b[i]);
const sub = (a,b) => a.map((v,i)=>v-b[i]);
const distance = (a,b) => Math.hypot(...sub(a,b));
const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
const norm = q => {const n=Math.hypot(...q);if(!(n>1e-12))throw Error('Invalid zero quaternion');return q.map(v=>v/n);};
const angle = (a,b) => 2*Math.acos(Math.min(1,Math.abs(dot(norm(a),norm(b)))))*180/Math.PI;
const multiply = (a,b) => [a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
function rotate(q,v) {const p=multiply(multiply(q,[...v,0]),[-q[0],-q[1],-q[2],q[3]]);return p.slice(0,3);}
function slerp(a,b,u) {
  a=norm(a);b=norm(b);if(dot(a,b)<0)b=b.map(v=>-v);
  const d=Math.min(1,Math.max(-1,dot(a,b)));
  if(d>.9999995)return norm(a.map((v,i)=>v+(b[i]-v)*u));
  const t=Math.acos(d),s=Math.sin(t);return a.map((v,i)=>(v*Math.sin((1-u)*t)+b[i]*Math.sin(u*t))/s);
}
function fk(pose, rig=expectedRig) {
  const out={};
  for(const [name,parent,rest] of rig) {
    const p=out[parent]??{p:[0,0,0],q:I};
    const local=name==='Root'?(pose.root??[0,0,0]):name==='Hips'?pose.hips:rest;
    out[name]={p:add(p.p,rotate(p.q,local)),q:norm(multiply(p.q,pose.rotations[name]??I))};
  }
  return out;
}
function points(pose,bone) {const b=fk(pose)[bone];return solePoints.map(local=>add(b.p,rotate(b.q,local)));}
function sampleFrames(clip,t) {
  const frames=clip.frames;
  t=Math.max(frames[0].time,Math.min(frames.at(-1).time,t));
  let lo=0,hi=frames.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(frames[m].time>t)hi=m;else lo=m;}
  const a=frames[lo],b=frames[hi],u=b.time>a.time?(t-a.time)/(b.time-a.time):0;
  return {root:(a.root??[0,0,0]).map((v,i)=>v+((b.root??[0,0,0])[i]-v)*u),hips:a.hips.map((v,i)=>v+(b.hips[i]-v)*u),rotations:Object.fromEntries(names.map(n=>[n,slerp(a.rotations[n]??I,b.rotations[n]??I,u)]))};
}
function decodeGLB(bytes) {
  if(bytes.readUInt32LE(0)!==0x46546c67||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)throw Error('Invalid GLB header');
  let doc,bin;for(let o=12;o<bytes.length;){const n=bytes.readUInt32LE(o),kind=bytes.readUInt32LE(o+4),chunk=bytes.subarray(o+8,o+8+n);if(kind===0x4e4f534a)doc=JSON.parse(chunk.toString());else if(kind===0x004e4942)bin=chunk;o+=n+8;}
  if(!doc||!bin)throw Error('GLB must contain JSON and embedded BIN');
  if(doc.buffers?.some(b=>b.uri)||doc.images?.some(i=>i.uri))throw Error('External GLB URI');
  if(JSON.stringify(doc.extensionsUsed??[]).match(/draco|meshopt/i)||JSON.stringify(doc.extensionsRequired??[]).match(/draco|meshopt/i))throw Error('Compressed GLB');
  const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16},size={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};
  const readers={5120:'readInt8',5121:'readUInt8',5122:'readInt16LE',5123:'readUInt16LE',5125:'readUInt32LE',5126:'readFloatLE'};
  function accessor(index) {
    const a=doc.accessors[index],v=doc.bufferViews[a.bufferView];if(a.sparse)throw Error('Unexpected sparse accessor');
    const w=width[a.type],s=size[a.componentType],stride=v.byteStride??w*s,start=(v.byteOffset??0)+(a.byteOffset??0),values=[];
    if(start+(a.count-1)*stride+w*s>bin.length)throw Error('Accessor out of bounds');
    for(let i=0;i<a.count;i++)for(let j=0;j<w;j++)values.push(bin[readers[a.componentType]](start+i*stride+j*s));
    return {values,width:w,count:a.count};
  }
  const parents=new Map();doc.nodes.forEach((n,i)=>(n.children??[]).forEach(j=>parents.set(j,i)));
  const rig=expectedRig.map(([name,parent,rest])=>{const i=doc.nodes.findIndex(n=>n.name===name),node=doc.nodes[i];if(i<0)throw Error('Missing bone '+name);if((doc.nodes[parents.get(i)]?.name??null)!==parent)throw Error('Parent mismatch '+name);if(distance(node.translation??[0,0,0],rest)>1e-7)throw Error('Rest mismatch '+name);return [name,parent,node.translation??[0,0,0]];});
  if(!doc.meshes?.length||!doc.skins?.some(s=>s.joints.length===18&&s.joints.every((j,i)=>doc.nodes[j]?.name===names[i])))throw Error('GLB needs its embedded diagnostic skinned mesh and canonical joint order');
  const a=doc.animations?.[0];if(!a)throw Error('Missing animation');
  const tracks=a.channels.map(c=>{const s=a.samplers[c.sampler];if((s.interpolation??'LINEAR')!=='LINEAR')throw Error('Unsupported interpolation');return {bone:doc.nodes[c.target.node].name,path:c.target.path,times:accessor(s.input).values,out:accessor(s.output)};});
  const rootTrack=tracks.find(t=>t.bone==='Root'&&t.path==='translation'),hipsTrack=tracks.find(t=>t.bone==='Hips'&&t.path==='translation');
  if(!rootTrack||!hipsTrack||tracks.filter(t=>t.path==='rotation').length!==18)throw Error('Missing canonical animation channels');
  const times=rootTrack.times;
  for(const track of tracks)if(track.times.length!==times.length||track.times.some((t,i)=>Math.abs(t-times[i])>1e-9))throw Error('Animation channel time mismatch');
  for(let i=0;i<times.length;i++)if(Math.abs(times[i]-i/30)>2e-6)throw Error('Animation is not native 30 Hz');
  const frames=times.map((time,i)=>({time,root:rootTrack.out.values.slice(i*3,i*3+3),hips:hipsTrack.out.values.slice(i*3,i*3+3),rotations:Object.fromEntries(tracks.filter(t=>t.path==='rotation').map(t=>[t.bone,t.out.values.slice(i*4,i*4+4)]))}));
  return {doc,rig,clip:{id:a.name,duration:times.at(-1),frames}};
}
function measure(clip,sample) {
  const windows=[];
  for(const w of clip.supports??[]) {
    const start=w.start,end=w.end,bone=w.bone;
    if(!(end>start)||!['LeftFoot','RightFoot'].includes(bone))throw Error('Invalid support interval');
    const times=[start];for(let i=Math.ceil(start*RATE+1e-7);i/RATE<end-1e-8;i++)times.push(i/RATE);times.push(end);
    const first=points(sample(start),bone);let drift=0,floor=0,peak=0,speed2=0,count=0,previous=first,previousT=start;
    for(const t of times) {
      const current=points(sample(t),bone);
      for(let k=0;k<2;k++) {
        drift=Math.max(drift,Math.hypot(current[k][0]-first[k][0],current[k][2]-first[k][2]));floor=Math.max(floor,Math.abs(current[k][1]));
        if(t>previousT){const speed=Math.hypot(current[k][0]-previous[k][0],current[k][2]-previous[k][2])/(t-previousT);peak=Math.max(peak,speed);speed2+=speed*speed;count++;}
      }
      previous=current;previousT=t;
    }
    windows.push({bone,start,end,samples:times.length,driftCm:drift*100,floorCm:floor*100,peakMps:peak,rmsMps:Math.sqrt(speed2/Math.max(1,count))});
  }
  return {maxCm:Math.max(0,...windows.map(w=>w.driftCm)),floorCm:Math.max(0,...windows.map(w=>w.floorCm)),supportSeconds:windows.reduce((s,w)=>s+w.end-w.start,0),windows};
}
/** Separate scalar implementation of the movement equations. This never
 * reads clip frames, path samples, support anchors or the author's curve.
 */
const engineConfig=JSON.parse(await fs.readFile(new URL('../../../data/config.json',import.meta.url),'utf8')).minigames.streetSlam;
function independentTrajectory({kind,entrySpeed=0,targetSpeed=entrySpeed,angle=Math.PI/2,direction=kind==='slide'||kind==='defense_stop'?Math.PI/2:0,duration=.6,dt=1/60,skill=.75,user=true,stopTime=null}) {
  const cfg=engineConfig.player,factor=(.75+.35*skill)*(user?cfg.userAccel:1);
  let vx=kind==='start'||kind==='pivot'?0:Math.sin(direction)*entrySpeed,vz=kind==='start'||kind==='pivot'?0:Math.cos(direction)*entrySpeed,x=0,z=0,yaw=0;
  const samples=[{t:0,x,z,vx,vz,speed:Math.hypot(vx,vz),yaw}];
  for(let i=1;i<=Math.ceil(duration/dt-1e-10);i++) {
    const moving=['slide','start','cut'].includes(kind),heading=direction+(kind==='cut'?angle:0),wx=moving?Math.sin(heading)*targetSpeed:0,wz=moving?Math.cos(heading)*targetSpeed:0;
    const wanted=Math.hypot(wx,wz),speed=Math.hypot(vx,vz),decel=stopTime==null?cfg.decel*factor:entrySpeed/stopTime;
    let acc=wanted>speed?cfg.accel*factor:decel;
    if(user&&wanted>.3) {
      if(speed<cfg.userKickBelow){const k=Math.min(wanted,cfg.userKick)/wanted;vx=wx*k;vz=wz*k;}
      else if(vx*wx+vz*wz<0)acc*=cfg.userBrake;
    }
    const dx=wx-vx,dz=wz-vz,remaining=Math.hypot(dx,dz),step=acc*dt;
    if(remaining<=step){vx=wx;vz=wz;}else{vx+=dx/remaining*step;vz+=dz/remaining*step;}
    x+=vx*dt;z+=vz*dt;
    const currentSpeed=Math.hypot(vx,vz),face=kind==='pivot'?angle:kind==='slide'||kind==='defense_stop'?0:currentSpeed>.6?Math.atan2(vx,vz):yaw;
    const delta=((face-yaw+Math.PI*3)%(Math.PI*2))-Math.PI,maxTurn=(user?cfg.userTurn:cfg.turnRate)*dt;
    yaw+=Math.max(-maxTurn,Math.min(maxTurn,delta));
    samples.push({t:i*dt,x,z,vx,vz,speed:currentSpeed,yaw});
  }
  return {samples,at(t){
    if(t<=0)return samples[0];if(t>=samples.at(-1).t)return samples.at(-1);
    const i=Math.min(samples.length-2,Math.floor(t/dt)),a=samples[i],b=samples[i+1],u=(t-a.t)/(b.t-a.t),out={t};
    for(const key of ['x','z','vx','vz','speed','yaw'])out[key]=a[key]+(b[key]-a[key])*u;
    return out;
  }};
}
function trajectoryFor(clip) {
  const v=clip.variant;
  return independentTrajectory({...clip.definition,entrySpeed:v.entrySpeedMps,targetSpeed:v.targetSpeedMps,angle:v.angleDegrees*Math.PI/180,dt:v.physicsDt,duration:clip.duration,skill:v.skill,user:v.user,stopTime:v.stopTime});
}
function poseDifference(a,b) {return {degrees:Math.max(...names.map(n=>angle(a.rotations[n],b.rotations[n]))),rootMeters:distance(a.root??[0,0,0],b.root??[0,0,0]),hipsMeters:distance(a.hips,b.hips)};}
const round=(v,n=6)=>Number(v.toFixed(n));
const failures=[];
function check(ok,message) {if(!ok)failures.push(message);}

/** Compare the local movement replay with the actual untouched 60 Hz game.
 * Generated roster data is synthetic. Freeze fatigue to isolate movement; keep
 * collision partners far away, suppress thinking, and give the controlled player
 * the ball so autoControl cannot select a different player. Facing is measured
 * for forward stops/cuts/starts, while slide facing is the integration contract.
 */
async function actualEngineChecks() {
  const source=JSON.parse(await fs.readFile(new URL('../../../data/config.json',import.meta.url),'utf8')).minigames.streetSlam;
  const scenarios=[
    {id:'sprint-stop-9',kind:'stop',entrySpeed:9,duration:.7},
    {id:'run-stop-5.3',kind:'stop',entrySpeed:5.3,duration:.7},
    {id:'jog-stop-2.4',kind:'stop',entrySpeed:2.4,duration:.5},
    {id:'defense-stop-5.3',kind:'defense_stop',entrySpeed:5.3,duration:.6},
    {id:'cut-45',kind:'cut',entrySpeed:5.3,angle:Math.PI/4,duration:.6},
    {id:'cut-90',kind:'cut',entrySpeed:5.3,angle:Math.PI/2,duration:.6},
    {id:'slide-0.8',kind:'slide',entrySpeed:.8,duration:.7},
    {id:'slide-5.3',kind:'slide',entrySpeed:5.3,duration:.7},
    {id:'launch',kind:'start',entrySpeed:5.3,targetSpeed:5.3,duration:.5},
  ];
  const output=[];
  for(const scenario of scenarios) {
    const cfg=structuredClone(source);cfg.fatigue.drain=0;cfg.fatigue.recover=0;cfg.player.defenseAssist=false;cfg.player.autoSwitch=false;
    const setup=matchTeams(cfg,initialHoops(cfg),{stage:1});
    const e=createHoopsEngine({config:cfg,seed:4242,teams:setup.teams,userTeam:0,profile:'quick',play:false});
    const s=e.debug.state,api=e.debug.api;s.phase='live';s.phaseT=0;s.pending=null;s.inbound=null;s.ft=null;s.clock=120;s.shotClock=24;s.autopilot=false;
    const all=api.all();
    all.forEach((p,i)=>{p.x=i<5?-11:11;p.z=-5+(i%5)*2.5;p.vx=p.vz=0;p.act=null;p.shot=null;p.act2=null;p.move=null;p.fake=null;p.air=-1;p.stumble=0;p.jumpH=0;p.think=1e9;p.goal=null;p.goalSpeed=0;p.energy=1;p.r.speed=75;p.dead=false;p.intent={x:0,z:0,speed:0,face:null,sprint:false};});
    const p=api.onCourt(0)[0];e.debug.give(p.id);s.controlled=p.id;s.frontcourtSet=false;p.x=0;p.z=-4;p.face=0;
    const direction=['slide','defense_stop'].includes(scenario.kind)?Math.PI/2:0;
    p.vx=scenario.kind==='start'?0:Math.sin(direction)*scenario.entrySpeed;p.vz=scenario.kind==='start'?0:Math.cos(direction)*scenario.entrySpeed;
    const curve=independentTrajectory({...scenario,dt:1/60,direction}).samples;
    const cap=cfg.player.speed*(.72+.38*.75)*cfg.player.dribbleFactor;
    const wanted=['slide','cut','start'].includes(scenario.kind)?scenario.targetSpeed??scenario.entrySpeed:0;
    const dir=direction+(scenario.kind==='cut'?scenario.angle:0);
    const input={...NO_INPUT,move:{x:Math.sin(dir)*wanted/cap,z:Math.cos(dir)*wanted/cap}};
    let velocityError=0,positionError=0,yawError=0;
    for(let i=1;i<curve.length;i++) {
      e.step(input);const expected=curve[i];
      velocityError=Math.max(velocityError,Math.hypot(p.vx-expected.vx,p.vz-expected.vz));
      positionError=Math.max(positionError,Math.hypot(p.x-expected.x,p.z+4-expected.z));
      if(!['slide','defense_stop'].includes(scenario.kind))yawError=Math.max(yawError,Math.abs(p.face-expected.yaw));
    }
    e.dispose();
    const passed=velocityError<1e-9&&positionError<1e-9&&yawError<1e-9;
    check(passed,'Actual engine replay '+scenario.id);
    output.push({id:scenario.id,steps:curve.length-1,maxVelocityErrorMps:velocityError,maxPositionErrorMeters:positionError,maxYawErrorRadians:yawError,passed});
  }
  return output;
}

async function listFiles(dir) {
  const output=[];
  for(const entry of await fs.readdir(dir,{withFileTypes:true})) {
    const full=path.join(dir,entry.name);if(entry.isDirectory())output.push(...await listFiles(full));else output.push(full);
  }
  return output;
}

const data=await json('runtime/motions.json'),catalog=await json('runtime/catalog.json');
check(catalog.sourceMotionSha256===hash(await read('runtime/motions.json')),'Canonical motions SHA-256');
const nominal=data.clips,byId=new Map(nominal.map(c=>[c.id,c]));
const canonicalMatches=data.skeleton?.length===18&&expectedRig.every(([n,p,r],i)=>data.skeleton[i]?.name===n&&data.skeleton[i]?.parent===p&&distance(data.skeleton[i]?.rest??[],r)<1e-9);
check(canonicalMatches,'Canonical skeleton must match soccer-clips-v13');
const glbs=[];
for(const clip of nominal) {
  check(clip.frames.length===Math.round(clip.duration*30)+1,'Native frame count '+clip.id);
  check(clip.supports.length>0,'Nonempty support windows '+clip.id);
  check(clip.events.some(e=>e.type==='plant'),'Plant events '+clip.id);
  if(['stop','defense_stop'].includes(clip.category))check(['LeftFoot','RightFoot'].every(b=>clip.supports.some(s=>s.bone===b&&s.end>=clip.duration-1e-9&&s.end-s.start>=1/30-1e-9)),'Both terminal stop feet supported '+clip.id);
  check(clip.events.every(e=>e.frame===Math.round(e.time*30)&&e.time>=0&&e.time<=clip.duration+1e-8),'Event frame/time '+clip.id);
  let quaternionError=0;for(const f of clip.frames)for(const n of names)quaternionError=Math.max(quaternionError,Math.abs(Math.hypot(...f.rotations[n])-1));
  check(quaternionError<1e-6,'Finite normalized quaternions '+clip.id);
  const entry=catalog.clips.find(e=>e.id===clip.id),asset=entry.asset??entry.glb;
  const assetPath=asset.startsWith('runtime/')?asset:'runtime/'+asset;
  const bytes=await read(assetPath),decoded=decodeGLB(bytes),g={...decoded.clip,supports:clip.supports};
  check(hash(bytes)===entry.sha256,'GLB SHA-256 '+clip.id);
  check(bytes.length===entry.bytes,'Catalog GLB byte length '+clip.id);
  let maxRotation=0,maxRoot=0,maxHips=0;
  for(let i=0;i<clip.frames.length;i++) {
    const d=poseDifference(g.frames[i],clip.frames[i]);maxRotation=Math.max(maxRotation,d.degrees);maxRoot=Math.max(maxRoot,d.rootMeters);maxHips=Math.max(maxHips,d.hipsMeters);
  }
  check(maxRotation<.001&&maxRoot<1e-5&&maxHips<1e-6,'GLB/JSON equivalence '+clip.id);
  const raw=measure(g,t=>sampleFrames(g,t));
  check(raw.maxCm<2,'Nominal GLB planted sole '+clip.id);
  check(raw.floorCm<2,'Nominal GLB support floor '+clip.id);
  let nativeAdapterDelta=0;for(const frame of clip.frames){const p=player.sampleForEngine(clip,frame.time,{root:frame.root,yaw:2*Math.atan2(frame.rotations.Root[1],frame.rotations.Root[3])});nativeAdapterDelta=Math.max(nativeAdapterDelta,poseDifference(p,frame).degrees);}
  check(nativeAdapterDelta<.01,'Native key adapter quaternion match '+clip.id);
  const reach=Math.max(...clip.frames.map(f=>f.reachError??0));check(reach<.02,'Leg/arm reach '+clip.id);
  let rootPathError=0;clip.frames.forEach((f,i)=>{rootPathError=Math.max(rootPathError,Math.hypot(f.root[0]-clip.path.samples[i][0],f.root[2]-clip.path.samples[i][1]));});
  check(rootPathError<1e-8,'Root path/frames '+clip.id);
  glbs.push({id:clip.id,entrySpeedMps:clip.variant.entrySpeedMps,duration:clip.duration,bytes:bytes.length,sha256:hash(bytes),maxRotationErrorDegrees:maxRotation,maxRootErrorMeters:maxRoot,maxHipsErrorMeters:maxHips,maxReachErrorCm:reach*100,maxNativeAdapterDeltaDegrees:nativeAdapterDelta,rawSoleCm:raw.maxCm,floorCm:raw.floorCm,supportSeconds:raw.supportSeconds,windows:raw.windows});
}
const actualEngine=await actualEngineChecks();
const sweeps=[];
for(const def of definitions) {
  const [lo,hi]=def.domain,values=new Set([lo,hi,def.entrySpeed]);for(let i=Math.ceil(lo*10);i<=Math.floor(hi*10);i++)values.add(i/10);
  for(const speed of [...values].sort((a,b)=>a-b))for(const dt of [1/30,1/60,1/120]) {
    const opts={entrySpeed:speed,dt};if(def.kind==='start')opts.targetSpeed=speed;
    const clip=instantiate(def,opts);
    const independent=trajectoryFor(clip),body=t=>independent.at(t);
    let rootResidual=0,velocityResidual=0,yawResidual=0,nativeAdapterDelta=0;for(let i=0;i<clip.frames.length;i++){const frame=clip.frames[i],external=body(frame.time);rootResidual=Math.max(rootResidual,Math.hypot(frame.root[0]-external.x,frame.root[2]-external.z));const delta=clip.path.yaws[i]-external.yaw;yawResidual=Math.max(yawResidual,Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta))));const p=player.sampleForEngine(clip,frame.time,{root:[external.x,0,external.z],yaw:external.yaw});nativeAdapterDelta=Math.max(nativeAdapterDelta,poseDifference(p,frame).degrees);}
    for(const authored of clip.curve){const external=body(authored.t);velocityResidual=Math.max(velocityResidual,Math.hypot(authored.vx-external.vx,authored.vz-external.vz));}
    check(rootResidual<1e-6&&velocityResidual<1e-6&&yawResidual<1e-6,'Independent body trajectory/yaw '+def.id+' '+speed+' '+dt);
    check(nativeAdapterDelta<.01,'Native key adapter quaternion match '+def.id+' '+speed+' '+dt);
    check(clip.events.every(e=>e.frame===Math.round(e.time*30)&&e.time>=0&&e.time<=clip.duration+1e-8),'Event frame/time '+def.id+' '+speed+' '+dt);
    if(['stop','defense_stop'].includes(def.kind))check(['LeftFoot','RightFoot'].every(b=>clip.supports.some(s=>s.bone===b&&s.end>=clip.duration-1e-9&&s.end-s.start>=1/30-1e-9)),'Both terminal stop feet supported '+def.id+' '+speed+' '+dt);
    const raw=measure(clip,t=>{const p=sampleFrames(clip,t),r=body(t);p.root=[r.x,0,r.z];p.rotations.Root=[0,Math.sin(r.yaw/2),0,Math.cos(r.yaw/2)];return p;});
    let maxReach=0;
    const pinned=measure(clip,t=>{const r=body(t),p=player.sampleForEngine(clip,t,{root:[r.x,0,r.z],yaw:r.yaw});maxReach=Math.max(maxReach,p.reachError??0);return p;});
    check(pinned.maxCm<2,'Engine sole drift '+def.id+' '+speed+' '+dt);
    check(pinned.floorCm<2,'Engine support floor '+def.id+' '+speed+' '+dt);
    check(maxReach<.02,'Engine reach '+def.id+' '+speed+' '+dt);
    check(pinned.supportSeconds>=Math.min(.06,clip.duration*.2),'Substantive support coverage '+def.id+' '+speed);
    sweeps.push({id:def.id,speedMps:speed,physicsHz:Math.round(1/dt),duration:clip.duration,cadenceHz:clip.cadenceHz,rawCm:raw.maxCm,pinnedCm:pinned.maxCm,floorCm:pinned.floorCm,maxReachCm:maxReach*100,rootResidualMeters:rootResidual,velocityResidualMps:velocityResidual,yawResidualRadians:yawResidual,maxNativeAdapterDeltaDegrees:nativeAdapterDelta,supportSeconds:pinned.supportSeconds,windows:pinned.windows.length});
  }
}
const parameterChecks=[];
for(const def of definitions.filter(d=>d.kind==='cut'))for(const deg of [45,67.5,90]) {
  const clip=instantiate(def,{angle:Math.sign(def.angle)*deg*Math.PI/180}),m=measure(clip,t=>player.sampleForEngine(clip,t));
  check(m.maxCm<2,'Intermediate cut angle '+def.id+' '+deg);parameterChecks.push({id:def.id,angleDegrees:Math.sign(def.angle)*deg,pinnedCm:m.maxCm});
}
for(const stopTime of [.37,.42,.5,.6,.7])for(const entrySpeed of [6,7.5,9]) {
  const clip=instantiate('stop_sprint',{entrySpeed,stopTime}),m=measure(clip,t=>player.sampleForEngine(clip,t));
  check(m.maxCm<2,'Sprint stop duration '+stopTime+' '+entrySpeed);parameterChecks.push({id:'stop_sprint',entrySpeedMps:entrySpeed,stopTime,pinnedCm:m.maxCm});
}
const bridges=[];
for(const [fromId,toId] of player.bridgeEdges) {
  const from=byId.get(fromId),to=byId.get(toId),fromTime=from.duration,toTime=0;
  const source=t=>sampleFrames(from,t),target=t=>sampleFrames(to,t);
  const bridge=player.makeBridge({from:source,to:target,fromTime,toTime,duration:.12});
  const start=poseDifference(bridge.sample(0),source(fromTime)),end=poseDifference(bridge.sample(.12),target(toTime));
  const seam=Math.max(start.degrees,end.degrees);
  check(seam<3,'Bridge endpoint '+fromId+' to '+toId);
  let maxStep=0;for(let i=1;i<=15;i++)maxStep=Math.max(maxStep,poseDifference(bridge.sample(Math.min(.12,i/RATE)),bridge.sample((i-1)/RATE)).degrees);
  bridges.push({from:fromId,to:toId,seconds:.12,startJumpDegrees:start.degrees,endJumpDegrees:end.degrees,maxStep120Degrees:maxStep});
}
const supportedBridges=[];
for(const id of ['stop_sprint','stop_run','defense_stop_left','defense_stop_right']) {
  const clip=byId.get(id),time=clip.duration,root=clip.frames.at(-1).root,yaw=clip.path.yaws.at(-1),active=player.activeSupports(clip,time);
  const anchors=Object.fromEntries(active.map(s=>[s.bone,{position:s.anchor,yaw:s.yaw}]));
  const from=()=>player.sampleForEngine(clip,time,{root,yaw,anchors});
  const to=()=>player.sampleForEngine(byId.get('ready'),0,{root,yaw,anchors});
  const bridge=player.makeBridge({from,to,duration:.12});
  const synthetic={supports:active.map(s=>({...s,start:0,end:.12}))};
  const m=measure(synthetic,t=>bridge.sample(t,{root,yaw,anchors}));
  const start=poseDifference(bridge.sample(0,{root,yaw,anchors}),from()).degrees,end=poseDifference(bridge.sample(.12,{root,yaw,anchors}),to()).degrees;
  check(m.windows.length>0&&m.maxCm<2&&start<3&&end<3,'Supported stop bridge '+id);
  supportedBridges.push({from:id,to:'ready',soleCm:m.maxCm,startJumpDegrees:start,endJumpDegrees:end,supports:m.windows.length});
}
const loops=[];
for(const def of definitions.filter(d=>d.loop))for(const speed of [def.domain[0],def.entrySpeed,def.domain[1]]) {
  const clip=instantiate(def,{entrySpeed:speed}),a=sampleFrames(clip,0),b=sampleFrames(clip,clip.duration),difference=poseDifference(a,b);
  const rootDelta=sub(b.root,a.root);const qJump=difference.degrees;
  const p0=player.sampleMotion(clip,clip.duration-1e-7),p1=player.sampleMotion(clip,clip.duration+1e-7);
  check(qJump<3,'Loop rotation seam '+def.id+' '+speed);
  check(poseDifference(p0,p1).degrees<3&&distance(p0.root,p1.root)<1e-4,'Loop playback seam '+def.id+' '+speed);
  loops.push({id:def.id,speedMps:speed,cadenceHz:clip.cadenceHz,rootDelta,rotationSeamDegrees:qJump,hipsSeamCm:difference.hipsMeters*100});
}
const variableSlides=[];
for(const side of ['left','right'])for(const hz of [30,60,120]) {
  const controller=createSlidePlayer({side}),dt=1/hz,direction=side==='left'?1:-1,lifetimes=new Map();
  let x=0,maxDrift=0,maxFloor=0,maxReach=0,completed=0,minCadence=Infinity,maxCadence=0,phaseMotion=0,previousPhase=null;
  for(let i=0;i<=Math.round(6/dt);i++) {
    const t=i*dt,speed=.8+4.5*(t<=3?t/3:(6-t)/3);if(i>0)x+=direction*speed*dt;
    const state=controller.step({root:[x,0,0],speed,yaw:0,dt});
    minCadence=Math.min(minCadence,state.cadenceHz);maxCadence=Math.max(maxCadence,state.cadenceHz);maxReach=Math.max(maxReach,state.reachError??0);
    if(previousPhase!=null)phaseMotion+=(state.phase-previousPhase+1)%1;previousPhase=state.phase;
    for(const bone of ['LeftFoot','RightFoot']) {
      const a=state.anchors[bone];
      if(a==null){if(lifetimes.has(bone)){completed++;lifetimes.delete(bone);}continue;}
      const key=JSON.stringify(a),current=points(state.pose,bone),old=lifetimes.get(bone);
      if(old==null||old.key!==key){if(old)completed++;lifetimes.set(bone,{key,first:current});}
      const first=lifetimes.get(bone).first;
      for(let k=0;k<2;k++){maxDrift=Math.max(maxDrift,Math.hypot(current[k][0]-first[k][0],current[k][2]-first[k][2]));maxFloor=Math.max(maxFloor,Math.abs(current[k][1]));}
    }
  }
  completed+=lifetimes.size;
  check(maxDrift<.02&&maxFloor<.02&&maxReach<.02,'Variable speed slide '+side+' '+hz);
  check(maxCadence-minCadence>.5&&phaseMotion>5&&completed>8,'Variable speed cadence/support coverage '+side+' '+hz);
  variableSlides.push({side,physicsHz:hz,speedMin:.8,speedMax:5.3,duration:6,plantedLifetimes:completed,minCadenceHz:minCadence,maxCadenceHz:maxCadence,phaseCycles:phaseMotion,driftCm:maxDrift*100,floorCm:maxFloor*100,maxReachCm:maxReach*100});
}
const controls=[];
const stop=byId.get('stop_sprint');
controls.push({id:'suppress-root-motion',clip:stop.id,driftCm:measure(stop,t=>{const p=sampleFrames(stop,t);p.root=[0,0,0];return p;}).maxCm});
for(const speed of [.8,5.3]) {
  const fixed=byId.get('slide_left'),control={...fixed,supports:fixed.supports};
  controls.push({id:'fixed-3mps-cadence-at-'+speed,clip:fixed.id,driftCm:measure(control,t=>{const p=sampleFrames(fixed,t);p.root=[speed*t,0,0];return p;}).maxCm});
}
controls.push({id:'hold-pose-0.22s-dwell',clip:stop.id,driftCm:measure(stop,t=>{const p=sampleFrames(stop,Math.max(0,t-.22)),r=sampleCurve(stop.curve,t);p.root=[r.x,0,r.z];return p;}).maxCm});
controls.push({id:'unanchored-0.12s-crossfade',clip:stop.id,driftCm:measure(stop,t=>{const target=sampleFrames(stop,t),ready=sampleFrames(byId.get('ready'),0),u=Math.min(1,t/.12);return {...target,hips:ready.hips.map((v,i)=>v+(target.hips[i]-v)*u),rotations:Object.fromEntries(names.map(n=>[n,slerp(ready.rotations[n],target.rotations[n],u)]))};}).maxCm});
check(controls.filter(c=>c.driftCm>=2).length>=3,'Negative controls must expose planted sole drift');
const files=await listFiles(fileURLToPath(base));let bytes=0;for(const f of files)bytes+=(await fs.stat(f)).size;
// Include outputs created by this runner in the final post-write count below.
check(files.length<=60,'File budget before measurement outputs');check(bytes<=15_000_000,'Byte budget before measurement outputs');
const byDefinition=definitions.map(d=>{const rows=sweeps.filter(r=>r.id===d.id);return {id:d.id,cases:rows.length,speedMin:d.domain[0],speedMax:d.domain[1],rawCm:Math.max(...rows.map(r=>r.rawCm)),pinnedCm:Math.max(...rows.map(r=>r.pinnedCm)),floorCm:Math.max(...rows.map(r=>r.floorCm)),reachCm:Math.max(...rows.map(r=>r.maxReachCm))};});
const output={schemaVersion:1,baseCommit:'6806a715a5507a62b6e07193e89c91b2519187be',seed:4242,method:{nodeOnly:true,rateHz:RATE,physicsHz:[30,60,120],nativeRateHz:30,speedStepMps:.1,solePoints,slideLimitCm:2,bridgeJumpLimitDegrees:3,independentGLBDecoder:true,independentFK:true,actualUntouchedEngine:true,frozenEffectiveSpeedRating:.75,notes:['Real game runs at 60 Hz; 30/120 Hz are movement-model sensitivity checks.','Raw is 30 Hz quaternion interpolation with engine root; pinned includes the proposed support IK contract.','Support drift is the largest horizontal heel/toe displacement from the first sample in each support interval.','Bridge jump measures endpoint continuity; maxStep120 reports motion during the bridge separately.','Generated synthetic roster, fatigue frozen, AI thinking suppressed and collision partners moved away for isolated engine probes.','No match integration, original feet=1 browser benchmark, phone performance, audio or perceptual animation validation was run.']},glbs,actualEngine,sweeps,byDefinition,parameterChecks,bridges,supportedBridges,loops,variableSlides,controls,summary:{clips:nominal.length,sweepCases:sweeps.length,glbs:glbs.length,actualEngineCases:actualEngine.length,maxNominalGLBCm:Math.max(...glbs.map(g=>g.rawSoleCm)),maxRawSweepCm:Math.max(...sweeps.map(r=>r.rawCm)),rawSweepWithin2cm:sweeps.every(r=>r.rawCm<2),pinnedSweepWithin2cm:sweeps.every(r=>r.pinnedCm<2),maxPinnedSweepCm:Math.max(...sweeps.map(r=>r.pinnedCm)),maxFloorCm:Math.max(...sweeps.map(r=>r.floorCm)),maxNativeAdapterDeltaDegrees:Math.max(...sweeps.map(r=>r.maxNativeAdapterDeltaDegrees)),maxBodyYawResidualRadians:Math.max(...sweeps.map(r=>r.yawResidualRadians)),maxReachCm:Math.max(...sweeps.map(r=>r.maxReachCm)),maxBridgeJumpDegrees:Math.max(...bridges.flatMap(b=>[b.startJumpDegrees,b.endJumpDegrees])),bridgeCases:bridges.length,supportedBridgeCases:supportedBridges.length,filesBeforeOutputs:files.length,bytesBeforeOutputs:bytes},failures,passed:failures.length===0};
const speedRows=[];
for(const def of definitions)for(const speed of [...new Set(sweeps.filter(r=>r.id===def.id).map(r=>r.speedMps))]){const rows=sweeps.filter(r=>r.id===def.id&&r.speedMps===speed);speedRows.push(`| ${def.id} | ${speed} | ${Math.max(...rows.map(r=>r.rawCm)).toFixed(3)} | ${Math.max(...rows.map(r=>r.pinnedCm)).toFixed(6)} | ${Math.max(...rows.map(r=>r.floorCm)).toFixed(6)} |`);}
const table=['| Clip | Speed m/s | Cases | Raw cm | Pinned cm | Floor cm | Reach cm |','|---|---:|---:|---:|---:|---:|---:|',...byDefinition.map(r=>`| ${r.id} | ${r.speedMin}–${r.speedMax} | ${r.cases} | ${r.rawCm.toFixed(3)} | ${r.pinnedCm.toFixed(3)} | ${r.floorCm.toFixed(3)} | ${r.reachCm.toFixed(3)} |`)];
const markdown=['# Headless locomotion measurements','',`Base: ${output.baseCommit}. Seed: 4242. Heel/toe FK at ${RATE} Hz.`, '', 'Raw: native 30 Hz interpolation with independently replayed body root. Pinned: support IK adapter with the same body root. Physics 60 Hz matches the game; 30/120 Hz check movement-model sensitivity.','',...table,'','| Variable slide | Physics Hz | Lifetimes | Cadence Hz | Drift cm | Reach cm |','|---|---:|---:|---:|---:|---:|',...variableSlides.map(r=>`| ${r.side} | ${r.physicsHz} | ${r.plantedLifetimes} | ${r.minCadenceHz.toFixed(2)}–${r.maxCadenceHz.toFixed(2)} | ${r.driftCm.toFixed(3)} | ${r.maxReachCm.toFixed(3)} |`),'','| Negative control | Drift cm |','|---|---:|',...controls.map(c=>`| ${c.id} | ${c.driftCm.toFixed(3)} |`),'',`GLB maximum: ${output.summary.maxNominalGLBCm.toFixed(3)} cm. Pinned sweep maximum: ${output.summary.maxPinnedSweepCm.toFixed(3)} cm. Bridge endpoint maximum: ${output.summary.maxBridgeJumpDegrees.toFixed(6)} degrees.`, '',`Actual engine probes: ${actualEngine.filter(r=>r.passed).length}/${actualEngine.length}. Sweep cases: ${sweeps.length}. Directed bridges: ${bridges.length}. Supported stop bridges: ${supportedBridges.length}.`,'','## Every tested entry speed','','Each row includes the maximum of physics 30, 60 and 120 Hz. The JSON contains every separate case.','','| Clip | Entry m/s | Raw cm | Pinned cm | Floor cm |','|---|---:|---:|---:|---:|',...speedRows,'','## Limits','','Full game integration, the original browser feet=1 benchmark, visual rendering in a browser, phone performance, perceptual motion quality and audio were not tested. The animation is an original analytical diagnostic motion set. No measured percentage improvement in the live game is claimed.','','## Result','',output.passed?'PASS':`FAIL: ${failures.length} checks`,...failures.map(f=>'- '+f),''].join('\n');
await fs.mkdir(new URL('verification/',base),{recursive:true});
await fs.writeFile(new URL('verification/metrics.json',base),JSON.stringify(output,(_k,v)=>typeof v==='number'?round(v,9):v,1)+'\n');
await fs.writeFile(new URL('verification/metrics.md',base),markdown);
const finalFiles=await listFiles(fileURLToPath(base));let finalBytes=0;for(const f of finalFiles)finalBytes+=(await fs.stat(f)).size;
if(finalFiles.length>60||finalBytes>15_000_000)throw Error('Final output budget exceeded');
console.log(table.join('\n'));
console.log(JSON.stringify({...output.summary,files:finalFiles.length,bytes:finalBytes,passed:output.passed,failures:failures.slice(0,30)},null,2));
if(!output.passed)process.exitCode=1;
