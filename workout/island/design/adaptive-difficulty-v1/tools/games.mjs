import {levels7} from '../../../minigames/catch-assist.mjs';
import {seededRandom} from '../../../minigames/context.mjs';
import {createLeague, raceSetup} from '../../../minigames/racing-league.mjs';
import {createRacing} from '../../../minigames/racing-physics.mjs';
import {getRacingStage} from '../../../minigames/racing-tracks.mjs';
import {leagueMatch} from '../../../minigames/soccer-campaign.mjs';
import {GAMES as BOTS, PROFILES} from '../../../tools/kids-level-bots.mjs';
import {loadConfig} from '../../../tools/kids-level-sim.mjs';
import {playBoarStage} from './boar-sim.mjs';

export const STAGES = {
  boarDefense: Array.from({length: 24}, (_, index) => index + 17),
  alienDefense: [20, 29],
  tennis: [30],
  islandRacing: [3],
  navalDuel: [15],
  fireRescue: [2],
  streetSlam: [30],
  soccer: [6],
  catchCriminal: [10],
};

export const AGES = ['k7', 'k9', 'k12'];
const baseConfig = loadConfig(true);
const angle = n => Math.atan2(Math.sin(n), Math.cos(n));
const clamp = n => Math.max(-1, Math.min(1, n));
const scoreMargin = text => {
  const [forScore, against] = text.split('-').map(Number);
  return forScore - against;
};

function stageWith(balance, stage, fields) {
  const levels = balance.levels.slice();
  levels[stage - 1] = {...levels[stage - 1], ...fields};
  return {...balance, levels};
}

function playRace({stage, seed, runSeed, profile, scale}) {
  const league = createLeague();
  league.season = stage;
  league.race = (runSeed * 5) % 12;
  const setup = raceSetup(league, {kids: true});
  const aiCorner = setup.stageOverride.aiCorner ?? getRacingStage(setup.stage).aiCorner;
  const game = createRacing({stage: setup.stage, seed, config: {
    countdown: 0, equipment: setup.equipment, drivers: setup.drivers,
    extraRivals: setup.extraRivals ?? 5, stage: {...setup.stageOverride, aiCorner: aiCorner * scale},
  }});
  const {track, state} = game;
  const {player} = state;
  const random = seededRandom(seed * 611 + 5);
  const lag = Math.round(profile.reaction * .45 * 60);
  const queue = new Array(lag).fill(0);
  let drift = 0;
  let desiredDrift = 0;
  let driftUntil = 0;
  for (let frame = 0; frame < (game.stage.timeLimit + 2) * 60 && !state.result; frame++) {
    const time = frame / 60;
    if (time >= driftUntil) {
      driftUntil = time + .5 + random();
      desiredDrift = (2 * random() - 1) * .3 * profile.noise;
    }
    drift += (desiredDrift - drift) * .05;
    const position = track.project(player.x, player.z, player.s).s;
    const next = track.sample(position + 10 + player.speed * .5);
    const error = angle(Math.atan2(next.x - player.x, next.z - player.z) - player.heading);
    const bend = Math.abs(angle(track.sample(position + 26).heading - track.sample(position + 6).heading));
    queue.push(clamp(error * 1.7 + drift));
    game.step(1 / 60, {
      steer: queue.shift(), throttle: 1, autoAccelerate: true,
      brake: profile.age >= 9 && bend > .62 - .12 * (1 - profile.noise) && player.speed > 24,
      nitro: profile.age >= 9 && player.nitro > 70 && Math.abs(error) < .08 && random() > profile.miss,
    });
  }
  const result = state.result;
  const margin = player.finished && result?.rank === 1 ? 1 - player.finishTime / game.stage.timeLimit : 0;
  game.dispose();
  return result ? {won: result.won, margin} : {censored: true};
}

export async function playAttempt({game, stage, seed, runSeed, age, scale}) {
  const profile = PROFILES[age];
  if (game === 'boarDefense') return playBoarStage({stage, seed, profile, enemyHpScale: scale});
  if (game === 'islandRacing') return playRace({stage, seed, runSeed, profile, scale});

  const b = baseConfig.minigames[game];
  const row = b.levels?.[stage - 1];
  let bot;
  let balance = b;
  let margin;
  switch (game) {
    case 'alienDefense':
      bot = 'aliens';
      balance = {...b, v9: {...b.v9, boltSecondsMult: b.v9.boltSecondsMult * scale}};
      margin = r => -r.errors;
      break;
    case 'tennis':
      bot = 'tennis';
      balance = {...b, difficulties: {...b.difficulties, easy: {...b.difficulties.easy, reach: b.difficulties.easy.reach * scale}}};
      margin = r => scoreMargin(r.note);
      break;
    case 'navalDuel':
      bot = 'naval';
      balance = stageWith(b, stage, {enemyLives: row.enemyLives * scale});
      margin = r => 1 - r.errors / row.lives;
      break;
    case 'fireRescue':
      bot = 'fire';
      balance = {...b, extinguishPerSecond: b.extinguishPerSecond * scale};
      margin = r => 1 - r.seconds / (row.seconds + b.startGrace);
      break;
    case 'streetSlam':
      bot = 'hoops';
      balance = {...b, league: {...b.league, baseLevel: b.league.baseLevel * scale}};
      margin = r => scoreMargin(r.note);
      break;
    case 'soccer': {
      bot = 'soccer';
      const difficulty = leagueMatch(b, stage).difficulty || 'normal';
      const factors = b.difficulties[difficulty];
      balance = {...b, difficulties: {...b.difficulties, [difficulty]: {...factors, keeper: factors.keeper * scale}}};
      margin = r => scoreMargin(r.note);
      break;
    }
    case 'catchCriminal': {
      bot = 'catch';
      const radiusScale = levels7(b)[stage - 1].radiusScale || 1;
      balance = stageWith(b, stage, {v7throw: {...row.v7throw, radiusScale: radiusScale * scale}});
      margin = r => {
        const [, hits, throws] = /throws (\d+)\/(\d+)$/.exec(r.note) ?? [];
        return Number(hits) / Number(throws);
      };
      break;
    }
    default:
      throw new RangeError('Unknown simulation game: ' + game);
  }

  const config = scale === 1 ? baseConfig : {...baseConfig, minigames: {...baseConfig.minigames, [game]: balance}};
  const result = await BOTS[bot].play({config, stage, seed, profile, search: '', kids: true});
  if (/^stuck:/.test(result.note)) throw new Error(game + ' ' + stage + ' ' + seed + ' ' + result.note);
  if (/^timeout/.test(result.note)) return {censored: true};
  return {won: result.win, margin: result.win ? margin(result) : undefined};
}
