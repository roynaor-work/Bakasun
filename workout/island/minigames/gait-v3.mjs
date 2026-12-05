// Pose-only layer for the canonical sports rigs. The animation clock, actor
// transform, simulation and all ball-contact one-shots belong to the caller.
const SMOOTHING = Object.freeze({
  soccer: { leg: .024, upper: .032, pelvis: .038, lockDistance: .11 },
  hoops: { leg: .026, upper: .034, pelvis: .042, lockDistance: .10 },
});
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const ease = n => { const u = clamp(n, 0, 1); return u * u * (3 - 2 * u); };
const response = (dt, tau) => 1 - Math.exp(-dt / tau);

export function gaitV3Enabled(search = globalThis.location?.search ?? '') {
  const flags = new URLSearchParams(search);
  return flags.get('gaitV2') === '1' && flags.get('gaitV3') === '1';
}

export function soccerGaitV3Frame(p, s, animation, clip, dt, visible = true) {
  const moving = /^(?:(?:v9_|v10_|v241_)?(?:walk|jog|run|sprint)(?:_[1-5])?|dribble_run|defensive_jockey)$/.test(clip);
  const stopping = /^(?:v9_run_brake|decelerate)$/.test(clip);
  const turning = /^(?:turn_|v10_(?:cut|plant|turn)_)/.test(clip);
  const idle = /^(?:(?:v9_|v10_|v241_)?idle(?:_|$)|v9_goalkeeper_ready$|v8_keeper_ready$)/.test(clip);
  const protectedMode = /^(?:steal|kick|throw|catch|header|volley|scissor|slide|recover|dive|fouled|stumble|celebrate|dejected)$/.test(animation.mode);
  const motion = stopping ? 'stop' : turning ? 'turn' : moving
    ? (s.ball.owner === p.id ? 'dribble' : 'run') : 'idle';
  return {
    dt,
    live: visible && s.phase === 'playing' && !p.restartMotion,
    grounded: (animation.height ?? 0) < .03,
    motion,
    action: protectedMode || !(moving || stopping || turning || idle),
    hands: !!p.hands,
    floor: 0,
  };
}

export function hoopsGaitV3Frame(p, ctx, plan, dt, { catching = false, ownsJump = false, visible = true } = {}) {
  const moving = plan.kind === 'loop' && plan.group !== 'idle';
  const dribbling = plan.dribble || plan.group === 'dribble';
  const idle = plan.group === 'idle' || plan.clip === 'defensive_stance';
  const motion = idle ? 'idle' : p.stop ? 'stop' : dribbling ? 'dribble'
    : plan.sideways || plan.fastSlide || plan.group === 'def' ? 'turn' : 'run';
  return {
    dt,
    live: visible && !!ctx.gaitLive,
    grounded: !ownsJump && !p.air && (p.y ?? 0) < .03,
    motion,
    action: catching || !!p.act || !!p.stumble || !(p.stop || moving || idle || dribbling),
    hands: !!p.hasBall,
    floor: .008,
  };
}

export function createGaitV3(T, root, { actor = root, sport } = {}) {
  const settings = SMOOTHING[sport];
  if (!settings) return null;
  const byName = new Map();
  root.traverse(bone => { if (bone.isBone) byName.set(bone.name, bone); });
  const hips = byName.get('Hips');
  const legBones = ['Left', 'Right'].map(side => [
    byName.get(side + 'UpLeg'), byName.get(side + 'Leg'), byName.get(side + 'Foot'),
  ]);
  if (!hips?.parent || legBones.some(([thigh, shin, foot]) =>
    !thigh || !shin || !foot || thigh.parent !== hips || shin.parent !== thigh || foot.parent !== shin)) return null;

  const V = () => new T.Vector3();
  const Q = () => new T.Quaternion();
  const makeTrack = bone => ({ bone, raw: Q(), first: Q(), second: Q() });
  const legTracks = legBones.flat().map(makeTrack);
  const upperTracks = ['Hips', 'Spine', 'Chest', 'UpperChest', 'Neck', 'Head',
    'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm']
    .map(name => byName.get(name)).filter(Boolean).map(makeTrack);
  const allTracks = legTracks.concat(upperTracks);
  const arms = ['LeftArm', 'RightArm'].map(name => byName.get(name));
  const torso = byName.get('Chest') ?? byName.get('Spine');

  const rawHips = V(), firstHips = V(), secondHips = V(), previousOrigin = V();
  const origin = V(), advance = V(), forward = V(), right = V(), previousForward = V();
  const parentQ = Q(), rotation = Q(), footWorld = Q();
  const axis = V(), kneePole = V(), start = V(), knee = V(), target = V(), aimFrom = V(), aimTo = V();
  const restPoint = V();
  actor.updateWorldMatrix(true, false);
  origin.setFromMatrixPosition(actor.matrixWorld);
  for (const [, , foot] of legBones) foot.updateWorldMatrix(true, false);
  const legs = legBones.map(([thigh, shin, foot]) => {
    const a = start.setFromMatrixPosition(thigh.matrixWorld).distanceTo(knee.setFromMatrixPosition(shin.matrixWorld));
    const b = knee.distanceTo(restPoint.setFromMatrixPosition(foot.matrixWorld));
    return {
      thigh, shin, foot, a, b,
      ankleHeight: restPoint.y - origin.y,
      anchor: V(), raw: V(), prior: V(), confidence: 0,
      planted: false, weight: 0,
    };
  });
  if (legs.some(leg => Math.min(leg.a, leg.b) < .001)) return null;
  const length = (legs[0].a + legs[0].b + legs[1].a + legs[1].b) * .5;

  let history = false, saved = false, mode = null, age = 0, recovery = 0, clock = 0, hadHands = false;
  let actionExit = false;
  let armMotion = 0;
  const previousArm = arms.map(Q);

  function releaseContacts() {
    for (const leg of legs) { leg.planted = false; leg.weight = 0; }
  }

  function restore() {
    if (!saved) return;
    for (const { bone, raw } of allTracks) bone.quaternion.copy(raw);
    hips.position.copy(rawHips);
    saved = false;
  }

  function reset() {
    restore();
    releaseContacts();
    history = false;
    mode = null;
    age = recovery = clock = armMotion = 0;
    hadHands = false;
    actionExit = false;
    previousForward.set(0, 0, 0);
  }

  function primePose() {
    for (const { bone, first, second } of allTracks) {
      first.copy(bone.quaternion);
      second.copy(bone.quaternion);
    }
    firstHips.copy(hips.position);
    secondHips.copy(hips.position);
    for (const leg of legs) leg.prior.setFromMatrixPosition(leg.foot.matrixWorld);
    arms.forEach((bone, index) => { if (bone) previousArm[index].copy(bone.quaternion); });
    history = true;
  }

  function aim(bone, child, point) {
    aimFrom.copy(child.position).multiply(bone.scale).applyQuaternion(bone.quaternion).normalize();
    bone.parent.worldToLocal(aimTo.copy(point)).sub(bone.position).normalize();
    bone.quaternion.premultiply(rotation.setFromUnitVectors(aimFrom, aimTo)).normalize();
    bone.updateWorldMatrix(false, false);
  }

  function solve(leg, amount) {
    const { a, b, thigh, shin, foot } = leg;
    start.setFromMatrixPosition(thigh.matrixWorld);
    knee.setFromMatrixPosition(shin.matrixWorld);
    target.setFromMatrixPosition(foot.matrixWorld);
    aimTo.subVectors(target, start).normalize();
    aimFrom.subVectors(knee, start);
    const authoredBend = aimFrom.addScaledVector(aimTo, -aimFrom.dot(aimTo)).dot(forward);
    target.x += (leg.anchor.x - target.x) * amount;
    target.z += (leg.anchor.z - target.z) * amount;
    axis.subVectors(target, start);
    const distance = axis.length();
    if (distance < .001) return;
    axis.divideScalar(distance);
    kneePole.subVectors(knee, start).addScaledVector(axis, -kneePole.dot(axis));
    if (kneePole.lengthSq() < 1e-5) {
      kneePole.copy(forward).addScaledVector(axis, -forward.dot(axis));
    }
    if (kneePole.lengthSq() < 1e-5) return;
    if (authoredBend >= .001 && kneePole.dot(forward) < 0) return;
    kneePole.normalize();
    const reach = clamp(distance, Math.sqrt(a * a + b * b - a * b), (a + b) * .997);
    const along = (a * a - b * b + reach * reach) / (2 * reach);
    knee.copy(start).addScaledVector(axis, along).addScaledVector(kneePole, Math.sqrt(Math.max(0, a * a - along * along)));
    target.copy(start).addScaledVector(axis, reach);
    foot.getWorldQuaternion(footWorld);
    aim(thigh, shin, knee);
    aim(shin, foot, target);
    foot.quaternion.copy(shin.getWorldQuaternion(parentQ).invert()).multiply(footWorld).normalize();
  }

  function updateContact(leg, floor, dt, standing, turnQuality) {
    const home = floor + leg.ankleHeight;
    const high = leg.raw.y - home;
    const changeY = leg.raw.y - leg.prior.y;
    const nearFloor = Math.abs(high) <= Math.min(.028, length * (standing ? .048 : .035));
    const horizontalSpeed = Math.hypot(leg.raw.x - leg.prior.x, leg.raw.z - leg.prior.z) / dt;
    const verticalSpeed = Math.abs(changeY) / dt;
    const range = settings.lockDistance * length;
    let offset = Math.hypot(leg.anchor.x - leg.raw.x, leg.anchor.z - leg.raw.z);
    if (leg.planted && (Math.abs(high) > .046 || verticalSpeed > .75 ||
        horizontalSpeed > 2.2 || offset >= range || turnQuality === 0)) {
      leg.planted = false;
    }
    if (!leg.planted && leg.weight < .02 && nearFloor && horizontalSpeed < .78 &&
        verticalSpeed < .32 && turnQuality > .65) {
      leg.anchor.copy(leg.raw);
      offset = 0;
      leg.planted = true;
    }
    const reachable = 1 - ease((offset / range - .55) / .45);
    const low = 1 - ease((Math.abs(high) - .020) / .026);
    const slow = 1 - ease((verticalSpeed - .28) / .47);
    const smoothTravel = 1 - ease((horizontalSpeed - .75) / 1.45);
    leg.confidence = reachable * low * slow * smoothTravel * turnQuality;
    leg.weight += ((leg.planted ? 1 : 0) - leg.weight) * response(dt, leg.planted ? .032 : .038);
    leg.prior.copy(leg.raw);
  }

  function poseTrack(track, dt, tau, limit, gain, protectedUpper) {
    const { bone, raw, first, second } = track;
    if (protectedUpper) {
      first.copy(raw);
      second.copy(raw);
      return;
    }
    const alpha = response(dt, tau);
    first.slerp(raw, alpha);
    second.slerp(first, alpha);
    const angle = raw.angleTo(second);
    bone.quaternion.slerp(second, gain * Math.min(1, limit / Math.max(angle, .00001)));
  }

  function addRotation(bone, worldAxis, angle) {
    if (!bone?.parent || Math.abs(angle) < 1e-6) return;
    bone.parent.getWorldQuaternion(parentQ).invert();
    aimTo.copy(worldAxis).applyQuaternion(parentQ);
    bone.quaternion.premultiply(rotation.setFromAxisAngle(aimTo, angle));
  }

  return {
    restore,
    reset,
    apply({ dt, live, grounded, motion, hands = false, action = false, floor = 0 }) {
      if (!live || !Number.isFinite(dt) || dt > .085) { reset(); return false; }
      if (dt <= 0 || saved) return false;
      actor.updateWorldMatrix(true, false);
      const m = actor.matrixWorld.elements;
      origin.setFromMatrixPosition(actor.matrixWorld);
      if (!grounded || action) {
        // The one-shot displays exactly as authored. Seed the next grounded
        // frame from this pose so its first step can ease out of the action.
        reset();
        hips.updateWorldMatrix(true, true);
        primePose();
        previousOrigin.copy(origin);
        actionExit = true;
        return false;
      }
      advance.subVectors(origin, previousOrigin);
      if (history && advance.length() > Math.max(.30, 10 * dt)) reset();
      previousOrigin.copy(origin);
      forward.set(m[8], 0, m[10]).normalize();
      const yawSpeed = previousForward.lengthSq() > 0 ? previousForward.angleTo(forward) / dt : 0;
      const turnQuality = 1 - ease((yawSpeed - 1.5) / 4.5);
      previousForward.copy(forward);
      right.set(m[0], 0, m[2]).normalize();
      hips.updateWorldMatrix(true, true);
      const standing = motion === 'idle';
      for (const leg of legs) {
        leg.raw.setFromMatrixPosition(leg.foot.matrixWorld);

      }
      rawHips.copy(hips.position);
      for (const track of allTracks) track.raw.copy(track.bone.quaternion);
      if (!history) primePose();
      if (motion !== mode) { mode = motion; age = 0; }
      const transition = 1 - ease(age / .15);
      const gain = ease(recovery / .13);
      const poseGain = actionExit ? 1 : gain;
      if (gain === 1) actionExit = false;
      age += dt;
      recovery += dt;
      clock += dt;
      if (hadHands && !hands) {
        for (const { raw, first, second } of upperTracks) { first.copy(raw); second.copy(raw); }
        firstHips.copy(rawHips);
        secondHips.copy(rawHips);
      }
      hadHands = hands;

      // Two cascaded dampers retain the current clip and soften changes in pose velocity.
      // With a ball in the hands, the clip still owns the entire upper body and hips.
      const hipAlpha = response(dt, settings.pelvis + .015 * transition);
      firstHips.lerp(rawHips, hipAlpha);
      secondHips.lerp(firstHips, hipAlpha);
      if (!hands) {
        const delta = aimTo.subVectors(secondHips, rawHips);
        const parentMatrix = hips.parent.matrixWorld.elements;
        const parentScale = Math.hypot(parentMatrix[4], parentMatrix[5], parentMatrix[6]);
        const max = .041 * length / Math.max(.001, parentScale);
        if (delta.lengthSq() > max * max) delta.setLength(max);
        hips.position.addScaledVector(delta, poseGain);
      } else {
        firstHips.copy(rawHips);
        secondHips.copy(rawHips);
      }
      let swingRate = 0;
      arms.forEach((bone, index) => {
        if (!bone) return;
        swingRate += previousArm[index].angleTo(bone.quaternion) / dt;
        previousArm[index].copy(bone.quaternion);
      });
      armMotion += (swingRate - armMotion) * response(dt, .22);
      const legGain = (motion === 'stop' || motion === 'turn') ? 0 : poseGain * transition * (actionExit ? 1 : .45);
      for (const track of legTracks) poseTrack(track, dt, settings.leg, .10, legGain, false);
      for (const track of upperTracks) poseTrack(track, dt, settings.upper + .015 * transition, .16, poseGain, hands);

      // A small opposing arm swing fills in only clips with still arms. Idle motion
      // stays in the torso, leaving both feet free to stay planted.
      if (!hands) {
        if (standing) {
          addRotation(torso, right, Math.sin(clock * 2.3) * .012 * gain);
          addRotation(torso, forward, Math.sin(clock * 1.4) * .008 * gain);
        } else {
          const stride = clamp(aimTo.subVectors(legs[1].raw, legs[0].raw).dot(forward) / (.40 * length), -1, 1);
          const swing = stride * .09 * gain * (1 - clamp(armMotion / 2.2, 0, 1));
          addRotation(arms[0], right, -swing);
          addRotation(arms[1], right, swing);
        }
      }
      hips.updateWorldMatrix(true, true);
      for (const leg of legs) {
        updateContact(leg, floor, dt, standing, turnQuality);
        const amount = gain * ease(leg.weight) * leg.confidence * (standing ? .85 : .48);
        if (amount > .001) solve(leg, amount);
      }
      saved = true;
      return true;
    },
  };
}
