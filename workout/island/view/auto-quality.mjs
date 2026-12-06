export const SCALES = Object.freeze([1, 0.85, 0.72]);

const WINDOW_MS = 1_000;
const WARMUP_MS = 1_500;
const SETTLE_MS = 2_000;
const MAX_GAP_MS = 1_000;
const RECOVERY_RETRY_MS = 30_000;

export function autoQualityEnabled(search = globalThis.location?.search ?? '') {
  const query = new URLSearchParams(search);
  const fixed = query.get('renderQ')?.trim().toLowerCase();
  return query.get('autoQuality') === '1' && !['1', 'low', 'mid', 'high'].includes(fixed);
}

function percentile(sorted, fraction) {
  return sorted[Math.ceil(sorted.length * fraction) - 1];
}

// Call once from the owning animation loop, using that loop's rAF timestamp.
export function createAutoQuality({ search, applyLevel = () => {} } = {}) {
  if (!autoQualityEnabled(search)) return null;

  let level = 0;
  let disposed = false;
  let previous = null;
  let collectAfter = 0;
  let recoveryAfter = 0;
  let recentRecovery = -Infinity;
  let bad = 0;
  let good = 0;
  let elapsed = 0;
  const spans = [];

  function clearWindow() {
    elapsed = 0;
    spans.length = 0;
  }

  function reset() {
    previous = null;
    bad = 0;
    good = 0;
    clearWindow();
  }

  function sample(now, active = true) {
    if (disposed) return;
    if (!active || !Number.isFinite(now)) {
      if (previous !== null) reset();
      return;
    }
    if (previous === null || now < previous || now - previous >= MAX_GAP_MS) {
      reset();
      previous = now;
      collectAfter = now + WARMUP_MS;
      return;
    }
    if (now === previous) return;
    const duration = now - previous;
    const pastWarmup = previous >= collectAfter;
    previous = now;
    if (!pastWarmup) return;
    spans.push(duration);
    elapsed += duration;
    if (elapsed < WINDOW_MS) return;

    spans.sort((a, b) => a - b);
    const median = percentile(spans, 0.5);
    const tail = percentile(spans, 0.9);
    bad = median > 21 || tail > 35 ? bad + 1 : 0;
    good = median <= 18.5 && tail <= 22 ? good + 1 : 0;
    clearWindow();

    const next = bad >= 2 && level < SCALES.length - 1 ? level + 1
      : good >= 8 && level > 0 && now >= recoveryAfter ? level - 1 : level;
    if (next === level) return;
    applyLevel(next, SCALES[next]);
    if (next < level) recentRecovery = now;
    if (next > level && now - recentRecovery < 12_000) recoveryAfter = now + RECOVERY_RETRY_MS;
    level = next;
    bad = 0;
    good = 0;
    collectAfter = now + SETTLE_MS;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    reset();
    if (level !== 0) {
      applyLevel(0, SCALES[0]);
      level = 0;
    }
  }

  return Object.freeze({ sample, reset, dispose, get level() { return level; } });
}

// The caller still owns CSS dimensions, camera, viewport and its baseline DPR.
export function attachRendererQuality({ renderer, search, afterResize = () => {} }) {
  if (!autoQualityEnabled(search)) return null;
  let base = renderer.getPixelRatio();
  let scale = 1;
  let disposed = false;

  function apply() {
    const ratio = Math.min(base, Math.max(0.75, base * scale));
    if (ratio === renderer.getPixelRatio()) return;
    renderer.setPixelRatio(ratio);
    afterResize();
  }

  const controller = createAutoQuality({ search, applyLevel(_level, value) {
    scale = value;
    apply();
  } });

  return Object.freeze({
    sample: controller.sample,
    reset: controller.reset,
    get level() { return controller.level; },
    setBasePixelRatio(ratio) {
      if (disposed || !Number.isFinite(ratio) || ratio <= 0) return;
      base = ratio;
      apply();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      controller.dispose();
    },
  });
}
