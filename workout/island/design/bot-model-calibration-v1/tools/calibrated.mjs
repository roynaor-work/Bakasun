import {readFileSync} from 'node:fs';
import {createHoopsEngine} from '../../../minigames/hoops-engine.mjs';
import {matchTeams} from '../../../minigames/hoops-franchise.mjs';
import {compileHoopsTactics} from '../../../minigames/hoops-tactics.mjs';
import {readHoopsPolish} from '../../../minigames/hoops-polish-flags.mjs';
import {engineV250, hoopsV250Flags} from '../../../minigames/hoops-v250.mjs';
import {kidUxPolicy} from '../../../kid-ux.mjs';
import {createTennis} from '../../../minigames/tennis.mjs';
import {createFireModel} from '../../../minigames/fire.mjs';
import {fireScenario} from '../../../minigames/fire-campaign.mjs';
import {createInteriorModel} from '../../../minigames/fire-v24-interior.mjs';
import {arrivedAtBuilding, entryBuilding, entryPlan, isEntryStage, mergeResults} from '../../../minigames/fire-v24.mjs';
import {seededRandom} from '../../../minigames/context.mjs';
import {playHoops, playTennis} from './sports-policy.mjs';
import {STEP, player, roomInput, roomHorizon, route, streetInput, streetStep} from './fire-policy.mjs';
import {trialRandom} from './trial-random.mjs';

const tactics = compileHoopsTactics(JSON.parse(readFileSync(
  new URL('../../tactics/basketball.json', import.meta.url), 'utf8',
)));
const baseEquipment = balance => Object.fromEntries(
  Object.entries(balance.equipment ?? {}).map(([id, track]) => [id, track.base]),
);
const PHYSICS = readHoopsPolish('');
const ROUND = seconds => Number(seconds.toFixed(3));

function fromSports(result) {
  const {pointsLost, firstLost, pointCount, stealsAgainst} = result.details;
  return {...result, seconds: ROUND(result.seconds), win: result.outcome === 'win',
    failAt: firstLost ?? null, errors: pointsLost ?? stealsAgainst ?? 0,
    hazards: pointCount ?? 0, note: result.outcome};
}

function hoops({config, stage, seed, profile}) {
  const balance = config.minigames.streetSlam;
  const equipment = baseEquipment(balance);
  const setup = matchTeams(balance, null, {stage, equipment});
  const engine = createHoopsEngine({
    config: balance, seed, teams: setup.teams, profile: setup.profile, difficulty: setup.difficulty,
    assist: setup.assist, rimPhysics: PHYSICS.physics, impactDetails: PHYSICS.rim || PHYSICS.net || PHYSICS.audio,
    timeoutFeedback: kidUxPolicy('', true)('039'), v250: engineV250(hoopsV250Flags()),
  });
  try {
    engine.setAutoSub(setup.autoSub);
    engine.setTacticsData(tactics);
    const result = fromSports(playHoops({engine, seed, profile, random: trialRandom(seed, profile.age)}));
    result.details.opponent = setup.teams[1].id;
    result.details.equipment = equipment;
    return result;
  } finally {
    engine.dispose();
  }
}

function tennis({config, stage, seed, profile}) {
  const balance = config.minigames.tennis;
  const ranks = baseEquipment(balance);
  const model = createTennis({
    config: balance, stage, seed, ranks, difficulty: 'easy', phoneFixE: true,
    returnMeter: balance.v9?.returnMeter?.enabled !== false, softDrop: balance.v9?.softDrop?.enabled !== false,
    receiveChoice: balance.v9?.receive?.enabled !== false, stopDead: true, playOut: true,
    dropFix: true, bar: true, v9: true, deep: true, hold: true, meter: true,
  });
  const result = fromSports(playTennis({model, stage, seed, profile, random: trialRandom(seed, profile.age)}));
  result.details.ranks = model.getState().ranks;
  return result;
}

function playRooms(plan, react, reaction) {
  const model = createInteriorModel({plan});
  const horizon = roomHorizon(model);
  const aim = {reaction, retry: 0};
  while (!model.result && model.time < horizon) model.update(STEP, roomInput(model, react, aim));
  return model;
}

function fire({config, stage, seed, profile}) {
  const games = config.minigames;
  const balance = fireScenario(games.fireRescue, stage);
  const equipment = baseEquipment(balance);
  const plan = isEntryStage(stage, balance.levels.length)
    ? entryPlan(stage, {fireLevels: true, rescueActions: true}) : null;
  const building = plan && entryBuilding(balance, stage);
  const street = createFireModel({
    config: games, balance: building ? {...balance, fireLevelsBuilding: building} : balance,
    level: stage, equipment, random: seededRandom(seed), fireLevels: true,
  });
  const originalCanFinish = Object.getOwnPropertyDescriptor(street, 'canFinish').get;
  let room = null;
  if (building) {
    Object.defineProperty(street, 'canFinish', {get: () => Boolean(room?.result) && originalCanFinish.call(street)});
  }
  const random = trialRandom(seed, profile.age);
  const metrics = {attempts: 0, missedPresses: 0, streetSpraySeconds: 0, hydrantSeconds: 0};
  const react = player(profile, random, metrics);
  const insideReact = player(profile, random, metrics);
  const memory = {};
  const horizon = street.remaining + 1;
  while (!street.result && street.time < horizon) {
    if (!building || room?.result) {
      streetStep(street, streetInput(street, memory), react, metrics);
    } else if (!arrivedAtBuilding(street.truck, building)) {
      streetStep(street, route(street, 'building', 0), react, metrics);
    } else if (react('street:door', street.time)) {
      street.update(STEP, {clearSelection: true});
      room = playRooms(plan, insideReact, profile.reaction);
      if (!room.result) break;
    } else {
      street.update(STEP, {});
    }
  }
  const result = street.result && (building ? mergeResults(street.result, room?.result, balance) : street.result);
  const errors = Math.max(0, street.requiredRescues - street.rescues.filter(r => r.rescued).length);
  const seconds = ROUND(street.time + (room?.time ?? 0));
  const outcome = street.requiredRescues > street.rescues.length ? 'impossible' :
    !result ? 'timeout' : result.outcome === 'win' ? 'win' : 'loss';
  return {win: outcome === 'win', outcome, seconds, failAt: outcome === 'win' ? null : ROUND(street.time),
    hazards: 0, errors, note: outcome, details: {
      equipment, buildingIndex: building?.index ?? null, door: building?.door ?? null, streetSeconds: ROUND(street.time), insideElapsed: ROUND(room?.time ?? 0),
      insideClockSeconds: ROUND(room?.result?.seconds ?? 0), floors: room?.result?.floors ?? 0,
      handovers: room?.result?.handovers ?? 0,
    }};
}

export const calibrated = {hoops, tennis, fire};
