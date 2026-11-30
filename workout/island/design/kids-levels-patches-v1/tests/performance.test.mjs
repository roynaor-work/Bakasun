import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.env.PATCHED_REPO||process.cwd());
const load=p=>import(pathToFileURL(resolve(root,p)));
const config=JSON.parse(readFileSync(resolve(root,'workout/island/data/config.json'),'utf8'));
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
function memoBalance(base){const b=structuredClone(base);Object.defineProperty(b,'headlessMemo',{value:true});return freeze(b);}
test('headless ballistic solver preserves every numeric result across 500 deterministic inputs',async()=>{
 const {navalSolveLaunch}=await load('workout/island/minigames/naval-ballistics.mjs');
 const old=config.minigames.navalDuel,fast=memoBalance(old);let seed=314159;
 const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<500;i++){
  const ship={x:r()*400-100,z:r()*300-150,heading:r()*Math.PI*2},target={x:r()*500+50,z:r()*400-200};
  const options={power:.35+r()*.65,wind:{x:r()*6-3,z:r()*6-3},ammo:[0,1,2,3,4][Math.floor(r()*5)],pressure:1+30*r()};
  assert.deepEqual(navalSolveLaunch(ship,target,options,fast),navalSolveLaunch(ship,target,options,old),`case ${i}`);
 }
});
test('naval headless fast path preserves child inputs and complete snapshots during real combat',async()=>{
 const {createNavalModel}=await load('workout/island/minigames/naval.mjs');
 const {seededRandom}=await load('workout/island/minigames/context.mjs');
 const {kidBot}=await load('tests/helpers/naval-kid-bot.mjs');
 globalThis.location={search:'?kidsPatches=0&kidsAdaptive=0'};
 const old=config.minigames.navalDuel,fast=memoBalance(old),models=[old,fast].map(balance=>createNavalModel({config:{...config.minigames,width:844,height:390},balance,level:25,seed:13,random:seededRandom(13),navalBattle:true,navalHarder:true}));
 const bots=[old,fast].map(balance=>kidBot({seed:13,balance,style:'lockButton'}));
 for(let frame=0;frame<900;frame++){
  const inputs=models.map((m,i)=>bots[i].step(m));assert.deepEqual(inputs[0],inputs[1],`input ${frame}`);
  models.forEach((m,i)=>m.update(1/30,inputs[i]));
  if(frame%30===0||frame===899)assert.deepEqual(models[0].snapshot(),models[1].snapshot(),`frame ${frame}`);
 }
 assert.deepEqual(bots[0].stats,bots[1].stats);
 delete globalThis.location;
});
test('exact racing projection memo preserves car state, events and independent return objects',async()=>{
 const {createRacing}=await load('workout/island/minigames/racing-physics.mjs');
 const make=headlessMemo=>createRacing({stage:13,seed:47,config:{countdown:0,extraRivals:0,headlessMemo}}),a=make(false),b=make(true);
 const p=b.track.project(0,0,0),saved=structuredClone(p);p.x=1e9;p.tangent.x=1e9;p.normal.z=1e9;
 assert.deepEqual(b.track.project(0,0,0),saved);
 for(let frame=0;frame<1200;frame++){
  const input={steer:Math.sin(frame/79)*.65,throttle:1,autoAccelerate:true,brake:frame%240>210,nitro:frame%500>470};
  a.step(1/60,input);b.step(1/60,input);
  if(frame%60===0||frame===1199)assert.deepEqual(a.state,b.state,`frame ${frame}`);
 }
 a.dispose();b.dispose();
});
test('omitting unused basketball replay recording preserves snapshots and ordered events',async()=>{
 const {createHoopsEngine}=await load('workout/island/minigames/hoops-engine.mjs');
 const {initialHoops,matchTeams}=await load('workout/island/minigames/hoops-franchise.mjs');
 const base=config.minigames.streetSlam,clubs=matchTeams(base,initialHoops(base),{stage:1});
 const make=recordReplay=>createHoopsEngine({config:structuredClone(base),seed:1234,teams:structuredClone(clubs.teams),userTeam:0,profile:'quick',difficulty:clubs.difficulty,assist:clubs.assist,autopilot:true,recordReplay});
 const a=make(true),b=make(false);
 for(let frame=0;frame<1200;frame++){
  a.step();b.step();assert.deepEqual(a.drainEvents(),b.drainEvents(),`events ${frame}`);
  if(frame%60===0||frame===1199)assert.deepEqual(a.snapshot(),b.snapshot(),`frame ${frame}`);
 }
 assert.ok(a.replay().length>0);assert.equal(b.replay().length,0);a.dispose();b.dispose();
});
