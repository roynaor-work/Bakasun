/** Adaptive ease (30/11/2026, wired behind a flag that is OFF by default; Roy decides whether to turn it on).
 * The state machine and its storage are the Codex pack design/adaptive-difficulty-v1 (adaptive-difficulty.mjs, storage.mjs), used as is:
 * two losses in a row ease one step, two easy wins in a row harden one step, a close win resets the streak, a cancel is skipped;
 * steps -4..4 of x1.09 (floor about 70.8%, ceiling about 141.2% of the stage's own value); no words, sound or UI for the child.
 * Saved in localStorage under the pack's own key (island.adaptiveDifficulty.v1), apart from every other island key.
 *
 * `?adaptiveEase=1` turns it on, anything else (or `?adaptiveEase=0`) keeps it off. With it off `adaptiveSlot` returns null, the engine
 * puts nothing on the game context, and every `adapt*` helper below returns the very object it received (same reference, no copy).
 * The older `adaptiveEase(step, results)` in kids-level.mjs (three wins, floor 0) was never wired and stays unused: this is the one wiring.
 * `?kidsLevel` is independent: kids-level changes the config once at load, and this module scales the value that results from it,
 * per attempt, on a copy. Rewards, results, stars and records always use the original balance. */
import {createAdaptiveDifficulty} from '../design/adaptive-difficulty-v1/storage.mjs?v=island-v2-20261107-42';
// v25.18: with ?kidsPrivacy=1 the start level turns adaptiveEase on unless the address names it (kids-privacy.mjs levelSearch).
import {levelSearch} from '../kids-privacy.mjs?v=island-v2-20261107-42';

export const ADAPTIVE_FLAG='adaptiveEase';
/** On only with `?adaptiveEase=1` (the last value wins); off without an address (Node tests, headless tools). */
export function adaptiveEaseOn(search=globalThis.location?.search||''){try{return new URLSearchParams(levelSearch(search)).getAll(ADAPTIVE_FLAG).at(-1)==='1';}catch{return false;}}

let host=null;
function sharedHost(storage){
  if(host)return host;
  let store=storage;if(store===undefined){try{store=globalThis.localStorage;}catch{store=null;}}
  return host=createAdaptiveDifficulty({enabled:true,storage:store});
}
/** Tests only: forget the shared instance (a new storage, a new state). */
export function resetAdaptiveHost(){host=null;}

/** One attempt slot per started game, or null when the flag is off.
 * value(base): starts the attempt and returns the eased value (fixed for the attempt). margin(n) / marginFrom(fn): the game's measured margin.
 * end(won): after the island accepted the result (won true/false), or end(null) on a cancel. raw(base): the pack's own attempt object, for
 * a game that runs several attempts inside one island session (the boar campaign frame). */
export function adaptiveSlot(gameId,{search,storage}={}){
  if(!adaptiveEaseOn(search))return null;
  const h=sharedHost(storage);let attempt=null,margin,marginFn=null,ended=false;
  return Object.freeze({
    gameId,
    value(base){attempt=h.startAttempt(gameId,base);return attempt.value;},
    margin(value){margin=value;},
    marginFrom(fn){marginFn=fn;},
    readMargin(){if(marginFn){try{const m=marginFn();if(Number.isFinite(m))return m;}catch{}}return Number.isFinite(margin)?margin:undefined;},
    end(won,measured){if(ended||!attempt)return false;ended=true;return attempt.finish(won===true||won===false?{won,margin:measured}:null);},
    raw(base){return h.startAttempt(gameId,base);},
  });
}

// Per game: where the one eased value goes (design/adaptive-difficulty-v1/INTEGRATION.md). Each returns its input unchanged without a slot.
/** Aliens: the enemy fire cadence multiplier (v9.boltSecondsMult, higher = easier). */
export function adaptAliens(balance,slot){
  if(!slot||!balance?.v9)return balance;
  return {...balance,v9:{...balance.v9,boltSecondsMult:slot.value(balance.v9.boltSecondsMult||1)}};
}
/** Tennis: the player's reach on the chosen difficulty (higher = easier). */
export function adaptTennis(balance,difficulty,slot){
  const d=balance?.difficulties?.[difficulty];
  if(!slot||!d)return balance;
  return {...balance,difficulties:{...balance.difficulties,[difficulty]:{...d,reach:slot.value(d.reach||1)}}};
}
/** Racing: the computer drivers' cornering (aiCorner, lower = easier). Returns the stage override to pass, or the given one. */
export function adaptRacingStage(stageBase,override,slot){
  if(!slot)return override;
  const merged={...stageBase,...(override||{})};
  return {...(override||{}),aiCorner:slot.value(merged.aiCorner||13.5)};
}
/** Ships: the enemy hit points of this stage (enemyLives, lower = easier). */
export function adaptNaval(balance,level,slot){
  const row=balance?.levels?.[level-1];
  if(!slot||!row)return balance;
  const levels=balance.levels.slice();levels[level-1]={...row,enemyLives:slot.value(row.enemyLives)};
  return {...balance,levels};
}
/** Fire: the hose's extinguishing rate (higher = easier). */
export function adaptFire(balance,slot){
  if(!slot||!Number.isFinite(balance?.extinguishPerSecond))return balance;
  return {...balance,extinguishPerSecond:slot.value(balance.extinguishPerSecond)};
}
/** Basketball: the rival roster's base level (lower = easier). Only for matchTeams. */
export function adaptHoops(balance,slot){
  if(!slot||!Number.isFinite(balance?.league?.baseLevel))return balance;
  return {...balance,league:{...balance.league,baseLevel:slot.value(balance.league.baseLevel)}};
}
/** Soccer (field match only): the rival keeper's save factor on the chosen difficulty (lower = easier). */
export function adaptSoccer(balance,difficulty,slot){
  const d=balance?.difficulties?.[difficulty];
  if(!slot||!d||!Number.isFinite(d.keeper))return balance;
  return {...balance,difficulties:{...balance.difficulties,[difficulty]:{...d,keeper:slot.value(d.keeper)}}};
}
/** Catch: the throw's catch radius scale on this stage (higher = easier). Changes the given balance's level row on a copy of the list. */
export function adaptCatch(balance,stage,slot){
  const row=balance?.levels?.[stage-1];
  if(!slot||!row)return balance;
  const levels=balance.levels.slice();levels[stage-1]={...row,radiusScale:slot.value(row.radiusScale||1)};
  return {...balance,levels};
}
/** Ski: the obstacle collision half-width scale (lower = easier); 1 without a slot. */
export function adaptSkiScale(slot){return slot?slot.value(1):1;}
