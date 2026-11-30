// SPDX-License-Identifier: CC0-1.0
// Samples the local canonical clips and solves shoe contacts for a fixed actor
// on a horizontal floor. The GLB supplies the rigid support points in Foot space.
import {createSkinClearance} from './clearance.mjs';

const SAMPLE_RATE = 90;
const CONTACT_HEIGHT = .028;
const CONTACT_SPEED = .90;
const MAX_PLANT_CORRECTION = .135;
const MIN_SUPPORT_SECONDS = .045;
const FADE_SECONDS = .115;
const FLOOR_MARGIN = .000025;
const SIDES = ['Left', 'Right'];
const ease = x => { x = Math.max(0, Math.min(1, x)); return x*x*(3-2*x); };

function support(matrix, points) {
  const e = matrix.elements;
  let min = Infinity, index = 0;
  for (let i = 0; i < points.length; i += 3) {
    const y = e[1]*points[i] + e[5]*points[i+1] + e[9]*points[i+2] + e[13];
    if (y < min) { min = y; index = i; }
  }
  return {min, index};
}

function sampler(bones, clip) {
  const bindings = new Map(clip.tracks.map(track => [track.name, track]));
  const quaternion = Object.keys(bones).map(name => {
    const source = bindings.get(name + '.quaternion');
    if (!source) throw Error('Canonical quaternion track missing for ' + name);
    return [bones[name].quaternion, source.createInterpolant()];
  });
  const position = bindings.get('Hips.position')?.createInterpolant();
  if (!position) throw Error('Canonical Hips.position track missing');
  return time => {
    for (const [target, interpolate] of quaternion) target.fromArray(interpolate.evaluate(time)).normalize();
    bones.Hips.position.fromArray(position.evaluate(time));
  };
}

export function createContactMotion(T, actor, {groundY = 0} = {}) {
  const {root, bones} = actor;
  const shoes = root.userData.shoeSupport;
  const legs = SIDES.map(side => {
    const points = shoes?.[side];
    if (!points?.length) throw Error('Shoe support points missing for ' + side);
    return {upper: bones[side + 'UpLeg'], lower: bones[side + 'Leg'], foot: bones[side + 'Foot'], points};
  });
  const clearance = createSkinClearance(T, actor);
  const plans = new WeakMap();
  const vec = () => new T.Vector3();
  const quat = () => new T.Quaternion();
  const pointAt = (leg, i, target = vec()) =>
    target.fromArray(leg.points, i).applyMatrix4(leg.foot.matrixWorld);
  const rawPose = (sample, time) => {
    sample(time); root.updateWorldMatrix(true, false); root.updateMatrixWorld(true);
  };

  function buildPlan(clip) {
    const sample = sampler(bones, clip);
    const steps = Math.max(2, Math.ceil(clip.duration * SAMPLE_RATE));
    const dt = clip.duration / steps;
    const source = legs.map(() => []);
    const cyclic = Boolean(clip.userData?.loop);
    const tAt = i => i === steps ? clip.duration : i * dt;
    for (let i = 0; i <= steps; i++) {
      rawPose(sample, tAt(i));
      for (const [side, leg] of legs.entries()) {
        const matrix = leg.foot.matrixWorld.clone(), e = matrix.elements;
        const up = e[5] / Math.hypot(e[4], e[5], e[6]);
        const marker = vec().set(0, -.075, .075).applyMatrix4(matrix);
        source[side].push({near: support(matrix, leg.points).min <= groundY + CONTACT_HEIGHT && up > .55,
          matrix, marker});
      }
    }

    const entries = legs.map((leg, side) => {
      const samples = source[side], spans = [];
      const spansSeam = cyclic && samples[0].marker.distanceTo(samples[steps].marker) <= .05;
      const wrapped = i => samples[i < 0 ? i + steps : (i > steps ? i - steps : i)];
      const valid = samples.map(({near}, i) => {
        const lo = spansSeam ? i - 2 : Math.max(0, i - 2);
        const hi = spansSeam ? i + 2 : Math.min(steps, i + 2);
        const a = wrapped(lo).marker, b = wrapped(hi).marker;
        const speed = Math.hypot(a.x - b.x, a.z - b.z) / ((hi - lo) * dt);
        return near && speed <= CONTACT_SPEED;
      });
      for (let i = 0; i <= steps; i++) {
        if (!valid[i]) continue;
        const first = i;
        while (i + 1 <= steps && valid[i + 1]) i++;
        spans.push([first, i]);
      }
      if (spansSeam && spans.length > 1 && spans[0][0] === 0 && spans.at(-1)[1] === steps) {
        const early = spans.shift(), late = spans.pop();
        spans.push([late[0], early[1] + steps]);
      }
      const windows = spans.filter(([a, b]) => dt * (b - a) >= MIN_SUPPORT_SECONDS).map(([a, b]) => {
        const middle = wrapped(Math.round((a + b) / 2)).matrix;
        const point = support(middle, leg.points).index;
        const rigid = quat().setFromRotationMatrix(new T.Matrix4().extractRotation(middle));
        const xz = vec(), temp = vec();
        for (let i = a; i <= b; i++) xz.add(temp.fromArray(leg.points, point).applyMatrix4(wrapped(i).matrix));
        xz.multiplyScalar(1 / (b - a + 1));
        let maximum = 0;
        const offset = vec().fromArray(leg.points, point).multiplyScalar(middle.getMaxScaleOnAxis()).applyQuaternion(rigid);
        for (let i = a; i <= b; i++) {
          const e = wrapped(i).matrix.elements;
          maximum = Math.max(maximum, Math.hypot(e[12] + offset.x - xz.x, e[14] + offset.z - xz.z));
        }
        return {start: tAt(a), end: tAt(b), wrap: b > steps, point, x: xz.x, z: xz.z, rigid, maximum};
      }).filter(window => window.maximum <= MAX_PLANT_CORRECTION);

      const offsets = spansSeam ? [-clip.duration, 0, clip.duration] : [0];
      const timeline = windows.flatMap(window => offsets.map(offset => ({
        window, start: window.start + offset, end: window.end + offset,
      }))).sort((a, b) => a.start - b.start);
      return {windows, timeline};
    });
    return {sample, windows: entries.map(entry => entry.windows), timelines: entries.map(entry => entry.timeline)};
  }

  function weightAt(plan, side, time) {
    const order = plan.timelines[side];
    for (const [i, item] of order.entries()) {
      const {start, end, window} = item;
      if (time >= start && time <= end) return {weight: 1, window};
      const prev = order[i - 1], next = order[i + 1];
      const before = prev ? (start - prev.end) / 2 : FADE_SECONDS;
      const after = next ? (next.start - end) / 2 : FADE_SECONDS;
      const fade = Math.min(FADE_SECONDS, time < start ? before : after);
      const distance = Math.max(start - time, time - end);
      if (fade > 0 && distance < fade) return {weight: ease(1 - distance / fade), window};
    }
    return {weight: 0, window: null};
  }

  const translation = vec(), nextHip = vec(), accum = vec(), difference = vec();
  const ankleScale = vec(), anchorOffset = vec(), wantedMatrix = new T.Matrix4();
  const forward = vec(), adjusted = vec(), rawAnkle = vec(), bend = vec();
  const oldDirection = vec(), newDirection = vec(), targetKnee = vec(), h = vec(), k = vec(), f = vec();
  const delta = quat(), parentWorld = quat(), world = quat();
  const facing = vec(), steady = vec(), yaw = quat(), plantRotation = quat();
  const worldUp = new T.Vector3(0, 1, 0);
  const headingOf = (q, target) => target.set(0, 0, 1).applyQuaternion(q);
  function plantedOrientation(out, target, weight) {
    headingOf(out, facing);
    headingOf(target, steady);
    const angle = Math.atan2(facing.x, facing.z) - Math.atan2(steady.x, steady.z);
    yaw.setFromAxisAngle(worldUp, angle);
    out.slerp(plantRotation.copy(target).premultiply(yaw), weight);
  }
  const state = legs.map(() => ({hip: vec(), knee: vec(), ankle: vec(), goal: vec(), footWorld: quat(),
    upperLength: 0, lowerLength: 0, reach: 0, moving: false}));

  function aim(bone, from, to) {
    oldDirection.copy(from).normalize();
    newDirection.copy(to).normalize();
    delta.setFromUnitVectors(oldDirection, newDirection);
    bone.getWorldQuaternion(world).premultiply(delta);
    bone.parent.getWorldQuaternion(parentWorld).invert();
    bone.quaternion.copy(parentWorld.multiply(world)).normalize();
    bone.updateWorldMatrix(false, true);
  }

  function fitHip() {
    // Project the pelvis into the intersection of both legs' reach spheres.
    // Usually the original pelvis already fits and this returns a zero vector.
    translation.set(0, 0, 0);
    for (let step = 0; step < 16; step++) {
      let largest = 0;
      accum.set(0, 0, 0);
      for (const s of state) {
        difference.copy(s.goal).sub(s.hip).sub(translation);
        const distance = difference.length();
        const excess = distance - s.reach;
        if (excess > 0) {
          accum.addScaledVector(difference, excess / distance);
          largest = Math.max(largest, excess);
        }
      }
      if (largest < .0000001) break;
      translation.addScaledVector(accum, .72);
    }
    if (translation.lengthSq() > 1e-14) {
      bones.Hips.getWorldPosition(nextHip).add(translation);
      bones.Hips.position.copy(bones.Hips.parent.worldToLocal(nextHip));
      bones.Hips.updateWorldMatrix(false, true);
    }
  }

  function solve(leg, s) {
    leg.upper.getWorldPosition(h);
    leg.lower.getWorldPosition(k);
    leg.foot.getWorldPosition(f);
    adjusted.copy(s.goal).sub(h);
    const A = s.upperLength, B = s.lowerLength, len = adjusted.length();
    if (len <= 1e-8) return;
    adjusted.multiplyScalar(1 / len);
    rawAnkle.copy(s.ankle).sub(s.hip).normalize();
    bend.copy(s.knee).sub(s.hip);
    bend.addScaledVector(rawAnkle, -bend.dot(rawAnkle));

    // Retain the native knee plane. For nearly straight legs, blend in the
    // pelvis forward direction so interpolation cannot pick an arbitrary knee.
    forward.set(0, 0, 1).transformDirection(bones.Hips.matrixWorld);
    forward.addScaledVector(rawAnkle, -forward.dot(rawAnkle));
    if (forward.lengthSq() < 1e-6) {
      forward.set(1, 0, 0).transformDirection(bones.Hips.matrixWorld);
      forward.addScaledVector(rawAnkle, -forward.dot(rawAnkle));
    }
    const soft = .011 * (1 - ease(bend.length() / .016));
    bend.addScaledVector(forward.normalize(), soft);
    if (bend.lengthSq() < 1e-12) bend.copy(forward);
    bend.normalize().applyQuaternion(delta.setFromUnitVectors(rawAnkle, adjusted));

    const distance = Math.max(Math.abs(A - B) + .000001, Math.min(len, A+B-.000001));
    const along = (A*A - B*B + distance*distance) / (2*distance);
    const across = Math.sqrt(Math.max(0, A*A - along*along));
    targetKnee.copy(h).addScaledVector(adjusted, along).addScaledVector(bend, across);
    const targetAnkle = h.clone().addScaledVector(adjusted, distance);

    aim(leg.upper, k.sub(h), targetKnee.clone().sub(h));
    leg.lower.getWorldPosition(k);
    leg.foot.getWorldPosition(f);
    aim(leg.lower, f.sub(k), targetAnkle.sub(k));
    leg.lower.getWorldQuaternion(parentWorld).invert();
    leg.foot.quaternion.copy(parentWorld.multiply(s.footWorld)).normalize();
    leg.foot.updateWorldMatrix(false, true);
  }

  function planFor(clip) {
    if (!plans.has(clip)) plans.set(clip, buildPlan(clip));
    return plans.get(clip);
  }

  function pose(clip, seconds, {correct = true} = {}) {
    const plan = planFor(clip);
    const time = Math.max(0, Math.min(clip.duration, seconds));
    rawPose(plan.sample, time);
    if (!correct) return;

    for (const [side, leg] of legs.entries()) {
      const s = state[side], {weight, window} = weightAt(plan, side, time);
      leg.upper.getWorldPosition(s.hip);
      leg.lower.getWorldPosition(s.knee);
      leg.foot.getWorldPosition(s.ankle);
      leg.foot.getWorldQuaternion(s.footWorld);
      leg.foot.getWorldScale(ankleScale);
      const sourceSole = support(leg.foot.matrixWorld, leg.points).min;
      s.upperLength = s.hip.distanceTo(s.knee);
      s.lowerLength = s.knee.distanceTo(s.ankle);
      s.goal.copy(s.ankle);
      if (window) {
        plantedOrientation(s.footWorld, window.rigid, weight);
        anchorOffset.fromArray(leg.points, window.point).multiply(ankleScale).applyQuaternion(s.footWorld);
        s.goal.x += weight * (window.x - (s.ankle.x + anchorOffset.x));
        s.goal.z += weight * (window.z - (s.ankle.z + anchorOffset.z));
      }
      wantedMatrix.compose(s.ankle, s.footWorld, ankleScale);
      const floor = groundY + FLOOR_MARGIN;
      const height = Math.max(0, sourceSole - floor);
      // A released sole retains its source flight. Blend only the near-floor
      // part of its clearance, otherwise the fade holds back the entire jump.
      const desiredSole = floor + height - weight * Math.min(CONTACT_HEIGHT, height);
      s.goal.y += desiredSole - support(wantedMatrix, leg.points).min;
      const correction = s.goal.distanceTo(s.ankle);
      const length = s.upperLength + s.lowerLength;
      const nativeSlack = Math.max(0, length - s.hip.distanceTo(s.ankle));
      // Keep some of the native knee flex when a contact moves the ankle
      // towards maximum reach. A straight two-link chain is singular.
      s.reach = length - .000001 - Math.min(.033, nativeSlack * .70) * ease(correction / .05);
      s.moving = Boolean(window) || correction > 1e-7;
    }

    if (state.some(s => s.moving)) {
      fitHip();
      solveLegs();
    }
    const floor = groundY + FLOOR_MARGIN;
    // A low get-up or dive can also put the sock or another body part below
    // the floor. Raise the pelvis and re-solve the same ankle destinations.
    // Keeping the target XZ also maintains the support point in these poses.
    for (let pass = 0; pass < 5; pass++) {
      const lift = floor - clearance(floor);
      if (lift <= 1e-7) break;
      raiseHip(lift);
      solveLegs();
    }
    const remaining = Math.max(floor - clearance(floor),
      ...legs.map(leg => floor - support(leg.foot.matrixWorld, leg.points).min));
    if (remaining > 1e-7) raiseHip(remaining);
    root.updateMatrixWorld(true);
  }

  function raiseHip(meters) {
    bones.Hips.getWorldPosition(nextHip);
    nextHip.y += meters;
    bones.Hips.position.copy(bones.Hips.parent.worldToLocal(nextHip));
    bones.Hips.updateWorldMatrix(false, true);
  }

  function solveLegs() {
    for (const [side, leg] of legs.entries()) {
      const s = state[side];
      if (s.moving || leg.foot.getWorldPosition(f).distanceToSquared(s.goal) > 1e-14) solve(leg, s);
    }
  }

  return {
    pose,
    windows: clip => planFor(clip).windows,
    point: (side, index, target) => pointAt(legs[side], index, target),
    shoeMinimum: side => support(legs[side].foot.matrixWorld, legs[side].points).min,
    invalidate: clip => plans.delete(clip),
  };
}
