import { createPoseProbe } from '../../../minigames/gait-v2.mjs?v=island-v2-20261107-38';
import { LANDMARKS } from './metrics.mjs';

export function makePoseProbe(T, root, actor = root) {
  const legacy = createPoseProbe(T, root, { actor, shoe: false });
  if (!legacy) return null;
  const bones = new Map();
  root.traverse(bone => { if (bone.isBone) bones.set(bone.name, bone); });
  const landmarks = LANDMARKS.map(name => bones.get(name));
  if (landmarks.some(bone => !bone)) return null;
  return {
    sample() {
      const pose = legacy.sample();
      const m = actor.matrixWorld.elements;
      return {
        position: [m[12], m[13], m[14]], yaw: Math.atan2(m[8], m[10]),
        joints: landmarks.map(bone => bone.matrixWorld.elements.slice(12, 15)),
        restPelvis: pose.restPelvis, torsoUp: pose.torsoUp,
        restAnkle: legacy.bind.map(leg => leg.ankleHeight), knees: pose.legs.map(leg => leg.knee),
        along: pose.legs.map(leg => leg.along),
      };
    },
  };
}
