import { Quaternion, Vector3 } from '../../vendor/three.module.js';
import { adaptPlaybackRate, createFootContactState, FOOT_CONTACT_DEFAULTS, stepFootContact } from './foot-contact.mjs';

const SIDES = ['left', 'right'];
const COMPONENTS = ['getX', 'getY', 'getZ', 'getW'];
const LEG_NAMES = ['UpLeg', 'Leg', 'Foot'];
const SHOE_SOLE_REGION = 5;
const SOLE_BAND_METERS = 0.012;

function canonicalLegs(root) {
  const bones = new Map();
  root.traverse(node => { if (node.isBone) bones.set(node.name, node); });
  return Object.fromEntries(SIDES.map(side => {
    const prefix = side[0].toUpperCase() + side.slice(1);
    const [hip, knee, ankle] = LEG_NAMES.map(suffix => bones.get(prefix + suffix));
    if (!hip || hip.parent?.name !== 'Hips' || knee?.parent !== hip || ankle?.parent !== knee) {
      throw new TypeError(`Missing direct canonical ${side} leg chain (Hips → UpLeg → Leg → Foot)`);
    }
    return [side, { hip, knee, ankle }];
  }));
}

function mainJoint(indices, weights, vertex) {
  let maxWeight = 0;
  let joint = -1;
  for (const get of COMPONENTS) {
    const weight = weights[get](vertex);
    if (weight > maxWeight) {
      maxWeight = weight;
      joint = indices[get](vertex);
    }
  }
  return joint;
}

// Calibrate at rest, once per avatar. When a mesh marks sole vertices, those
// take precedence over other vertices with dominant ankle skinning.
function calibrateSoles(root, chains, offsets) {
  if (SIDES.every(side => offsets[side])) return offsets;
  root.updateWorldMatrix(true, false);
  root.updateMatrixWorld(true);
  const points = Object.fromEntries(SIDES.map(side => [side, { sole: [], foot: [] }]));
  const vertex = new Vector3();
  root.traverse(mesh => {
    if (!mesh.isSkinnedMesh || !mesh.visible) return;
    const { position, skinIndex, skinWeight, _region, _REGION } = mesh.geometry.attributes;
    if (!position || !skinIndex || !skinWeight) return;
    const sideByJoint = new Map(SIDES.map(side => [mesh.skeleton.bones.indexOf(chains[side].ankle), side]));
    sideByJoint.delete(-1);
    const regions = mesh.userData.v22Regions;
    const regionAttribute = _region || _REGION;
    for (let i = 0; i < position.count; i++) {
      const side = sideByJoint.get(mainJoint(skinIndex, skinWeight, i));
      if (!side || offsets[side]) continue;
      const region = regions?.[i] ?? regionAttribute?.getX(i);
      if (region != null && region !== SHOE_SOLE_REGION && region !== 4 && region !== 13) continue;
      mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
      points[side][region === SHOE_SOLE_REGION ? 'sole' : 'foot'].push(vertex.toArray());
    }
  });

  const rootY = root.matrixWorld.elements[13];
  return Object.fromEntries(SIDES.map(side => {
    if (offsets[side]) return [side, offsets[side]];
    const ankle = chains[side].ankle;
    const vertices = points[side].sole.length ? points[side].sole : points[side].foot;
    const floor = vertices.reduce((min, point) => Math.min(min, point[1]), Infinity);
    const center = new Vector3();
    let count = 0;
    for (const [x, y, z] of vertices) {
      if (y > floor + SOLE_BAND_METERS) continue;
      center.x += x;
      center.y += y;
      center.z += z;
      count++;
    }
    if (count) center.multiplyScalar(1 / count);
    else center.set(ankle.matrixWorld.elements[12], rootY, ankle.matrixWorld.elements[14]);
    return [side, ankle.worldToLocal(center).toArray()];
  }));
}

/** Returns the authored speed at rate 1 for supported moving loops. */
export function hoopsLoopClipSpeed(plan, { profileGaits, clipData, stopClips, scale = 1 } = {}) {
  if (plan.kind !== 'loop' || plan.group === 'idle'
      || plan.clip === profileGaits?.stand || plan.clip === 'defensive_stance') return null;
  const candidates = plan.dribble ? profileGaits?.dribble : profileGaits?.gaits;
  const entry = candidates?.find(gait => gait.name === plan.clip);
  const fallback = plan.closeout ? 0.9
    : plan.sideways && plan.dribble ? 1.05
      : plan.group === 'def' && /defensive_slide/.test(plan.clip) ? 0.55 : null;
  const speed = plan.fastSlide
    ? stopClips?.meta.slide.refSpeed * stopClips?.scale
    : entry?.rate ?? entry?.ref ?? clipData?.refSpeed ?? fallback;
  return Number.isFinite(speed * scale) && speed * scale > 0 ? speed * scale : null;
}

/**
 * One adapter per Three.js avatar with the canonical leg tree and uniform
 * scale through the leg hierarchy. Construct in bind pose, before sampling.
 * `soleOffsets` can override calibration with ankle-local metre coordinates.
 */
export function createCanonicalFootContact(root, { soleOffsets = {}, ...settings } = {}) {
  const chains = canonicalLegs(root);
  const offsets = calibrateSoles(root, chains, soleOffsets);
  const sole = new Vector3();
  const position = new Vector3();
  const from = new Vector3();
  const to = new Vector3();
  const delta = new Quaternion();
  const ankleWorld = new Quaternion();
  const parentWorld = new Quaternion();
  let contact = createFootContactState();
  let cadence = null;
  let cadenceClipSpeed;

  function reset() {
    contact = createFootContactState();
    cadence = null;
    cadenceClipSpeed = undefined;
  }

  function sample() {
    const legs = {};
    for (const side of SIDES) {
      const { hip, knee, ankle } = chains[side];
      hip.updateWorldMatrix(true, true);
      const hipPosition = position.setFromMatrixPosition(hip.matrixWorld).toArray();
      const kneePosition = position.setFromMatrixPosition(knee.matrixWorld).toArray();
      const anklePosition = position.setFromMatrixPosition(ankle.matrixWorld).toArray();
      legs[side] = {
        hip: hipPosition,
        knee: kneePosition,
        ankle: anklePosition,
        sole: sole.fromArray(offsets[side]).applyMatrix4(ankle.matrixWorld).toArray(),
        upperLength: position.fromArray(hipPosition).distanceTo(to.fromArray(kneePosition)),
        lowerLength: position.fromArray(kneePosition).distanceTo(to.fromArray(anklePosition)),
      };
    }
    return legs;
  }

  // Rotate the existing segment axis in its parent's frame. Translations,
  // local bone scales and the original ankle's world orientation are retained.
  function pointChildAt(bone, child, worldTarget) {
    from.copy(child.position).multiply(bone.scale).applyQuaternion(bone.quaternion).normalize();
    to.fromArray(worldTarget);
    bone.parent.worldToLocal(to).sub(bone.position).normalize();
    delta.setFromUnitVectors(from, to);
    bone.quaternion.premultiply(delta).normalize();
  }

  return {
    sample,
    reset,
    playbackRate({ dt, bodySpeed, clipSpeed, active = true, previousRate = 1 }) {
      if (!active || !Number.isFinite(clipSpeed) || clipSpeed <= 0) {
        cadence = null;
        cadenceClipSpeed = undefined;
        return previousRate;
      }
      const maxGap = settings.maxFrameGap ?? FOOT_CONTACT_DEFAULTS.maxFrameGap;
      const prior = cadence == null || dt > maxGap ? previousRate : cadence * cadenceClipSpeed / clipSpeed;
      cadence = adaptPlaybackRate(prior, { dt: dt <= maxGap ? dt : 0, bodySpeed, clipSpeed }, settings);
      cadenceClipSpeed = clipSpeed;
      return cadence;
    },
    update(frame) {
      if (frame.reset) reset();
      const source = sample();
      const result = stepFootContact(contact, { ...frame, legs: source }, settings);
      contact = result.state;
      for (const side of SIDES) {
        const solved = result.legs[side];
        if (solved.weight <= 0 || position.fromArray(solved.ankle).distanceToSquared(to.fromArray(source[side].ankle)) < 1e-16) continue;
        const { hip, knee, ankle } = chains[side];
        ankle.getWorldQuaternion(ankleWorld);
        pointChildAt(hip, knee, solved.knee);
        pointChildAt(knee, ankle, solved.ankle);
        knee.getWorldQuaternion(parentWorld);
        ankle.quaternion.copy(parentWorld.invert()).multiply(ankleWorld).normalize();
        hip.updateWorldMatrix(true, true);
      }
      return result;
    },
  };
}
