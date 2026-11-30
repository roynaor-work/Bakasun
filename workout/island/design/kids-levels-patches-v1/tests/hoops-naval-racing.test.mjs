import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.env.PATCHED_REPO||process.cwd());
const mod=p=>import(pathToFileURL(resolve(root,'workout/island',p)));
const [{applyKidsLevel},{matchTeams,initialHoops},{raceSetup,createLeague},{navalCampaignStage},{navalBattleCampaign},{navalHarderCampaign}]=await Promise.all([
 mod('minigames/kids-level.mjs'),mod('minigames/hoops-franchise.mjs'),mod('minigames/racing-league.mjs'),mod('minigames/naval-campaign.mjs'),mod('minigames/naval-battle.mjs'),mod('minigames/naval-harder.mjs')]);
const config=search=>applyKidsLevel(JSON.parse(readFileSync(resolve(root,'workout/island/data/config.json'),'utf8')),search).minigames;
const old=config('?kidsPatches=0'),next=config('');

test('opening basketball help expires before the later ladder',()=>{
 const clubs=(c,stage)=>matchTeams(c,initialHoops(c),{stage});
 const ratings=c=>c.teams[1].players.map(p=>p.ratings);
 assert.notDeepEqual(ratings(clubs(next.streetSlam,1)),ratings(clubs(old.streetSlam,1)));
 for(const stage of [3,4,6,15,25])assert.deepEqual(ratings(clubs(next.streetSlam,stage)),ratings(clubs(old.streetSlam,stage)));
 assert.deepEqual(clubs(next.streetSlam,1).teams[0],clubs(old.streetSlam,1).teams[0]);
 assert.notDeepEqual(ratings(clubs(next.streetSlam,30)),ratings(clubs(old.streetSlam,30)));
 assert.equal(clubs(next.streetSlam,30).assist,clubs(old.streetSlam,30).assist);
 assert.ok(clubs(next.streetSlam,30).qualityAssist>clubs(old.streetSlam,30).qualityAssist);
 assert.equal(clubs(next.streetSlam,25).assist,clubs(old.streetSlam,25).assist);
});

test('naval campaigns preserve objectives and fleet while shortening work and clock',()=>{
 const campaign=(balance,stage)=>navalHarderCampaign(navalBattleCampaign(navalCampaignStage(balance,stage,1),balance,stage),balance,stage);
 for(const stage of [25,30]){
  const a=campaign(old.navalDuel,stage),b=campaign(next.navalDuel,stage);
  assert.deepEqual(a.fleet,b.fleet);assert.deepEqual(a.mission,b.mission);
  assert.equal(a.settings.winMoney,b.settings.winMoney);assert.equal(a.settings.winParts,b.settings.winParts);
  assert.ok(b.settings.enemyLives<a.settings.enemyLives);assert.ok(b.settings.seconds<a.settings.seconds);
  assert.ok(b.battle.enemyDamageScale>a.battle.enemyDamageScale);
  assert.equal(b.settings.lives,a.settings.lives);
 }
 for(const stage of [1,5,20,29])assert.deepEqual(campaign(next.navalDuel,stage),campaign(old.navalDuel,stage));
});

test('season 2 live setup takes the same explicit URL arm as the bot',()=>{
 const league=createLeague();league.season=2;
 const a=raceSetup(league,{kids:true,search:'?kidsPatches=0'}),b=raceSetup(league,{kids:true,search:''});
 assert.ok(b.stageOverride.aiCorner<a.stageOverride.aiCorner);
 assert.deepEqual(b.drivers.map(d=>d.name),a.drivers.map(d=>d.name));
 assert.ok(b.drivers.every((d,i)=>d.rating<a.drivers[i].rating));
 assert.deepEqual({...b,drivers:a.drivers,stageOverride:{...b.stageOverride,aiCorner:a.stageOverride.aiCorner}},a);
 for(const search of ['?kidsPatches=0','?kidsLevel=0'])assert.deepEqual(raceSetup(league,{kids:true,search}),a);
 assert.deepEqual(raceSetup(league,{kids:false,search:''}),raceSetup(league,{kids:false,search:'?kidsPatches=0'}));
});

test('racing session and headless bot share current physics options',async()=>{
 const {racingRuntimeConfig}=await mod('minigames/racing-runtime-config.mjs');
 const c=racingRuntimeConfig({equipment:{engine:1.06},league:{drivers:[],stageOverride:{laps:3},extraRivals:0}},{search:'',countdown:0});
 assert.equal(c.walls,false);assert.equal(c.offTrack.soft,7);assert.equal(c.recover,'v24');assert.equal(c.noseTail,true);
 assert.equal(c.pit,true);assert.equal(c.pitAuto,true);assert.equal(c.pitSeq,true);assert.equal(c.countdown,0);
 assert.equal(c.extraRivals,0);assert.equal(c.equipment.engine,1.06);assert.equal(c.stage.laps,3);
 const old=racingRuntimeConfig({},{search:'?racingWalls=1&racingOffTrack=0&racingPit=0&racingContact=old'});
 assert.equal(old.walls,true);assert.equal(old.offTrack,false);assert.equal(old.pit,false);assert.equal(old.noseTail,false);
 for(const file of ['minigames/racing-session.mjs','tools/kids-level-bots.mjs']){
  const text=readFileSync(resolve(root,'workout/island',file),'utf8');assert.match(text,/config:racingRuntimeConfig\(/);
 }
});

test('ordinary adaptive races retain their resolved stage override',async()=>{
 const {racingRuntimeConfig}=await mod('minigames/racing-runtime-config.mjs');
 const stage={id:4,laps:3,aiCorner:11.7};
 assert.deepEqual(racingRuntimeConfig({adaptiveRace:stage},{search:''}).stage,stage);
});

test('late timing refund preserves grading order and perfect releases',async()=>{
 const {kidsShotQuality}=await mod('minigames/kids-patches-sports.mjs');
 let previous=-1;
 for(let i=0;i<=100;i++){
  const quality=i/100,eased=kidsShotQuality(quality,.6);
  assert.equal(kidsShotQuality(quality,0),quality);
  assert.ok(eased>=quality&&eased<=1);assert.ok(eased>=previous);previous=eased;
 }
 assert.equal(kidsShotQuality(1,.6),1);
 assert.ok(kidsShotQuality(.3,.6)-.3>kidsShotQuality(.8,.6)-.8);
 for(const [file,pattern] of [
  ['minigames/hoops-engine.mjs',/kidsShotQuality\(quality,C\.shot\.kidsWeakAssist/],
  ['minigames/hoops-session.mjs',/kidsWeakAssist:setup\.qualityAssist/],
  ['tools/hoops-v250-sim.mjs',/kidsWeakAssist:clubs\.qualityAssist/]]){
  assert.match(readFileSync(resolve(root,'workout/island',file),'utf8'),pattern);
 }
});

test('actual shot chance eases human timing, preserves perfect and AI releases',async()=>{
 const {createHoopsEngine}=await mod('minigames/hoops-engine.mjs');
 function chance(quality,ease,human=true){
  const c=structuredClone(old.streetSlam);if(ease!==undefined)c.shot.kidsWeakAssist=ease;
  const setup=matchTeams(c,initialHoops(c),{stage:30});
  const e=createHoopsEngine({config:c,teams:setup.teams,seed:91,profile:'quick',difficulty:setup.difficulty,assist:setup.assist});
  const api=e.debug.api,p=api.onCourt(0)[0],side=api.side(0),rim=e.court.rim(side);
  e.debug.setPhase('live');e.debug.give(p.id);e.debug.place(p.id,rim.x-side*5,0);
  for(const defender of api.onCourt(1))e.debug.place(defender.id,-rim.x,6);
  assert.equal(api.startShot(p,human),true);p.shot.quality=quality;p.shot.releaseAt=0;p.actT=c.shot.minHold+.01;
  e.step();const value=e.debug.state.ball.shot?.pr;e.dispose();assert.equal(typeof value,'number');return value;
 }
 for(const quality of [0,.3,.6,1]){
  assert.equal(chance(quality,0),chance(quality,undefined));
  assert.equal(chance(quality,.6,false),chance(quality,0,false));
 }
 assert.ok(chance(.3,.6)>chance(.3,0));assert.equal(chance(1,.6),chance(1,0));
 const chances=[0,.3,.6,1].map(q=>chance(q,.6));
 for(let i=1;i<chances.length;i++)assert.ok(chances[i]>=chances[i-1]);
});

test('recorded paired runs satisfy the numerical targets in every required cell',()=>{
 const report=JSON.parse(readFileSync(new URL('../sim/sports-results.json',import.meta.url),'utf8'));
 assert.equal(report.base,'6806a715a5507a62b6e07193e89c91b2519187be');
 const expected=new Set();
 for(const [game,stages] of [['hoops',[1,3,25,30]],['naval',[25,30]],['racing',[1,2]]])for(const stage of stages)for(const p of ['k7','k9','k12'])for(const arm of ['before','after'])expected.add(`${game}/${stage}/${p}/${arm}`);
 for(const row of report.rows){
  assert.equal(expected.delete(`${row.game}/${row.stage}/${row.profile}/${row.arm}`),true);
  assert.ok(row.n>=30);assert.equal(row.samples.length,row.n);
  assert.equal(row.wins,row.samples.filter(s=>s.win).length);
  assert.equal(row.winPct,+(100*row.wins/row.n).toFixed(2));
  assert.equal(new Set(row.samples.map(s=>s.seed)).size,row.n);
 }
 assert.equal(expected.size,0);
 const after=(game,stage,p)=>report.rows.find(r=>r.game===game&&r.stage===stage&&r.profile===p&&r.arm==='after');
 for(const game of ['hoops','racing'])assert.ok(after(game,1,'k7').winPct>=80);
 for(const [game,stage] of [['hoops',3],['racing',2]])assert.ok(after(game,stage,'k7').winPct>=60&&after(game,stage,'k7').winPct<=80);
 for(const game of ['hoops','naval'])for(const stage of [25,30]){
  const young=after(game,stage,'k7'),older=after(game,stage,'k12');
  assert.ok(young.winPct>=30&&young.winPct<=50,`${game} ${stage} k7 ${young.winPct}`);
  assert.ok(older.winPct>=40&&older.winPct<=60,`${game} ${stage} k12 ${older.winPct}`);
 }
 for(const stage of [25,30])for(const p of ['k7','k9','k12'])assert.ok(after('naval',stage,p).meanWinSeconds<240);
});
