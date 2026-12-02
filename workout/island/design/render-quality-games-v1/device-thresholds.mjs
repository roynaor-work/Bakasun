// Render timings are kept in memory for the lifetime of a view.
export const deviceThresholds = Object.freeze({
  warmupFrames: 30,
  sampleFrames: 60,
  maximumFrameMs: 250,
  midP90Ms: 24,
  highP90Ms: 18,
  minimumHighHeadroom: 0.15,
  upgradeWindows: 3,
});

export function ceilingFromFrameTimes(samples, refreshBudgetMs = 1000 / 60) {
  const limits = deviceThresholds;
  const eligible = samples.filter(ms => Number.isFinite(ms) && ms > 0);
  const window = eligible.slice(-limits.sampleFrames);
  if (window.length < limits.sampleFrames || window.some(ms => ms > limits.maximumFrameMs)) return 'low';
  window.sort((a, b) => a - b);
  const p90 = window[Math.ceil(window.length * 0.9) - 1];
  if (p90 <= Math.min(limits.highP90Ms, refreshBudgetMs / (1 + limits.minimumHighHeadroom))) return 'high';
  if (p90 <= limits.midP90Ms) return 'mid';
  return 'low';
}

export function createDeviceGovernor({maximum = 'high', refreshBudgetMs, initial = 'low'} = {}) {
  const order = ['low', 'mid', 'high'];
  if (!order.includes(maximum) || !order.includes(initial)) throw new RangeError('quality');
  const cap = order.indexOf(maximum);
  const limits = deviceThresholds;
  let level = Math.min(cap, order.indexOf(initial));
  let warmup = limits.warmupFrames;
  let windows = 0;
  const times = [];
  return {
    get level() { return order[level]; },
    sample(ms, active = true) {
      if (!active) {
        times.length = 0;
        windows = 0;
        warmup = limits.warmupFrames;
        return null;
      }
      if (!Number.isFinite(ms) || ms <= 0) return null;
      if (warmup > 0) {
        warmup--;
        return null;
      }
      times.push(ms);
      if (times.length < limits.sampleFrames) return null;
      const target = Math.min(cap, order.indexOf(ceilingFromFrameTimes(times, refreshBudgetMs)));
      times.length = 0;
      if (target < level) {
        windows = 0;
        level = target;
        return order[level];
      }
      if (target === level) {
        windows = 0;
        return null;
      }
      if (++windows < limits.upgradeWindows) return null;
      windows = 0;
      return order[++level];
    },
  };
}

export function createResolutionGovernor({budgetMs = 1000 / 60, minimum = .8} = {}) {
  let scale = 1, average = budgetMs, pressureMs = 0, recoveryMs = 0, cooldownMs = 0;
  return {
    get scale() { return scale; },
    sample(ms, active = true) {
      if (!active) {
        pressureMs = recoveryMs = cooldownMs = 0;
        average = budgetMs;
        return null;
      }
      if (!Number.isFinite(ms) || ms <= 0) return null;
      const elapsed = Math.min(ms, deviceThresholds.maximumFrameMs);
      average += (elapsed - average) * (1 - Math.exp(-elapsed / 300));
      cooldownMs = Math.max(0, cooldownMs - elapsed);
      pressureMs = average > budgetMs * 1.15 ? pressureMs + elapsed : 0;
      recoveryMs = average <= budgetMs * 1.025 ? recoveryMs + elapsed : 0;
      if (cooldownMs > 0) return null;
      const next = pressureMs >= 650 ? Math.max(minimum, scale - .05)
        : recoveryMs >= 3000 ? Math.min(1, scale + .025)
        : scale;
      if (next === scale) return null;
      scale = +next.toFixed(3);
      cooldownMs = 1200;
      pressureMs = recoveryMs = 0;
      return scale;
    },
  };
}
