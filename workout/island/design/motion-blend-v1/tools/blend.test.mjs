import test from 'node:test';
import assert from 'node:assert/strict';
import {BONES,I,add,sub,scale,qExp,qLog,qMul,qInv,qNorm,qRotate,qYaw,qSlerp,angleBetween,clonePose,forwardPose,point,solveLeg} from '../math.mjs';
import {createBlend,sampleBlend} from '../blend.mjs';
const pose=()=>({hips:[0,.86,0],rotations:Object.fromEntries(BONES.map(b=>[b.name,[...I]])),root:{position:[0,0,0],yaw:0}});
const endpoint=(sample,time=.5,extra={})=>({sample,time,supports:[],events:[],duration:2,...extra});
const maxAngle=(a,b)=>Math.max(...BONES.map(bone=>angleBetween(a.rotations[bone.name],b.rotations[bone.name])));
function animated(k=1){return t=>{const p=pose();p.hips=[.02*Math.sin(t*k),.84+.01*Math.cos(t*k),.03*t*k];p.root={position:[t*k*.2,0,t*k],yaw:t*k*.3};p.rotations.Hips=qExp([.1*t*k,.2*t*t*k,.03]);p.rotations.LeftArm=qExp([.3*Math.sin(t*k),.2*t*k,.1*t*t*k]);return p;};}
function omega(a,b,dt){return scale(qLog(qMul(b,qInv(a))),1/dt);}
function velocityError(sample,center,reference,side,epsilon=1e-6){const before=sample(center-epsilon),at=sample(center),after=sample(center+epsilon),ra=reference(center),rb=reference(center+(side==='left'?-epsilon:epsilon));let error=0;for(const bone of BONES){const actual=side==='left'?omega(before.rotations[bone.name],at.rotations[bone.name],epsilon):omega(at.rotations[bone.name],after.rotations[bone.name],epsilon),wanted=side==='left'?omega(rb.rotations[bone.name],ra.rotations[bone.name],epsilon):omega(ra.rotations[bone.name],rb.rotations[bone.name],epsilon);error=Math.max(error,Math.hypot(...sub(actual,wanted)));}return error;}
const freezeDeep=x=>{if(x&&typeof x==='object'){Object.freeze(x);for(const v of Object.values(x))freezeDeep(v);}return x;};

test('quaternion rotations, antipodes and log branches are physical',()=>{
 for(const vector of [[0,0,0],[.2,-.7,1],[Math.PI,0,0],[0,-Math.PI+.001,0]]){const q=qExp(vector);assert.ok(angleBetween(q,qExp(qLog(q)))<1e-7);assert.ok(angleBetween(q,qSlerp(q,scale(q,-1),.43))<1e-7);assert.ok(Math.abs(Math.hypot(...qRotate(q,[1,0,0]))-1)<1e-12);}
});
for(const method of ['crossfade','inertial'])test(`${method} matches moving endpoints and C1 angular velocity`,()=>{
 const from=endpoint(animated(.7),.37),to=endpoint(animated(-1.2),.61),duration=.27,blend=createBlend(from,to,{method,duration});
 assert.ok(maxAngle(blend.sample(0),from.sample(from.time))<1e-7);
 const alignedTarget=t=>{const p=to.sample(to.time+t);p.root.position=add(qRotate(qYaw(blend.alignment.yaw),p.root.position),blend.alignment.translation);p.root.yaw+=blend.alignment.yaw;return p;};
 assert.ok(maxAngle(blend.sample(duration),alignedTarget(duration))<1e-7);
 const eps=1e-6,a=blend.sample(0),b=blend.sample(eps),before=from.sample(from.time-eps);
 for(const bone of BONES){const incoming=omega(before.rotations[bone.name],a.rotations[bone.name],eps),outgoing=omega(a.rotations[bone.name],b.rotations[bone.name],eps);assert.ok(Math.hypot(...sub(incoming,outgoing))<.002);}
 assert.ok(velocityError(blend.sample,duration,alignedTarget,'left')<.002);
 for(const key of ['hips']){const expected=scale(sub(from.sample(from.time)[key],from.sample(from.time-eps)[key]),1/eps),actual=scale(sub(b[key],a[key]),1/eps);assert.ok(Math.hypot(...sub(expected,actual))<.002);}
});

test('inertial C1 is unchanged by antipodal representations at large angles',()=>{
 const from=endpoint(t=>{const p=pose();p.rotations.LeftArm=scale(qExp([2.5+.3*t,.3*t,.1]),-1);return p;},.5),to=endpoint(t=>{const p=pose();p.rotations.LeftArm=qExp([-.5+.2*t,-.1*t,.1]);return p;},.4),blend=createBlend(from,to,{method:'inertial',duration:.25}),eps=1e-6;
 const a=from.sample(from.time-eps),b=blend.sample(0),c=blend.sample(eps);assert.ok(maxAngle(b,from.sample(from.time))<1e-7);assert.ok(Math.hypot(...sub(omega(a.rotations.LeftArm,b.rotations.LeftArm,eps),omega(b.rotations.LeftArm,c.rotations.LeftArm,eps)))<.003);
});

test('inertial sampling after preparation never advances or fades the source',()=>{
 let calls=0;const from=endpoint(t=>{calls++;return animated(.8)(t);}),to=endpoint(animated(-.2));const blend=createBlend(from,to,{method:'inertial'}),preparedCalls=calls;
 for(const t of [.01,.1,.2,.5])blend.sample(t);
 assert.equal(calls,preparedCalls);assert.ok(calls>=2);
});

test('root alignment wraps yaw and persists after the transition',()=>{
 const from=endpoint(t=>{const p=pose();p.root={position:[4,0,t],yaw:Math.PI-.01};return p;}),to=endpoint(t=>{const p=pose();p.root={position:[-3,0,2*t],yaw:-Math.PI+.01};return p;});
 const blend=createBlend(from,to,{method:'inertial',duration:.2});assert.ok(Math.abs(blend.alignment.yaw+.02)<1e-10);
 assert.ok(Math.hypot(...sub(blend.sample(0).root.position,from.sample(from.time).root.position))<1e-10);
 for(const t of [.2,.8]){const expected=add(qRotate(qYaw(blend.alignment.yaw),to.sample(to.time+t).root.position),blend.alignment.translation);assert.ok(Math.hypot(...sub(blend.sample(t).root.position,expected))<1e-10);}
});

test('interrupting a displayed blend preserves its outgoing rotation velocity',()=>{
 const first=createBlend(endpoint(animated(.8)),endpoint(animated(-.7)),{method:'inertial',duration:.3}),cut=.11,from=endpoint(first.sample,cut),next=createBlend(from,endpoint(animated(1.7),.4),{method:'inertial',duration:.2}),eps=1e-6;
 assert.ok(maxAngle(next.sample(0),first.sample(cut))<1e-7);
 const a=first.sample(cut-eps),b=first.sample(cut),c=next.sample(eps);for(const bone of BONES)assert.ok(Math.hypot(...sub(omega(a.rotations[bone.name],b.rotations[bone.name],eps),omega(b.rotations[bone.name],c.rotations[bone.name],eps)))<.003);
});

test('support phase search selects matching planted foot without skipping action events',()=>{
 const supports=[{bone:'LeftFoot',start:.3,end:.8,local:[0,-.08,0]}],from=endpoint(()=>pose(),.5,{supports}),to=endpoint(()=>pose(),.2,{supports,events:[{type:'kick',bone:'RightFoot',time:.25}]}),blocked=createBlend(from,to,{method:'support',phaseWindow:.2});
 assert.equal(blocked.phaseShift,0);assert.equal(blocked.diagnostics.locks.filter(l=>l.kind==='transferred').length,0);assert.equal(blocked.diagnostics.phaseReason,'no-compatible-support');
 const allowed=createBlend(from,{...to,events:[]},{method:'support',phaseWindow:.2});assert.ok(allowed.toTime>=.3);assert.equal(allowed.diagnostics.lockCount,1);
});

test('support locks world sole, releases continuously before lift-off and reports floor',()=>{
 const supports=[{bone:'LeftFoot',start:0,end:.8,local:[0,-.08,0]}],from=endpoint(()=>pose(),.5,{supports}),to=endpoint(t=>{const p=pose();p.hips=[.03*Math.sin(2*t),.82,.01];p.rotations.LeftLeg=qExp([.2,0,0]);return p;},.5,{supports}),blend=createBlend(from,to,{method:'support',duration:.24,phaseWindow:0}),anchor=point(from.sample(.5),'LeftFoot',[0,-.08,0]);
 for(const t of [.001,.05,.1,.17]){const p=blend.sample(t),actual=point(p,'LeftFoot',[0,-.08,0]);assert.ok(Math.hypot(...sub(actual,anchor))<1e-6);assert.ok(p.diagnostics.contact.every(c=>c.residual<1e-6));}
 const eps=1e-6,a=blend.sample(.24-eps),b=blend.sample(.24);assert.ok(maxAngle(a,b)<1e-3);assert.equal(b.diagnostics.contact.length,0);assert.ok(b.diagnostics.penetrationMeters>=0);
});

test('support has explicit inertial fallback without a common foot',()=>{
 const from=endpoint(()=>pose(),.5,{supports:[{bone:'LeftFoot',start:0,end:1}]}),to=endpoint(animated(.8),.5,{supports:[{bone:'RightFoot',start:0,end:1}]});
 const support=createBlend(from,to,{method:'support'}),inertial=createBlend(from,to,{method:'inertial'});assert.equal(support.diagnostics.lockCount,0);for(const t of [0,.07,.19,.24])assert.ok(maxAngle(support.sample(t),inertial.sample(t))<1e-7);
});

test('support root alignment removes persistent planted-sole offset while preserving t0',()=>{
 const supports=[{bone:'LeftFoot',start:0,end:1,local:[0,-.08,0]}],from=endpoint(()=>pose(),.2,{supports}),to=endpoint(()=>{const p=pose();p.hips[0]=.17;return p;},.2,{supports}),blend=createBlend(from,to,{method:'support',duration:.24,phaseWindow:0}),anchor=point(from.sample(.2),'LeftFoot',[0,-.08,0]);
 assert.equal(blend.diagnostics.alignedFoot,'LeftFoot');assert.ok(Math.abs(blend.alignment.translation[0]+.17)<1e-12);assert.ok(Math.hypot(...sub(blend.sample(0).root.position,from.sample(.2).root.position))<1e-12);
 for(const t of [0,.03,.1,.2,.24,.4])assert.ok(Math.hypot(...sub(point(blend.sample(t),'LeftFoot',[0,-.08,0]),anchor))<1e-6);
});

test('incoming contacts acquire smoothly after the transition begins',()=>{
 const from=endpoint(()=>pose(),0),to=endpoint(t=>{const p=pose();p.hips[0]=t*.1;p.hips[1]=.82;return p;},0,{supports:[{bone:'LeftFoot',start:.1,end:.5,local:[0,-.08,0]}]}),blend=createBlend(from,to,{method:'support',duration:.3,phaseWindow:0});
 const lock=blend.diagnostics.locks.find(l=>l.kind==='incoming');assert.equal(lock.start,.1);assert.ok(lock.acquire>0);const eps=1e-7;
 assert.ok(maxAngle(blend.sample(.1-eps),blend.sample(.1+eps))<1e-4);assert.equal(blend.sample(.1).diagnostics.contact[0].weight,0);assert.ok(blend.sample(.15).diagnostics.contact[0].weight>.99);
});

test('IK returns residual for unreachable targets and never stretches bones',()=>{
 const p=pose(),result=solveLeg(p,'LeftFoot',[.1,0,4],[...I]),w=forwardPose(p);assert.ok(result.unreachable>3);assert.ok(result.residual>3);assert.ok(Math.abs(Math.hypot(...sub(w.LeftLeg.position,w.LeftUpLeg.position))-.41)<1e-10);assert.ok(Math.abs(Math.hypot(...sub(w.LeftFoot.position,w.LeftLeg.position))-.37)<1e-10);
});

test('input poses and metadata remain immutable and repeated samples deterministic',()=>{
 const source=freezeDeep(pose()),target=pose();target.rotations.LeftArm=qExp([.7,.2,.1]);freezeDeep(target);const a=freezeDeep(endpoint(()=>source,.5,{supports:[{bone:'LeftFoot',start:0,end:1,local:[0,-.08,0]}]})),b=freezeDeep(endpoint(()=>target,.5,{supports:[{bone:'LeftFoot',start:0,end:1,local:[0,-.08,0]}]}));
 const original=JSON.stringify([source,target,a.supports,b.supports]),blend=createBlend(a,b,{method:'support',phaseWindow:0});const one=blend.sample(.1);one.hips[0]=999;assert.deepEqual(blend.sample(.1),blend.sample(.1));assert.equal(JSON.stringify([source,target,a.supports,b.supports]),original);
 assert.deepEqual(sampleBlend(a,b,.1,{method:'inertial'}),createBlend(a,b,{method:'inertial'}).sample(.1));
});

test('invalid clocks, durations, methods, poses and zero quaternions reject eagerly',()=>{
 const good=endpoint(()=>pose());for(const options of [{duration:0},{duration:Infinity},{velocityDelta:NaN},{method:'unknown'},{phaseWindow:-1}])assert.throws(()=>createBlend(good,good,options));
 for(const supports of [[{bone:'LeftFoot',start:1,end:0}],[{bone:'LeftFoot',start:0,end:NaN}],[{bone:'Head',start:0,end:1}],[{bone:'LeftFoot',start:0,end:1,local:[0,NaN,0]}]])assert.throws(()=>createBlend({...good,supports},good));assert.throws(()=>createBlend({...good,time:NaN},good));assert.throws(()=>createBlend(endpoint(()=>({hips:[0,0,0],rotations:{}})),good));assert.throws(()=>qNorm([0,0,0,0]));assert.throws(()=>createBlend(good,good).sample(Infinity));
});

test('live crossfade remains continuous when endpoint separation crosses 180 degrees',()=>{
 const from=endpoint(()=>pose(),0),to=endpoint(t=>{const p=pose();p.rotations.RightArm=qExp([0,(179+20*t)*Math.PI/180,0]);return p;},0),blend=createBlend(from,to,{method:'crossfade',duration:.24});
 let previous=blend.sample(0),max=0;for(let t=1/120;t<.24+1e-9;t+=1/120){const p=blend.sample(t);max=Math.max(max,maxAngle(previous,p)*180/Math.PI);previous=p;}assert.ok(max<12,`Interior angular step ${max}`);
 const eps=1e-7;assert.ok(maxAngle(blend.sample(.05-eps),blend.sample(.05+eps))<1e-4);
});

test('IK release converges to raw pose even when the sampled knee crosses straight',()=>{
 const supports=[{bone:'LeftFoot',start:0,end:1,local:[0,-.08,0]}],from=endpoint(()=>{const p=pose();p.rotations.LeftLeg=qExp([.12,0,0]);return p;},0,{supports}),to=endpoint(t=>{const p=pose();p.rotations.LeftLeg=qExp([.12-.8*t,0,0]);p.hips[1]=.82;return p;},0,{supports}),blend=createBlend(from,to,{method:'support',duration:.3,phaseWindow:0}),eps=1e-7;
 assert.ok(maxAngle(blend.sample(.3-eps),blend.sample(.3+eps))<1e-4);
 assert.ok(maxAngle(blend.sample(.15-eps),blend.sample(.15+eps))<1e-3);
});

test('frozen football regressions do not restore 109-degree crossfade or 120-degree IK snaps',async()=>{
 const {loadData,makeScenario}=await import('../data.mjs');await loadData();
 for(const [id,method,limit] of [['soccer-kick-run','crossfade',15],['soccer-kick-run','support',45],['soccer-volley-run','support',45]]){
  const scenario=makeScenario(id,method);let previous=scenario.sample(0),max=0;for(let t=1/120;t<scenario.duration+1e-9;t+=1/120){const p=scenario.sample(t);max=Math.max(max,maxAngle(previous,p)*180/Math.PI);previous=p;}assert.ok(max<limit,`${id}/${method}: ${max} degrees`);
 }
});
