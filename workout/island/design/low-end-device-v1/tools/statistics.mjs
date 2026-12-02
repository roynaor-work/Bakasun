function quantile(values, q) {
  if (values.length === 0) return null;
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)];
}
export function summarize(trace) {
  const frames = trace.map(row => row[0]);
  const totalMs = frames.reduce((a, b) => a + b, 0);
  const stats = index => {
    const values = trace.map(row => row[index]);
    return {p50: quantile(values, 0.5), p95: quantile(values, 0.95), max: values.length ? Math.max(...values) : null};
  };
  const fps = frames.length * 1000 / totalMs;
  const p95 = quantile(frames, 0.95);
  const late = frames.filter(ms => ms > 34.5).length;
  return {
    frames: frames.length, totalMs, fps: Number.isFinite(fps) ? fps : null,
    p50: quantile(frames, 0.5), p95, p99: quantile(frames, 0.99),
    drops30: frames.reduce((missed, ms) => missed + Math.max(0, Math.round(ms / (1000 / 30)) - 1), 0),
    late, stable30: frames.length >= 30 && fps >= 29.5 && p95 <= 34.5,
    gl: stats(1), canvas2d: stats(2),
  };
}
