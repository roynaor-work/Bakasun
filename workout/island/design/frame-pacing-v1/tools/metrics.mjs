/** Pure trace analysis. All times are seconds; world positions are metres.
 *
 * Each adjacent sample pair defines a velocity at its time midpoint. Adjacent
 * velocities define acceleration at the midpoint of those velocity times:
 *   a_i = (v_i - v_(i-1)) / ((dt_i + dt_(i-1)) / 2).
 * Jerk is the difference of adjacent accelerations divided by the elapsed time
 * between their midpoints, equivalent to the mean of their central intervals.
 * This handles gaps without pretending that callbacks remained evenly spaced.
 *
 * Unweighted RMS gives every observed derivative equal weight. Time-weighted
 * RMS weights squared norms by the interval between the differentiated sample
 * times. Velocity-deviation weights use the same central interval as their
 * acceleration. Both forms include drop gaps. There is no internal warm-up
 * crop, steady-window selection, resampling, interpolation or outlier removal.
 *
 * A `cut` on sample i makes interval (i-1, i) discontinuous: no velocity or
 * higher derivative crosses it, and derivative history restarts at sample i.
 * `maxJump` still includes its displacement; `maxContinuousJump` excludes it.
 * Duplicate counts exclude cut intervals. A duplicate is labelled "moving"
 * only when an immediately adjacent continuous interval moved > 1e-6 units.
 * Other duplicates are labelled "static"; this is a local classification,
 * not an inference about an object's unobserved motion during a dropped frame.
 */

const DUPLICATE_EPSILON = 1e-9;
const MOVING_NEIGHBOUR_EPSILON = 1e-6;

const norm = vector => Math.hypot(...vector);
const subtract = (a, b) => a.map((value, axis) => value - b[axis]);
const divide = (vector, divisor) => vector.map(value => value / divisor);

function accumulator() {
  return { count: 0, squares: 0, weightedSquares: 0, weight: 0, max: 0 };
}

function addRms(sum, value, weight) {
  sum.count++;
  sum.squares += value * value;
  sum.weightedSquares += value * value * weight;
  sum.weight += weight;
  sum.max = Math.max(sum.max, value);
}

function rms(sum) {
  return sum.count ? Math.sqrt(sum.squares / sum.count) : 0;
}

function weightedRms(sum) {
  return sum.weight ? Math.sqrt(sum.weightedSquares / sum.weight) : 0;
}

function point(frame, field, keys, index) {
  const source = frame[field];
  const values = keys.map(key => source?.[key] ?? (key === 'y' ? 0 : undefined));
  if (values.some(value => !Number.isFinite(value))) {
    throw new TypeError(`Invalid ${field}.${keys.join('/')} at frame ${index}`);
  }
  return values;
}

function subjectMetrics(frames, field, keys) {
  const points = frames.map((frame, index) => point(frame, field, keys, index));
  const displacements = points.map((position, i) => i ? norm(subtract(position, points[i - 1])) : 0);
  const velocity = accumulator(), deviation = accumulator(), acceleration = accumulator(), jerk = accumulator();
  let previousVelocity = null, previousAcceleration = null;
  let duplicateCount = 0, movingDuplicateCount = 0, cutTransitions = 0;
  let maxJump = 0, maxContinuousJump = 0, pathLength = 0;

  for (let i = 1; i < frames.length; i++) {
    const displacement = displacements[i];
    maxJump = Math.max(maxJump, displacement);
    if (frames[i].cut) {
      cutTransitions++;
      previousVelocity = previousAcceleration = null;
      continue;
    }
    maxContinuousJump = Math.max(maxContinuousJump, displacement);
    pathLength += displacement;
    const interval = frames[i].t - frames[i - 1].t;
    const time = (frames[i].t + frames[i - 1].t) / 2;
    const vector = divide(subtract(points[i], points[i - 1]), interval);
    addRms(velocity, norm(vector), interval);

    if (displacement <= DUPLICATE_EPSILON) {
      duplicateCount++;
      const previousMoved = i > 1 && !frames[i - 1].cut && displacements[i - 1] > MOVING_NEIGHBOUR_EPSILON;
      const nextMoved = i + 1 < frames.length && !frames[i + 1].cut && displacements[i + 1] > MOVING_NEIGHBOUR_EPSILON;
      if (previousMoved || nextMoved) movingDuplicateCount++;
    }

    if (previousVelocity) {
      const centralInterval = time - previousVelocity.time;
      const difference = subtract(vector, previousVelocity.vector);
      const accelerationVector = divide(difference, centralInterval);
      const accelerationTime = (time + previousVelocity.time) / 2;
      addRms(deviation, norm(difference), centralInterval);
      addRms(acceleration, norm(accelerationVector), centralInterval);
      if (previousAcceleration) {
        const jerkInterval = accelerationTime - previousAcceleration.time;
        const jerkVector = divide(subtract(accelerationVector, previousAcceleration.vector), jerkInterval);
        addRms(jerk, norm(jerkVector), jerkInterval);
      }
      previousAcceleration = { vector: accelerationVector, time: accelerationTime };
    }
    previousVelocity = { vector, time };
  }

  return {
    samples: frames.length,
    continuousIntervals: velocity.count,
    cutTransitions,
    pathLength,
    speedRms: rms(velocity),
    speedTimeWeightedRms: weightedRms(velocity),
    maxSpeed: velocity.max,
    velocityDeviationRms: rms(deviation),
    velocityDeviationTimeWeightedRms: weightedRms(deviation),
    velocityDeviationSamples: deviation.count,
    accelerationRms: rms(acceleration),
    accelerationTimeWeightedRms: weightedRms(acceleration),
    accelerationSamples: acceleration.count,
    maxAcceleration: acceleration.max,
    jerkRms: rms(jerk),
    jerkTimeWeightedRms: weightedRms(jerk),
    jerkSamples: jerk.count,
    maxJerk: jerk.max,
    duplicateCount,
    movingDuplicateCount,
    staticDuplicateCount: duplicateCount - movingDuplicateCount,
    maxJump,
    maxContinuousJump,
  };
}

/** Analyze every supplied displayed callback. Callers own any warm-up policy.
 * Empty traces produce zero values plus zero sample counts, never NaN/Infinity.
 * Times must be strictly increasing; an invalid trace throws instead of silently
 * dropping frames. Input objects are read only and are never modified.
 */
export function summarizeFrames(frames) {
  if (!Array.isArray(frames)) throw new TypeError('Expected an array of frames');
  const histogram = {};
  let stepsMax = 0, stepsTotal = 0, gapsCount = 0, droppedCount = 0, physicsLostSeconds = 0;
  let cuts = 0, dtSum = 0, dtMax = 0;
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    if (!Number.isFinite(frame.t) || (i && frame.t <= frames[i - 1].t)) throw new TypeError(`Non-increasing timestamp at frame ${i}`);
    if (!Number.isFinite(frame.dt) || frame.dt < 0) throw new TypeError(`Invalid dt at frame ${i}`);
    if (!Number.isInteger(frame.steps) || frame.steps < 0) throw new TypeError(`Invalid physics steps at frame ${i}`);
    const dropped = frame.droppedBefore ?? 0, lost = frame.physicsLostSeconds ?? 0;
    if (!Number.isInteger(dropped) || dropped < 0) throw new TypeError(`Invalid dropped count at frame ${i}`);
    if (!Number.isFinite(lost) || lost < 0) throw new TypeError(`Invalid lost physics time at frame ${i}`);
    histogram[frame.steps] = (histogram[frame.steps] || 0) + 1;
    stepsMax = Math.max(stepsMax, frame.steps);
    stepsTotal += frame.steps;
    if (dropped) gapsCount++;
    droppedCount += dropped;
    physicsLostSeconds += lost;
    if (frame.cut) cuts++;
    dtSum += frame.dt;
    dtMax = Math.max(dtMax, frame.dt);
  }

  return {
    frameCount: frames.length,
    elapsedSeconds: frames.length > 1 ? frames.at(-1).t - frames[0].t : 0,
    summedFrameSeconds: dtSum,
    meanFrameSeconds: frames.length ? dtSum / frames.length : 0,
    maxFrameSeconds: dtMax,
    cuts,
    steps: { histogram, max: stepsMax, total: stepsTotal },
    gaps: { count: gapsCount, droppedCount },
    physicsLostSeconds,
    player: subjectMetrics(frames, 'player', ['x', 'y', 'z']),
    ball: subjectMetrics(frames, 'ball', ['x', 'y', 'z']),
    camera: subjectMetrics(frames, 'camera', ['x', 'y', 'z']),
    cameraTarget: subjectMetrics(frames, 'camera', ['tx', 'ty', 'tz']),
    cameraFov: subjectMetrics(frames, 'camera', ['fov']),
  };
}
