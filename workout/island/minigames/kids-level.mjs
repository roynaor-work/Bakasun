/** Kids level (28/11/2026, Roy: "check whether the level is too high and too hard for children aged 7 to 12").
 * One place for the difficulty changes that the child-bot measurement (tools/kids-level-sim.mjs) asked for. The changes are values only
 * (the games' own balance records), applied once to the decoded config before the sessions and the result validators share it.
 * `?kidsLevel=0` leaves every value exactly as it was.
 * Pure: no DOM, no storage. */
export const KIDS_FLAG='kidsLevel';
export function kidsLevelEnabled(search=globalThis.location?.search||''){try{return new URLSearchParams(search).get(KIDS_FLAG)!=='0';}catch{return true;}}
const round=(v,d=3)=>+Number(v).toFixed(d);
/** Per game: (balance, round) => void, changing the game's balance record in place. Filled game by game from the measurements. */
export const KIDS_TUNING={
 // Aliens: a seven-year-old lost stage 2 in three runs of four (four hits end the run). One more hit to take and a little less enemy fire.
 alienDefense(b){b.v9.livesAdd=3;b.v9.boltSecondsMult=1.45;},
 // Ships: the fortified bases of stages 15 and 25 could not be finished inside the clock by any child bot (0 wins of 24 each).
 navalDuel(b){b.levels[14].base.armor=.55;b.levels[24].base.armor=.5;},
 // Basketball: the child bot won 4 to 5 games of 10 at stage 1 and 1 to 2 of 10 at stage 30. Rivals start lower and climb a little slower,
 // and on "normal" they react later and take fewer steals and blocks.
 streetSlam(b){b.league.baseLevel=66;b.league.stageLevel=.5;Object.assign(b.ai.difficulty.normal,{reaction:.46,stealRate:.05,blockRate:.12});},
};
/** Apply the tuning to a decoded config (data/config.json). Idempotent; returns the same object. */
export function applyKidsLevel(config,search){
 const games=config?.minigames;if(!games||games.kidsLevel||!kidsLevelEnabled(search))return config;
 for(const [id,tune] of Object.entries(KIDS_TUNING))if(games[id])tune(games[id],round);
 games.kidsLevel=1;return config;
}
/** Small adaptive step, pure: from the recent results of one game (newest last, true = win) to an ease step.
 * Two losses in a row ease by one step (at most `max`); three wins in a row take one step back. Returns the new step (0 = the stage as written). */
export function adaptiveEase(step,results,{max=2}={}){
 const r=results||[],n=r.length,s=Math.max(0,Math.min(max,Math.round(step)||0));
 if(n>=2&&r[n-1]===false&&r[n-2]===false)return Math.min(max,s+1);
 if(n>=3&&r[n-1]===true&&r[n-2]===true&&r[n-3]===true)return Math.max(0,s-1);
 return s;
}
