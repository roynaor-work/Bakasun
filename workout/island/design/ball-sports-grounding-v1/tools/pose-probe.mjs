import {soleSampler} from './support.mjs?v=island-v2-20261107-40';
import {createPoseProbe as legacyProbe} from '../../locomotion-gait-v1/tools/gait-v2.mjs?v=island-v2-20261107-40';

const aliases = {UpperLeg_L:'LeftUpLeg', LowerLeg_L:'LeftLeg', Foot_L:'LeftFoot', Toe_L:'LeftToeBase',
  UpperLeg_R:'RightUpLeg', LowerLeg_R:'RightLeg', Foot_R:'RightFoot', Toe_R:'RightToeBase',
  Thigh_L:'LeftUpLeg', Shin_L:'LeftLeg', Thigh_R:'RightUpLeg', Shin_R:'RightLeg'};

export function createPoseProbe(T, root, {actor = root, floor = 0} = {}) {
  const renamed = [];
  root.traverse(bone => {
    if (!bone.isBone) return;
    const canonical = aliases[bone.name] ?? bone.name.replace(/^mixamorig:?/, '');
    if (canonical === bone.name) return;
    renamed.push([bone, bone.name]);
    bone.name = canonical;
  });
  let probe;
  try {
    probe = legacyProbe(T, root, {actor, shoe: false});
  } finally {
    for (const [bone, name] of renamed) bone.name = name;
  }
  if (!probe) return null;
  const soles = soleSampler(T, root, probe.legs.map(leg => leg.ankle));
  return {...probe, soles, sample() {
    const pose = probe.sample();
    return {...pose, worldPelvis: probe.pelvis.matrixWorld.elements[13],
      soleY: soles?.().map(y => y-floor) ?? null};
  }};
}
