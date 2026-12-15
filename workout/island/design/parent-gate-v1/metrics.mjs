/** Caller supplies aggregate values only. This module never observes play or reads saves. */
export function parentSummary({ todaySeconds = 0, opened = [], totalGames = 6 } = {}) {
  const seconds = Number.isFinite(todaySeconds) ? Math.max(0, Math.min(86400, todaySeconds)) : 0;
  const total = Number.isInteger(totalGames) ? Math.max(0, Math.min(100, totalGames)) : 0;
  const count = Array.isArray(opened) ? Math.min(total, new Set(opened.filter(x => Number.isInteger(x) && x >= 0 && x < total)).size) : 0;
  return Object.freeze({ minutes: Math.floor(seconds / 60), opened: count, totalGames: total });
}
