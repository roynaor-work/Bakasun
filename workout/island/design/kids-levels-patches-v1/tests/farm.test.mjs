import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarmModel,farmGear,createFarmFirePress} from '../sim/farm.mjs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const tune=await import(pathToFileURL(resolve(process.env.PATCHED_REPO||process.env.KIDS_PATCHED_ROOT,'workout/island/minigames/boar-island/kids-farm.mjs')));
test('farm source executes production heat, spawn, hit zones and last stand without a renderer',()=>{
 const m=createFarmModel({stage:1,seed:7,search:'?kidsPatches=0'});m.step(1/60,{firing:false});
 assert.equal(m.snapshot().hazards,1);assert.ok(m.snapshot().targets[0].zones.some(z=>z.crit));
 const hp=m.snapshot().hp;m.debug.hurt(hp+1);assert.equal(m.snapshot().hp,Math.round(hp*.3));
 m.debug.hurt(hp);assert.equal(m.snapshot().result,'lose');
});
test('weapon heat limits held fire and cools on release',()=>{
 const m=createFarmModel({stage:1,seed:3,search:'?kidsPatches=0'});
 for(let n=0;n<310;n++)m.step(1/60,{firing:true,aim:[0,.8]});
 assert.equal(m.debug.heat().overheated,true);
 const before=m.debug.heat().heat;m.step(.05,{firing:false});assert.ok(m.debug.heat().heat<before);
});
test('same seed gives deterministic combat and both rollback flags restore factors',()=>{
 const input={firing:true,aim:[0,-.05]},a=createFarmModel({stage:3,seed:19}),b=createFarmModel({stage:3,seed:19});
 for(let n=0;n<600;n++){a.step(1/60,input);b.step(1/60,input);}assert.deepEqual(a.snapshot(),b.snapshot());
 const stats={hp:100,speed:4,damage:10,armor:.2};
 for(const search of ['?kidsPatches=0','?kidsLevel=0','?boar=v1']){assert.deepEqual(tune.farmEnemyStats(stats,'scout',30,search),stats);assert.equal(tune.farmPlayerHp(100,30,search),100);}
});
test('scripted campaign budget uses production prices and retains valid save schema',()=>{
 const s=farmGear(30);assert.ok(s.coins>=0);assert.equal(s.version,2);assert.ok(s.weapons.mg<=10);assert.ok(s.upgrades.armor<=6);
});
test('six sampled campaign stages retain a finite production plan and boss state machines',()=>{
 for(const stage of [1,3,10,25,30,40]){const m=createFarmModel({stage,seed:stage});for(let n=0;n<420;n++)m.step(1/60,{firing:false});const s=m.snapshot();assert.ok(s.hazards>0);assert.ok(Number.isFinite(s.hp));assert.ok(s.targets.every(t=>t.zones.every(z=>Number.isFinite(z.x)&&Number.isFinite(z.r))));}
});
test('flag-off upgraded MG overheat omits only the visual smoke lookup',()=>{
 const save=farmGear(30);save.weapons.mg2=1;save.upgrades.cooling=0;
 const m=createFarmModel({stage:1,seed:3,search:'?kidsPatches=0',save});
 m.step(1/60,{weapon:'mg2',firing:false});
 for(let n=0;n<600;n++)m.step(1/60,{firing:true,aim:[0,.8]});
 assert.ok(m.debug.heat().heat>=0);assert.ok(m.snapshot().shots>0);
});
test('short aim follow requires visible coarse acquisition and expires',()=>{
 const params={R:80,DZ:.08,LIN:.45,TAU:.045,SPEED_X:1.6,SPEED_Y:1.3,FRICTION_MIN:1,FRICTION_PAD:22,FRICTION_MAX_R:45,MAGNET_SCALE:2.6,MAGNET_MIN:44,MAGNET_MAX_R:70,MAGNET_K:0,MAGNET_SPEED:0,MAGNET_FAST:.4,AWAY_COS:-.2,AWAY_TILT:.15,YIELD_SPEED:15,TRACK:0,TRACK_PAD:6,TRACK_SPEED:420,VEL_TAU:.08,SWITCH:.7};
 const a=tune.createFarmAimAssist(params,''),base={dt:.1,cx:10,cy:10,vx:0,vy:0,held:true,firing:true,width:100,height:100,targets:[{id:1,x:10,y:10,zones:[{x:10,y:10,r:8}]}]};
 a.step(base);const moving={...base,targets:[{id:1,x:12,y:10,zones:[{x:12,y:10,r:8}]}]};
 assert.ok(a.step(moving).vx>0);
 for(let i=0;i<7;i++)a.step(moving);
 assert.equal(a.step({...moving,vx:30}).vx,30);
 a.step({...moving,firing:false});
 assert.equal(a.step({...moving,targets:[{id:2,x:120,y:10,zones:[{x:120,y:10,r:200}]}]}).vx,0);
});
test('release-version URL does not become a numeric control parameter',()=>{
 assert.ok(Number.isFinite(tune.farmStickSpeed(1.6,'?v=island-v2-20261107-29')));
 assert.equal(tune.farmStickSpeed(1.6,'?v=island-v2-20261107-29'),tune.farmStickSpeed(1.6,''));
});
test('late battles fail with a held fire button and fixed center aim',()=>{
 for(const stage of [25,30,40]){
  const save=farmGear(stage);save.kidsAdaptive={v:1,games:{boarDefense:{step:2,losses:0,wins:0}}};
  const m=createFarmModel({stage,seed:7,save});
  for(let frame=0;frame<60*240&&!m.result;frame++)m.step(1/60,{firing:true,aim:[0,-.05]});
  assert.equal(m.result,'lose');
 }
});
test('saved ease uses the actual battle stage rather than the save cursor',()=>{
 for(const stage of [10,30,40]){
  const baseSave=farmGear(stage);baseSave.nextWave=1;
  const easedSave=structuredClone(baseSave);easedSave.kidsAdaptive={v:1,games:{boarDefense:{step:2,losses:0,wins:0}}};
  const base=createFarmModel({stage,seed:21,save:baseSave}).debug.spawn('scout');
  const eased=createFarmModel({stage,seed:21,save:easedSave}).debug.spawn('scout');
  const hpScale=stage<=10?1:stage>=35?.7*.533:.85*.67;
  assert.equal(eased.hp,Math.round(base.hp*hpScale));
  assert.equal(eased.speed,base.speed*.97**2);
  assert.equal(eased.damage,base.damage*(stage<=10?.9:.96)**2);
 }
});

test('a missed fire press waits for reaction; an accepted two-second hold never drops',()=>{
 let calls=0;const draws=[0,1,0];
 const press=createFarmFirePress({miss:.2,reaction:.6},()=>{calls++;return draws[calls-1]??0;});
 assert.equal(press.update(true,0),false);assert.equal(calls,1);
 for(const time of [.12,.24,.36,.48,.599])assert.equal(press.update(true,time),false);
 assert.equal(calls,1);assert.equal(press.lostTaps,1);
 assert.equal(press.update(true,.6),true);assert.equal(calls,2);
 for(let frame=1;frame<=120;frame++)assert.equal(press.update(true,.6+frame/60),true);
 assert.equal(calls,2);assert.equal(press.attempts,2);assert.equal(press.lostTaps,1);
 assert.equal(press.update(false,2.7),false);
 assert.equal(press.update(true,2.71),false);assert.equal(calls,3);assert.equal(press.lostTaps,2);
});
test('releasing after a missed press cancels its pending retry',()=>{
 let calls=0;const press=createFarmFirePress({miss:.2,reaction:.6},()=>{calls++;return 0;});
 assert.equal(press.update(true,0),false);
 assert.equal(press.update(false,.1),false);
 assert.equal(press.update(false,1),false);assert.equal(calls,1);
 assert.equal(press.update(true,1.01),false);assert.equal(calls,2);
 assert.equal(press.update(true,1.2),false);assert.equal(calls,2);
 assert.equal(press.update(true,1.61),false);assert.equal(calls,3);
});
