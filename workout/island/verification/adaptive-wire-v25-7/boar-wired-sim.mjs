// Boar balance wiring check (30/11/2026): plays the 40 stages with the Codex boar simulator (design/boar-balance-v1/tools), but feeds it the
// stage data the GAME reads (minigames/boar-island/levels.mjs) with ?boarBalance off and on, so the table measures the wiring, not the pack.
// Profiles 7 and 12 are the pack's; 9 is the midpoint of the two (reaction .425 s, noise .675, missed taps .15), added here.
// Usage: node workout/island/verification/adaptive-wire-v25-7/boar-wired-sim.mjs > out.json   (about 7,200 trials, a few minutes)
import {playTrial} from '../../design/boar-balance-v1/tools/measure.mjs';
import {PLAYER_PROFILES} from '../../design/boar-balance-v1/tools/simulator.mjs';
import {cohortSeeds} from '../../design/boar-balance-v1/tools/statistics.mjs';
import {getStageData} from '../../design/boar-balance-v1/tools/levels-data.mjs';
import {ENEMIES} from '../../minigames/boar-island/core.mjs';

const PROFILES={7:PLAYER_PROFILES[7],9:Object.freeze({reaction:.425,noise:.675,miss:.15}),12:PLAYER_PROFILES[12]};
async function levelsWith(search){
  globalThis.location={search};
  const m=await import('../../minigames/boar-island/levels.mjs?'+(search||'off'));
  delete globalThis.location;
  return m;
}
const off=await levelsWith(''),on=await levelsWith('?boarBalance=1');
if(off.BOAR_BALANCE||!on.BOAR_BALANCE)throw Error('flag not read');
const data=(m,stage)=>{const level=m.LEVELS[stage-1];return {level,plan:m.levelPlan(stage),stats:Object.fromEntries(Object.keys(ENEMIES).map(k=>[k,m.levelEnemyStats(k,stage)])),weather:m.WEATHERS[level.weather]};};
// The wired data must equal what the pack measured (its getStageData with and without the patch).
const patch=JSON.parse((await import('node:fs')).readFileSync(new URL('../../design/boar-balance-v1/level-patch.json',import.meta.url),'utf8'));
for(let s=1;s<=40;s++){
  const a=getStageData(s,patch.levels[s-1].difficulty),b=data(on,s),c=getStageData(s),d=data(off,s);
  if(JSON.stringify([a.plan,a.stats])!==JSON.stringify([b.plan,b.stats]))throw Error('patched stage '+s+' differs from the pack');
  if(JSON.stringify([c.plan,c.stats])!==JSON.stringify([d.plan,d.stats]))throw Error('stage '+s+' differs from main');
}
const seeds=cohortSeeds('holdout'),rows=[];
for(let stage=1;stage<=40;stage++){
  const before=data(off,stage),after=data(on,stage),row={stage};
  for(const [age,profile] of Object.entries(PROFILES)){
    let b=0,a=0;for(const seed of seeds){b+=playTrial(stage,profile,seed,before).won?1:0;a+=playTrial(stage,profile,seed,after).won?1:0;}
    row[age]={before:b,after:a,n:seeds.length};
  }
  rows.push(row);console.error('stage',stage,JSON.stringify(row));
}
console.log(JSON.stringify({seeds:'holdout',profiles:PROFILES,rows},null,1));
