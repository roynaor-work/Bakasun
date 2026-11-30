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

const boar=await import(url('workout/island/minigames/boar-island/boar-adaptive.mjs'));
const chain=await import(url('workout/island/minigames/boar-island/chain.mjs'));
const gameSource=await readFile(url('workout/island/minigames/boar-island/game.js'),'utf8');
const {runInNewContext}=await import('node:vm');

test('boar old save migrates without wallet, weapons or campaign changes; rollback preserves streak',()=>{
 const old=chain.freshSave();delete old.kidsAdaptive;old.coins=1234;old.kills=55;
 const migrated=chain.sanitizeSave(old),{kidsAdaptive,...rest}=migrated;
 assert.deepEqual(rest,old);assert.deepEqual(kidsAdaptive,{v:1,games:{}});
 for(let i=0;i<2;i++)boar.recordBoarOutcome(migrated,'lose','');
 const roundtrip=chain.sanitizeSave(JSON.parse(JSON.stringify(migrated)));assert.equal(boar.boarEase(roundtrip,''),1);
 for(const search of ['?kidsAdaptive=0','?kidsPatches=0','?kidsLevel=0','?boar=v1']){
  const kept=boar.migrateBoarAdaptive({...old},migrated,search);assert.equal(boar.boarEase(kept,search),0);
  assert.equal(boar.recordBoarOutcome(kept,'win',search),false);assert.deepEqual(kept.kidsAdaptive,migrated.kidsAdaptive);
  assert.equal(Object.hasOwn(boar.migrateBoarAdaptive({...old},old,search),'kidsAdaptive'),false);
 }
});

function liveBoarHooks(){
 const save=chain.freshSave(),writes=[],el={};
 const context={save,writes,el,CAMPAIGN_ENABLED:false,LEGACY:false,wave:1,waveTime:30,hp:100,killed:4,roundCoins:0,mode:'battle',
  recordBoarOutcome:(s,outcome)=>boar.recordBoarOutcome(s,outcome,''),
  levelFor:()=>null,completeLevel:()=>true,stats:()=>({hp:100}),waveBonus:()=>10,toast(){},releaseFire(){},sfx:{play(){}},
  persist(){writes.push(structuredClone(save));},openShop(){context.mode='win';},setMode(m){context.mode=m;},$:()=>el};
 const hooks=gameSource.slice(gameSource.indexOf('function completeWave(){'),gameSource.indexOf('function remaining(){'));
 runInNewContext(hooks+';this.win=completeWave;this.lose=defeat;',context);return context;
}

test('live boar completeWave and defeat hooks commit each outcome once and clear consumed streaks',()=>{
 const c=liveBoarHooks();c.lose();c.lose();assert.equal(c.writes.length,1);assert.equal(c.save.kidsAdaptive.games.boarDefense.losses,1);
 c.mode='battle';c.lose();assert.equal(c.save.kidsAdaptive.games.boarDefense.step,1);
 for(let i=0;i<3;i++){c.mode='battle';c.win();c.win();}
 assert.deepEqual(c.save.kidsAdaptive.games.boarDefense,{step:0,losses:0,wins:0});assert.equal(c.writes.length,5);
 const stats={speed:3,damage:10,hp:100};boar.recordBoarOutcome(c.save,'lose','');boar.recordBoarOutcome(c.save,'lose','');
 const eased=boar.easeBoarEnemy(stats,c.save,'');assert.ok(eased.speed<stats.speed);assert.ok(eased.damage<stats.damage);assert.ok(eased.hp<=stats.hp);
 assert.equal(boar.easeBoarEnemy(stats,c.save,'?kidsAdaptive=0'),stats);
 const late=boar.easeBoarEnemy(stats,c.save,40,'');assert.ok(late.hp<=eased.hp);
 assert.equal(boar.easeBoarEnemy(stats,c.save,40,'?kidsAdaptive=0'),stats);assert.match(gameSource,/easeBoarEnemy\(s,save,wave\)/);
});

test('live boar persistence leaves original bytes intact for a damaged adaptive subformat',()=>{
 const save=chain.sanitizeSave({...chain.freshSave(),kidsAdaptive:{v:99,games:{}}});let writes=0;
 const source=gameSource.slice(gameSource.indexOf('function persist(){'),gameSource.indexOf('// ---------- state ----------'));
 const context={save,benchActive:false,CAMPAIGN_ENABLED:false,CAMPAIGN_KEY:'campaignLevelsV1',SAVE_KEY:'boar-island-v1',
  validBoarAdaptive:boar.validBoarAdaptive,readSave:()=>null,localStorage:{setItem(){writes++;}},$:()=>({})};
 runInNewContext(source+';persist();',context);assert.equal(writes,0);assert.equal(boar.boarEase(save,''),0);
 assert.equal(boar.recordBoarOutcome(save,'lose',''),false);
});

test('boar iframe forwards the adaptive rollback flag',async()=>{
 const source=await readFile(url('workout/island/minigames/boar-session.mjs'),'utf8');
 assert.match(source,/\['kidsPatches','kidsLevel','kidsAdaptive'\]/);
});

test('default ski runner consumes reserve shields and URL rollback reproduces unassisted physics',async()=>{
 const {createAlpineRunner}=await import(url('workout/island/minigames/alpine-runner-engine.mjs'));
 const play=(step,search)=>{
  changeSearch(search);const run=createAlpineRunner({seed:'adaptive-check',difficulty:3,kids:false,adaptiveStep:step});
  const initial=run.snapshot();for(let f=0;f<120*90&&run.snapshot().status==='running';f++)run.step(1/120);
  return {initial,last:run.snapshot()};
 };
 const plain=play(0,''),eased=play(1,'');assert.equal(plain.last.status,'crashed');
 assert.equal(eased.initial.adaptiveShields,1);assert.ok(eased.last.distance>plain.last.distance);
 assert.equal(eased.last.adaptiveShields,0);assert.equal(eased.initial.speed,plain.initial.speed);
 for(const search of ['?kidsAdaptive=0','?kidsPatches=0','?kidsLevel=0']){
  const off=play(2,search);assert.equal(off.initial.adaptiveShields,0);assert.equal(off.last.distance,plain.last.distance);assert.equal(off.last.elapsed,plain.last.elapsed);
 }
 changeSearch('');
});

test('optional ski league regenerated rivals use steps one and two; rollback restores exact base AI',async()=>{
 const {leagueBalance}=await import(url('workout/island/minigames/alpine-league-stages.mjs'));
 const base=data.config.minigames.alpineRush,original=leagueBalance(base,30),originalAi=original.levels.at(-1).ai;
 assert.equal(leagueBalance(adaptive.adaptiveBalance('alpineRush',base,0),30),original);
 const one=leagueBalance(adaptive.adaptiveBalance('alpineRush',base,1),30),two=leagueBalance(adaptive.adaptiveBalance('alpineRush',base,2),30);
 one.levels.at(-1).ai.forEach((ai,i)=>assert.ok(ai.speed<originalAi[i].speed));
 two.levels.at(-1).ai.forEach((ai,i)=>assert.ok(ai.speed<one.levels.at(-1).ai[i].speed));
 assert.deepEqual(one.tracks,original.tracks);assert.deepEqual(one.physics,original.physics);
 assert.equal(one.levels.at(-1).targetRank,original.levels.at(-1).targetRank);assert.equal(one.levels.at(-1).winMoney,original.levels.at(-1).winMoney);
 const state={kidsAdaptive:{v:1,games:{alpineRush:{step:2,losses:0,wins:0}}}};
 for(const search of ['?kidsAdaptive=0','?kidsPatches=0','?kidsLevel=0']){
  const balance=adaptive.adaptiveBalance('alpineRush',base,adaptive.easeFor(state,'alpineRush',search));assert.equal(balance,base);assert.deepEqual(leagueBalance(balance,30).levels.at(-1).ai,originalAi);
 }
});
