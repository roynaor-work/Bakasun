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
 for(const stage of [6,15,30])assert.deepEqual(ratings(clubs(next.streetSlam,stage)),ratings(clubs(old.streetSlam,stage)));
 assert.deepEqual(clubs(next.streetSlam,1).teams[0],clubs(old.streetSlam,1).teams[0]);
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
 assert.deepEqual({...b,stageOverride:{...b.stageOverride,aiCorner:a.stageOverride.aiCorner}},a);
 for(const search of ['?kidsPatches=0','?kidsLevel=0'])assert.deepEqual(raceSetup(league,{kids:true,search}),a);
 assert.deepEqual(raceSetup(league,{kids:false,search:''}),raceSetup(league,{kids:false,search:'?kidsPatches=0'}));
});
