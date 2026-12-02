// Motion blend v1 in basketball and soccer (Codex design/motion-blend-v1, wired behind ?motionBlend=1, off by default).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../workout/island/vendor/three.module.js';
import {BONES} from '../workout/island/minigames/motion-blend-math.mjs';
import {motionBlendEnabled,hoopsBlendClass,soccerBlendClass,createMotionBlender,canonicalBones,MOTION_BLEND_PASSED,MOTION_BLEND_CLASSES} from '../workout/island/minigames/motion-blend-runtime.mjs';

const island=new URL('../workout/island/',import.meta.url);
const read=p=>readFile(new URL(p,island),'utf8');
const body=text=>text.split('\n').filter(line=>!line.startsWith('// ')).join('\n');

test('the runtime copies match the Codex design files (only the header and the import path differ)',async()=>{
  assert.equal(body(await read('minigames/motion-blend-math.mjs')),body(await read('design/motion-blend-v1/math.mjs')));
  assert.equal(body(await read('minigames/motion-blend.mjs')),body((await read('design/motion-blend-v1/blend.mjs')).replace("from './math.mjs'","from './motion-blend-math.mjs'")));
});

test('the flag is off by default, only "1" turns it on, and no runtime file imports from design/',async()=>{
  assert.equal(motionBlendEnabled(''),false);assert.equal(motionBlendEnabled('?motionBlend=0'),false);assert.equal(motionBlendEnabled('?motionBlend=true'),false);
  assert.equal(motionBlendEnabled('?motionBlend=1'),true);assert.equal(motionBlendEnabled('?x=1&motionBlend=1&hoopsFootContact=1'),true);
  for(const f of ['minigames/motion-blend.mjs','minigames/motion-blend-math.mjs','minigames/motion-blend-runtime.mjs','minigames/hoops-tall.mjs','minigames/hoops-view.mjs','minigames/soccer-design-character.mjs'])
    assert.doesNotMatch(await read(f),/(?:from|import\()\s*['"][^'"]*design\/(?:motion-blend|ball-feel)/,f);
  const view=await read('minigames/hoops-view.mjs');
  assert.match(view,/if\(motionBlendEnabled\(search\)\)assets\.motionBlend=true;/);
  assert.match(view,/\.\.\.\(av\.motionBlend\?\{motionLive:s\.phase==='live'&&!state\.replay\}:null\)/);
  const tall=await read('minigames/hoops-tall.mjs');
  assert.match(tall,/if\(assets\.motionBlend\)\{try\{blender=createMotionBlender/);
  const soccer=await read('minigames/soccer-design-character.mjs');
  assert.match(soccer,/if\(motionBlendEnabled\(\)\)\{try\{blender=createMotionBlender/);
  const manifest=JSON.parse(await read('offline-manifest.json'));
  for(const file of ['minigames/motion-blend.mjs','minigames/motion-blend-math.mjs','minigames/motion-blend-runtime.mjs']){
    assert.ok(manifest.shell.includes(file),file+' is in the offline shell');assert.ok(manifest.files[file],file+' is hashed');
  }
});

test('only classes with passing package pairs are wired, and their evidence pairs passed',async()=>{
  const selection=JSON.parse(await read('design/motion-blend-v1/verification/selection.json'));
  const passed=selection.rows.filter(r=>r.passedAllLimits).map(r=>r.id).sort();
  assert.deepEqual(MOTION_BLEND_PASSED.map(r=>r.id).sort(),passed);
  assert.equal(passed.length,13);
  for(const r of MOTION_BLEND_PASSED){const row=selection.rows.find(x=>x.id===r.id);assert.equal(row.method,r.method);assert.equal(row.duration,r.duration);assert.equal(row.type,r.type);}
  const metrics=JSON.parse(await read('design/motion-blend-v1/verification/metrics.json'));
  for(const [sport,classes] of Object.entries(MOTION_BLEND_CLASSES))for(const [type,c] of Object.entries(classes)){
    assert.equal(c.method,'inertial');
    for(const id of c.evidence){
      const pair=MOTION_BLEND_PASSED.find(p=>p.id===id);assert.ok(pair,id+' passed');assert.equal(pair.sport,sport);assert.equal(pair.type,type);
      // inertial on the evidence pair: never worse than the game's current blend on seam velocity and penetration, seam pose jump < 3 deg
      const m=metrics.rows.find(r=>r.id===id).methods,inertial=m.inertial,current=m.current;
      assert.ok(inertial.angularVelocityJumpDegPerSec<1,id+' velocity');assert.ok(inertial.angularVelocityJumpDegPerSec<current.angularVelocityJumpDegPerSec);
      assert.ok(inertial.floorPenetrationCm<=current.floorPenetrationCm+.02,id+' penetration');assert.ok(inertial.poseJumpDeg<3);
      assert.ok(inertial.peak120StepDeg<15,id+' interior step');
    }
  }
});

test('class rules: basketball ready-run, action-run, dribble-shot; soccer throw -> idle; everything else keeps the fade',()=>{
  const idle={kind:'loop',clip:'idle_ready',group:'idle'},jog={kind:'loop',clip:'jog',group:'gait'},run={kind:'loop',clip:'run',group:'gait'};
  const dribble={kind:'loop',clip:'jog_ball',group:'gait',dribble:true},layup={kind:'full',clip:'layup_left'},pass={kind:'v8',clip:'v8:pass_chest'};
  assert.equal(hoopsBlendClass(idle,jog),'ready-run');assert.equal(hoopsBlendClass(layup,run),'action-run');assert.equal(hoopsBlendClass(pass,jog),'action-run');
  assert.equal(hoopsBlendClass(dribble,{kind:'full',clip:'layup_right'}),'dribble-shot');
  assert.equal(hoopsBlendClass(jog,run),null);assert.equal(hoopsBlendClass(idle,dribble),null);assert.equal(hoopsBlendClass(run,idle),null);
  assert.equal(hoopsBlendClass({kind:'v8',clip:'v8:steal'},run),null);assert.equal(hoopsBlendClass({kind:'full',clip:'block_two_hands'},idle),null);
  assert.equal(hoopsBlendClass(null,jog),null);assert.equal(hoopsBlendClass({kind:'layer',upper:'a',lower:'b'},jog),null);
  assert.equal(soccerBlendClass('v24_throw_in','v241_idle_relaxed'),'action-ready');assert.equal(soccerBlendClass('v24_keeper_throw','v9_goalkeeper_ready'),'action-ready');
  assert.equal(soccerBlendClass('v24_keeper_throw','idle'),'action-ready');
  assert.equal(soccerBlendClass('v24_throw_in','run_3'),null);assert.equal(soccerBlendClass('v24_goal_kick','v241_idle_relaxed'),null);assert.equal(soccerBlendClass('run','v241_idle_relaxed'),null);
});

function rig(){
  const root=new T.Group(),bones={};
  for(const b of BONES){const bone=new T.Bone();bone.name=b.name==='Chest'?'Spine1':b.name;bone.position.fromArray(b.rest);bones[b.name]=bone;(b.parent?bones[b.parent]:root).add(bone);}
  return {root,bones};
}
function clipOf(name,angle,speed=0){
  const times=[0,1,2],tracks=[];
  for(const b of BONES){const v=[];for(const t of times){const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),angle+speed*t);v.push(q.x,q.y,q.z,q.w);}tracks.push(new T.QuaternionKeyframeTrack((b.name==='Chest'?'Spine1':b.name)+'.quaternion',times,v));}
  tracks.push(new T.VectorKeyframeTrack('Hips.position',times,[0,.86,0,0,.86,0,0,.86,0]));
  return new T.AnimationClip(name,2,tracks);
}
const angleOf=q=>2*Math.atan2(q.x,q.w);

test('the blender: continuous position and velocity at the switch, the live target alone at the end, Chest found under Spine1',()=>{
  const {root,bones}=rig(),bm=canonicalBones(root);assert.equal(bm.Chest.name,'Spine1');
  const blender=createMotionBlender(bm),dt=1/60,from=clipOf('from',0,.6),to=clipOf('to',.9,0),mixer=new T.AnimationMixer(root);
  const a=mixer.clipAction(from);a.play();
  const shown=[];
  for(let i=0;i<10;i++){mixer.update(dt);blender.apply(dt);blender.record(dt);shown.push(angleOf(bones.LeftLeg.quaternion));}
  assert.equal(blender.ready,true);
  a.stop();const b=mixer.clipAction(to);b.reset().setEffectiveWeight(1).play();
  assert.equal(blender.begin({clip:to,at:0,rate:1,loop:true,cls:'test',method:'inertial',duration:.28}),true);
  const after=[];
  for(let i=0;i<30;i++){blender.restore();mixer.update(dt);blender.apply(dt);blender.record(dt);after.push(angleOf(bones.LeftLeg.quaternion));}
  const v0=(shown[9]-shown[8])/dt,v1=(after[0]-shown[9])/dt;
  assert.ok(Math.abs(v1-v0)<.15,`velocity carried through the switch: ${v0} -> ${v1}`);
  assert.ok(Math.abs(after[29]-.9)<1e-6,'the target alone after the blend '+after[29]);
  assert.equal(blender.active,false);assert.equal(blender.stats.finished,1);
  // a cut would have jumped by 0.9 rad in one frame; the blend's largest step stays a small fraction of it
  let step=0;for(let i=1;i<after.length;i++)step=Math.max(step,Math.abs(after[i]-after[i-1]));assert.ok(step<.12,'largest frame step '+step);
});

test('no history, no blend: the first frames and a reset never start one',()=>{
  const {root}=rig(),blender=createMotionBlender(canonicalBones(root));
  assert.equal(blender.begin({clip:clipOf('to',.5),cls:'x'}),false);blender.record(1/60);assert.equal(blender.ready,false);
  blender.record(1/60);assert.equal(blender.ready,true);blender.reset();assert.equal(blender.ready,false);assert.equal(blender.apply(1/60),false);
});
