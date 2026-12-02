import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import {gunzipSync} from 'node:zlib';
import {createCameraDirector} from '../director.mjs';import {createDirectorReplay} from '../replay.mjs';
import {pose,project,subjects} from '../geometry.mjs';import {hoopsFrame,soccerFrame} from '../adapters.mjs';
import {encodeGames,decodeGame,frameAt} from '../recordings.mjs';
const root=new URL('../verification/',import.meta.url),index=JSON.parse(gunzipSync(await readFile(new URL('recordings.json.gz',root)))),bytes=gunzipSync(await readFile(new URL('recordings.bin.gz',root)));
const within=(f,c)=>{for(const p of subjects(f)){const q=project(p,c);assert.ok(q.depth>c.near&&Math.abs(q.x)<=1&&Math.abs(q.y)<=1,JSON.stringify(q));}};
for(const sport of ['hoops','soccer'])for(const aspect of [844/390,390/844]){
 test(`${sport} ${aspect}: deterministic read-only tracking, full subject bounds, switches, resets`,()=>{
  const i=index.games.findIndex(g=>g.sport===sport),g=decodeGame(index,bytes,i),a=createCameraDirector({sport,aspect}),b=createCameraDirector({sport,aspect});let count=0;
  for(let tick=12;tick<=g.ticks;tick+=7){const f=frameAt(g,tick/60),saved=JSON.stringify(f),c=a.update(f,7/60);assert.deepEqual(c,b.update(f,7/60));assert.equal(JSON.stringify(f),saved);assert.equal(c.cut,false);assert.equal(c.safetyFit,false);within(f,c);count++;}
  assert.ok(count>1000);
 });
 test(`${sport} ${aspect}: two angles, bounded replay, no engine mutation, deduplication and smooth skip`,()=>{
  const g=decodeGame(index,bytes,index.games.findIndex(g=>g.sport===sport)),r=createDirectorReplay({aspect}),d=createCameraDirector({sport,aspect});
  for(let t=1;t<4;t+=1/60){const f=frameAt(g,t);r.record(f);d.update(f);}const live=frameAt(g,4);live.dead=true;live.score={id:'verified-score',kind:sport==='hoops'?'score':'goal'};const c=d.update(live),frozen=JSON.stringify(live);
  assert.equal(r.start({...live,dead:false},c),false);assert.equal(r.start(live,c,{id:'not-score',kind:'foul'}),false);assert.equal(r.start(live,c),true);
  let n=0,angles=new Set(),last=c;
  while(r.active){const out=r.update(1/60,live,c);angles.add(out.angle);within(out.frame,out.camera);assert.equal(out.camera.cut,false);assert.ok(Math.hypot(...['x','y','z'].map(k=>out.camera.position[k]-last.position[k]))<2);assert.ok(Math.abs(out.camera.fov-last.fov)<1);last=out.camera;n++;}
  assert.ok(n>=168&&n<=169);assert.ok(angles.has('A')&&angles.has('B'));assert.equal(JSON.stringify(live),frozen);assert.equal(r.start(live,c),false);
  live.score.id='second';assert.equal(r.start(live,c),true);for(let i=0;i<45;i++)r.update(1/60,live,c);r.skip();n=0;while(r.active){r.update(1/60,live,c);n++;}assert.ok(n>=33&&n<=34);
 });
}
test('velocity lead moves focus in the direction of both subjects; goal distance changes dolly',()=>{
 const f=frameAt(decodeGame(index,bytes,0),10);f.ball={...f.ball,x:0,z:0,vx:6,vz:0};f.active={...f.active,x:0,z:0,vx:6,vz:0};
 const p=createCameraDirector().update(f),back=createCameraDirector().update({...f,ball:{...f.ball,vx:-6},active:{...f.active,vx:-6}});assert.ok(p.target.x>back.target.x);
 const far=createCameraDirector().update({...f,goal:{x:60,z:0}}),near=createCameraDirector().update({...f,goal:{x:1,z:0}});assert.ok(far.distance>near.distance+5);
});
test('stationary subject produces stationary pose and dt zero is stable',()=>{
 const f=frameAt(decodeGame(index,bytes,0),1),d=createCameraDirector(),first=d.update(f);for(let i=0;i<600;i++)assert.deepEqual(d.update(f,0),first);
});
test('invalid subjects and aspect/dt fail explicitly',()=>{
 assert.throws(()=>createCameraDirector({aspect:0}));assert.throws(()=>createCameraDirector({sport:'other'}));const d=createCameraDirector(),f=frameAt(decodeGame(index,bytes,0),1);assert.throws(()=>d.update({...f,ball:{x:NaN}},1/60));assert.throws(()=>d.update(f,-1));assert.throws(()=>d.setAspect(Infinity));
});
test('reduced motion disables replay, ring memory bounded and resize returns smoothly',()=>{
 const g=decodeGame(index,bytes,0),f=frameAt(g,5);f.dead=true;f.score={id:'a',kind:'score'};const r=createDirectorReplay({reducedMotion:true});for(let t=.2;t<30;t+=1/120)r.record(frameAt(g,t));assert.ok(r.buffered<=240);assert.equal(r.start(f,pose({x:0,y:1,z:0},60,2)),false);
 const d=createCameraDirector();const a=d.update(f);d.setAspect(.46);within(f,d.update(f));const rr=createDirectorReplay();for(let t=1;t<4;t+=1/60)rr.record(frameAt(g,t));rr.start(f,a);rr.update(.1,f,a);rr.setAspect(.46);for(let i=0;i<34;i++)rr.update(1/60,f,a);assert.equal(rr.active,false);
});
test('public adapters preserve engine inputs, use rendered ball and derive missing hoops velocity',()=>{
 const g=decodeGame(index,bytes,0),f=g.frames[30],s={...f,tick:120,controlled:f.active.id},saved=JSON.stringify(s),ball={...f.ball,x:f.ball.x+.2},out=hoopsFrame(s,{ball,previous:f,events:[{type:'score',seq:3}]});assert.equal(out.ball.x,ball.x);assert.equal(out.score.id,'hoops:3');assert.equal(JSON.stringify(s),saved);
 const so=decodeGame(index,bytes,50).frames[0],ss={...so,attackDir:so.attack,controlled:0,elapsed:2,eventId:4};assert.equal(soccerFrame(ss,{events:[{type:'goal'}]}).score.id,'soccer:4');
});
test('100 completed matches, exact metadata, centimetre round-trip, substitutions and active identities',()=>{
 assert.equal(index.games.length,100);assert.equal(index.games.filter(g=>g.sport==='hoops').length,50);assert.equal(index.recordHz,5);
 for(let i=0;i<100;i++){const g=decodeGame(index,bytes,i);assert.ok(g.result);assert.ok(g.frames.length>700);for(const f of [g.frames[0],g.frames.at(-1)])assert.ok(f.players.some(p=>p.id===f.active.id));}
 const g=decodeGame(index,bytes,0);g.frames=g.frames.slice(0,5);const pack=encodeGames([g]),round=decodeGame(pack.index,pack.bytes,0);assert.deepEqual(round.frames.map(f=>f.ball.x),g.frames.map(f=>f.ball.x));assert.deepEqual(round.frames.map(f=>f.controlled),g.frames.map(f=>f.controlled));
});
test('all delivered A/B and replay runs include no candidate hard fitting or jump proxies',async()=>{
 const m=JSON.parse(await readFile(new URL('measurements.json',root)));for(const g of m.groups){assert.equal(g.after.offBallPct,0);assert.equal(g.after.offActivePct,0);assert.equal(g.after.safetyFitFrames,0);assert.equal(g.after.jumpProxy,0);assert.ok(g.after.jerk.rms<g.before.jerk.rms);assert.ok(g.after.zoomSpeed.rms<g.before.zoomSpeed.rms);}
 for(const r of m.replays){assert.equal(r.offBallPct,0);assert.equal(r.offActivePct,0);assert.equal(r.jumpProxy,0);assert.ok(r.seconds>=2&&r.seconds<=3);}
});
test('projection matches the independent Three.js renderer for live and replay orientations',async()=>{
 const T=await import('../../../vendor/three.module.js');
 for(const aspect of [844/390,390/844])for(const yaw of [-.22,0,.22,Math.PI/2]){
  const p=pose({x:8,y:1.1,z:-3},65,aspect,yaw,.72,50),camera=new T.PerspectiveCamera(p.fov,p.aspect,p.near,p.far);camera.position.set(p.position.x,p.position.y,p.position.z);camera.lookAt(p.target.x,p.target.y,p.target.z);camera.updateMatrixWorld();
  for(const point of [{x:0,y:0,z:0},{x:20,y:6,z:-10},{x:-15,y:2.5,z:8}]){const a=project(point,p),b=new T.Vector3(point.x,point.y,point.z).project(camera);assert.ok(Math.abs(a.x-b.x)<1e-10);assert.ok(Math.abs(a.y-b.y)<1e-10);}
 }
});
test('out-of-envelope teleports are framed and explicitly expose the comfort override',()=>{
 const f=frameAt(decodeGame(index,bytes,0),5),d=createCameraDirector(),initial=d.update(f),moved={...f,ball:{...f.ball,x:140,z:25}};const output=d.update(moved);assert.equal(output.safetyFit,true);assert.equal(output.cut,false);within(moved,output);assert.notEqual(output.distance,initial.distance);
});
