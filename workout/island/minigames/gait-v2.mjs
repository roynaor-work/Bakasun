const TAU = Math.PI * 2;
const STEP_LENGTHS = [
  [.35, .24], [1.5, .63], [2.7, 1.00], [3.8, 1.29],
  [5.6, 1.63], [7.2, 1.80], [9, 2.00], [11, 2.35],
];
const STANCE = .36;
const SIDES = ['Left', 'Right'];
const MID_SPEED = 3.8;
const clamp = (value, lo, hi) => Math.max(lo, Math.min(value, hi));
const smooth = phase => phase * phase * (3 - 2 * phase);

export const gaitEnabled = (search = globalThis.location?.search ?? '') =>
  new URLSearchParams(search).get('gaitV2') === '1';

export function stepLength(speed) {
  const i = STEP_LENGTHS.findIndex(([v]) => v >= speed);
  if (i < 0) return STEP_LENGTHS.at(-1)[1];
  if (i === 0) return STEP_LENGTHS[0][1];
  const [v0, length0] = STEP_LENGTHS[i - 1];
  const [v1, length1] = STEP_LENGTHS[i];
  return length0 + (length1 - length0) * (speed - v0) / (v1 - v0);
}

/** One cycle comprises two steps. Passing dt=0 leaves the rendered pose unchanged. */
export function createDistanceClock(lengthForSpeed = stepLength) {
  let point = null;
  let phase = 0;
  return {
    get phase() { return phase; },
    resetPosition() { point = null; },
    align(value) { phase = (value % 1 + 1) % 1; },
    update({ x, z, vx, vz }, dt, live) {
      if (!(dt > 0)) return phase;
      if (!live) {
        point = null;
        return phase;
      }
      const speed = Math.hypot(vx, vz);
      const distance = point ? Math.hypot(x - point.x, z - point.z) : 0;
      point = { x, z };
      if (speed >= .35 && distance <= Math.max(.30, speed * dt * 2 + .08)) {
        phase = (phase + distance / (2 * lengthForSpeed(speed))) % 1;
      }
      return phase;
    },
  };
}

/** Keep the authored football motion and advance its active gait actions by distance. */
export function createSoccerGaitClock() {
  const clock = createDistanceClock(speed => stepLength(speed) * (1 + .095 * clamp((speed - 4.2) / 3, 0, 1)));
  const overridden = new Map();
  let wasActive = false;
  return {
    restore() {
      for (const [action, rate] of overridden) action.setEffectiveTimeScale(rate);
      overridden.clear();
    },
    update(actions, state, names, p, dt, live) {
      const current = actions[state];
      const active = live && names.includes(state);
      if (active && !wasActive) clock.align(current.time / current.getClip().duration);
      if (!active) clock.resetPosition();
      const phase = clock.update(p, dt, active);
      wasActive = active;
      if (!active) return;
      for (const name of names) {
        const action = actions[name];
        if (!action?.isRunning()) continue;
        overridden.set(action, action.getEffectiveTimeScale());
        action.time = phase * action.getClip().duration;
        action.setEffectiveTimeScale(0);
      }
    },
  };
}

/** Current Hoops snapshots only expose grounded, short gameplay stuns via stumble. */
export function hoopsPlanPlayer(p, live) {
  return live && p.stumble && !p.air && p.y < .03 ? { ...p, stumble: false } : p;
}

export function gaitFoot(phase, length, lift) {
  const halfRange = STANCE * length;
  if (phase < STANCE) return { along: halfRange * (1 - 2 * phase / STANCE), lift: 0 };
  const flight = (phase - STANCE) / (1 - STANCE);
  // Match stance velocity at both boundaries. Lift is zero with zero tangent at contact.
  const t = smooth(flight);
  const tangent = -2 * length * (1 - STANCE);
  const along = halfRange * (2 * t - 1) + tangent * flight * (1 - flight) * (1 - 2 * flight);
  return { along, lift: lift * Math.sin(Math.PI * flight) ** 2 };
}

/** Measure the rendered and bind skeletons with the same landmarks, in world metres. */
export function createPoseProbe(T, root, { actor = root, shoe = true } = {}) {
  const bones = new Map();
  root.traverse(bone => { if (bone.isBone) bones.set(bone.name, bone); });
  const pelvis = bones.get('Hips');
  const head = bones.get('Head');
  const legs = SIDES.map(side => {
    const hip = bones.get(side + 'UpLeg');
    const knee = bones.get(side + 'Leg');
    const ankle = bones.get(side + 'Foot');
    const toe = ankle?.children.find(bone => bone.isBone && /toe/i.test(bone.name));
    return { hip, knee, ankle, toe };
  });
  if (!pelvis || legs.some(({ hip, knee, ankle }) => hip?.parent !== pelvis ||
      !hip || knee?.parent !== hip || !knee || ankle?.parent !== knee)) return null;

  const V = () => new T.Vector3();
  const axis = V(), direction = V(), pole = V();
  const actorOrigin = V(), rootOrigin = V(), hipPosition = V(), parentPosition = V();
  const read = node => V().setFromMatrixPosition(node.matrixWorld);
  const height = () => read(pelvis).y - actorOrigin.y;
  const forward = () => {
    const m = actor.matrixWorld.elements;
    return direction.set(m[8], 0, m[10]).normalize();
  };
  actor.updateWorldMatrix(true, true);
  actorOrigin.setFromMatrixPosition(actor.matrixWorld);
  const bindHeight = height();
  let skin;
  if (shoe) root.traverse(node => {
    if (!skin && node.isSkinnedMesh && node.visible && node.geometry.attributes.skinIndex) skin = node;
  });
  const point = V();
  function findShoe(ankle) {
    const joint = skin?.skeleton.bones.indexOf(ankle) ?? -1;
    if (joint < 0) return null;
    const indices = skin.geometry.attributes.skinIndex, weights = skin.geometry.attributes.skinWeight;
    const components = ['getX', 'getY', 'getZ', 'getW'];
    const f = forward();
    let heel = -1, toe = -1, closest = Infinity, furthest = -Infinity;
    for (let i = 0; i < indices.count; i++) {
      const dominates = components.some(get => indices[get](i) === joint && weights[get](i) >= .65);
      if (!dominates) continue;
      skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld);
      const depth = point.dot(f);
      if (depth < closest) { closest = depth; heel = i; }
      if (depth > furthest) { furthest = depth; toe = i; }
    }
    if (heel < 0 || heel === toe) return null;
    const a = V(), b = V();
    return () => skin.getVertexPosition(heel, a).applyMatrix4(skin.matrixWorld)
      .distanceTo(skin.getVertexPosition(toe, b).applyMatrix4(skin.matrixWorld));
  }
  const bind = legs.map(leg => {
    const a = read(leg.hip), b = read(leg.knee), c = read(leg.ankle);
    const footEnd = leg.toe ? read(leg.toe) : null;
    const readShoe = footEnd ? null : findShoe(leg.ankle);
    return {
      thigh: a.distanceTo(b), shank: b.distanceTo(c), foot: footEnd?.distanceTo(c) ?? readShoe?.() ?? null,
      readShoe,
      ankleHeight: c.y - actorOrigin.y,
      ankleRotation: actor.getWorldQuaternion(new T.Quaternion()).invert()
        .multiply(leg.ankle.getWorldQuaternion(new T.Quaternion())),
    };
  });
  const flex = (a, b, c, forwardAxis) => {
    axis.subVectors(c, a).normalize();
    pole.copy(forwardAxis).addScaledVector(axis, -forwardAxis.dot(axis)).normalize();
    const directionOfKnee = hipPosition.subVectors(b, a).dot(pole);
    const bend = parentPosition.subVectors(b, a).angleTo(rootOrigin.subVectors(c, b)) * 180 / Math.PI;
    return bend < 2 || directionOfKnee >= -.003 ? bend : -bend;
  };
  return {
    actor, pelvis, legs, bind, bindHeight,
    sample() {
      actor.updateWorldMatrix(true, true);
      actorOrigin.setFromMatrixPosition(actor.matrixWorld);
      const f = forward();
      const h = head ? read(head).sub(read(pelvis)) : null;
      return {
        pelvis: height(),
        torsoUp: h ? h.normalize().y : null,
        restPelvis: bindHeight,
        legs: legs.map((leg, i) => {
          const a = read(leg.hip), b = read(leg.knee), c = read(leg.ankle);
          const sign = flex(a, b, c, f), toe = leg.toe ? read(leg.toe) : null;
          return {
            thigh: a.distanceTo(b) / bind[i].thigh,
            shank: b.distanceTo(c) / bind[i].shank,
            foot: bind[i].foot > 1e-6 ? (toe ? toe.distanceTo(c) : bind[i].readShoe()) / bind[i].foot : null,
            knee: sign,
            ankle: c.toArray(),
            along: c.sub(actorOrigin).dot(f),
            y: c.y - actorOrigin.y,
          };
        }),
      };
    },
  };
}

/** Pose-only solve. Root travel, engine timers, ball and one-shot actions stay in the caller. */
export function createGaitLayer(T, root, { actor = root } = {}) {
  const probe = createPoseProbe(T, root, { actor, shoe: false });
  if (!probe) return null;
  const { pelvis, legs, bind, bindHeight } = probe;
  const clock = createDistanceClock();
  const V = () => new T.Vector3();
  const Q = () => new T.Quaternion();
  const body = V(), forward = V(), travel = V(), start = V(), ankle = V(), target = V();
  const axis = V(), pole = V(), kneeTarget = V(), from = V(), to = V(), rotation = Q();
  const yaw = Q(), ankleWorld = Q(), restFoot = Q(), parentWorld = Q();
  const yAxis = V().set(0, 1, 0), xAxis = V().set(1, 0, 0);
  const exitPose = legs.flatMap(leg => [leg.hip, leg.knee, leg.ankle]).map(bone => ({ bone, rotation: Q() }));
  let release = 0;
  let weight = 0;
  let pelvisCorrection = 0;
  let gaitDirection = null;

  function aim(bone, child, worldTarget) {
    from.copy(child.position).multiply(bone.scale).applyQuaternion(bone.quaternion).normalize();
    bone.parent.worldToLocal(to.copy(worldTarget)).sub(bone.position).normalize();
    bone.quaternion.premultiply(rotation.setFromUnitVectors(from, to)).normalize();
    bone.updateWorldMatrix(false, false);
  }

  function solve(leg, rest, phase, length, speed, floor, stride) {
    start.setFromMatrixPosition(leg.hip.matrixWorld);
    ankle.setFromMatrixPosition(leg.ankle.matrixWorld);
    leg.ankle.getWorldQuaternion(ankleWorld);
    const foot = gaitFoot(phase, length, clamp(.13 + (speed - MID_SPEED) * .036, .09, .28));
    if (stride) {
      target.set(start.x, floor + rest.ankleHeight + foot.lift, start.z).addScaledVector(travel, foot.along);
      ankle.lerp(target, weight);
    }
    axis.subVectors(ankle, start);
    if (axis.lengthSq() < 1e-8) axis.set(0, -1, 0);
    const { thigh: a, shank: b } = rest;
    const distanceAt = degrees => Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(degrees * Math.PI / 180));
    const rawDistance = axis.length();
    const distance = clamp(rawDistance, distanceAt(125), distanceAt(6));
    axis.normalize();
    pole.copy(stride ? travel : forward).addScaledVector(axis, -axis.dot(stride ? travel : forward));
    if (pole.lengthSq() < 1e-6) pole.copy(forward).addScaledVector(axis, -axis.dot(forward));
    if (pole.lengthSq() < 1e-6) return;
    pole.normalize();
    if (!stride && distance === rawDistance &&
        to.setFromMatrixPosition(leg.knee.matrixWorld).sub(start).dot(pole) >= 0) return;
    const along = (a * a - b * b + distance * distance) / (2 * distance);
    kneeTarget.copy(start).addScaledVector(axis, along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
    target.copy(start).addScaledVector(axis, distance);
    aim(leg.hip, leg.knee, kneeTarget);
    aim(leg.knee, leg.ankle, target);
    if (stride) {
      const pitch = foot.lift ? -.16 * Math.sin(phase * TAU) : 0;
      restFoot.copy(yaw).multiply(rotation.setFromAxisAngle(xAxis, pitch)).multiply(rest.ankleRotation);
      ankleWorld.slerp(restFoot, weight);
    }
    leg.ankle.quaternion.copy(leg.knee.getWorldQuaternion(parentWorld).invert()).multiply(ankleWorld).normalize();
    leg.ankle.updateWorldMatrix(false, false);
  }

  return {
    probe,
    get phase() { return clock.phase; },
    reset() {
      clock.resetPosition();
      weight = pelvisCorrection = release = 0;
      gaitDirection = null;
    },
    apply(p, dt, { live, locomotion, upright = false, floor = 0 }) {
      if (!(dt > 0)) return false;
      if (!live) { this.reset(); return false; }
      const speed = Math.hypot(p.vx, p.vz);
      actor.updateWorldMatrix(true, true);
      const m = actor.matrixWorld.elements;
      forward.set(m[8], 0, m[10]).normalize();
      travel.set(p.vx, 0, p.vz).normalize();
      const stride = locomotion && speed >= 1.55 && travel.dot(forward) > .65;
      if (stride) {
        if (gaitDirection && gaitDirection.dot(travel) < .3) {
          clock.resetPosition();
          weight = 0;
        }
        if (gaitDirection) gaitDirection.lerp(travel, clamp(dt * 12, 0, 1)).normalize();
        else gaitDirection = travel.clone();
        travel.copy(gaitDirection);
      } else gaitDirection = null;
      const phase = clock.update(p, dt, stride);
      weight = clamp(weight + (stride ? 1 : -1) * dt / .15, 0, 1);
      if (!stride && !upright && !release) {
        pelvisCorrection = 0;
        return false;
      }
      const floorHeight = floor + bindHeight * .76;
      const currentHeight = body.setFromMatrixPosition(pelvis.matrixWorld).y;
      const correction = upright ? clamp(floorHeight - currentHeight, 0, bindHeight * .35) : 0;
      pelvisCorrection += clamp(correction - pelvisCorrection, -.9 * dt, .9 * dt);
      if (pelvisCorrection > 1e-5) {
        body.y += pelvisCorrection;
        pelvis.position.copy(pelvis.parent.worldToLocal(body));
        pelvis.updateWorldMatrix(false, true);
      }
      yaw.setFromAxisAngle(yAxis, Math.atan2(forward.x, forward.z));
      const length = stepLength(speed);
      if (stride || upright) {
        for (let i = 0; i < legs.length; i++) {
          solve(legs[i], bind[i], (phase + i * .5) % 1, length, speed, floor, stride);
        }
      }
      if (stride) {
        for (const pose of exitPose) pose.rotation.copy(pose.bone.quaternion);
        release = 1;
      } else if (release) {
        release = Math.max(0, release - dt / .15);
        for (const pose of exitPose) pose.bone.quaternion.slerp(pose.rotation, smooth(release));
      }
      return stride || release > 0;
    },
  };
}
