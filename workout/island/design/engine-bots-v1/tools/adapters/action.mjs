import {kidBot as navalKidBot} from '../../../../../../tests/helpers/naval-kid-bot.mjs';

const stages = [1, 15, 30];
const stepSeconds = 1 / 30;
const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));

async function report(model, game, advance, details) {
  const state = model.result?.outcome;
  if (state && advance) {
    // Let the running shell consume the terminal engine result normally.
    await advance(0);
    details.resultCard = Boolean(document.querySelector(`[data-result="${game}"]`));
  }
  return {
    outcome: state === 'win' ? 'win' : state ? 'loss' : 'timeout',
    seconds: model.time,
    reason: model.result?.reason ?? (state ? undefined : 'simulation-time-cap'),
    details,
  };
}

async function naval({session, stage, seed, profile, advance}) {
  const debug = session.debug;
  const model = debug?.model;
  const balance = window.__island.data.config.minigames.navalDuel;
  if (!model || typeof debug.drive !== 'function') throw Error('Naval session debug drive is unavailable');

  // The existing benchmark pilot sees the same shell marks, range feedback,
  // buoys and aircraft in both the model comparison and the mounted session.
  const {step, stats} = navalKidBot({
    seed, balance, style: 'lockButton',
    notice: .85 - .35 * profile.noise,
    forget: .05 + .2 * profile.noise,
    vulcanErrorDeg: [4 + 6 * profile.noise, 12 + 14 * profile.noise],
    react: [profile.reaction, profile.reaction * 2],
    fireGap: [.3 + profile.reaction * .8, 1 + profile.reaction * 1.7],
    missTap: profile.miss,
  });
  // The clock can stop in the air finale, while aircraft still simulate.
  const maxSeconds = model.time + model.remaining + 90;
  for (let frame = 0; frame < Math.ceil(maxSeconds / stepSeconds) && !model.result; frame++) {
    debug.drive(stepSeconds, step(model));
  }
  const end = model.snapshot();
  return report(model, 'navalDuel', advance, {
    input: 'naval-session-debug-drive', stage, renderMode: session.snapshot.renderMode ?? null,
    fired: end.fired, hits: end.hits, lives: end.lives, enemyFired: end.enemyFired,
    missionCompleted: end.mission.completed, missionTotal: end.mission.total,
    seaSecondsLeft: end.remaining, pilot: stats,
  });
}

function alienIntent({model, width, profile, random}) {
  const {player} = model;
  const noticed = new Map();
  let desired = player.x;
  let nextPlan = model.time + profile.reaction;
  let nextSpecial = model.time + profile.reaction;
  let nextSwitch = model.time + profile.reaction;
  let held = false;
  let nextHold = nextPlan;

  return function sample() {
    const time = model.time;
    if (time >= nextPlan) {
      nextPlan = time + profile.reaction * (.8 + .4 * random());
      let target = model.aliens[0];
      for (const alien of model.aliens) {
        if (alien.entry <= 0 && (!target || target.entry > 0 || alien.y > target.y)) target = alien;
      }
      const token = random() < .4 ? model.ammoDrops?.[0] ?? model.refills?.[0] : null;
      const crossing = [];
      for (const bolt of model.bolts) {
        if (!noticed.has(bolt)) noticed.set(bolt, random() < .9 - .45 * profile.noise);
        const arrival = (player.y - bolt.y) / (bolt.vy || 1);
        if (noticed.get(bolt) && arrival > 0 && arrival < 1.1) crossing.push(bolt.x + (bolt.vx || 0) * arrival);
      }
      for (const bolt of noticed.keys()) if (!model.bolts.includes(bolt)) noticed.delete(bolt);

      let aim = token?.x ?? target?.x ?? player.x;
      const safe = x => crossing.every(point => Math.abs(x - point) > 14);
      if (!safe(aim)) {
        search: for (let offset = 0; offset <= width; offset += 3) {
          for (const direction of [-1, 1]) {
            const candidate = player.x + direction * offset;
            if (candidate > 18 && candidate < width - 18 && safe(candidate)) {
              aim = candidate;
              break search;
            }
          }
        }
      }
      desired = aim + (random() * 2 - 1) * 22 * profile.noise;
    }

    // A held button is sampled every frame. Releasing and re-pressing between
    // bursts makes missed primary presses observable without changing cadence.
    if (time >= nextHold) {
      held = !held && random() >= profile.miss;
      nextHold = time + (held ? 2.4 + random() * 2.6 : profile.reaction);
    }
    const input = {moveX: clamp((desired - player.x) / 12, -1, 1), firing: held, vulcan: held};
    const ammo = model.arsenalOn ? model.specialAmmo : [model.novaCharges];
    const slot = model.arsenalOn ? model.special : 0;
    if (!ammo[slot] && ammo.some(amount => amount > 0) && time >= nextSwitch) {
      nextSwitch = time + Math.max(1, 2 * profile.reaction);
      if (random() >= profile.miss) input.switchSpecial = true;
    } else if (ammo[slot] > 0 && time >= nextSpecial && model.aliens.some(alien => alien.entry <= 0)) {
      nextSpecial = time + 2.5 + 2 * profile.noise;
      if (random() >= profile.miss) input.nova = true;
    }
    return input;
  };
}

async function alien({session, stage, profile, random, advance}) {
  const model = session.debug?.model;
  const viewport = session.snapshot.viewport;
  if (!model || typeof model.update !== 'function') throw Error('Alien session debug model is unavailable');

  const sample = alienIntent({model, width: viewport.modelWidth, profile, random});
  // Use the mounted production engine. The inputs match alienFrameInput and
  // the model owns time, collisions, damage, weapons, waves and the outcome.
  const maxFrames = Math.ceil((model.settings.seconds + 2) / stepSeconds);
  for (let frame = 0; frame < maxFrames && !model.result; frame++) model.update(stepSeconds, sample());
  const end = model.snapshot();
  return report(model, 'alienDefense', advance, {
    input: 'alien-session-debug-model-input', stage, renderMode: session.snapshot.renderMode,
    kills: end.kills, wave: end.wave, waves: model.settings.waves, playerHits: end.playerHits,
    fired: end.fired, regularFired: end.regularFired, vulcanFired: end.vulcanFired,
    boltsFired: end.boltsFired, lives: end.lives, secondsLeft: end.remaining,
  });
}

export const adapters = {
  navalDuel: {stages, run: naval},
  alienDefense: {stages, run: alien},
};
