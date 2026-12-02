// Same independent policy stream as the engine-bots-v1 runner.
export function trialRandom(seed, age) {
  let state = Math.imul(seed, 7919) ^ Math.imul(age, 3571);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
