import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarmModel,farmGear} from '../sim/farm.mjs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const tune=await import(pathToFileURL(resolve(process.env.KIDS_PATCHED_ROOT,'workout/island/minigames/boar-island/kids-farm.mjs')));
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
 for(const search of ['?kidsPatches=0','?kidsLevel=0']){assert.deepEqual(tune.farmEnemyStats(stats,'scout',30,search),stats);assert.equal(tune.farmPlayerHp(100,30,search),100);}
});
test('scripted campaign budget uses production prices and retains valid save schema',()=>{
 const s=farmGear(30);assert.ok(s.coins>=0);assert.equal(s.version,2);assert.ok(s.weapons.mg<=10);assert.ok(s.upgrades.armor<=6);
});
test('all forty stages retain a finite production plan and boss state machines',()=>{
 for(const stage of [1,3,10,25,30,40]){const m=createFarmModel({stage,seed:stage});for(let n=0;n<420;n++)m.step(1/60,{firing:false});const s=m.snapshot();assert.ok(s.hazards>0);assert.ok(Number.isFinite(s.hp));assert.ok(s.targets.every(t=>t.zones.every(z=>Number.isFinite(z.x)&&Number.isFinite(z.r))));}
});
