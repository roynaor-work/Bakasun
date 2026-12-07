// [duration (s), output gain (dB), minimum spacing (s), priority]
const sportCues = {
  soccer: {
    kick: [.41, -10, .07, 2],
    pass: [.40, -12, .08, 2],
    ball: [.40, -16, .13, 1],
    post: [.46, -9, .13, 3],
    bar: [.48, -10, .13, 3],
    net: [.55, -16, .20, 3],
    save: [.40, -12, .13, 2],
    step: [.40, -23, .17, 0],
    'whistle-short': [.46, -24, 0, 4],
    'whistle-double': [.74, -24, 0, 4],
    'whistle-triple': [1.15, -25, 0, 4],
    'crowd-bed': [8, -28, 0, 0],
    'crowd-build': [1.20, -24, .85, 1],
    'crowd-cheer': [2.15, -18, 0, 3],
    'crowd-groan': [1.55, -21, 0, 3],
  },
  hoops: {
    release: [.40, -23, .09, 1],
    pass: [.40, -20, .09, 1],
    floor: [.40, -18, .10, 1],
    rim: [.47, -16, .11, 3],
    board: [.45, -17, .12, 2],
    net: [.53, -20, .20, 3],
    step: [.40, -23, .17, 0],
    'whistle-short': [.46, -28, 0, 4],
    'whistle-double': [.74, -28, 0, 4],
    'whistle-triple': [1.15, -28, 0, 4],
    'crowd-bed': [8, -31, 0, 0],
    'crowd-build': [1.20, -25, .85, 1],
    'crowd-cheer': [2.15, -24, 0, 3],
    'crowd-groan': [1.55, -24, 0, 3],
  },
};
export const CATALOG = Object.freeze(Object.fromEntries(Object.entries(sportCues).map(([sport, cues]) => [
  sport, Object.freeze(Object.fromEntries(Object.entries(cues).map(([cue, spec]) => [cue, Object.freeze(spec)]))),
])));

export const pcmRate = cue => cue.startsWith('crowd-') ? 8000 : 24000;
export const dbGain = db => 10 ** (db / 20);
