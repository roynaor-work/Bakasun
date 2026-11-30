import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const repo=process.env.PATCHED_REPO;
if(!repo)throw Error('PATCHED_REPO must point to a clean copy with the patches applied');
const {applyKidsLevel}=await import(pathToFileURL(path.join(repo,'workout/island/minigames/kids-level.mjs')));
const {tuneRacketsSpace}=await import(pathToFileURL(path.join(repo,'workout/island/minigames/kids-rackets-space.mjs')));
const original=()=>JSON.parse(readFileSync(path.join(repo,'workout/island/data/config.json'),'utf8'));
test('both rollback URLs preserve the previous arm',()=>{
 const legacy=original();assert.deepEqual(applyKidsLevel(original(),'?kidsLevel=0'),legacy);
 const previous=applyKidsLevel(original(),'?kidsPatches=0');
 assert.equal(previous.minigames.tennis.levels[29].power,1.02);
 assert.equal(previous.minigames.alienDefense.levels[29].lives,6);
 const tuned=applyKidsLevel(original(),'');
 assert.ok(tuned.minigames.tennis.levels[29].kidsEasy.power<previous.minigames.tennis.levels[29].power);
 assert.ok(tuned.minigames.alienDefense.levels[29].boltSpeed<previous.minigames.alienDefense.levels[29].boltSpeed);
});
test('tuning preserves stages 2 through 5 and keeps late-stage hazards',()=>{
 const games=applyKidsLevel(original(),'?kidsPatches=0').minigames,before=structuredClone(games);
 tuneRacketsSpace(games);
 assert.deepEqual(games.tennis.levels.slice(1,5),before.tennis.levels.slice(1,5));
 assert.deepEqual(games.alienDefense.levels.slice(0,27).filter((_,i)=>i!==9),before.alienDefense.levels.slice(0,27).filter((_,i)=>i!==9));
 assert.ok(games.tennis.levels[29].cornerChance>0);
 assert.ok(games.tennis.levels[29].dropChance>0);
 assert.ok(games.alienDefense.stageBehaviors[29].bulletCap>=8);
 assert.ok(games.alienDefense.levels[29].bossLives>=80);
});
test('applying kids tuning twice never adds another life',()=>{
 const c=applyKidsLevel(original(),''),once=structuredClone(c);applyKidsLevel(c,'');assert.deepEqual(c,once);
});
test('current tennis adapter reaches a deterministic real match result',async()=>{
 const {makeCurrentTennis}=await import('../sim/tennis-current.mjs'),play=await makeCurrentTennis(repo);
 const profile={id:'k9',age:9,reaction:.4,noise:.6,miss:.15};
 const args={config:applyKidsLevel(original(),''),stage:1,seed:11,profile};
 const first=play(args),again=play(args);
 assert.deepEqual(first,again);
 assert.doesNotMatch(first.note,/timeout/);
 assert.ok(first.seconds>0);
 assert.ok(first.hazards>=16);
});
const {createTennis}=await import(pathToFileURL(path.join(repo,'workout/island/minigames/tennis.mjs')));
function receiveProbe(config,{deliberate=false,difficulty='easy'}={}){
 const model=createTennis({config:config.minigames.tennis,stage:30,seed:11,ranks:{speed:5,hit:5,serve:5},difficulty,phoneFixE:true,stopDead:true,playOut:true,returnMeter:true,softDrop:true,receiveChoice:true});
 const s=model.getState();s.server=1;let pressed=false;
 for(let frame=0;frame<1200;frame++){
  const input={};
  if(s.phase==='rally'&&s.ball.lastHitter===1&&s.contact?.side===0){
   s.players[0].x=s.ball.x;s.players[0].z=s.ball.z;
   if(deliberate&&!pressed&&s.contact.eta<=0){input.swing=true;pressed=true;}
  }
  model.update(1/60,input);
  if((s.returnAssists||0)>0||pressed&&s.ball.lastHitter===0)return {assists:s.returnAssists||0,pressed,event:s.event};
 }
 return {assists:s.returnAssists||0,pressed,event:s.event};
}
test('missing-tap return requires the racket at the ball and is gated',()=>{
 assert.ok(receiveProbe(applyKidsLevel(original(),'')).assists>0);
 assert.equal(receiveProbe(applyKidsLevel(original(),'?kidsPatches=0')).assists,0);
});
test('a deliberate stroke receives its own grade without a fallback',()=>{
 const r=receiveProbe(applyKidsLevel(original(),''),{deliberate:true});assert.equal(r.pressed,true);assert.equal(r.assists,0);
});
test('late follow-up leaves normal and hard model trajectories identical',()=>{
 for(const difficulty of ['normal','hard']){
  const before=applyKidsLevel(original(),'?kidsPatches=0').minigames.tennis,after=applyKidsLevel(original(),'').minigames.tennis;
  const args={stage:30,seed:7,ranks:{speed:5,hit:5,serve:5},difficulty,returnMeter:true,softDrop:true,receiveChoice:true};
  const a=createTennis({...args,config:before}),b=createTennis({...args,config:after});
  for(let frame=0;frame<900;frame++){const s=a.getState(),input={serve:s.phase==='serve'?frame%2===0:s.phase==='toss'&&Math.abs(s.serveMeter-.5)<.03};a.update(1/60,input);b.update(1/60,input);}
  assert.deepEqual(a.snapshot(),b.snapshot());
 }
});
test('30 serve-only matches retain a movement requirement',async t=>{
 const {makeCurrentTennis}=await import('../sim/tennis-current.mjs'),play=await makeCurrentTennis(repo,{serveOnly:true});
 const config=applyKidsLevel(original(),''),profile={id:'k7',age:7,reaction:.6,noise:1,miss:.2};let wins=0;
 for(let seed=1;seed<=30;seed++)wins+=play({config,stage:30,seed,profile}).win;
 t.diagnostic(`serve-only stage30: ${wins}/30 wins`);
 assert.ok(wins<=3);
});
const {createAlienModel}=await import(pathToFileURL(path.join(repo,'workout/island/minigames/alien-flight-model.mjs')));
const {seededRandom}=await import(pathToFileURL(path.join(repo,'workout/island/minigames/context.mjs')));
function alienProbe(search,{smallMax=false}={}){
 const config=applyKidsLevel(original(),search).minigames,balance=config.alienDefense;
 if(smallMax)balance.levels[29].lives=1;
 const m=createAlienModel({config,balance,level:30,random:seededRandom(41),roundChoices:false,completion:'waves'});
 m.behavior.shoots=false;m.behavior.diveEverySeconds=0;m.behavior.motion='static';
 m.aliens.forEach(a=>{a.entry=0;a.y=50;a.baseY=50;a.originY=50;});
 return m;
}
function takeAlienHit(m){
 const before=m.lives;
 m.bolts.push({x:m.player.x,y:m.player.y,vx:0,vy:1,mine:false});m.update(1/30,{});
 assert.equal(m.lives,before-1);
}
function clearAlienWave(m){
 const wave=m.wave;m.aliens.length=0;
 for(let frame=0;frame<180&&m.wave===wave;frame++)m.update(1/30,{});
 assert.equal(m.wave,wave+1);
}
test('alien checkpoint repairs only on a cleared wave and the flag restores old health',()=>{
 for(const search of ['', '?kidsPatches=0']){
  const m=alienProbe(search);takeAlienHit(m);
  assert.equal(m.invulnerable,search?1.5:2.4);
  while(m.lives>3){while(m.invulnerable>0)m.update(1/30,{});takeAlienHit(m);}
  assert.equal(m.lives,3);
  // Waiting with the same live wave never repairs a heart.
  for(let frame=0;frame<30;frame++)m.update(1/30,{});
  assert.equal(m.lives,3);clearAlienWave(m);
  assert.equal(m.lives,search?3:4);
 }
});
test('alien checkpoint preserves healthy runs and never exceeds maximum lives',()=>{
 for(const smallMax of [false,true]){
  const m=alienProbe('',{smallMax}),max=m.maxLives;
  clearAlienWave(m);assert.equal(m.lives,max);assert.ok(m.lives<=m.maxLives);
 }
});
test('alien checkpoint allowlist waits for the configured wave',()=>{
 const m=alienProbe('');m.settings.kidsWaveHealthCheckpoints=[4];
 while(m.lives>3){while(m.invulnerable>0)m.update(1/30,{});takeAlienHit(m);}
 clearAlienWave(m);assert.equal(m.wave,2);assert.equal(m.lives,3);
 clearAlienWave(m);assert.equal(m.wave,3);assert.equal(m.lives,3);
 clearAlienWave(m);assert.equal(m.wave,4);assert.equal(m.lives,4);
});
test('alien checkpoint cannot revive a finished loss',()=>{
 const m=alienProbe('');
 while(m.lives>0){while(m.invulnerable>0)m.update(1/30,{});takeAlienHit(m);}
 assert.equal(m.result?.outcome,'lose');const time=m.time;
 m.aliens.length=0;
 for(let frame=0;frame<180;frame++)m.update(1/30,{});
 assert.equal(m.lives,0);assert.equal(m.result.outcome,'lose');assert.equal(m.time,time);
});
