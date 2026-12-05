// Adaptive ease and boar balance wiring (30/11/2026). Both are OFF by default: `?adaptiveEase=1` turns on the Codex adaptive-difficulty-v1
// state machine for the ten games of its INTEGRATION.md, `?boarBalance=1` turns on the Codex boar-balance-v1 patch for the 40 boar stages.
// The first tests prove that without the flags the output is the one main produced before the wiring (fingerprints taken on c59996e92).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boarFingerprint,alpineFingerprint} from './helpers/adaptive-wire-fingerprint.mjs';
import {adaptiveEaseOn,adaptiveSlot,resetAdaptiveHost,adaptAliens,adaptTennis,adaptRacingStage,adaptNaval,adaptFire,adaptHoops,adaptSoccer,adaptCatch,adaptSkiScale} from '../workout/island/minigames/adaptive-ease.mjs';
import {STORAGE_KEY} from '../workout/island/design/adaptive-difficulty-v1/storage.mjs';
import {applyKidsLevel} from '../workout/island/minigames/kids-level.mjs';
import {BOAR_BALANCE_V1} from '../workout/island/minigames/boar-island/boar-balance-v1.mjs';
import {createAlpineRunner} from '../workout/island/minigames/alpine-runner-engine.mjs';

const island=new URL('../workout/island/',import.meta.url);
const read=path=>readFileSync(new URL(path,island),'utf8');
const config=()=>applyKidsLevel(JSON.parse(read('data/config.json')),'');
function memory(){const values=new Map();return {values,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v))};}
const FLAG_ON='?adaptiveEase=1';

test('default output is unchanged: boar stages and ski runner fingerprints match main before the wiring',()=>{
  assert.equal(boarFingerprint(),'e349309c07bdb73e2bf64039','40 boar stages: difficulty, spawn plan, enemy stats');
  assert.equal(alpineFingerprint(),'74b885193d7f87a823beb37a','ski runner: 6 fixed runs');
  assert.equal(alpineFingerprint(o=>createAlpineRunner({...o,collisionHalfWidthScale:1})),'74b885193d7f87a823beb37a','scale 1 is the engine as it was');
});

test('the flags: off by default, on only with =1, independent of ?kidsLevel',()=>{
  for(const s of ['','?dev=1','?adaptiveEase=0','?adaptiveEase=true','?adaptiveDifficulty=1','?kidsLevel=0','?adaptiveEase=1&adaptiveEase=0'])assert.equal(adaptiveEaseOn(s),false,s);
  for(const s of ['?adaptiveEase=1','?kidsLevel=0&adaptiveEase=1'])assert.equal(adaptiveEaseOn(s),true,s);
  assert.equal(adaptiveEaseOn(),false,'no address (Node, headless tools): off');
  assert.equal(adaptiveSlot('tennis',{search:''}),null);
  assert.equal(adaptiveSlot('tennis',{search:'?kidsLevel=0'}),null);
});

test('without a slot every game helper returns the very balance it received (no copy, no change)',()=>{
  const c=config().minigames;
  assert.equal(adaptAliens(c.alienDefense,null),c.alienDefense);
  assert.equal(adaptTennis(c.tennis,'easy',null),c.tennis);
  const override={laps:2};assert.equal(adaptRacingStage({aiCorner:20},override,null),override);assert.equal(adaptRacingStage({aiCorner:20},undefined,null),undefined);
  assert.equal(adaptNaval(c.navalDuel,5,null),c.navalDuel);
  assert.equal(adaptFire(c.fireRescue,null),c.fireRescue);
  assert.equal(adaptHoops(c.streetSlam,null),c.streetSlam);
  assert.equal(adaptSoccer(c.soccer,'normal',null),c.soccer);
  assert.equal(adaptCatch(c.catchCriminal,3,null),c.catchCriminal);
  assert.equal(adaptSkiScale(null),1);
  assert.equal(adaptSkiScale(undefined),1);
});

test('every session reads the slot only through ctx.adaptive, and the engine keeps its two lines when the flag is off',()=>{
  const engine=read('engine/engine.mjs');
  assert.match(engine,/const adaptive = adaptiveSlot\(id, \{ storage \}\);\n    if \(adaptive\) \{/);
  assert.match(engine,/\} else \{\n    ctx\.finish = raw => finish\(raw\);\n    ctx\.cancel = \(\) => finish\(null, true\);\n    \}/);
  const wired={'tennis-session.mjs':/config:adaptTennis\((?:model)?[Bb]alance,ctx\.difficulty,ctx\.adaptive\)/,'alien-session.mjs':/\.\.\.\(ctx\.adaptive\?\{balance:adaptAliens/,
    'racing-session.mjs':/\.\.\.\(ctx\.adaptive\?\{stage:adaptRacingStage/,'naval.mjs':/\.\.\.\(ctx\.adaptive\?\{balance:adaptNaval/,'fire.mjs':/if\(ctx\.adaptive\)\{session\.balance=adaptFire/,
    'hoops-session.mjs':/matchTeams\(adaptHoops\(balance,ctx\.adaptive\)/,'soccer-session.mjs':/config:context\.drill\?balance:adaptSoccer/,'catch-session6.mjs':/adaptCatch\(\{\.\.\.balance/,
    'alpine-runner-session.mjs':/if \(ctx\.adaptive\) engine = createAlpineRunner/,'boar-session.mjs':/if\(ctx\.adaptive\)bridge\.adaptiveStart=/};
  for(const [file,pattern] of Object.entries(wired)){const text=read('minigames/'+file);assert.match(text,pattern,file);assert.match(text,/adaptive-ease\.mjs\?v=island-v2-20261107-37'|ctx\.adaptive\.raw/,file+' imports with the release tag');}
  const game=read('minigames/boar-island/game.js');
  assert.match(game,/s=adaptiveHpScale===1\?s0:/,'boar spawn keeps the stats object when the scale is 1');
  assert.match(game,/function completeWave\(\)\{\n  adaptiveEnd\(\{won:true,margin:hp\/stats\(save\)\.hp\}\);/);
  assert.match(game,/function defeat\(\)\{adaptiveEnd\(\{won:false\}\);/);
});

test('adaptive ease on: two losses ease one step, two easy wins harden, close win resets, cancel skips, floor and ceiling, own key',()=>{
  resetAdaptiveHost();const storage=memory();
  const play=(id,base,won,margin)=>{const s=adaptiveSlot(id,{search:FLAG_ON,storage});const v=s.value(base);if(margin!==undefined)s.margin(margin);s.end(won,s.readMargin());return v;};
  assert.equal(play('tennis',2,false),2);assert.equal(play('tennis',2,false),2);
  assert.ok(Math.abs(play('tennis',2,true,0)-2*1.09)<1e-12,'two losses: reach x1.09 (tennis: higher = easier)');
  assert.ok(Math.abs(play('navalDuel',10,false)-10)<1e-12);play('navalDuel',10,false);
  assert.ok(Math.abs(play('navalDuel',10,true,.9)-10/1.09)<1e-12,'ships: enemy lives /1.09 (lower = easier)');
  play('navalDuel',10,true,.9);assert.ok(Math.abs(play('navalDuel',10,null)-10)<1e-12,'two easy wins harden back to the stage value');
  const s=adaptiveSlot('soccer',{search:FLAG_ON,storage});s.value(1);s.end(null);
  for(let i=0;i<20;i++)play('alienDefense',1.45,false);
  assert.ok(Math.abs(play('alienDefense',1.45,false)-1.45*1.09**4)<1e-12,'ceiling: four steps');
  for(let i=0;i<30;i++)play('streetSlam',66,true,30);
  assert.ok(Math.abs(play('streetSlam',66,true,30)-66*1.09**4)<1e-9,'two easy wins in a row harden, up to four steps');
  assert.deepEqual([...storage.values.keys()],[STORAGE_KEY],'one key, its own');
  const saved=JSON.parse(storage.values.get(STORAGE_KEY));assert.equal(saved.version,1);assert.equal(saved.games.tennis.step,1);
  assert.ok(!JSON.stringify(saved).match(/name|score|age/i),'only game ids and steps');
  resetAdaptiveHost();
});

test('adaptive ease on: each helper eases only its one value, on a copy',()=>{
  resetAdaptiveHost();const storage=memory();storage.setItem(STORAGE_KEY,JSON.stringify({version:1,games:Object.fromEntries(['alienDefense','tennis','islandRacing','navalDuel','fireRescue','streetSlam','soccer','catchCriminal','alpineRush'].map(id=>[id,{step:1,pending:null}]))}));
  const c=config().minigames,before=JSON.stringify(c),slot=id=>adaptiveSlot(id,{search:FLAG_ON,storage});
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} ~ ${b}`);
  near(adaptAliens(c.alienDefense,slot('alienDefense')).v9.boltSecondsMult,c.alienDefense.v9.boltSecondsMult*1.09);
  near(adaptTennis(c.tennis,'easy',slot('tennis')).difficulties.easy.reach,c.tennis.difficulties.easy.reach*1.09);
  near(adaptRacingStage({aiCorner:20,laps:3},{laps:2},slot('islandRacing')).aiCorner,20/1.09);
  const n=adaptNaval(c.navalDuel,5,slot('navalDuel'));near(n.levels[4].enemyLives,c.navalDuel.levels[4].enemyLives/1.09);assert.equal(n.levels[3],c.navalDuel.levels[3]);
  near(adaptFire(c.fireRescue,slot('fireRescue')).extinguishPerSecond,c.fireRescue.extinguishPerSecond*1.09);
  near(adaptHoops(c.streetSlam,slot('streetSlam')).league.baseLevel,c.streetSlam.league.baseLevel/1.09);
  near(adaptSoccer(c.soccer,'normal',slot('soccer')).difficulties.normal.keeper,c.soccer.difficulties.normal.keeper/1.09);
  near(adaptCatch(c.catchCriminal,3,slot('catchCriminal')).levels[2].radiusScale,(c.catchCriminal.levels[2].radiusScale||1)*1.09);
  near(adaptSkiScale(slot('alpineRush')),1/1.09);
  assert.equal(JSON.stringify(c),before,'the shared config is never changed');
  resetAdaptiveHost();
});

test('the engine hands ctx.adaptive only with the flag, and closes the attempt with the accepted result',async()=>{
  const {loadData}=await import('../workout/island/engine/load-data.mjs');
  const {createEngine}=await import('../workout/island/engine/engine.mjs');
  const base=await loadData(island,async url=>({ok:true,json:async()=>JSON.parse(readFileSync(url,'utf8'))}));
  const make=storage=>{const data={...base,featureFlags:{...base.featureFlags,minigames:true}};const engine=createEngine(data,{storage,now:()=>1000});
    // The real tennis needs a page: keep its record, swap the start for one that hands back the context.
    const real=engine.registry.minigames.get('tennis');engine.registry.minigames.set('tennis',{...real,start:ctx=>({ctx}),onResult:raw=>({outcome:raw.outcome,score:0,money:0,stars:1})});return engine;};
  const saved=globalThis.location;
  try{
    globalThis.location={search:''};resetAdaptiveHost();
    let engine=make(memory()),run=engine.startMinigame('tennis');
    assert.equal(run.ok,true,run.reason);
    assert.equal(run.session.ctx.adaptive,undefined,'flag off: nothing on the context');
    globalThis.location={search:FLAG_ON};resetAdaptiveHost();const storage=memory();engine=make(storage);
    const values=[];for(let i=0;i<3;i++){run=engine.startMinigame('tennis');const ctx=run.session.ctx;assert.ok(ctx.adaptive);values.push(ctx.adaptive.value(2));ctx.adaptive.margin(-3);assert.equal(ctx.finish({outcome:'lose'}).ok,true);}
    assert.deepEqual(values.map(v=>+v.toFixed(4)),[2,2,2.18],'two accepted losses ease the third attempt');
    run=engine.startMinigame('tennis');run.session.ctx.adaptive.value(2);run.session.ctx.cancel();
    assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).games.tennis.pending,'loss','a cancel is not a result');
  }finally{if(saved===undefined)delete globalThis.location;else globalThis.location=saved;resetAdaptiveHost();}
});

test('boar balance: the module is the Codex JSON value for value, and ?boarBalance=1 applies it to the 40 stages',async()=>{
  const json=JSON.parse(read('design/boar-balance-v1/level-patch.json'));
  assert.deepEqual(BOAR_BALANCE_V1.map(r=>({stage:r.stage,difficulty:{...r.difficulty}})),json.levels.map(r=>({stage:r.stage,difficulty:r.difficulty})));
  const saved=globalThis.location;
  try{
    globalThis.location={search:'?boarBalance=1'};
    const on=await import('../workout/island/minigames/boar-island/levels.mjs?boarBalanceOn');
    assert.equal(on.BOAR_BALANCE,true);
    for(const row of json.levels){const level=on.LEVELS[row.stage-1];for(const [k,v] of Object.entries(row.difficulty))assert.equal(level.difficulty[k],v,`stage ${row.stage} ${k}`);
      if(!('bossHp' in row.difficulty))assert.equal(level.difficulty.bossHp,undefined,`stage ${row.stage}: no stale bossHp`);}
    assert.equal(on.LEVELS[20].difficulty.clearBonus,375,'keys the patch does not tune stay');
    assert.equal(on.levelEnemyStats('runner',1).hp,Math.round(on.LEVELS[0].difficulty.hp*(await import('../workout/island/minigames/boar-island/chain.mjs')).enemyStats('runner',1).hp));
    assert.notEqual(boarFingerprint(on.LEVELS,on.levelPlan,on.levelEnemyStats),'e349309c07bdb73e2bf64039');
    assert.equal(on.LEVELS[0].labelHp,1,'the level card keeps its text');
  }finally{if(saved===undefined)delete globalThis.location;else globalThis.location=saved;}
  const session=read('minigames/boar-session.mjs');
  assert.match(session,/get\('boarBalance'\)==='1'\)url\.searchParams\.set\('boarBalance','1'\)/,'the island flag reaches the frame');
});

test('both new modules are in the offline shell',()=>{
  const m=JSON.parse(read('offline-manifest.json'));
  for(const p of ['minigames/adaptive-ease.mjs','design/adaptive-difficulty-v1/storage.mjs','design/adaptive-difficulty-v1/adaptive-difficulty.mjs'])assert.ok(m.shell.includes(p),p);
  const all=new Set([...m.shell,...Object.values(m.games).flat()]);assert.ok(all.has('minigames/boar-island/boar-balance-v1.mjs'),'boar patch module');
});
