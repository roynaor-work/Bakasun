// [duration (s), output gain (dB), minimum spacing (s), priority]
const referee = {
  'whistle-short': [.46, -15, 0, 4],
  'whistle-double': [.74, -15, 0, 4],
  'whistle-triple': [1.15, -15, 0, 4],
};

const crowd = {
  'crowd-bed': [8, -26, 0, 0],
  'crowd-build': [1.20, -20, .85, 1],
  'crowd-cheer': [2.15, -12, 0, 3],
  'crowd-groan': [1.55, -17, 0, 3],
};

export const CATALOG = Object.freeze({
  soccer: Object.freeze({
    'kick': [.41, -12, .07, 2],
    'pass': [.40, -17, .08, 2],
    'ball': [.40, -18, .13, 1],
    'post': [.46, -13, .13, 3],
    'bar': [.48, -13, .13, 3],
    'net': [.55, -15, .20, 3],
    'save': [.40, -16, .13, 2],
    'step': [.40, -24, .17, 0],
    ...referee,
    ...crowd,
  }),
  hoops: Object.freeze({
    'release': [.40, -19, .09, 1],
    'pass': [.40, -17, .09, 1],
    'floor': [.40, -14, .10, 1],
    'rim': [.47, -13, .11, 3],
    'board': [.45, -15, .12, 2],
    'net': [.53, -15, .20, 3],
    'step': [.40, -23, .17, 0],
    ...referee,
    ...crowd,
  }),
});

export const PCM_RATE = 24000;
export const dbGain = db => 10 ** (db / 20);
