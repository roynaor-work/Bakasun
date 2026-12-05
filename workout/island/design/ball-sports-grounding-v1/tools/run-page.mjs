import {groundingMetrics} from './metrics.mjs?v=island-v2-20261107-38';
globalThis.__groundedAnalyze = groundingMetrics;

export async function start(game) {
  if (game==='hoops' || game==='soccer') {
    return (await import('../../locomotion-gait-v1/tools/browser-page.mjs?v=island-v2-20261107-38')).start(game);
  }
  const {startGame} = await import('./games.mjs?v=island-v2-20261107-38');
  return startGame(game);
}
