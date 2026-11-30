const DT = 1 / 60;
const clamp = (value, lower, upper) => Math.min(upper, Math.max(lower, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function stick(x, z, radius = 1) {
  const norm = Math.max(radius, Math.hypot(x, z));
  return {x: x / norm, z: z / norm};
}

function ageInput(profile, random) {
  let now = 0;
  let stimulus;
  let reactAt;
  let resampleAt = 0;
  let offset = {x: 0, z: 0};
  const presses = {};
  const missed = {};
  const noise = () => (random() - random()) * profile.noise;
  return {
    presses, missed, noise,
    tick(seconds) {
      now = seconds;
      if (now < resampleAt) return;
      offset = {x: noise(), z: noise()};
      resampleAt = now + Math.max(DT, profile.reaction / 2);
    },
    get offset() { return offset; },
    ready(next) {
      if (next !== stimulus) {
        stimulus = next;
        reactAt = now + Math.max(0, profile.reaction + noise() * .1);
      }
      return now >= reactAt;
    },
    press(action) {
      presses[action] = (presses[action] ?? 0) + 1;
      if (random() >= profile.miss) return true;
      missed[action] = (missed[action] ?? 0) + 1;
      return false;
    },
  };
}

function report(result, seconds, limitSeconds, age, reason, details, progress) {
  return {
    outcome: result ? (result.won ? 'win' : 'loss') : 'timeout',
    seconds,
    reason: result ? reason : 'simulation_time_limit',
    ...(!result && {stuck: seconds - progress.at >= progress.grace}),
    details: {...details, limitSeconds, presses: age.presses, missed: age.missed,
      ...(!result && {secondsSinceProgress: seconds - progress.at})},
  };
}

// The installed full-field session owns the 105m pitch and the original 11v11 rules.
const SOCCER_GOAL_X = 52.5;

function soccerAim(ball, goalX, targetZ) {
  const aim = stick(goalX - ball.x, targetZ - ball.z, .01);
  return {...aim, manual: true, height: 0};
}

function runSoccer({session, stage, seed, profile, random}) {
  const model = session.debug?.model;
  const start = model?.getState();
  if (start?.stage !== stage || start.seed !== seed || start.players.length !== 22) {
    throw new Error('Unexpected soccer stage, seed or roster');
  }
  const age = ageInput(profile, random);
  let shootUntil = 0, pressAfter = 0, chargeOwner = null, targetZ = 0;
  const limit = 360;
  let frame = 0, previousClock = start.elapsed, lastProgress = 0;
  for (; frame < limit * 60 && !model.result; frame++) {
    const time = frame * DT;
    age.tick(time);
    const s = model.getState();
    if (s.elapsed !== previousClock) {
      previousClock = s.elapsed;
      lastProgress = time;
    }
    const p = s.players[s.controlled];
    const b = s.ball;
    const owner = s.players[b.owner];
    const goalX = s.attackDir * SOCCER_GOAL_X;
    let input = {};

    if (s.phase === 'restartReady' && s.restart.team === 0 && !s.restart.action) {
      const r = s.restart;
      const shoot = r.type === 'penalty' ||
        (r.type === 'freeKick' && Math.abs(goalX - r.x) < 22 && Math.abs(r.z) < 12);
      const ready = age.ready('restart:' + r.type);
      if (ready && time >= pressAfter) {
        pressAfter = time + .9;
        if (shoot && age.press('shot')) {
          shootUntil = time + .58 + age.noise() * .12;
          targetZ = 2.3 + age.noise() * 1.5;
        } else if (!shoot) {
          input.passPressed = age.press('pass');
        }
      }
      if (shoot && shootUntil > 0) {
        input.kickHeld = time < shootUntil;
        input.kickAim = soccerAim(b, goalX, targetZ);
        if (!input.kickHeld) shootUntil = 0;
      }
    } else if (s.phase === 'playing') {
      const mine = b.owner === p.id;
      const ready = age.ready(mine ? 'attack:' + p.id : owner?.team === 0 ? 'support' : 'chase');
      const range = Math.abs(goalX - p.x), gap = distance(p, b);
      const steer = mine
        ? stick(goalX - s.attackDir * 7 - p.x, -p.z + age.offset.z * 3, 2)
        : stick(b.x + b.vx * .13 - p.x + age.offset.x, b.z + b.vz * .13 - p.z + age.offset.z, 1.2);
      input = {moveX: steer.x, moveZ: steer.z, sprintHeld: ready && (mine ? range > 23 : gap > 4)};
      if (mine && ready && time >= pressAfter && !shootUntil) {
        if (p.hands) {
          pressAfter = time + .9;
          input.passPressed = age.press('pass');
        } else if (range < 19 && p.x * s.attackDir < SOCCER_GOAL_X - 2 && Math.abs(p.z) < 13) {
          const keeper = s.players.find(q => q.team === 1 && q.role === 'keeper');
          pressAfter = time + .7;
          if (age.press('shot')) {
            chargeOwner = p.id;
            shootUntil = time + .54 + age.noise() * .16;
            targetZ = (keeper.z >= 0 ? -2.45 : 2.45) + age.noise() * 1.9;
          }
        }
      }
      if (mine && chargeOwner === p.id && shootUntil > 0) {
        input.kickHeld = time < shootUntil;
        input.kickAim = soccerAim(b, goalX, targetZ);
        if (!input.kickHeld) shootUntil = 0;
      } else {
        shootUntil = 0;
      }
      if (!mine && ready && time >= pressAfter && owner?.team !== 0) {
        if (owner && gap < 2.1) {
          input.passPressed = age.press('steal');
          pressAfter = time + .65;
        } else if (gap > 5) {
          const closer = s.players.some(q => q.team === 0 && q.id !== p.id &&
            q.role !== 'keeper' && distance(q, b) + 4 < gap);
          if (closer) {
            input.switchPlayer = age.press('switch');
            pressAfter = time + .55;
          }
        }
      }
    } else {
      age.ready(s.phase);
      shootUntil = 0;
    }

    // Open-play aiming follows the same input fields produced by the touch recognizer.
    model.update(DT, input);
  }
  const s = model.getState();
  return report(model.result, frame * DT, limit, age,
    s.score[0] === s.score[1] ? 'soccer_full_time_draw' : 'soccer_full_time', {
      phase: s.phase, score: s.score, difficulty: s.difficulty, matchClockSeconds: s.elapsed,
    }, {at: lastProgress, grace: 30});
}

function runTennis({session, stage, seed, profile, random}) {
  const model = session.debug?.model;
  const start = model?.getState();
  if (start?.stage !== stage || start.seed !== seed) throw new Error('Unexpected tennis stage or seed');
  const age = ageInput(profile, random);
  let serveAt = 0, tossId = -1, returnAt = 0, incomingId = -1, attempted = false;
  let nextServeTry = 0, lastDrop = false;
  const limit = 1200;
  let frame = 0, previousPoint = start.pointNumber, lastProgress = 0;
  for (; frame < limit * 60 && !model.result; frame++) {
    const time = frame * DT;
    age.tick(time);
    const s = model.getState();
    if (s.pointNumber !== previousPoint) {
      previousPoint = s.pointNumber;
      lastProgress = time;
    }
    const p = s.players[0];
    const input = {};
    if (s.phase === 'serve' && s.server === 0) {
      if (age.ready('serve') && time >= nextServeTry) {
        input.serve = age.press('toss');
        nextServeTry = time + .45 + profile.reaction / 2;
      }
    } else if (s.phase === 'toss' && s.server === 0) {
      const ready = age.ready('toss');
      if (tossId !== s.event.id) {
        tossId = s.event.id;
        serveAt = .555 + age.noise() * .2;
      }
      if (ready && s.phaseTime >= serveAt) {
        input.serve = age.press('serve');
        input.aim = {x: clamp(.55 + age.noise() * .65, -1, 1), z: 0, manual: true};
        serveAt += 1.11;
      }
    } else if (s.phase === 'rally' && s.contact?.side === 0 && s.hitMeter?.active) {
      const contact = s.contact;
      const ready = age.ready('return:' + contact.at);
      if (incomingId !== contact.at) {
        incomingId = contact.at;
        returnAt = contact.at - .055 + age.noise() * .19;
        attempted = false;
      }
      if (ready) {
        const steer = stick(contact.x - p.x + age.offset.x * .45,
          contact.z - p.z + age.offset.z * .45, .85);
        input.move = steer.x;
        input.moveZ = steer.z;
      }
      if (ready && !attempted && s.elapsed >= returnAt) {
        attempted = true;
        const drop = !lastDrop && s.players[1].z < -4 && p.z < 9;
        const lob = !drop && s.players[1].z > -4;
        if (age.press(drop ? 'drop' : lob ? 'lob' : 'return')) {
          lastDrop = drop;
          input.swing = true;
          input.drop = drop;
          input.lob = lob;
          input.aim = {x: clamp((s.players[1].x >= 0 ? -.86 : .86) + age.noise() * .65, -1, 1),
            z: 0, manual: true};
        }
      }
    } else {
      age.ready(s.phase);
      if (s.phase === 'rally') {
        const steer = stick(-p.x + age.offset.x * .4, 7.8 - p.z + age.offset.z * .4, 1.2);
        input.move = steer.x;
        input.moveZ = steer.z;
      }
    }
    // Serve/swing edges and the stick use the model-facing input seen by the session.
    model.update(DT, input);
  }
  const s = model.getState();
  return report(model.result, frame * DT, limit, age, 'tennis_match_complete', {
    phase: s.phase, games: s.score.games, points: s.score.points, matchClockSeconds: s.elapsed,
  }, {at: lastProgress, grace: 110});
}

function runHoops({session, stage, seed, profile, random}) {
  const engine = session.debug?.engine;
  const s = engine?.debug.state;
  if (s?.seed !== seed || Number(document.querySelector('.game-screen[data-game=streetSlam]')?.dataset.stage) !== stage) {
    throw new Error('Unexpected basketball stage or seed');
  }
  const {byId, C} = engine.debug.api;
  const age = ageInput(profile, random);
  const user = s.userTeam;
  const standard = C.rules.profiles[s.profile];
  const limit = Math.min(C.maximumSeconds, standard.quarterSeconds * 10 + 120);
  let pressAfter = 0, shotIdentity = null, releaseAt = 0, releaseTried = false;
  let frame = 0, previousClock = s.clock, lastProgress = 0;
  for (; frame < limit * 60 && !engine.result; frame++) {
    const time = frame * DT;
    age.tick(time);
    if (s.clock !== previousClock) {
      previousClock = s.clock;
      lastProgress = time;
    }
    const b = s.ball;
    const p = byId(s.controlled);
    const holder = byId(b.owner);
    const rim = engine.court.rim(s.dir[user]);
    const ownRim = engine.court.rim(-s.dir[user]);
    const input = {};
    if (p && (s.phase === 'live' || s.phase === 'inbound')) {
      const mine = b.state === 'held' && b.owner === p.id;
      const own = s.possession === user;
      const ready = age.ready(mine ? 'attack:' + p.id : own ? 'support' : 'defense');
      if (mine) {
        const range = distance(p, rim);
        const shootRange = s.shotClock < 3 ? 10 : 2.85;
        input.move = stick(rim.x - p.x + age.offset.x * .8, -p.z + age.offset.z * .8, 1.6);
        input.sprint = ready && range > 4.5;
        if (ready && !p.act && range < shootRange && time >= pressAfter) {
          input.shootDown = age.press('shot');
          pressAfter = time + .43;
        }
      } else if (own && holder && b.state === 'held') {
        input.move = stick(rim.x - s.dir[user] * 4 - p.x, -p.z + age.offset.z, 2);
        if (ready && distance(p, holder) < 8 && time >= pressAfter) {
          input.passPress = age.press('call_for_ball');
          pressAfter = time + 1.2;
        }
      } else {
        const gap = distance(p, b);
        const guarding = holder?.team === 1 - user && b.state === 'held';
        const goal = guarding ? holder : b;
        const between = guarding ? stick(ownRim.x - goal.x, ownRim.z - goal.z) : {x: 0, z: 0};
        input.move = stick(goal.x - p.x + between.x * .6 + age.offset.x * .7,
          goal.z - p.z + between.z * .6 + age.offset.z * .7, 1.75);
        input.sprint = ready && gap > 5;
        if (ready && time >= pressAfter) {
          if (b.state === 'shot' && gap < 2.3) {
            input.shootDown = age.press('jump');
            pressAfter = time + .6;
          } else if (guarding && distance(p, holder) < 1.75) {
            input.passPress = age.press('steal');
            pressAfter = time + .72;
          } else if (guarding && gap > 4 && s.teams[user].roster.some(q =>
            q.onCourt && q.id !== p.id && distance(q, b) + 2 < gap)) {
            input.switchPress = age.press('switch');
            pressAfter = time + .5;
          }
        }
      }
    } else {
      age.ready(s.phase);
    }

    // The release phase of the child's shot is the source of the on-screen timing bar.
    const shooter = s.phase === 'freethrow' ? byId(s.ft?.shooter) : p;
    const shot = shooter?.team === user && shooter.shot?.held && !shooter.shot.released ? shooter.shot : null;
    if (shot && shotIdentity !== shot) {
      shotIdentity = shot;
      const timing = shot.type === 'ft' ? C.anim.freethrow.release : C.anim[shot.type].release;
      releaseAt = Math.max(Math.min(profile.reaction, timing), timing + age.noise() * .21);
      releaseTried = false;
    }
    if (shot && !releaseTried && shooter.actT >= releaseAt) {
      releaseTried = true;
      input.shootUp = age.press('release');
    }

    // The shipped engine consumes one frame with the same fields as the touch control.
    engine.step(input);
  }
  const final = engine.snapshot();
  return report(engine.result, frame * DT, limit, age, 'hoops_final_buzzer', {
    phase: final.phase, score: final.score, quarter: final.quarter, profile: final.profile,
    remainingSeconds: final.clock,
  }, {at: lastProgress, grace: 60});
}

export const adapters = {
  soccer: {stages: [1, 8, 15], run: runSoccer},
  streetSlam: {stages: [1, 5, 10], run: runHoops},
  tennis: {stages: [1, 15, 30], run: runTennis},
};
