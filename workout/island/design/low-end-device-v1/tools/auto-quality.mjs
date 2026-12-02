// Pure decision logic. One instance per game, driven by active gameplay frame intervals.
export const LOW = Object.freeze({
  resolutionScale: 0.7,
  maxPixelRatio: 1,
  shadows: false,
  particleFraction: 0.35,
  antialias: false,
});

export const LATE_FRAME_MS = 34.5;

export function autoQualityEnabled(params) {
  const quality = params.get('quality');
  return params.get('autoQuality') === '1' && !params.has('renderQ') && quality !== 'high' && quality !== 'low';
}

export function createAutoQuality() {
  let tier = 'original';
  let elapsed = 0;
  let windowMs = 0;
  let frames = 0;
  let lateFrames = 0;
  let slowWindows = 0;
  let fastWindows = 0;
  let lastChange = -Infinity;

  function resetWindow() {
    windowMs = frames = lateFrames = 0;
  }

  return {
    get tier() { return tier; },
    // Call on pause, visibility loss and loading boundaries before observing again.
    interrupt() {
      resetWindow();
      slowWindows = fastWindows = 0;
    },
    observe(ms) {
      if (!Number.isFinite(ms) || ms <= 0) return null;
      elapsed += ms;
      windowMs += ms;
      frames++;
      if (ms > LATE_FRAME_MS) lateFrames++;
      if (windowMs < 1000 || frames < 4) return null;

      const average = windowMs / frames;
      const lateShare = lateFrames / frames;
      slowWindows = average > LATE_FRAME_MS || lateShare >= 0.25 ? slowWindows + 1 : 0;
      fastWindows = average <= 23 && lateShare <= 0.05 ? fastWindows + 1 : 0;
      resetWindow();

      if (tier === 'original' && slowWindows >= 2 && elapsed - lastChange >= 8000) {
        tier = 'low';
      } else if (tier === 'low' && fastWindows >= 5 && elapsed - lastChange >= 8000) {
        tier = 'original';
      } else {
        return null;
      }

      slowWindows = fastWindows = 0;
      lastChange = elapsed;
      return tier;
    },
  };
}
