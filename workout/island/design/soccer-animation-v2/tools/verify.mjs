// SPDX-License-Identifier: CC0-1.0
// Measure serialized GLB channels, not the authoring targets. No external I/O.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {unpack,readAccessor} from './glb.mjs';
import {bones,fk,point,rotate,sub} from './rig.mjs';
import {sampleMotion} from '../runtime/player.mjs';
import {boundedBridge,angleDegrees} from '../runtime/bridges.mjs';
const root=new URL('../',import.meta.url),read=p=>fs.readFileSync(new URL(p,root)),catalog=JSON.parse(read('runtime/catalog.json'));
const threshold={soleSlipMeters:.02,bridgeStepDegrees:3,groundPenetrationMeters:.02,hingeDegrees:165};
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),failures=[];
const check=(yes,msg)=>{if(!yes)failures.push(msg);};
export function decode(bytes){const g=unpack(bytes),d=g.document,a=d.animations[0],tracks=a.channels.map(c=>{const s=a.samplers[c.sampler],v=readAccessor(g,s.output),times=readAccessor(g,s.input).values;return {name:d.nodes[c.target.node].name,path:c.target.path,values:v.values,width:v.width,times,interpolation:s.interpolation};});const tr=tracks.find(t=>t.name==='Hips'&&t.path==='translation'),rt=tracks.filter(t=>t.path==='rotation');const frames=tr.times.map((time,i)=>({time,hips:tr.values.slice(i*3,i*3+3),rotations:Object.fromEntries(rt.map(t=>[t.name,t.values.slice(i*4,i*4+4)]))}));return {g,tracks,frames,duration:frames.at(-1).time};}
const reference=decode(read('runtime/reference/idle_relaxed.glb')),run=decode(read('runtime/reference/run.glb'));
const results=[],bridges=[];
function skinFloor(m){
 const d=m.g.document,skin=d.skins[0],bind=readAccessor(m.g,skin.inverseBindMatrices).values,vertices=[];
 for(const primitive of d.meshes[0].primitives){
  const a=Object.fromEntries(Object.entries(primitive.attributes).map(([k,v])=>[k,readAccessor(m.g,v)]));
  for(let i=0;i<a.POSITION.accessor.count;i++){
   const v=a.POSITION.values.slice(i*3,i*3+3),terms=[];
   for(let j=0;j<4;j++){const weight=a.WEIGHTS_0.values[i*4+j];if(weight<1e-6)continue;const n=a.JOINTS_0.values[i*4+j],b=bind.slice(n*16,n*16+16);terms.push({name:d.nodes[skin.joints[n]].name,weight,local:[b[0]*v[0]+b[4]*v[1]+b[8]*v[2]+b[12],b[1]*v[0]+b[5]*v[1]+b[9]*v[2]+b[13],b[2]*v[0]+b[6]*v[1]+b[10]*v[2]+b[14]]});}
   vertices.push(terms);
  }
 }
 let minimum=Infinity,time=0;
 // Every skinned vertex, at the native rate, including fingers and clothing.
 for(const f of m.frames){const w=fk(f);for(const terms of vertices){let y=0;for(const t of terms)y+=t.weight*(w[t.name].position[1]+rotate(w[t.name].rotation,t.local)[1]);if(y<minimum){minimum=y;time=f.time;}}}
 return {minimumY:minimum,time,vertices:vertices.length,frames:m.frames.length};
}
for(const c of catalog.clips){const bytes=read(`runtime/${c.asset}`),m=decode(bytes),d=m.g.document;check(createHash('sha256').update(bytes).digest('hex')===c.sha256,`${c.id}: asset hash`);
 check(m.tracks.length===19&&m.tracks.every(t=>t.interpolation==='LINEAR'),`${c.id}: 19 native LINEAR tracks`);check(d.skins[0].joints.length===18,`${c.id}: bone count`);check(!JSON.stringify(d.extensionsRequired??[]).match(/draco|meshopt/i),`${c.id}: compression`);check(d.images.every(i=>i.bufferView!==undefined)&&d.buffers.every(b=>b.uri===undefined),`${c.id}: embedded resources`);
 for(const b of bones){const idx=d.nodes.findIndex(n=>n.name===b.name),node=d.nodes[idx],parent=d.nodes.find(n=>n.children?.includes(idx));check(Boolean(node)&&(parent?.name??null)===b.parent&&distance(node.translation??[0,0,0],b.rest)<1e-7,`${c.id}: hierarchy ${b.name}`);}
 check(m.frames.length===c.frameCount&&m.frames.every((f,i)=>Math.abs(f.time-i/30)<2e-6),`${c.id}: 30Hz`);
 let rootError=0,unitError=0,hingeMax=0,hingeAxial=0,hingeSignError=0,minJointY=Infinity,soleSlip=0,soleHeight=0,maxNativeStep=0;
 for(const [i,f] of m.frames.entries()){rootError=Math.max(rootError,distance(f.rotations.Root,[0,0,0,1]));for(const q of Object.values(f.rotations))unitError=Math.max(unitError,Math.abs(Math.hypot(...q)-1));for(const side of ['Left','Right'])for(const [limb,sign] of [['Leg',1],['ForeArm',-1]]){const q=f.rotations[side+limb],a=2*Math.atan2(q[0],q[3])*180/Math.PI;hingeMax=Math.max(hingeMax,Math.abs(a));hingeAxial=Math.max(hingeAxial,Math.abs(q[1]),Math.abs(q[2]));hingeSignError=Math.max(hingeSignError,-sign*a);}const w=fk(f);minJointY=Math.min(minJointY,...Object.values(w).filter(b=>b!==w.Root).map(b=>b.position[1]));if(i)maxNativeStep=Math.max(maxNativeStep,...bones.map(b=>angleDegrees(f.rotations[b.name],m.frames[i-1].rotations[b.name])));}
 const supports=[];
 // Heel, toe, both sole edges, and centre must remain locked between frames.
 for(const w of c.supports){const probes=[w.local,[.035,-.08,-.09],[-.035,-.08,-.09],[.035,-.08,.12],[-.035,-.08,.12]],start=sampleMotion(m,w.start),initial=probes.map(v=>point(start,w.bone,v));let slip=0,height=0;const n=Math.ceil((w.end-w.start)*120);for(let i=0;i<=n;i++){const time=n?w.start+(w.end-w.start)*i/n:w.start,p=sampleMotion(m,time);probes.forEach((v,j)=>{const a=point(p,w.bone,v);slip=Math.max(slip,distance(a,initial[j]));});height=Math.max(height,Math.abs(point(p,w.bone,w.local)[1]));}soleSlip=Math.max(soleSlip,slip);soleHeight=Math.max(soleHeight,height);supports.push({bone:w.bone,start:w.start,end:w.end,slipMeters:slip,groundErrorMeters:height,samples:n+1});}
 const boundary=(a,b)=>Math.max(...bones.map(n=>angleDegrees(a.rotations[n.name],b.rotations[n.name])));const startStill=boundary(m.frames[0],m.frames[1]),endStill=boundary(m.frames.at(-1),m.frames.at(-2));
 const contacts=[];for(const e of c.events.filter(e=>['contact','receive','release','touch','drag'].includes(e.type))){const p=sampleMotion(m,e.time),cp=point(p,e.bone,e.local),ball=c.ball.samples.find(k=>Math.abs(k.time-e.time)<2e-6),radialError=Math.abs(distance(cp,ball.position)-c.ball.radius);contacts.push({type:e.type,time:e.time,bone:e.bone,ballSurfaceErrorMeters:radialError});check(radialError<=.025,`${c.id}: ball contact ${e.type} ${radialError}`);}
 if(c.id==='throw_in'){const e=c.events[0],p=sampleMotion(m,e.time),ball=c.ball.samples.find(k=>Math.abs(k.time-e.time)<2e-6);for(const side of ['Left','Right'])check(Math.abs(distance(point(p,side+'Hand',[0,-.065,.015]),ball.position)-.11)<.03,`${c.id}: ${side} hand at release`);}
 check(soleSlip<=threshold.soleSlipMeters,`${c.id}: sole slip ${soleSlip}`);check(soleHeight<=threshold.groundPenetrationMeters,`${c.id}: sole height ${soleHeight}`);check(hingeMax<=threshold.hingeDegrees&&hingeAxial<1e-5&&hingeSignError<.01,`${c.id}: hinge anatomy ${hingeMax}/${hingeSignError}/${hingeAxial}`);check(rootError<1e-7&&unitError<1e-6,`${c.id}: root/quaternions`);check(startStill<.001&&endStill<.001&&distance(m.frames[0].hips,m.frames[1].hips)<1e-6&&distance(m.frames.at(-1).hips,m.frames.at(-2).hips)<1e-6,`${c.id}: stationary handles`);
 for(const [ref,r,phase] of [['idle',reference,0],['run-held-phase',run,run.duration*.371]])for(const direction of ['entry','exit']){const rp=sampleMotion(r,phase),cp=sampleMotion(m,direction==='entry'?0:m.duration),a=direction==='entry'?rp:cp,b=direction==='entry'?cp:rp,bridge=boundedBridge(a,b);let maxStep=0,previous=bridge.sample(0);for(let i=1;i<=Math.ceil(bridge.duration*30);i++){const p=bridge.sample(i/30);maxStep=Math.max(maxStep,boundary(previous,p));previous=p;}const endpointError=Math.max(boundary(a,bridge.sample(0)),boundary(b,bridge.sample(bridge.duration)));check(maxStep<=3.00001&&endpointError<.001,`${c.id}: bridge ${ref} ${direction}`);bridges.push({id:c.id,reference:ref,direction,phase,duration:bridge.duration,nativeRate:30,maxStepDegrees:maxStep,endpointErrorDegrees:endpointError});}
 const skinGround=skinFloor(m);check(skinGround.minimumY>=-threshold.groundPenetrationMeters,`${c.id}: skin penetration ${skinGround.minimumY}`);
 if(c.id==='throw_in')for(const f of m.frames.filter(f=>f.time<=c.events[0].time)){const p=sampleMotion(m,f.time),b=c.ball.samples.find(k=>Math.abs(k.time-f.time)<2e-6);for(const side of ['Left','Right'])check(Math.abs(distance(point(p,side+'Hand',[0,-.065,.015]),b.position)-.11)<.035,`${c.id}: ${side} grip at ${f.time}`);}
 results.push({id:c.id,duration:c.duration,frames:m.frames.length,bytes:bytes.length,sha256:c.sha256,soleSlipMeters:soleSlip,soleGroundErrorMeters:soleHeight,supports,hingeMaxDegrees:hingeMax,hingeAxialError:hingeAxial,hingeSignErrorDegrees:hingeSignError,minJointY,skinGround,maxNativeStepDegrees:maxNativeStep,rootError,unitError,startStillDegrees:startStill,endStillDegrees:endStill,contacts});
}
const dir=fileURLToPath(root),files=[];function walk(path){for(const name of fs.readdirSync(path)){const p=`${path}/${name}`,s=fs.statSync(p);if(s.isDirectory())walk(p);else files.push({path:p.slice(dir.length),bytes:s.size});}}walk(dir.slice(0,-1));const bytes=files.reduce((s,f)=>s+f.bytes,0);check(files.length<=60&&bytes<=15000000,'Package budget');
const repo=fileURLToPath(new URL('../../../../',root)),git=execFileSync('git',['diff','--name-status','6806a715a5507a62b6e07193e89c91b2519187be'],{cwd:repo,encoding:'utf8'}).trim().split('\n').filter(Boolean);check(git.every(s=>s.startsWith('A\tworkout/island/design/soccer-animation-v2/')),'Only new files under authorized directory');
const evidence={baseCommit:'6806a715a5507a62b6e07193e89c91b2519187be',method:'Decode FLOAT GLB channels, native LINEAR translations and shortest-arc slerp. Sole five-point FK sweep 120Hz; native 30Hz held-endpoint bridges. Hinge signs and axes measured from serialized channels.',thresholds:threshold,summary:{clips:results.length,maximumSoleSlipMeters:Math.max(...results.map(r=>r.soleSlipMeters)),maximumBridgeStepDegrees:Math.max(...bridges.map(b=>b.maxStepDegrees)),bridges:bridges.length,files:files.length,bytes,passed:failures.length===0},limitations:['Sole lock is in actor-local metres, fixed Root. Moving actor/world foot lock requires engine IK.','Bridges hold endpoint poses with zero endpoint velocity. Moving C1 handoffs and interrupted blends are not certified.','Joint hinge checks do not certify skin self-intersection, retargeting or clinical biomechanics.'],failures,clips:results,bridges};fs.writeFileSync(new URL('verification/measurements.json',root),JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify({summary:evidence.summary,failures},null,2));if(failures.length)process.exitCode=1;
