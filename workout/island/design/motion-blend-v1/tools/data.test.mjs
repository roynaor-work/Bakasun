/** Native source adapter checks using the existing independent Three matrix FK. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Quaternion,Vector3} from '../../soccer-motion-v8/runtime/vendor/three.module.js';
import {loadData,sampleClip,contactSupports,getClip,transitions,makeScenario,methods} from '../data.mjs';
import {forwardPose} from '../math.mjs';
const library=await loadData();
const near=(a,b,e=2e-6)=>assert(Math.abs(a-b)<e,`${a} differs from ${b}`);
function sourceWorld(clip,frame){
  const out={},actor=new Matrix4();
  if(clip.referenceTravel?.samples?.length){
    const samples=clip.referenceTravel.samples;
    const i=Math.max(0,samples.findIndex(s=>s.time>=frame.time)-1),a=samples[i],b=samples[Math.min(i+1,samples.length-1)];
    const u=b.time>a.time?Math.min(1,Math.max(0,(frame.time-a.time)/(b.time-a.time))):0;
    const p=new Vector3(...a.position).lerp(new Vector3(...b.position),u);
    const q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),a.yawRadians??0).slerp(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),b.yawRadians??0),u);
    actor.compose(p,q,new Vector3(1,1,1));
  }
  for(const b of library.skeleton){
    const local=new Matrix4().compose(new Vector3(...(b.name==='Hips'?frame.hips:b.name==='Root'?(frame.root??b.rest):b.rest)),new Quaternion(...frame.rotations[b.name]),new Vector3(1,1,1));
    out[b.name]=(b.parent?out[b.parent]:actor).clone().multiply(local);
  }
  return out;
}
test('all frozen clips keep their native frame world transforms without double root or hips rest',()=>{
  let count=0;
  for(const clip of library.clips){
    for(const i of [...new Set([0,Math.floor(clip.frames.length/2),clip.frames.length-1])]){
      const frame=clip.frames[i];
      if(clip.loop&&i===clip.frames.length-1)continue;
      const expected=sourceWorld(clip,frame),actual=forwardPose(sampleClip(clip,frame.time));
      for(const b of library.skeleton){
        const p=new Vector3().setFromMatrixPosition(expected[b.name]);
        [p.x,p.y,p.z].forEach((v,j)=>near(v,actual[b.name].position[j]));
        const q=new Quaternion().setFromRotationMatrix(expected[b.name]);
        near(Math.abs(q.dot(new Quaternion(...actual[b.name].rotation))),1);
      } count++;
    }
  }
  assert(count>=180);
});
test('authored supports have priority and missing reference metadata stays labelled as inferred',()=>{
  const c=getClip('hoops-locomotion-v2/launch');
  assert.equal(contactSupports(c).supports,c.supports);
  assert.equal(contactSupports(c).source,'catalog');
  for(const id of ['soccer-clips-v13/run','soccer-clips-v13/idle_relaxed']){
    const clip=getClip(id),contact=contactSupports(clip);
    assert.equal(clip.supports.length,0);
    assert.equal(contact.source,'foot-contact-v1-derived');
    assert(contact.supports.length>0);
    assert(contact.supports.every(w=>w.derived&&w.end>w.start));
  }
});
test('forty scheduled pairs across both sports are sampled without modifying frozen source data',()=>{
  const before=JSON.stringify(library);
  assert.equal(transitions.length,40);
  for(const sport of ['hoops','soccer'])assert.equal(transitions.filter(t=>t.sport===sport).length,20);
  for(const transition of transitions)for(const method of methods){
    const s=makeScenario(transition,method);
    for(const t of [-1/30,0,s.duration/2,s.duration,s.duration+1/30]){
      const p=s.sample(t);assert([...p.hips,...p.root.position,...Object.values(p.rotations).flat()].every(Number.isFinite));
    }
  }
  assert.equal(JSON.stringify(library),before);
});
