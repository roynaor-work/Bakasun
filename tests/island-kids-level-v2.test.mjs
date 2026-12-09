// Kids level v2 (02/12/2026): the Codex package design/kids-levels-patches-v2 wired behind ?kidsLevelV2=1 (off by default).
// Racing stages 15/30, tennis stage 30 (easy), ships stage 15, ski runner stage 3. Without the flag every value is the v25.11 one.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyKidsLevel} from '../workout/island/minigames/kids-level.mjs';
import {createAlpineRunner} from '../workout/island/minigames/alpine-runner-engine.mjs';
import {createRacing} from '../workout/island/minigames/racing-physics.mjs';

const island=new URL('../workout/island/',import.meta.url),file=()=>JSON.parse(readFileSync(new URL('data/config.json',island),'utf8'));
const src=f=>readFileSync(new URL('minigames/'+f,island),'utf8');
function withSearch(search,fn){const had='location' in globalThis,old=globalThis.location;globalThis.location={search};try{return fn();}finally{if(had)globalThis.location=old;else delete globalThis.location;}}

test('ships: only stage 15 base armor changes, only with ?kidsLevelV2=1',()=>{
 const plain=applyKidsLevel(file(),''),off=applyKidsLevel(file(),'?kidsLevelV2=0'),on=applyKidsLevel(file(),'?kidsLevelV2=1');
 assert.deepEqual(off,plain);assert.deepEqual(applyKidsLevel(file(),'?kidsLevelV2=yes'),plain);
 assert.equal(plain.minigames.navalDuel.levels[14].base.armor,.55);assert.equal(on.minigames.navalDuel.levels[14].base.armor,.38);
 const a=structuredClone(on);a.minigames.navalDuel.levels[14].base.armor=.55;assert.deepEqual(a,plain,'nothing else moves');
 assert.deepEqual(applyKidsLevel(file(),'?kidsLevel=0&kidsLevelV2=1'),file(),'kidsLevel=0 still wins: the raw file');
});

function skiTrace(difficulty,seed){
 const run=createAlpineRunner({seed:'v2-'+seed,difficulty,kids:true}),acts=['left','right','jump','slide'];let s=seed*97+difficulty;const R=()=>((s=(s*1664525+1013904223)>>>0)/2**32);
 const out=[];for(let i=0;i<1800;i++){if(R()<.04)run.command(acts[Math.floor(R()*4)]);run.step(1/60);if(i%30===0)out.push(JSON.stringify(run.snapshot()));}return out;
}
test('ski runner: stage 3 only, only with the flag',()=>{
 for(const d of [1,2,3])for(const seed of [1,2,3]){
  const plain=skiTrace(d,seed);
  assert.deepEqual(withSearch('?kidsLevelV2=0',()=>skiTrace(d,seed)),plain,`stage ${d} seed ${seed}: flag 0 = no flag`);
  if(d<3)assert.deepEqual(withSearch('?kidsLevelV2=1',()=>skiTrace(d,seed)),plain,`stage ${d} seed ${seed}: untouched`);
 }
 const differs=[1,2,3,4,5,6].some(seed=>JSON.stringify(withSearch('?kidsLevelV2=1',()=>skiTrace(3,seed)))!==JSON.stringify(skiTrace(3,seed)));
 assert.ok(differs,'stage 3 with the flag plays differently on at least one seed');
 const e=src('alpine-runner-engine.mjs');
 assert.match(e,/const tunedStage = difficulty === 3 && new URLSearchParams\(levelSearch\(globalThis\.location\?\.search \?\? ''\)\)\.get\('kidsLevelV2'\) === '1';/); // v25.18: levelSearch = the same string without ?kidsPrivacy=1
 assert.match(e,/tunedStage \? 0 : physics\.playerHalfLengthM/);assert.match(e,/tunedStage \? 0 : physics\.longitudinalClearanceM/);assert.match(e,/tunedStage \? \.1 : \.38/);
});

test('racing: the model reads stage.playerLateralAccel, default LAT_CAP = 44 (same race without it)',()=>{
 const run=stage=>{const m=createRacing({stage:15,seed:3,config:{feel:true,tight:28,...(stage?{stage}:{})}});const t=[];for(let i=0;i<1800;i++){const s=m.step(1/60,{steer:Math.sin(i/70)});if(i%60===0)t.push(JSON.stringify(s.player??s.cars?.[0]??s.phase));}return t;};
 assert.deepEqual(run({playerLateralAccel:44}),run(null),'44 is the old constant');
 const s=src('racing-session.mjs');
 assert.match(s,/const kidsV2Stage=!ctx\.league&&kidsV2Query\.get\('kidsLevelV2'\)==='1'\?Number\(ctx\.level\):0;/);
 assert.match(s,/"15":\{"aiSpeed":33\.55,"aiCorner":22\.4,"playerSpeed":33\.0,"playerLateralAccel":65\.0\},"30":\{"aiSpeed":34\.0,"aiCorner":22\.5,"playerSpeed":35\.0,"playerLateralAccel":62\.0\}/);
 assert.match(s,/ctx\.league\?\.stageOverride\?\?kidsV2Pace,ctx\.adaptive\)\}:kidsV2Pace\?\{stage:kidsV2Pace\}:\{\}\)/);
 assert.match(s,/\.\.\.\(kidsV2Tight&&v247\.tight&&!kidsV2Query\.has\('racingTightA'\)\?\{tight:kidsV2Tight\}:\{\}\)/);
});

test('tennis: stage 30 on easy only, the model gets the tuned row, the view keeps the original balance',()=>{
 const s=src('tennis-session.mjs');
 assert.match(s,/const tuneStage30 = ctx\.level === 30 && ctx\.difficulty === 'easy' &&\s*new URLSearchParams\(levelSearch\(globalThis\.location\?\.search \|\| ''\)\)\.get\('kidsLevelV2'\) === '1';/); // v25.18
 assert.match(s,/rallyPace: 0\.77, netChance: 0\.17, accuracy: 0\.8,/);
 assert.match(s,/config:adaptTennis\(modelBalance,ctx\.difficulty,ctx\.adaptive\)/);
 assert.match(s,/viewConfig=\{\.\.\.balance,/,'the view still reads the untouched balance');
 const t=file().minigames.tennis.levels.find(l=>l.stage===30);assert.deepEqual([t.rallyPace,t.netChance,t.accuracy],[1.1,.42,.985],'the base values the package replaces');
});
