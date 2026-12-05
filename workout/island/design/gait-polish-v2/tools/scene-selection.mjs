const distance = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const consecutive = (a, b) => b.frame - a.frame === 7;
const reach = row => row.along[0];
const runClip = state => !state || /run|sprint|jog|gait|dash|closeout/i.test(state);

// Each view contributes the same simulation action, actor and ticks to both columns.
export function pickScenes(trackMap, seed, selected) {
  const threshold = { run: 2.6, dribble: .65, idle: .13 };
  const add = (scene, row, ticks, anchor = row.frame) => {
    if (!selected.has(scene)) selected.set(scene, { scene, seed, actor: row.id, ticks, anchor });
  };
  for (const rows of trackMap.values()) {
    for (let i = 4; i + 4 < rows.length; i++) {
      const row = rows[i], previous = rows[i - 4], next = rows[i + 3];
      if (previous.frame < 30 || row.keeper || !consecutive(previous, next)) continue;
      const ticks = Array.from({ length: 8 }, (_, j) => previous.frame + j);
      if (row.action && row.release) {
        add('action', row, ticks);
        let first = i, last = i;
        while (first > 0 && rows[first - 1].action && rows[first - 1].frame + 1 === rows[first].frame) first--;
        while (last + 1 < rows.length && rows[last + 1].action && rows[last + 1].frame === rows[last].frame + 1) last++;
        if (last - first >= 7) {
          const actionTicks = Array.from({ length: 8 }, (_, j) => rows[first + Math.round((last - first) * j / 7)].frame);
          add('action-cycle', row, actionTicks);
        }
      } else if (ticks.every((_, j) => rows[i - 4 + j].scope === 'dribble') && row.speed > threshold.dribble &&
          (!row.state || /dribble|ball|run|jog|walk/i.test(row.state))) {
        add('dribble', row, ticks);
      } else if (previous.speed > 1.1 && next.speed < .75 && row.speed < previous.speed * .8 && !row.action) {
        add('stop', row, ticks);
      } else if (row.speed > .8 && distance(previous.yaw, next.yaw) > .33 && !row.action) {
        add('turn', row, ticks);
      } else if (ticks.every((_, j) => rows[i - 4 + j].speed < threshold.idle && rows[i - 4 + j].scope === 'idle') &&
          (!row.state || /idle|ready|guard|stance/i.test(row.state))) {
        add('idle', row, ticks);
      } else if (ticks.every((_, j) => rows[i - 4 + j].scope === 'run' && rows[i - 4 + j].speed > threshold.run && runClip(rows[i - 4 + j].state))) {
        add('run', row, ticks);
      }
      if (row.role === 'defender' && !row.action && row.speed > 1.4 &&
          (!row.state || /guard|shuffle|jog|run|walk|close|sprint/i.test(row.state))) add('defender', row, ticks);
    }
    if (selected.has('run-cycle')) continue;
    let peak = null, minimum = Infinity;
    for (let i = 1; i + 1 < rows.length; i++) {
      const row = rows[i];
      if (row.scope !== 'run' || row.speed < threshold.run || !runClip(row.state) || rows[i - 1].frame + 1 !== row.frame) {
        peak = null;
        minimum = Infinity;
        continue;
      }
      minimum = Math.min(minimum, reach(row));
      const high = reach(row) >= reach(rows[i - 1]) && reach(row) > reach(rows[i + 1]);
      if (!high || reach(row) - minimum < .08) continue;
      if (peak !== null && row.frame - peak >= 14 && row.frame - peak <= 84) {
        const ticks = Array.from({ length: 8 }, (_, j) => Math.round(peak + (row.frame - peak) * j / 7));
        add('run-cycle', row, ticks, peak);
        break;
      }
      peak = row.frame;
      minimum = reach(row);
    }
  }
}
