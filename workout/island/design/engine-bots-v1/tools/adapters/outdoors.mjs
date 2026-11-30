import {alpineRunnerGoals} from '../../../../minigames/alpine-runner-rules.mjs';
import {AIM24, AIM241, V23, stickCurve, topSpeed} from '../../../../minigames/boar-island/aim-v24.mjs';
import {createKidBot} from '../../../../tests/boar-kid-bot.mjs';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const RACE_STEP = 1 / 60;
const SKI_STEP = 1 / 60;
const BOAR_STEP = 1 / 60;
const BOAR_TIME_LIMIT = 210;

function ski({session, stage, frame, profile, random}) {
  const engine = session.debug?.engine;
  if (session.snapshot.mode !== 'runner' || !engine || !session.debug.step) {
    throw new Error('Ski runner debug hook unavailable');
  }
  if (session.snapshot.phase === 'menu') frame.document.querySelector('[data-action=alpine-start]')?.click();
  if (session.snapshot.phase !== 'racing') throw new Error('Ski runner did not start');

  const goal = alpineRunnerGoals(stage)[0];
  const plans = new Map();
  const controls = Object.fromEntries(['left', 'right', 'jump', 'slide'].map(action => [
    action, frame.document.querySelector(`[data-action=alpine-runner-${action}]`),
  ]));
  if (Object.values(controls).some(control => !control)) throw new Error('Ski runner controls unavailable');
  let busyUntil = 0;
  let attempted = 0;
  let missed = 0;
  let snapshot = engine.snapshot();

  while (snapshot.status === 'running' && snapshot.distance < goal && snapshot.elapsed < 65) {
    const {distance, elapsed, lane, speed, nextEvents} = snapshot;
    const hazards = nextEvents.filter(event => event.startDistance !== undefined && event.endDistance > distance)
      .sort((a, b) => a.startDistance - b.startDistance);
    const first = hazards[0];
    if (first) {
      const row = hazards.filter(event => event.startDistance < first.startDistance + 4);
      const following = hazards.find(event => event.startDistance >= first.startDistance + 4);
      const visibleDistance = speed * (1.5 - 0.3 * profile.noise);
      for (const event of [first, following]) {
        if (event && !plans.has(event.id) && event.startDistance - distance < visibleDistance) {
          plans.set(event.id, {
            readyAt: elapsed + profile.reaction * (0.8 + 0.4 * random()),
            wrong: random() < 0.10 * profile.noise,
            lead: speed * (0.30 + 0.12 * profile.noise * (2 * random() - 1)) + 1.5,
          });
        }
      }
      const plan = plans.get(first.id);
      const obstacle = row.find(event => event.lane === lane);
      if (plan && !plan.done && elapsed >= plan.readyAt && elapsed >= busyUntil) {
        let action;
        if (obstacle?.kind === 'block' || (obstacle && plan.wrong)) {
          const candidates = [0, 1, 2].filter(nextLane => nextLane !== lane)
            .sort((a, b) => Math.abs(a - lane) - Math.abs(b - lane));
          const free = candidates.find(nextLane => !row.some(event => event.lane === nextLane));
          const passable = candidates.find(nextLane => !row.some(event => event.lane === nextLane && event.kind === 'block'));
          const destination = free ?? passable;
          if (destination !== undefined) action = destination < lane ? 'left' : 'right';
          else plan.wrong = false;
        } else if (obstacle && obstacle.startDistance - distance <= plan.lead) {
          action = obstacle.kind;
        }
        if (action) {
          attempted++;
          busyUntil = elapsed + 0.22;
          if (random() < profile.miss) {
            missed++;
            plan.readyAt = elapsed + 0.25;
          } else {
            controls[action].click();
            plan.wrong = false;
            plan.done = action === 'jump' || action === 'slide';
          }
        }
      }
    }
    session.debug.step(SKI_STEP);
    snapshot = engine.snapshot();
  }

  const won = snapshot.distance >= goal;
  const crashed = snapshot.status === 'crashed';
  return {
    outcome: won ? 'win' : crashed ? 'loss' : 'timeout', seconds: snapshot.elapsed,
    reason: won ? 'ski-first-star' : crashed ? 'ski-collision' : 'ski-time-limit',
    details: {distance: Math.floor(snapshot.distance), goal, attempted, missed, crashed},
  };
}

function cornerSpeed(track, position) {
  let limit = Infinity;
  for (let ahead = 8; ahead <= 64; ahead += 8) {
    const turn = track.headingAt(position + ahead + 4) - track.headingAt(position + ahead - 4);
    const curvature = Math.abs(turn) / 8;
    if (curvature > 0.003) limit = Math.min(limit, Math.sqrt(26 / curvature + 40 * Math.max(0, ahead - 9)));
  }
  return limit;
}

function racing({session, profile, random}) {
  const model = session.debug?.model;
  if (!model?.step) throw new Error('Racing model debug hook unavailable');
  const {track, state, stage} = model;
  const car = state.player;
  const lag = Math.round(profile.reaction * 0.45 / RACE_STEP);
  const delayedSteering = new Array(lag + 1).fill(0);
  let nextWobbleAt = 0;
  let wobbleTarget = 0;
  let wobble = 0;
  let elapsed = 0;
  let accelerating = false;
  let brake = false;
  let nitro = false;
  let nextThrottleAt = null;
  let nextBrakeAt = 0;
  let nextNitroAt = 0;
  let brakeLimit = Infinity;
  let offroadSeconds = 0;
  let missed = 0;
  let attempted = 0;

  // Resolve the built-in countdown before the first driving decision.
  for (let tick = 0; state.phase === 'countdown' && tick < 240; tick++) model.step(RACE_STEP);
  if (state.phase !== 'racing') throw new Error(`Racing did not start from ${state.phase}`);

  while (!state.result && elapsed < stage.timeLimit + 5) {
    if (elapsed >= nextWobbleAt) {
      nextWobbleAt = elapsed + 0.5 + random();
      wobbleTarget = (2 * random() - 1) * 0.24 * profile.noise;
    }
    wobble += (wobbleTarget - wobble) * 0.06;

    const look = track.sample(car.s + 10 + car.speed * 0.55);
    const error = wrapAngle(Math.atan2(look.x - car.x, look.z - car.z) - car.heading);
    const step = Math.round(elapsed / RACE_STEP);
    const index = step % delayedSteering.length;
    const delayed = delayedSteering[(index + 1) % delayedSteering.length];
    delayedSteering[index] = clamp(error * 1.7 + wobble, -1, 1);

    if (nextThrottleAt === null) {
      nextThrottleAt = elapsed + profile.reaction * (0.8 + 0.4 * random());
    }
    if (!accelerating && nextThrottleAt !== null && elapsed >= nextThrottleAt) {
      attempted++;
      accelerating = random() >= profile.miss;
      if (!accelerating) missed++;
      nextThrottleAt = elapsed + profile.reaction;
    }
    if (profile.age >= 9 && step % 6 === 0) {
      brakeLimit = cornerSpeed(track, car.s + car.speed * profile.reaction * 0.35);
    }
    if (brake && (car.speed < brakeLimit || car.offroad || car.pit)) brake = false;
    if (!brake && profile.age >= 9 && car.speed > brakeLimit + 1.5 && !car.offroad && !car.pit && elapsed >= nextBrakeAt) {
      attempted++;
      brake = random() >= profile.miss;
      if (!brake) missed++;
      nextBrakeAt = elapsed + profile.reaction;
    }
    if (nitro && (brake || car.nitro < 16 || Math.abs(error) > 0.17 || car.pit || car.offroad)) nitro = false;
    if (!nitro && profile.age >= 9 && car.nitro > 70 && Math.abs(error) < 0.08 && car.speed > 25 &&
        car.speed + 4 < brakeLimit && !brake && !car.pit && !car.offroad && elapsed >= nextNitroAt) {
      attempted++;
      nitro = random() >= profile.miss;
      if (!nitro) missed++;
      nextNitroAt = elapsed + profile.reaction;
    }

    // The model's normalized input is the same command produced by the game's held pedals and steering.
    model.step(RACE_STEP, {steer: delayed, throttle: Number(accelerating), brake, nitro, autoAccelerate: false});
    elapsed += RACE_STEP;
    if (car.offroad && !car.pit) offroadSeconds += RACE_STEP;
  }
  const result = state.result;
  return {
    outcome: result ? (result.won ? 'win' : 'loss') : 'timeout', seconds: result?.durationSeconds ?? state.time,
    reason: result ? (car.finished ? 'racing-finish' : 'racing-stage-clock') : 'racing-no-result',
    details: {
      rank: result?.rank ?? state.rank, targetRank: stage.targetRank, checkpoints: car.checkpoints,
      requiredCheckpoints: track.checkpoints.length * stage.laps, pits: car.pits ?? 0,
      crashes: car.crashes, offroadSeconds, attempted, missed,
    },
  };
}

function dispatchBoarPointer(frame, element, type, id, point) {
  element.dispatchEvent(new frame.PointerEvent(type, {
    bubbles: true, cancelable: true, pointerType: 'touch', pointerId: id, isPrimary: id === 1,
    button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1,
    clientX: point.x, clientY: point.y,
  }));
}

function boar({stage, seed, frame, profile, random}) {
  const game = frame.__boar;
  const island = frame.__boarIsland;
  const aimZone = frame.document.querySelector('#aim-zone');
  const fireButton = frame.document.querySelector('#fire-btn');
  if (!game?.hold || !game?.step || !island?.ready || !aimZone || !fireButton) {
    throw new Error('Boar campaign debug hook or touch controls unavailable');
  }

  let anchor;
  game.hold(true);
  game.start(stage);
  // Every trial starts its thumb and crosshair at rest.
  game.aim(0, 0);
  const initial = game.state;
  const parameters = initial.aimMode === 'v241' ? AIM241 : initial.aimMode === 'v24' ? AIM24 : V23;
  const width = frame.innerWidth;
  const height = frame.innerHeight;
  const zone = aimZone.getBoundingClientRect();
  const fireRect = fireButton.getBoundingClientRect();
  const firePoint = {x: fireRect.x + fireRect.width / 2, y: fireRect.y + fireRect.height / 2};
  const bot = createKidBot({
    seed, anchor: () => anchor, R: initial.stickR,
    speedOf: (x, y) => topSpeed(x, y, width, height, parameters),
    curve: tilt => stickCurve(tilt, parameters),
    react: [0.8 * profile.reaction, 1.2 * profile.reaction],
    perceive: profile.reaction / 3, sigmaDeg: 4 + 8 * profile.noise,
    home: {x: zone.left + zone.width * 0.30, y: zone.top + zone.height * 0.5},
    bounds: {x0: 4, x1: width - 4, y0: 4, y1: height - 4},
  });
  let thumb;
  let fireDown = false;
  let fireRetryAt = 0;
  let targetId;
  let attempted = 0;
  let missed = 0;
  let observation = game.view();
  const start = observation.t;
  const setFire = wanted => {
    if (wanted === fireDown) return;
    dispatchBoarPointer(frame, fireButton, wanted ? 'pointerdown' : 'pointerup', 2, firePoint);
    fireDown = wanted;
  };

  try {
    while (observation.mode === 'battle' && observation.t - start < BOAR_TIME_LIMIT) {
      const visible = observation.targets.filter(target => target.x >= 0 && target.x <= width &&
        target.y >= 0 && target.y <= height && target.zones.some(zone => !zone.s));
      const current = visible.find(target => target.id === targetId);
      const closest = visible.sort((a, b) => b.z - a.z)[0];
      const target = current && closest.z - current.z < 16 + 8 * profile.noise ? current : closest;
      targetId = target?.id;
      anchor = observation.stick && {x: observation.stick.ox, y: observation.stick.oy};
      const command = bot.tick({
        t: observation.t, cx: observation.cx, cy: observation.cy,
        target: target && {id: target.id, x: target.x, y: target.y, rv: Math.max(...target.zones.filter(zone => !zone.s).map(zone => zone.r)) / 1.35},
      });
      if (command.thumb) dispatchBoarPointer(frame, aimZone, thumb ? 'pointermove' : 'pointerdown', 1, command.thumb);
      else if (thumb) dispatchBoarPointer(frame, aimZone, 'pointerup', 1, thumb);
      thumb = command.thumb;

      const wantsFire = command.fire && target && !observation.overheated && (fireDown || observation.heat < 90);
      if (!wantsFire) setFire(false);
      else if (!fireDown && observation.t >= fireRetryAt) {
        attempted++;
        if (random() >= profile.miss) setFire(true);
        else missed++;
        fireRetryAt = observation.t + profile.reaction;
      }

      game.step(Math.round(bot.step / BOAR_STEP), BOAR_STEP);
      observation = game.view();
    }
    const final = game.state;
    const seconds = island.snapshot.time;
    const won = final.mode === 'shop' && !frame.document.getElementById('wave-stats').hidden;
    const lost = final.mode === 'dead';
    return {
      outcome: won ? 'win' : lost ? 'loss' : 'timeout', seconds,
      reason: won ? 'boar-wave-clear' : lost ? 'boar-defense-depleted' : 'boar-no-result',
      details: {
        wave: final.wave, hp: final.hp, kills: final.killed, remaining: final.remaining,
        weapon: final.current, shots: final.shots, hits: final.hits, attempted, missed,
        buttonShots: final.shotsBy.button - initial.shotsBy.button,
      },
    };
  } finally {
    if (thumb) dispatchBoarPointer(frame, aimZone, 'pointerup', 1, thumb);
    setFire(false);
    game.hold(false);
  }
}

export const adapters = {
  alpineRush: {stages: [1, 2, 3], run: ski},
  islandRacing: {stages: [1, 15, 30], run: racing},
  boarDefense: {stages: [1, 20, 40], run: boar},
};
