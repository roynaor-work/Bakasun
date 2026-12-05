const limits = {hover: .035, penetration: -.025, change: .09, stableFrames: 6, maxFallFrames: 60};
export { limits };

const low = row => row.pelvis < .65 * row.restPelvis ||
  (Number.isFinite(row.torsoUp) && row.torsoUp < .70);
const categories = ['fall', 'hover', 'penetration', 'pelvisChange'];

export function groundingMetrics(tracks) {
  const summary = {frames: 0, eligible: 0, soleFrames: 0,
    counts: Object.fromEntries(categories.map(key => [key, 0])), first: {}, roles: {}};
  const note = (kind, start, last, value) => {
    summary.counts[kind]++;
    const role = summary.roles[start.role] ??= Object.fromEntries(categories.map(key => [key, 0]));
    role[kind]++;
    summary.first[kind] ??= {id: start.id, role: start.role, first: start.frame,
      last: last.frame, state: start.state, value: +value.toFixed(4)};
  };
  for (const rows of tracks.values()) {
    let previous, fall, hover, penetration;
    function finish(end, encounter, kind) {
      if (encounter?.length >= limits.stableFrames) note(kind, encounter.first, end, encounter.extreme);
    }
    for (const row of rows) {
      summary.frames++;
      const consecutive = previous?.frame + 1 === row.frame;
      const ordinary = row.eligible ?? ['', 'cross', 'spin', 'pass', 'steal'].includes(row.action);
      const continuous = consecutive && previous.ordinary &&
        Math.hypot((row.x ?? 0)-(previous.x ?? 0),(row.z ?? 0)-(previous.z ?? 0)) < .40;
      if (!ordinary || !continuous) {
        if (previous) {
          finish(previous, hover, 'hover');
          finish(previous, penetration, 'penetration');
        }
        fall = hover = penetration = null;
      }
      if (ordinary) {
        summary.eligible++;
        if (low(row)) {
          if (fall) {
            fall.length++;
            fall.extreme = Math.min(fall.extreme, row.pelvis / row.restPelvis);
          } else if (continuous && !low(previous)) {
            fall = {first: row, length: 1, extreme: row.pelvis / row.restPelvis};
          }
        } else {
          if (fall?.length >= 3 && fall.length <= limits.maxFallFrames) {
            note('fall', fall.first, row, fall.extreme);
          }
          fall = null;
        }
        const y = row.soleY?.every(Number.isFinite) ? Math.min(...row.soleY) : NaN;
        if (Number.isFinite(y)) summary.soleFrames++;
        if (y > limits.hover) {
          hover ??= {first: row, length: 0, extreme: y};
          hover.length++;
          hover.extreme = Math.max(hover.extreme, y);
        } else {
          finish(previous, hover, 'hover');
          hover = null;
        }
        if (y < limits.penetration) {
          penetration ??= {first: row, length: 0, extreme: y};
          penetration.length++;
          penetration.extreme = Math.min(penetration.extreme, y);
        } else {
          finish(previous, penetration, 'penetration');
          penetration = null;
        }
        const h = row.worldPelvis ?? row.pelvis;
        if (continuous) {
          const delta = h - (previous.worldPelvis ?? previous.pelvis);
          if (Math.abs(delta) > limits.change) note('pelvisChange', row, row, delta);
        }
      }
      previous = {...row, ordinary};
    }
    if (previous) {
      finish(previous, hover, 'hover');
      finish(previous, penetration, 'penetration');
    }
  }
  return summary;
}
