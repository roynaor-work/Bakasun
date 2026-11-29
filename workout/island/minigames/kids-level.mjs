/** Kids level (28/11/2026, Roy: "check whether the level is too high and too hard for children aged 7 to 12").
 * One place for the difficulty changes that the child-bot measurement (tools/kids-level-sim.mjs) asked for. The changes are values only
 * (the games' own balance records), applied once to the decoded config before the sessions and the result validators share it.
 * `?kidsLevel=0` leaves every value exactly as it was.
 * Pure: no DOM, no storage. */
export const KIDS_FLAG='kidsLevel';
export function kidsLevelEnabled(search=globalThis.location?.search||''){try{return new URLSearchParams(search).get(KIDS_FLAG)!=='0';}catch{return true;}}
const round=(v,d=3)=>+Number(v).toFixed(d);
/** Per game: (balance, round) => void, changing the game's balance record in place. Filled game by game from the measurements. */
/** Ski runner: which stages (1, 2, 3) start with the shield on. Read by alpine-runner-engine.mjs (its numbers live in code, not in the config).
 * A slower start was measured too and made stage 1 worse (a jump covers less ground), so the speed stays. */
export const KIDS_SKI=Object.freeze({startShield:Object.freeze([true,true,false])});
/** Racing league: the share of the computer drivers' cornering speed per season (1..5). Read by racing-league.mjs raceSetup.
 * Season 1 measured: at 1 the child bots finished 10th to 12th of 12 in every race, at .85 9th to 12th, at .78 3rd to 11th, at .7 first. */
/** 29/11/2026, second pass (new names): seasons 2 and 3 measured again with 30 races a cell; see KIDS_RED for the report. */
export const KIDS_RACING_RED=Object.freeze({season2:.74,season3:.76});
export const KIDS_RACING=Object.freeze({corner:Object.freeze([.78,KIDS_RACING_RED.season2,KIDS_RACING_RED.season3,1,1])});
const TENNIS={speed:.33,miss:.14,window:.3,easy:{speed:.62,miss:.26,reach:2.1}};
export const KIDS_TUNING={
 // Aliens: a seven-year-old lost stage 2 in three runs of four. Two more hits to take on stages 1-10 and one more from stage 11
 // (two everywhere left stages 13-28 at 83-100% for a twelve-year-old), and a little less enemy fire.
 alienDefense(b){b.levels.forEach((l,i)=>{l.lives+=i<10?2:1;});b.v9.boltSecondsMult=1.45;},
 // Ships: the fortified bases of stages 15 and 25 could not be finished inside the clock by any child bot (0 wins of 24 each).
 navalDuel(b){b.levels[14].base.armor=.55;Object.assign(b.levels[24].base,{armor:.4,guns:3});},
 // Tennis: from stage 10 a seven-year-old won nothing and from stage 20 nobody did (the ball outran the player). The speed climbs
 // a third as steeply, the rival keeps missing a little, the timing window stops shrinking under 0.3 s, and "easy" is easier
 // (slower rival, more of its misses, a longer reach). "normal" and "hard" keep their own factors.
 tennis(b,r){const s1=b.levels[0].speed;b.levels.forEach(l=>{l.speed=r(s1+(l.speed-s1)*TENNIS.speed);l.missChance=r(Math.max(l.missChance,TENNIS.miss));l.timingWindow=r(Math.max(l.timingWindow,TENNIS.window));});Object.assign(b.difficulties.easy,TENNIS.easy);},
 // Fire: without the first hose upgrade a seven-year-old ran out of clock on stage 2 in every run, and with it on stage 3 in five of
 // eight. Stages 2 to 5 get 30% more time and 6 to 10 get 20%.
 fireRescue(b){b.levels.forEach((l,i)=>{if(i>=1&&i<=9)l.seconds=Math.round(l.seconds*(i<=4?1.3:1.2));});},
 // Basketball: the child bot won 4 to 5 games of 10 at stage 1 and 1 to 2 of 10 at stage 30. Rivals start lower and climb a little slower,
 // on "normal" they react later and take fewer steals and blocks, and the release window of the shot is wider (0.28 to 0.38 s).
 streetSlam(b){b.league.baseLevel=66;b.league.stageLevel=.4;Object.assign(b.ai.difficulty.normal,{reaction:.46,stealRate:.05,blockRate:.12});b.shot.window=.38;b.shot.assistBonus=.24;},
};
/** Second pass (29/11/2026, the stages the first measurement left red), new names only, applied after KIDS_TUNING. Measured with
 * 30 seeded runs a cell for the seven, nine and twelve-year-old bots (tools/kids-level-sim.mjs); the report has the table. */
export const KIDS_RED=Object.freeze({
 // Tennis, "easy": the seven-year-old lost the ball wide (it reacts in 0.6 s, the rival's corners from stage 20 are 70-97%). A longer reach
 // on "easy" helps the late reaction most: stage 25 at seven 7% -> 50%, stage 30 7% -> 33%; at twelve stage 30 60% -> 63%.
 tennisEasyReach:2.8,
 // Aliens: stage 10 (the first boss with five kinds) at seven 20% and stages 28-30 7-13%. More hits to take there (on top of the first pass):
 // stage 10 +3 (20% -> 50%; twelve 67% -> 90%), stages 26-30 +2 (28-30 at seven -> 27-37%, at twelve 63-93%). Stage 25 stays (+2 gave 100% at twelve).
 alienExtraLives:Object.freeze({10:3,26:2,27:2,28:2,29:2,30:2}),
 // Basketball: stage 1 at seven 57% (the rival team, not the child's timing: nine and twelve were 63-67%). The rivals start lower and climb
 // faster to the same stage 30 (66 + .4/stage -> 52 + .88/stage; stage 30: 77.6 -> 77.5): stage 1 at seven 57% -> 93%, stage 5 53% -> 80%.
 hoopsLeague:Object.freeze({baseLevel:52,stageLevel:.88}),
 // Ships: stage 15 (the palace base) at seven 13% and at twelve 20%, lost on the clock; stages 25 and 30 were won (90-100%) but took 7.5 and
 // 6.3 minutes. Stage 15: base armour .55 -> .4 and its ships 10% fewer hits; stages 21-30: the enemy ships take 40% fewer hits
 // (stage 25: 452 s -> about 290 s, stage 30: 377 s -> about 250 s).
 navalBase15:.4,naval15Lives:.9,navalLateLives:.6,
 // Boars (farm defence), measured for the first time with the headless model tools/boar-kid-model.mjs: from stage 18 a twelve-year-old
 // with a clean winner's shop won 0-40% (sharks, the leviathan, the sieges of chapters 3 and 4). On these stages the robots' hit points and
 // damage are multiplied by the value (bosses too), so a twelve-year-old wins about 45-85% there; stage 6 (sharks and mortars) is eased a
 // little for the seven-year-old (47% -> 77%); the other stages stay as written.
 // Read by boar-island/levels.mjs (inside the game's frame; boar-session.mjs forwards ?kidsLevel=0).
 boarEase:Object.freeze({6:.9,18:.96,19:.79,20:.85,28:.94,30:.78,31:.89,32:.83,33:.85,34:.92,35:.55,36:.62,37:.59,38:.59,39:.63,40:.48}),
});
export const KIDS_TUNING_RED={
 tennis(b){b.difficulties.easy.reach=KIDS_RED.tennisEasyReach;},
 streetSlam(b){Object.assign(b.league,KIDS_RED.hoopsLeague);},
 navalDuel(b,r){const L=b.levels;L[14].base.armor=KIDS_RED.navalBase15;L[14].enemyLives=r(L[14].enemyLives*KIDS_RED.naval15Lives,2);for(let i=20;i<30;i++)L[i].enemyLives=r(L[i].enemyLives*KIDS_RED.navalLateLives,2);},
 alienDefense(b){b.levels.forEach((l,i)=>{l.lives+=KIDS_RED.alienExtraLives[i+1]||0;});},
};
/** Apply the tuning to a decoded config (data/config.json). Idempotent; returns the same object. */
export function applyKidsLevel(config,search){
 const games=config?.minigames;if(!games||games.kidsLevel||!kidsLevelEnabled(search))return config;
 for(const [id,tune] of Object.entries(KIDS_TUNING))if(games[id])tune(games[id],round);
 for(const [id,tune] of Object.entries(KIDS_TUNING_RED))if(games[id])tune(games[id],round);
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
