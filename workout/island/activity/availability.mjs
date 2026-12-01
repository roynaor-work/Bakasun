import {openStagesOn} from '../kids-tonight.mjs?v=island-v2-20261107-33';
/** One requirement for the menu, building cards, engine and event launcher. */
export function gameAvailability(state, config, id) {
  const buildingId=config.minigames[id]?.requiresBuilding;
  // v25.5 open stages: every game can be played before its building stands (`?openStages=0` restores the requirement).
  return !buildingId||openStagesOn()||state.buildings.some(row=>row.typeId===buildingId)
    ? {ok:true} : {ok:false,reason:`minigame.${id}.locked`,buildingId};
}
