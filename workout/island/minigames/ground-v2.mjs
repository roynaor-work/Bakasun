/** Ground contact for the ball sports (Codex design/ball-sports-grounding-v1, wired v25.14 under the existing `?gaitV2=1`; off by default).
 * A vertical offset in metres for a visual root, solved after the authored pose from the lowest real shoe vertex: the root must rebuild
 * its own position every frame, the engine, the clip clock and the gameplay coordinates are never touched. ground-lift.mjs and
 * ground-probe.mjs are the pack's tools/support.mjs and tools/pose-probe.mjs (only the import paths differ). */
import {createGroundLift} from './ground-lift.mjs?v=island-v2-20261107-40';
import {createPoseProbe} from './ground-probe.mjs?v=island-v2-20261107-40';

/** null when the rig has no supported leg chain or too few shoe vertices: the caller keeps the plain pose. */
export function createGroundFix(T, root, {actor = root, floor = 0, ...lift} = {}) {
  let probe = null;
  try { probe = createPoseProbe(T, root, {actor, floor}); } catch { probe = null; }
  if (!probe?.soles) return null;
  const lifter = createGroundLift({floor, ...lift});
  return {
    probe,
    reset() { lifter.reset(); },
    /** The offset for this frame; `pelvis` feeds the pack's per-frame pelvis step limit (off when the pack measured without it). */
    solve(dt, grounded, pelvis = true) {
      const sole = Math.min(...probe.soles());
      return lifter.solve(sole, dt, grounded, pelvis ? probe.pelvis.matrixWorld.elements[13] : undefined);
    },
  };
}
