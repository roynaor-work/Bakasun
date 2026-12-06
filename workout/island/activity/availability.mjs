import {openStagesOn} from '../kids-tonight.mjs?v=island-v2-20261107-40';
// simple city (`?simpleCity=1`, ui/simple-city.mjs): one explicit policy for the menu, building cards, engine and event launcher while the child
// is on the simple map. `policy(id, legacy)` returns the answer and may call `legacy()` for the requirement below. No policy = the base rule.
let policy=null;
export function setAvailabilityPolicy(fn){policy=typeof fn==='function'?fn:null;}
/** One requirement for the menu, building cards, engine and event launcher. */
export function gameAvailability(state, config, id) {
  const legacy=()=>{
  const buildingId=config.minigames[id]?.requiresBuilding;
  // v25.5 open stages: every game can be played before its building stands (`?openStages=0` restores the requirement).
  return !buildingId||openStagesOn()||state.buildings.some(row=>row.typeId===buildingId)
    ? {ok:true} : {ok:false,reason:`minigame.${id}.locked`,buildingId};
  };
  return policy?policy(id,legacy):legacy();
}
