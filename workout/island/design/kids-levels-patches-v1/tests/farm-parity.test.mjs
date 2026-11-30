import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createFarmModel} from '../sim/farm.mjs';
const root=process.env.PATCHED_REPO||process.env.KIDS_PATCHED_ROOT;
const load=path=>import(pathToFileURL(resolve(root,'workout/island',path)));
const [chain,levels]=await Promise.all([load('minigames/boar-island/chain.mjs'),load('minigames/boar-island/levels.mjs')]);
const rollback='?kidsLevel=0&kidsPatches=0&kidsAdaptive=0';
const near=(actual,expected,label)=>assert.ok(Math.abs(actual-expected)<1e-9,`${label}: ${actual} / ${expected}`);

test('spawned enemies match the production campaign statistics for every family and chapter',()=>{
 for(const stage of [1,3,15,25,40]){
  const model=createFarmModel({stage,seed:stage,search:rollback});
  for(const kind of Object.keys(chain.ENEMIES)){
   const enemy=model.debug.spawn(kind),expected=levels.levelEnemyStats(kind,stage);
   for(const key of ['hp','speed','damage','reward','armor'])near(enemy[key],expected[key],`${stage}/${kind}/${key}`);
   assert.equal(enemy.maxHp,expected.hp);
  }
 }
});

test('armored, critical and explosive hits use the production damage function',()=>{
 const model=createFarmModel({stage:3,seed:19,search:rollback});
 for(const options of [{},{crit:true},{explosive:true},{crit:true,explosive:true}]){
  const enemy=model.debug.spawn('heavy'),before=enemy.hp;
  const expected=chain.computeDamage(10,{armor:enemy.armor,...options});
  near(model.debug.damage(enemy,10,options),expected,'reported damage');
  near(before-enemy.hp,expected,'health removed');
 }
});

test('the equipped gun and frame heat match production weapon and heat rules',()=>{
 const save=chain.freshSave();save.weapons.mg=4;save.upgrades.cooling=2;
 const model=createFarmModel({stage:1,seed:4,search:rollback,save});
 const expected=chain.weaponStats(save,'mg');assert.deepEqual(model.debug.weapon(),expected);
 const dt=1/60,cooling=chain.stats(save).cooling;
 const heat=chain.tickHeat(0,dt,true,cooling,false,'',expected.heatPerShot*expected.rate);
 model.step(dt,{firing:true,aim:[0,.8]});near(model.debug.heat().heat,heat.heat,'held fire heat');
 const cooled=chain.tickHeat(heat.heat,dt,false,cooling,false,'',expected.heatPerShot*expected.rate);
 model.step(dt,{firing:false});near(model.debug.heat().heat,cooled.heat,'released fire heat');
});

test('a mortar shell causes delayed damage after the shooter is removed',()=>{
 const model=createFarmModel({stage:1,seed:17,search:rollback});
 const mortar=model.debug.spawn('mortar');mortar.root.position.z=mortar.stopZ;mortar.fireTimer=0;
 const expected=levels.levelEnemyStats('mortar',1).damage,before=model.snapshot().hp;
 model.step(1/60,{firing:false});model.debug.damage(mortar,1e9,{explosive:true});
 for(let n=0;n<120;n++)model.step(1/60,{firing:false});
 assert.equal(model.snapshot().hp,before,'a shell has not arrived within two seconds');
 for(let n=0;n<240;n++)model.step(1/60,{firing:false});
 near(before-model.snapshot().hp,expected,'shell damage survives shooter removal');
});

test('destroying all turtle turrets exposes its reactor and changes armor',()=>{
 const model=createFarmModel({stage:15,seed:29,search:rollback}),turtle=model.debug.spawn('turtle');
 assert.equal(turtle.turrets.length,3);assert.notEqual(turtle.exposed,true);
 for(const [index,turret] of turtle.turrets.entries()){
  const point=turret.zone.obj.getWorldPosition(turtle.root.position.clone());
  model.debug.damage(turtle,(turret.hp+1)/(1-turtle.armor),{point});
  assert.equal(turret.dead,true);assert.equal(turret.zone.dead,true);assert.equal(turret.head.visible,false);
  if(index<2)assert.notEqual(turtle.exposed,true);
 }
 assert.equal(turtle.exposed,true);assert.equal(turtle.armor,.18);
 assert.ok(turtle.zones.some(zone=>zone.crit&&zone.when?.(turtle)));
});

test('a win waits for the complete production spawn plan and the clear interval',()=>{
 const plan=levels.levelPlan(1),lastSpawn=plan.at(-1).time,model=createFarmModel({stage:1,seed:41,search:rollback});
 const step=()=>{model.step(1/60,{firing:false});model.debug.killAll();};
 while(model.time<lastSpawn)step();
 assert.equal(model.result,null);assert.equal(model.snapshot().hazards,plan.length);
 while(model.time<lastSpawn+1.1)step();assert.equal(model.result,null);
 while(model.time<lastSpawn+1.5&&model.result===null)step();
 const result=model.snapshot();assert.equal(result.result,'win');assert.equal(result.killed,plan.length);assert.equal(result.remaining,0);assert.equal(result.shots,0);
});
