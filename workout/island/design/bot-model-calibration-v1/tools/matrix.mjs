// Existing stages plus one intermediate stage per game, interleaved across the split.
export const BASE = '54a94b1c17751b88581f8c91a0cc8697e1498e49';
export const RELEASE = 'island-v2-20261107-34';
export const STAGES = {hoops: [1, 3, 5, 10], tennis: [1, 10, 15, 30], fire: [1, 8, 15, 30]};
export const BROWSER_IDS = {hoops: 'streetSlam', tennis: 'tennis', fire: 'fireRescue'};
export const AGE = [7, 9, 12];
export const SAMPLES = 10;
export const firstSeed = split => split === 'holdout' ? 21 : 1;
export const keyOf = ({game, stage, age, seed}) => `${game}/${stage}/${age}${seed === undefined ? '' : '/' + seed}`;

export function cells(game) {
  return STAGES[game].flatMap((stage, i) => AGE.map((age, j) => ({
    game, stage, age, split: (i + j) % 2 === 0 ? 'fit' : 'holdout',
  })));
}
