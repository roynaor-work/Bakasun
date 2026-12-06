import { soccerHalfSeconds } from '../../../minigames/soccer-full.mjs?v=island-v2-20261107-40';
import { getRacingStage } from '../../../minigames/racing-tracks.mjs?v=island-v2-20261107-40';
import { leagueIds } from '../../../minigames/racing-league-result.mjs?v=island-v2-20261107-40';

/** Valid outcomes delivered to the real engine's finish callback after the session is running. */
export function outcome(id, ctx) {
  const balance = ctx.config[id];
  const stage = ctx.level;
  const seed = ctx.seed >>> 0;
  const win = { outcome: 'win', score: 8, performance: 1 };
  switch (id) {
    case 'alpineRush': {
      const distance = [300, 450, 600][stage - 1];
      return { ...win, score: distance, runner: {
        distance, elapsed: distance * 60, coins: 0, score: distance, theme: 'pine', difficulty: stage, crashed: true,
      } };
    }
    case 'tennis': {
      const games = balance.rules.gamesToWin;
      return { ...win, score: games, tennis: {
        won: true, gamesFor: games, gamesAgainst: 0, stage, stars: 3, seed, durationSeconds: 35, difficulty: ctx.difficulty,
      } };
    }
    case 'islandRacing': {
      const track = { ...getRacingStage(stage), ...ctx.league?.stageOverride };
      const order = leagueIds(track.opponents);
      const laps = track.laps;
      const checkpoints = laps * 16;
      return { ...win, score: track.opponents + 1, league: { order }, racing: {
        won: true, stars: 3, rank: 1, stage, seed, durationSeconds: 25, laps,
        checkpoints, requiredCheckpoints: checkpoints, finished: true,
      } };
    }
    case 'soccer':
      return { ...win, score: 2, soccer: {
        won: true, goalsFor: 2, goalsAgainst: 0, stage, stars: 3, seed,
        durationSeconds: soccerHalfSeconds(balance) * 2, difficulty: ctx.difficulty,
      } };
    case 'streetSlam': {
      const score = 16;
      const profile = ctx.hoops?.profile || 'quick';
      const keys = 'pts reb ast stl blk sec fgm fga tpm tpa ftm fta pf tov'.split(' ');
      return { ...win, score, streetSlam: {
        won: true, scoreFor: score, scoreAgainst: 0, quarters: 4, overtime: 0, profile, stage, seed,
        gameSeconds: balance.rules.profiles[profile].quarterSeconds * 4,
        gameId: ctx.hoopsGame?.id ?? null, opponent: ctx.hoopsGame?.away ?? 'qa',
        box: Array.from({ length: 5 }, (_, i) => ({
          id: 'qa-' + i, ...Object.fromEntries(keys.map(k => [k, k === 'pts' && i === 0 ? score : 0])),
        })), mvp: 'qa-0',
      } };
    }
    default:
      return win;
  }
}
