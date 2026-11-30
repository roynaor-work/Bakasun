export const BASE_COMMIT = 'c59996e92114cbe2f5d1d7dae6c311126e6bef71';
export const BASE_RELEASE = 'island-v2-20261107-30';

// The nine entries in ui/ui-kit.mjs, in its order.
export const GAMES = {
  soccer: {name: 'כדורגל', stages: [1, 8, 15], adapter: 'sports'},
  tennis: {name: 'טניס', stages: [1, 15, 30], adapter: 'sports'},
  streetSlam: {name: 'כדורסל', stages: [1, 5, 10], adapter: 'sports'},
  alpineRush: {name: 'סקי', stages: [1, 2, 3], adapter: 'outdoors'},
  islandRacing: {name: 'מרוצים', stages: [1, 15, 30], adapter: 'outdoors'},
  navalDuel: {name: 'ספינות', stages: [1, 15, 30], adapter: 'action'},
  fireRescue: {name: 'כיבוי אש', stages: [1, 15, 30], adapter: 'fire'},
  alienDefense: {name: 'הגנה מחייזרים', stages: [1, 15, 30], adapter: 'action'},
  boarDefense: {name: 'אי החזירים', stages: [1, 20, 40], adapter: 'outdoors'},
};

export const PROFILES = [
  {id: 'k7', age: 7, reaction: 0.60, noise: 1.00, miss: 0.20},
  {id: 'k9', age: 9, reaction: 0.40, noise: 0.60, miss: 0.15},
  {id: 'k12', age: 12, reaction: 0.25, noise: 0.35, miss: 0.10},
];
