import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.env.PATCHED_REPO||process.cwd());
const url=path=>pathToFileURL(resolve(root,path)+(path.endsWith('/')?'/':''));
const adaptive=await import(url('workout/island/minigames/kids-adaptive.mjs'));
const {createEngine}=await import(url('workout/island/engine/engine.mjs'));
const persistence=await import(url('workout/island/engine/persistence.mjs'));
const {loadData}=await import(url('workout/island/engine/load-data.mjs'));
const {createRegistry}=await import(url('workout/island/engine/registry.mjs'));
const data=await loadData(url('workout/island/'),async u=>({ok:true,json:async()=>JSON.parse(await readFile(u,'utf8'))}));
const ids=Object.keys(data.config.minigameLevels);
function storage(){const m=new Map();return {m,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};}
function row(state,id='tennis'){return state.kidsAdaptive?.games[id]||{step:0,losses:0,wins:0};}
function changeSearch(search){globalThis.location={search};}

test('adaptive missing v19 field migrates additively without changing existing save data',()=>{
 changeSearch('');const registry=createRegistry(data),old=persistence.createInitialState(data,1234);delete old.kidsAdaptive;
 old.money=12345;old.avatar.name='בדיקה';const before=structuredClone(old),migrated=persistence.migrateSave(old,data,registry);
 assert.equal(migrated.ok,true);assert.equal(migrated.migrated,true);assert.equal(migrated.state.version,19);
 assert.deepEqual(migrated.state.kidsAdaptive,{v:1,games:{}});const {kidsAdaptive,...rest}=migrated.state;
 assert.deepEqual(rest,before);assert.deepEqual(old,before);assert.deepEqual(persistence.migrateSave(migrated.state,data,registry).state,migrated.state);
});

test('adaptive migration retains shipped v7, v9-v11 fixture progress and currencies',async()=>{
 changeSearch('');const registry=createRegistry(data);
 for(const v of [7,9,10,11]){
  const old=JSON.parse(await readFile(url(`workout/island/tests/fixtures/save-v${v}.json`),'utf8'));
  const result=persistence.migrateSave(old,data,registry);
  assert.equal(result.ok,true,`v${v}`);assert.equal(result.state.money,old.money);
  assert.deepEqual(result.state.avatar,old.avatar);assert.equal(result.state.kidsAdaptive.v,1);
  for(const building of old.buildings)assert.deepEqual(result.state.buildings.find(b=>b.id===building.id),building);
 }
});

test('adaptive malformed present subformats fail validation and preserve original save bytes',()=>{
 changeSearch('');const registry=createRegistry(data);
 for(const bad of [null,{}, {v:2,games:{}},{v:1,games:{tennis:{step:3,losses:0,wins:0}}},{v:1,games:{tennis:{step:0,losses:1,wins:1}}},{v:1,games:{unknown:{step:0,losses:0,wins:0}}}]){
  const state=persistence.createInitialState(data,1000);state.kidsAdaptive=bad;const s=storage(),raw=JSON.stringify(state);s.setItem('island.v1',raw);
  assert.equal(persistence.loadWorld(s,data,registry,1).ok,false);assert.equal(s.getItem('island.v1'),raw);
 }
});

test('explicit undefined adaptive subformat is rejected before JSON cloning',()=>{
 changeSearch('');const state=persistence.createInitialState(data,1000);state.kidsAdaptive=undefined;
 assert.equal(persistence.migrateSave(state,data,createRegistry(data)).ok,false);
});

test('two losses consume one easing step, three wins consume one return step, each game has its own streak',()=>{
 const state={};for(const x of ['lose','lose'])adaptive.recordAdaptive(state,'tennis',x,'');
 assert.deepEqual(row(state),{step:1,losses:0,wins:0});
 for(const x of ['lose','lose','lose','lose'])adaptive.recordAdaptive(state,'tennis',x,'');
 assert.deepEqual(row(state),{step:2,losses:0,wins:0});
 for(const x of ['win','win','win'])adaptive.recordAdaptive(state,'tennis',x,'');
 assert.deepEqual(row(state),{step:1,losses:0,wins:0});
 adaptive.recordAdaptive(state,'navalDuel','lose','');assert.deepEqual(row(state,'navalDuel'),{step:0,losses:1,wins:0});
 assert.equal(adaptive.validAdaptive(state.kidsAdaptive,ids),true);
});

test('each URL rollback freezes streaks and yields zero effective ease; missing-field migration remains absent',()=>{
 const registry=createRegistry(data);
 for(const search of ['?kidsAdaptive=0','?kidsPatches=0','?kidsLevel=0']){
  changeSearch(search);const state=persistence.createInitialState(data,1000);assert.equal(Object.hasOwn(state,'kidsAdaptive'),false);
  const saved={v:1,games:{tennis:{step:2,losses:0,wins:2}}};state.kidsAdaptive=structuredClone(saved);
  assert.equal(adaptive.recordAdaptive(state,'tennis','win',search),false);assert.equal(adaptive.easeFor(state,'tennis',search),0);
  assert.deepEqual(state.kidsAdaptive,saved);assert.equal(persistence.migrateSave(state,data,registry).ok,true);
 }
 changeSearch('');
});

function harness(){
 changeSearch('');const s=storage(),engine=createEngine(data,{storage:s,now:()=>1000});
 const base=engine.registry.minigames.get('tennis');let ctx;
 engine.registry.minigames.set('tennis',{...base,start:c=>{ctx=c;return {dispose(){}};}});
 const run=()=>{const r=engine.startMinigame('tennis',{seed:123,level:1});assert.equal(r.ok,true);return ctx;};
 const raw=won=>{const g=data.config.minigames.tennis.rules.gamesToWin;return {outcome:won?'win':'lose',score:won?g:0,tennis:{won,gamesFor:won?g:0,gamesAgainst:won?0:g,stage:1,stars:won?3:data.config.minigames.tennis.rules.lossStars,seed:123,durationSeconds:30,difficulty:'easy'}};};
 return {s,engine,run,raw};
}

test('accepted result lifecycle persists once; duplicate, rejected and cancelled results are neutral',()=>{
 const h=harness();let ctx=h.run();assert.equal(ctx.finish({outcome:'lose',score:-1}).ok,false);
 assert.deepEqual(row(h.engine.state),{step:0,losses:0,wins:0});ctx.cancel();assert.deepEqual(row(h.engine.state),{step:0,losses:0,wins:0});
 for(let i=0;i<2;i++){ctx=h.run();assert.equal(ctx.finish(h.raw(false)).ok,true);assert.equal(ctx.finish(h.raw(false)).reason,'reason.duplicate');}
 assert.deepEqual(row(h.engine.state),{step:1,losses:0,wins:0});
 const reloaded=createEngine(data,{storage:h.s,now:()=>1000});assert.deepEqual(row(reloaded.state),row(h.engine.state));
 ctx=h.run();assert.equal(ctx.level,1);assert.equal(ctx.adaptiveStep,1);assert.ok(ctx.adaptiveBalance.levels[0].speed<data.config.minigames.tennis.levels[0].speed);
 ctx.cancel();for(let i=0;i<3;i++){ctx=h.run();assert.equal(ctx.finish(h.raw(true)).ok,true);}
 assert.deepEqual(row(h.engine.state),{step:0,losses:0,wins:0});
});

test('backup import retains local adaptive streak instead of replaying imported history',()=>{
 const h=harness();for(let i=0;i<2;i++)h.run().finish(h.raw(false));const local=structuredClone(h.engine.state.kidsAdaptive);
 const backup=structuredClone(h.engine.state);backup.kidsAdaptive.games.tennis={step:2,losses:1,wins:0};
 assert.equal(h.engine.importJSON(JSON.stringify(backup)).ok,true);assert.deepEqual(h.engine.state.kidsAdaptive,local);
});

test('effective balances preserve economy and identity while reducing opponent pressure',()=>{
 for(const id of ['tennis','alienDefense','navalDuel','streetSlam','fireRescue','soccer','alpineRush','catchCriminal']){
  const base=data.config.minigames[id],before=structuredClone(base),adjusted=adaptive.adaptiveBalance(id,base,2);
  assert.deepEqual(base,before);assert.equal(adaptive.adaptiveBalance(id,base,0),base);assert.notDeepEqual(adjusted,base,id);
  assert.deepEqual(adjusted.levels.map(l=>[l.winMoney,l.winParts]),base.levels.map(l=>[l.winMoney,l.winParts]));
  assert.equal(adjusted.maximumScore,base.maximumScore);assert.equal(adjusted.levels.length,base.levels.length);
 }
 const race=adaptive.adaptiveRace(null,1,1);assert.ok(race.adaptiveRace.aiCorner>0);
});
