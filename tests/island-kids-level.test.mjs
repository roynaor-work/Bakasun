// Kids level (28/11/2026): the ?kidsLevel=0 switch, the values it changes, and the child bots' targets on the games that play fast
// enough headless for a test (aliens, fire, tennis, ski). Ships, racing, basketball and soccer take minutes per stage: their numbers
// come from workout/island/tools/kids-level-sim.mjs (the session report), and only their values are pinned here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyKidsLevel,kidsLevelEnabled,adaptiveEase,KIDS_TUNING,KIDS_TUNING_RED,KIDS_RED,KIDS_SKI,KIDS_RACING,KIDS_RACING_RED} from '../workout/island/minigames/kids-level.mjs';
import {measure} from '../workout/island/tools/kids-level-sim.mjs';
import {PROFILES} from '../workout/island/tools/kids-level-bots.mjs';
import {createAlpineRunner} from '../workout/island/minigames/alpine-runner-engine.mjs';
import {createLeague,raceSetup} from '../workout/island/minigames/racing-league.mjs';

const island=new URL('../workout/island/',import.meta.url),file=()=>JSON.parse(readFileSync(new URL('data/config.json',island),'utf8'));

test('the flag: on by default, ?kidsLevel=0 turns every change off',()=>{
 assert.equal(kidsLevelEnabled(''),true);assert.equal(kidsLevelEnabled('?dev=1'),true);assert.equal(kidsLevelEnabled('?kidsLevel=1'),true);
 assert.equal(kidsLevelEnabled('?kidsLevel=0'),false);assert.equal(kidsLevelEnabled('?dev=1&kidsLevel=0'),false);
 const off=applyKidsLevel(file(),'?kidsLevel=0');assert.deepEqual(off,file(),'with the flag off the config is the file, value for value');
 const on=applyKidsLevel(file(),'');assert.equal(on.minigames.kidsLevel,1);
 const again=structuredClone(on);assert.deepEqual(applyKidsLevel(on,''),again,'applying twice changes nothing more');
});

test('the changes are the measured ones, only in the games that asked for them',()=>{
 const before=file().minigames,after=applyKidsLevel(file(),'').minigames;
 assert.deepEqual(Object.keys(KIDS_TUNING).sort(),['alienDefense','fireRescue','navalDuel','streetSlam','tennis']);
 assert.deepEqual(Object.keys(KIDS_TUNING_RED).sort(),['alienDefense','navalDuel','streetSlam','tennis'],'the second pass (29/11) touches only these');
 for(const id of ['soccer','catchCriminal','islandRacing','alpineRush','boarDefense'])assert.deepEqual(after[id],before[id],id+' is not touched in the config');
 // Aliens: two more hits to take on stages 1-10 and one more after, less fire; the aliens' own hit points stay.
 after.alienDefense.levels.forEach((l,i)=>{const b=before.alienDefense.levels[i];assert.equal(l.lives,b.lives+(i<10?2:1)+(KIDS_RED.alienExtraLives[i+1]||0),`stage ${i+1} lives`);assert.deepEqual({...l,lives:0},{...b,lives:0});});
 assert.ok(after.alienDefense.v9.boltSecondsMult>before.alienDefense.v9.boltSecondsMult);assert.equal(after.alienDefense.v9.hpBase,before.alienDefense.v9.hpBase);assert.equal(after.alienDefense.v9.livesAdd,before.alienDefense.v9.livesAdd);
 // Ships: only the two bases nobody finished.
 // 29/11 (KIDS_RED.naval*): stage 15's ships and stages 21-30's ships take fewer hits; everything else in those stages stays.
 for(let i=0;i<30;i++){const a=after.navalDuel.levels[i],b=before.navalDuel.levels[i],lives=i===14?KIDS_RED.naval15Lives:i>=20?KIDS_RED.navalLateLives:1;
  assert.ok(Math.abs(a.enemyLives-b.enemyLives*lives)<.01,`stage ${i+1} enemy lives`);
  if(i===14||i===24){assert.ok(a.base.armor<b.base.armor,`stage ${i+1} base`);assert.deepEqual({...a,base:null,enemyLives:0},{...b,base:null,enemyLives:0});}else assert.deepEqual({...a,enemyLives:0},{...b,enemyLives:0},`stage ${i+1}`);}
 // Fire: more clock on stages 2-10, the rest as written.
 after.fireRescue.levels.forEach((l,i)=>{const b=before.fireRescue.levels[i];if(i>=1&&i<=9){assert.ok(l.seconds>b.seconds&&l.seconds<=b.seconds*1.31,`stage ${i+1}`);}else assert.equal(l.seconds,b.seconds);assert.deepEqual({...l,seconds:0},{...b,seconds:0});});
 // Tennis: stage 1 keeps its speed, the climb is gentler and still a climb; normal and hard keep their factors.
 const ta=after.tennis,tb=before.tennis;assert.equal(ta.levels[0].speed,tb.levels[0].speed);
 for(let i=1;i<30;i++){assert.ok(ta.levels[i].speed<tb.levels[i].speed);assert.ok(ta.levels[i].speed>ta.levels[i-1].speed,'still harder stage by stage');assert.ok(ta.levels[i].missChance<=ta.levels[i-1].missChance+1e-9);}
 assert.deepEqual(ta.difficulties.normal,tb.difficulties.normal);assert.deepEqual(ta.difficulties.hard,tb.difficulties.hard);assert.ok(ta.difficulties.easy.miss>tb.difficulties.easy.miss);assert.equal(ta.difficulties.easy.reach,KIDS_RED.tennisEasyReach);assert.ok(KIDS_RED.tennisEasyReach<=3,'a reach a racket can still show');
 // Basketball: weaker rivals, a wider release window; easy and hard keep their computer.
 const ha=after.streetSlam,hb=before.streetSlam,rival=(l,s)=>l.baseLevel+l.stageLevel*(s-1);assert.ok(ha.league.baseLevel<hb.league.baseLevel&&ha.league.stageLevel>0);
 // 29/11 (KIDS_RED.hoopsLeague): the rivals start lower and still climb; at stage 30 they are as strong as the first pass made them (66 + .4/stage)
 for(let s=1;s<30;s++)assert.ok(rival(ha.league,s)<=rival(hb.league,s)-1&&rival(ha.league,s+1)>rival(ha.league,s),`stage ${s}`);assert.ok(Math.abs(rival(ha.league,30)-(66+.4*29))<.5);
 assert.ok(ha.shot.window>hb.shot.window&&ha.shot.window<=.4);assert.deepEqual(ha.ai.difficulty.easy,hb.ai.difficulty.easy);assert.deepEqual(ha.ai.difficulty.hard,hb.ai.difficulty.hard);
 assert.equal(ha.league.userLevel,hb.league.userLevel,'the child\'s own team is not rewritten (it lives in the save)');
});

test('the app applies it once, where the config is decoded',()=>{
 const load=readFileSync(new URL('engine/load-data.mjs',island),'utf8');
 assert.match(load,/import \{ applyKidsLevel \} from '\.\.\/minigames\/kids-level\.mjs\?v=island-v2-20261107-28'/);assert.match(load,/if \(typeof globalThis\.location === 'object'\) applyKidsLevel\(data\.config\);/);
 const manifest=JSON.parse(readFileSync(new URL('offline-manifest.json',island),'utf8'));assert.ok(JSON.stringify(manifest).includes('minigames/kids-level.mjs'),'the module is in the offline shell');
});

test('ski: stages 1 and 2 start with the shield on, stage 3 and a headless engine do not',()=>{
 assert.deepEqual([...KIDS_SKI.startShield],[true,true,false]);
 for(const [d,want] of [[1,true],[2,true],[3,false]])assert.equal(createAlpineRunner({seed:'k',difficulty:d,kids:true}).snapshot().powerups.shield,want,'stage '+d);
 for(const d of [1,2,3]){assert.equal(createAlpineRunner({seed:'k',difficulty:d,kids:false}).snapshot().powerups.shield,false);assert.equal(createAlpineRunner({seed:'k',difficulty:d}).snapshot().powerups.shield,false,'no address, no change');}
 const on=createAlpineRunner({seed:'k',difficulty:1,kids:true}).snapshot(),off=createAlpineRunner({seed:'k',difficulty:1,kids:false}).snapshot();
 assert.equal(on.speed,off.speed);assert.deepEqual(on.nextEvents,off.nextEvents,'the course and the speed are the same');
});

test('racing: the computer drivers corner slower in seasons 1 to 3 only, and only with the flag',()=>{
 assert.deepEqual([...KIDS_RACING.corner],[.78,KIDS_RACING_RED.season2,KIDS_RACING_RED.season3,1,1]);assert.ok(KIDS_RACING_RED.season2<.82&&KIDS_RACING_RED.season3<1,'29/11: seasons 2 and 3 eased further');
 for(const season of [1,2,3,5]){const L=createLeague();L.season=season;const plain=raceSetup(L),off=raceSetup(L,{kids:false}),on=raceSetup(L,{kids:true});
  assert.deepEqual(plain,off,'a headless call keeps the calibrated league');
  const ratio=on.stageOverride.aiCorner/off.stageOverride.aiCorner;assert.ok(Math.abs(ratio-KIDS_RACING.corner[season-1])<2e-3,`season ${season}: x${ratio}`);
  assert.deepEqual({...on,stageOverride:{...on.stageOverride,aiCorner:0}},{...off,stageOverride:{...off.stageOverride,aiCorner:0}},'nothing else moves');}
});

test('the adaptive step: two losses in a row ease one step, three wins take one back, never past the limits',()=>{
 assert.equal(adaptiveEase(0,[]),0);assert.equal(adaptiveEase(0,[false]),0);assert.equal(adaptiveEase(0,[true,false]),0);
 assert.equal(adaptiveEase(0,[false,false]),1);assert.equal(adaptiveEase(1,[false,false,false]),2);assert.equal(adaptiveEase(2,[false,false]),2,'at most two steps');
 assert.equal(adaptiveEase(2,[true,true,true]),1);assert.equal(adaptiveEase(1,[false,true,true,true]),0);assert.equal(adaptiveEase(0,[true,true,true]),0);
 assert.equal(adaptiveEase(1,[true,true]),1);assert.equal(adaptiveEase(5,[true]),2);assert.equal(adaptiveEase(-3,[false]),0);
});

test('the child bots are not perfect players',()=>{
 assert.deepEqual(Object.keys(PROFILES),['k7','k9','k12']);
 assert.equal(PROFILES.k7.reaction,.6);assert.equal(PROFILES.k9.reaction,.4);assert.equal(PROFILES.k12.reaction,.25);
 for(const p of Object.values(PROFILES)){assert.ok(p.miss>=.1&&p.miss<=.2,'10 to 20 percent of the taps are lost');assert.ok(p.noise>0);}
});

// The targets (Roy's brief): a seven-year-old finishes stage 1 in at least 80% of the first tries and early stages in 60% or more; late
// stages stay a challenge. The runs are seeded, so the numbers repeat.
test('targets, ski: stage 1 at least 80% and stage 2 at least 60% for a seven-year-old; the last stage stays hard',async()=>{
 const s1=await measure('ski',1,'k7',true,40),s2=await measure('ski',2,'k7',true,40),s3=await measure('ski',3,'k12',true,40),old=await measure('ski',2,'k7',false,40);
 assert.ok(s1.win>=80,`stage 1: ${s1.win}%`);assert.ok(s2.win>=60,`stage 2: ${s2.win}%`);assert.ok(old.win<s2.win,`without the change stage 2 was ${old.win}%`);
 assert.ok(s3.win>=30&&s3.win<=70,`stage 3 for a twelve-year-old: ${s3.win}%`);
});

test('targets, tennis (easy): a seven-year-old wins stage 1 in 80% and stage 5 in 60% of the matches; stage 30 is still a challenge at twelve',async()=>{
 const s1=await measure('tennis',1,'k7',true,16),s5=await measure('tennis',5,'k7',true,16),old5=await measure('tennis',5,'k7',false,16),k12=await measure('tennis',1,'k12',true,12),late=await measure('tennis',30,'k12',true,16),oldLate=await measure('tennis',30,'k12',false,16);
 assert.ok(s1.win>=80,`stage 1: ${s1.win}%`);assert.ok(s5.win>=60,`stage 5: ${s5.win}%`);assert.ok(old5.win<=40,`before: ${old5.win}%`);assert.ok(k12.win>=90);
 assert.ok(late.win>=40&&late.win<=80,`stage 30 at twelve: ${late.win}%`);assert.ok(oldLate.win<=15,`before: ${oldLate.win}%`);
 // 29/11: the longer reach on "easy" (KIDS_RED.tennisEasyReach) brings stage 25 at seven from 0-7% to 30% or more; twelve stays under 90%.
 const late7=await measure('tennis',25,'k7',true,16),late12=await measure('tennis',25,'k12',true,16);
 assert.ok(late7.win>=30,`stage 25 at seven: ${late7.win}%`);assert.ok(late12.win<90,`stage 25 at twelve: ${late12.win}%`);
});

test('targets, fire: a seven-year-old that bought nothing still finishes stage 2',async()=>{
 process.env.KIDS_FIRE_NOGEAR='1';
 try{const on=await measure('fire',2,'k7',true,6),off=await measure('fire',2,'k7',false,6),first=await measure('fire',1,'k7',true,6);
  assert.ok(first.win>=80);assert.ok(on.win>=60,`stage 2: ${on.win}%`);assert.ok(off.win<=20,`before: ${off.win}%`);}
 finally{delete process.env.KIDS_FIRE_NOGEAR;}
});

test('targets, aliens: a seven-year-old clears stages 1 and 2 in most first tries',async()=>{
 const s1=await measure('aliens',1,'k7',true,8),s2=await measure('aliens',2,'k7',true,8),old=await measure('aliens',2,'k7',false,8);
 assert.ok(s1.win>=75,`stage 1: ${s1.win}%`);assert.ok(s2.win>=75,`stage 2: ${s2.win}%`);assert.ok(old.win<s2.win,`before: ${old.win}%`);
 // 29/11 (KIDS_RED.alienExtraLives): the first five-kind boss, stage 10, at seven 13% of 8 without the kids level, 40% or more with it.
 const s10=await measure('aliens',10,'k7',true,8),old10=await measure('aliens',10,'k7',false,8);assert.ok(s10.win>=40,`stage 10: ${s10.win}%`);assert.ok(old10.win<=25,`before: ${old10.win}%`);
});

// ---- Boars / farm defence (29/11/2026): the headless model of game.js and the eased late stages -----------------------------------------
import {BOAR_RULES,playBoarStage,boarGear} from '../workout/island/tools/boar-kid-model.mjs';
import {levelEnemyStats,kidsEase} from '../workout/island/minigames/boar-island/levels.mjs';

test('boars model: every rule it re-states is still the one game.js runs',()=>{
 const game=readFileSync(new URL('minigames/boar-island/game.js',island),'utf8'),R=BOAR_RULES,d=v=>String(v).replace(/^(-?)0\./,'$1.');
 const r=([a,b])=>`rand(${d(a)},${d(b)})`,pairs=[
  ['mortar',`kind==='mortar'?${r(R.stopZ.mortar)}`],['drone',`kind==='drone'?${r(R.stopZ.drone)}`],['shark',`kind==='shark'?${r(R.stopZ.shark)}`],['manta',`kind==='manta'?${r(R.stopZ.manta)}`],
  ['crab',`kind==='crab'?${r(R.stopZ.crab)}`],['king',`kind==='king'?${R.stopZ.king[0]}`],['turtle',`kind==='turtle'?${R.stopZ.turtle[0]}`],['leviathan',`kind==='leviathan'?${R.stopZ.leviathan[0]}`],
  ['hive',`e.stopZ=${R.stopZ.hive[0]}`],['ground',`:${r(R.stopZ.ground)}`],['spawn',r(R.spawnZ)],['boss entry',`${R.bossZ}:`],['raft','shoreZ(pos.x)-5'],
  ['first attack',`attack:${R.firstAttack}`],['first fire',`fireTimer:${r(R.firstFire)}`],['melee',`e.attack=${r(R.melee)}`],['king melee',`e.attack=${R.kingMelee}`],['turtle melee',`e.attack=${R.turtleMelee}`],
  ['mortar fire',`e.fireTimer=${r(R.mortarEvery)}`],['drone fire',`e.fireTimer=${r(R.droneEvery)}`],['crab fire',`e.fireTimer=${r(R.crabEvery)}`],['king shells',`e.fireTimer=${r(R.kingShell)}`],
  ['king shell damage',`launchShell(tmp.clone(),'shell',${R.kingShellDamage})`],['hive bomb',`e.fireTimer=${r(R.hiveBomb)}`],['hive spawn',`e.spawnTimer=e.rage?${R.hiveSpawn[1]}:${R.hiveSpawn[0]}`],['hive drones',`e.rage?${R.hiveDrones[1]}:${R.hiveDrones[0]}`],
  ['turtle shell',`t.timer=${r(R.turtleShell)}`],['turtle shell damage',`e.damage*${d(R.turtleShellShare)}`],['turret hp',`t.hp=t.maxHp=e.maxHp*${d(R.turretShare)}`],
  ['shark torpedo',`e.st>${R.sharkTorpedoAt}&&!e.fired`],['shark surface',`e.st>${R.sharkSurface}`],['shark dive',`e.st>${R.sharkDive}`],['manta mark',`e.st>${R.mantaMark.toFixed(1)}`],['manta dive',`${R.mantaDive}*slow*dt`],
  ['leviathan rise',`e.st>${R.levRise}`],['leviathan surface',`e.rage?${R.levSurface[1]}:${R.levSurface[0]}`],['leviathan dive',`e.st>${R.levDive}`],['leviathan cruise',`e.rage?${R.levCruise[1].toFixed(1)}:${R.levCruise[0]}`],
  ['frozen',`const slow=frozen?${d(R.frozen)}:1`],['shells frozen',`frostTimer>0?${d(R.shellFrozen)}:1`],['last stand',`stats(save).hp*${d(R.lastStand)}`],
  ['rocket',`p.st.rocket*${d(R.rocketShare)}`],['missiles',`i<${R.rocketMissiles};i++)later(`],['fury',`furyTimer=${R.furyTime}`],['fury kill',`(perk==='charge'?16:${R.furyKill})`],['fury hit',`(perk==='charge'?2.4:${R.furyHit})`],
  ['clear',`clearTimer=${R.clearDelay}`],['shell flight',"type==='torpedo'?dist/15:type==='bomb'?2.2+dist/90:2.6+dist/80"]];
 for(const [name,text] of pairs)assert.ok(game.includes(text),`${name}: game.js no longer has "${text}"`);
});

test('boars: the late stages are eased only with the kids level, inside the frame, and ?kidsLevel=0 reaches the frame',()=>{
 assert.equal(kidsEase(35,false),1);assert.equal(kidsEase(1,true),1);assert.equal(kidsEase(35,true),KIDS_RED.boarEase[35]);
 for(const [stage,m] of Object.entries(KIDS_RED.boarEase)){assert.ok((Number(stage)>=18||Number(stage)===6)&&m>=.45&&m<1,`stage ${stage}: x${m}`);
  for(const kind of ['scout','shark','leviathan','turtle']){const off=levelEnemyStats(kind,+stage,{kids:false}),on=levelEnemyStats(kind,+stage,{kids:true});
   assert.ok(on.hp<off.hp&&on.damage<=off.damage,`stage ${stage} ${kind}`);assert.equal(on.speed,off.speed);assert.equal(on.reward,off.reward,'the coins stay');}}
 for(let s=1;s<=17;s++)if(s!==6)assert.deepEqual(levelEnemyStats('heavy',s,{kids:true}),levelEnemyStats('heavy',s,{kids:false}),`stage ${s} as written`);
 assert.deepEqual(levelEnemyStats('king',25),levelEnemyStats('king',25,{kids:false}),'a headless call (no address) keeps the stage as written');
 const session=readFileSync(new URL('minigames/boar-session.mjs',island),'utf8');assert.match(session,/get\('kidsLevel'\)==='0'\)url\.searchParams\.set\('kidsLevel','0'\)/);
 assert.match(readFileSync(new URL('minigames/boar-island/levels.mjs',island),'utf8'),/from '\.\.\/kids-level\.mjs\?v=island-v2-20261107-28'/);
});

test('targets, boars (model): stage 1 for a seven-year-old, and a twelve-year-old can win the eased late stages without them turning trivial',()=>{
 const win=(stage,p,kids,n=12)=>{let w=0;for(let seed=1;seed<=n;seed++)w+=playBoarStage({stage,seed,profile:PROFILES[p],gear:boarGear(stage),kids}).win?1:0;return Math.round(100*w/n);};
 assert.ok(win(1,'k7',true)>=80,'stage 1 at seven');assert.ok(win(5,'k7',true)>=60,'stage 5 at seven');
 for(const stage of [20,30,40]){const on=win(stage,'k12',true),off=win(stage,'k12',false);assert.ok(on>=40&&on<=90,`stage ${stage} at twelve: ${on}%`);assert.ok(off<=20,`before: ${off}%`);}
});
