// Render timings are kept in memory for the lifetime of a view.
export const deviceThresholds = Object.freeze({
  warmupFrames: 30,
  sampleFrames: 60,
  maximumFrameMs: 250,
  midP90Ms: 24,
  highP90Ms: 18,
  minimumHighHeadroom: 0.15,
  upgradeWindows: 3,
  downgradeWindows: 1,
});

export function ceilingFromFrameTimes(samples, refreshBudgetMs = 1000 / 60) {
  const limits = deviceThresholds;
  const eligible = samples.filter(ms => Number.isFinite(ms) && ms > 0);
  if (eligible.length < limits.sampleFrames || eligible.some(ms => ms > limits.maximumFrameMs)) return 'low';
  const window = eligible.slice(-limits.sampleFrames).sort((a, b) => a - b);
  const p90 = window[Math.ceil(window.length * 0.9) - 1];
  if (p90 <= Math.min(limits.highP90Ms, refreshBudgetMs / (1 + limits.minimumHighHeadroom))) return 'high';
  if (p90 <= limits.midP90Ms) return 'mid';
  return 'low';
}
