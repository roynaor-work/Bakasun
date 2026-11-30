// SPDX-License-Identifier: CC0-1.0
// Original, deterministic campaign approximation. World coordinates are metres,
// time values are game seconds, and HP is in the production game's units.
import { computeDamage, fam, freshSave, isBoss, stats, tickHeat, weaponStats } from '../../../minigames/boar-island/chain.mjs';
import { applyWeaponUpgrades } from '../../../minigames/boar-island/levels.mjs';
import { weaponFx } from '../../../minigames/boar-island/weapon-fx.mjs';
import { getStageData } from './levels-data.mjs';

export const PLAYER_PROFILES = Object.freeze({
  7: Object.freeze({ reaction: 0.60, noise: 1, miss: 0.20 }),
  12: Object.freeze({ reaction: 0.25, noise: 0.35, miss: 0.10 }),
});

const SHAPES = {
  scout: [1.15, 0.40], runner: [0.92, 0.32], heavy: [1.52, 0.53],
  mortar: [1.21, 0.42], drone: [0.90, 0.31], raft: [2.40, 0.55],
  king: [2.88, 1], hive: [3.40, 0.90], shark: [0.95, 0.30],
  manta: [1.35, 0.34], crab: [1.94, 0.35], turtle: [3.96, 0.43],
  leviathan: [5.58, 1.80],
};
const CAM = { x: 0, y: 8.6, z: 24 };
const STOP = {
  mortar: [-36, -28], drone: [-16, -8], king: [-6, -6], shark: [-34, -24],
  manta: [-46, -36], crab: [-2.5, 0.5], turtle: [-9, -9], leviathan: [-62, -62],
  hive: [-58, -58], raft: [-0.5, 1.5], ground: [-0.5, 1.5],
};

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const range = (random, a, b) => a + (b - a) * random();
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const shore = (x) => -12 + Math.sin(x * .07) * 3 + Math.sin(x * .19 + 1.3) * 1.2;
function ground(x, z) {
  const d = z - shore(x);
  return Math.max(-3.5, d * (d > 0 ? .075 : .09) + Math.sin(x * .31 + z * .17) * .08 + Math.max(0, z - 14) * .05);
}
const surface = (x, z) => Math.max(0, ground(x, z));
const lane = (z) => clamp((24 - z) / 110, .22, 1);
const damp = (a, b, half, dt) => b + (a - b) * Math.pow(2, -dt / half);

function randomStream(seed, salt) {
  let state = (seed ^ salt) >>> 0;
  return () => {
    let x = state = (state + 0x6D2B79F5) >>> 0;
    x = Math.imul(x ^ x >>> 15, x | 1);
    x ^= x + Math.imul(x ^ x >>> 7, x | 61);
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
}

function buildPlayer(profile, random) {
  // Stable session-to-session variability. Distribution and response estimates
  // are synthetic assumptions, so repeated shots in a session share a skill draw.
  let skill = 0;
  for (let sample = 0; sample < 6; sample++) skill += random() - .5;
  const jitter = Math.exp(-.45 * skill);
  return {
    reaction: profile.reaction * Math.exp(-.22 * skill),
    settle: (.24 + .48 * profile.noise) * Math.exp(-.32 * skill),
    spread: (.0056 + .0060 * profile.noise) * jitter,
    misses: clamp(profile.miss * jitter, 0, .8),
    noticesShell: clamp(.79 - .39 * profile.noise + .14 * skill, .06, .97),
    noticesManta: clamp(.91 - .32 * profile.noise + .12 * skill, .1, .99),
    bossAttention: clamp(.66 - .16 * profile.noise + .08 * skill, .2, .9),
  };
}

function vulnerability(e, time) {
  if (e.state === 'retreat') return time - e.stateAt > .45 ? 0 : .40;
  if (e.kind === 'shark') return { advance: .57, breach: 1, surface: .88, dive: .23 }[e.state];
  if (e.kind === 'leviathan') return { approach: 0, rise: .64, surface: 1, dive: .35, cruise: 0 }[e.state];
  return 1;
}

function shotZone(e, player, weapon, spread, random, time) {
  const visible = vulnerability(e, time);
  if (!visible) return null;
  const [bodyR, critR] = SHAPES[e.kind];
  const metres = distance(CAM, e);
  const sigma = Math.max(.22, metres * Math.hypot(player.spread, spread * .55));
  const assisted = weapon === 'tesla' ? bodyR * 2.3 : bodyR;
  const bodyHit = 1 - Math.exp(-((assisted * 1.35 * visible) ** 2) / (2 * sigma ** 2));
  const critOpen = (e.kind !== 'turtle' || e.headOut > .6 || e.exposed) &&
    (e.kind !== 'leviathan' || e.state === 'surface') &&
    (e.kind !== 'shark' || e.state === 'surface' || e.state === 'breach');
  const critSize = (e.kind === 'turtle' && e.exposed ? 1.14 : critR) * 1.15;
  const critHit = critOpen ? Math.min(bodyHit, 1 - Math.exp(-(critSize ** 2) / (2 * sigma ** 2))) : 0;
  const roll = random();
  const crit = roll < critHit;
  if (roll >= bodyHit) return null;
  const turret = !crit && e.turrets ? e.turrets.find((part) => part.hp > 0) : undefined;
  if (turret && random() < (critOpen ? .24 : .58)) return { crit: false, shield: false, turret };
  const shieldChance = e.kind === 'crab' ? .48 : e.kind === 'turtle' ? (e.exposed ? .25 : .70) : e.kind === 'leviathan' ? .16 : 0;
  return { crit, shield: !crit && shieldChance > 0 && random() < shieldChance };
}

function shellShot(shell, player, spread, random) {
  const sigma = Math.max(.22, distance(CAM, shell) * Math.hypot(player.spread, spread * .55));
  return random() < 1 - Math.exp(-((1.5 * 1.35) ** 2) / (2 * sigma ** 2));
}

/**
 * Play one stage with a fixed loadout and synthetic touch player.
 * Loot excludes the first-clear bonus, which the shop model owns.
 * Save, progress and precomputed stage data are read-only.
 */
export function simulateStage({
  stage, player = 7, seed = 1, save = freshSave(), progress = { upgrades: [] },
  difficulty, stageData = getStageData(stage, difficulty), current = 'mg', perk = '',
  dt = 1 / 30, maxSeconds = 600, trace,
}) {
  const profile = typeof player === 'object' ? player : PLAYER_PROFILES[player];
  if (!profile || !Number.isInteger(seed) || !(dt > 0 && dt <= .1) || !Number.isFinite(maxSeconds) || maxSeconds <= 0) {
    throw new RangeError('Expected a player profile, integer seed and positive simulation times');
  }
  if (!save.weapons[current]) current = 'mg';
  const { plan, stats: enemyStats, weather } = stageData;
  const worldRandom = randomStream(seed, 0x19d32f65);
  const aimRandom = randomStream(seed, 0xa2ef13c9);
  const policyRandom = randomStream(seed, 0x25b53791);
  const kid = buildPlayer(profile, randomStream(seed, 0xcf6a1793));
  const defense = stats(save);
  const ws = applyWeaponUpgrades(weaponStats(save, current), progress, current);
  if (ws.chain) ws.chain += weather.chain;
  const gun = fam(current);
  const cooling = defense.cooling * weather.cooling;
  const look = gun === 'cannon' ? weaponFx(current) : null;
  const enemies = [];
  const shells = [];
  const deferred = [];
  const projectiles = [];
  const turretTime = [1, 1.5];
  let time = 0;
  let nextSpawn = 0;
  let clearAt = Infinity;
  let hp = defense.hp;
  let hpBeforeLastStand = null;
  let damageTaken = 0;
  let coins = 0;
  let kills = 0;
  let shots = 0;
  let hits = 0;
  let crits = 0;
  let intercepted = 0;
  let spawnCount = 0;
  let lost = false;
  let lastStand = false;
  let frostUntil = 0;
  let fury = 0;
  let furyUntil = 0;
  let rocketReady = 0;
  let frostReady = 0;
  let furyReady = 0;
  let target = null;
  let readyToFire = 0;
  let heat = 0;
  let overheated = false;
  let ammo = ws.mag;
  let reloadAt = Infinity;
  let shootAt = 0;

  function emit(event, data) {
    if (trace) trace({ time, event, ...data });
  }

  function hurt(amount, mechanism) {
    if (lost) return;
    damageTaken += amount;
    hp = Math.max(0, hp - amount);
    if (trace) emit('hurt', { amount, mechanism, hp });
    if (hp > 0) return;
    if (lastStand) {
      lost = true;
      return;
    }
    lastStand = true;
    hpBeforeLastStand = time;
    hp = Math.round(defense.hp * .3);
    frostUntil = Math.max(frostUntil, time + 2.5);
    for (const enemy of enemies) enemy.attack = Math.max(enemy.attack, 2.5);
    if (trace) emit('last-stand', { hp });
  }

  function spawn(kind, at, assignedLane) {
    const boss = isBoss(kind);
    const baseX = at ? at.x / lane(at.z) : range(worldRandom, -26, 26);
    const z = at?.z ?? (boss ? -115 : range(worldRandom, -104, -84));
    const e = {
      ...enemyStats[kind], kind, boss, baseX, x: at?.x ?? baseX, y: at?.y ?? 0, z,
      maxHp: enemyStats[kind].hp, attack: 1.2, chilledUntil: 0, phase: range(worldRandom, 0, 6.28),
      stopZ: range(worldRandom, ...(STOP[kind] || STOP.ground)), fire: range(worldRandom, 2, 4),
      st: 0, state: 'advance', stateAt: time, radius: SHAPES[kind][0],
    };
    if (kind === 'drone' && !at) e.y = range(worldRandom, 14, 20);
    if (kind === 'hive') {
      e.baseX = 0;
      e.y = 17;
      e.spawnTimer = 3;
    }
    if (kind === 'turtle') {
      e.baseX = 0;
      e.headOut = 1;
      e.headCycle = 0;
      e.turrets = [2, 3.4, 4.8].map((timer) => ({ hp: e.maxHp * .08, timer }));
    }
    if (kind === 'leviathan') Object.assign(e, { baseX: 0, x: 0, z: -118, y: -4.5, state: 'approach' });
    if (kind === 'shark') {
      e.y = -.62;
      e.baseX = range(worldRandom, -22, 22);
    }
    if (kind === 'manta') {
      e.alt = range(worldRandom, 16, 22);
      if (!at) e.y = e.alt;
      e.noticed = policyRandom() < kid.noticesManta;
    }
    if (assignedLane && !at && !boss) {
      e.x = e.baseX = assignedLane[0] + range(worldRandom, -assignedLane[2], assignedLane[2]);
      if (kind !== 'shark') e.z = assignedLane[1];
    }
    enemies.push(e);
    spawnCount++;
    if (trace) emit('spawn', { kind, x: e.x, y: e.y, z: e.z, hp: e.hp, subspawn: !!at });
    return e;
  }

  function transition(e, state) {
    e.state = state;
    e.stateAt = time;
    e.st = 0;
    if (trace) emit('state', { kind: e.kind, state });
  }

  function damage(e, amount, { crit = false, explosive = false, shield = false, turret } = {}) {
    if (e.dead) return;
    const shieldFactor = shield ? explosive ? .70 : .25 : 1;
    const dealt = computeDamage(amount * shieldFactor * (perk === 'pierce' ? 1.30 : 1), {
      armor: e.armor, crit, explosive, critMul: perk === 'eagle' ? 3 : 2,
    });
    e.hp -= dealt;
    if (perk === 'chill') e.chilledUntil = time + 1.6;
    if (turret && turret.hp > 0) {
      turret.hp -= dealt * (explosive ? 1.2 : 1);
      if (turret.hp <= 0) {
        e.hp -= e.maxHp * .05;
        if (e.turrets.every((part) => part.hp <= 0)) {
          e.armor = .18;
          e.exposed = true;
        }
      }
    }
    if (e.hp > 0) return;
    e.dead = true;
    const reward = Math.round(e.reward * (perk === 'bounty' ? 1.35 : 1));
    coins += reward;
    kills++;
    fury = Math.min(100, fury + (perk === 'charge' ? 16 : 8) * (e.boss ? 3 : 1));
    if (trace) emit('kill', { kind: e.kind, reward });
  }

  function launch(e, type, amount, destination) {
    const from = { x: e.x, y: e.y + (type === 'torpedo' ? .72 : 2.5), z: e.z };
    const to = destination || {
      x: range(worldRandom, -5, 5),
      y: ground(0, 14) + range(worldRandom, 1, 3),
      z: range(worldRandom, 12, 17),
    };
    const metres = distance(from, to);
    const duration = type === 'torpedo' ? metres / 15 : type === 'bomb' ? 2.2 + metres / 90 : 2.6 + metres / 80;
    const arc = type === 'torpedo' ? 0 : type === 'bomb' ? 2 : Math.min(type === 'siege' ? 30 : 26, metres * .38);
    shells.push({
      ...from, from, to, type, amount, arc, duration, t: 0, shell: true,
      noticed: policyRandom() < kid.noticesShell,
    });
    if (trace) emit('launch', { kind: e.kind, type, amount, duration });
  }

  function intercept(shell) {
    if (shell.dead) return;
    shell.dead = true;
    coins += 3;
    intercepted++;
    if (trace) emit('intercept', { type: shell.type });
  }

  function reinforcements(e, count, zMin, zMax) {
    for (let i = 0; i < count; i++) spawn('runner', {
      x: e.x + range(worldRandom, -5, 5), y: 0, z: e.z + range(worldRandom, zMin, zMax),
    });
  }

  function melee(e, slow, interval) {
    e.attack -= dt * slow;
    if (e.attack <= 0) {
      e.attack = interval ?? range(worldRandom, 2, 2.6);
      hurt(e.damage, e.kind);
    }
  }

  function updateShark(e, slow, speed) {
    if (e.state === 'advance') {
      e.z = Math.min(e.stopZ, e.z + speed * dt);
      e.x = e.baseX * lane(e.z) + Math.sin(time * .8 + e.phase) * 3;
      e.y = -.62;
      if (!e.breached && e.z > -80 && e.z < -58 && worldRandom() < dt * .55) {
        e.breached = true;
        transition(e, 'breach');
      }
      if (e.z >= e.stopZ - .05) transition(e, 'surface');
    } else if (e.state === 'breach') {
      const u = Math.min(1, e.st / 1.3);
      e.z += speed * .8 * dt;
      e.y = -.6 + Math.sin(u * Math.PI) * 5.4;
      if (u === 1) transition(e, 'advance');
    } else if (e.state === 'surface') {
      e.y = damp(e.y, .08, .15, dt);
      if (e.st > 1.3 && !e.fired) {
        e.fired = true;
        launch(e, 'torpedo', e.damage, { x: e.x * .55 + range(worldRandom, -2, 2), y: 0, z: shore(e.x) + 2 });
      }
      if (e.st > 2.3) {
        e.fired = false;
        transition(e, 'dive');
      }
    } else {
      e.y = damp(e.y, -1.9, .35, dt);
      e.circle = (e.circle || 0) + dt * .9 * slow;
      e.x += Math.cos(e.circle + e.phase) * dt * 5 * slow;
      e.z = e.stopZ + Math.sin(e.circle + e.phase) * 3;
      if (e.st > 3.4) transition(e, 'surface');
    }
  }

  function updateManta(e, slow, speed) {
    if (e.state === 'advance') {
      e.z += speed * dt;
      e.x = e.baseX * lane(e.z) + Math.sin(time * .6 + e.phase) * 6;
      e.y = damp(e.y, e.alt + Math.sin(time * 1.1 + e.phase) * 1.2, .4, dt);
      if (e.z >= e.stopZ) {
        e.destination = { x: range(worldRandom, -2.5, 2.5), y: 6.2, z: 19 };
        transition(e, 'mark');
      }
    } else if (e.state === 'mark') {
      e.y += dt * 2.5 * slow;
      if (e.st > 1) transition(e, 'dive');
    } else {
      const dist = distance(e, e.destination);
      const ratio = Math.min(1, 26 * slow * dt / Math.max(.001, dist));
      e.x += (e.destination.x - e.x) * ratio;
      e.y += (e.destination.y - e.y) * ratio;
      e.z += (e.destination.z - e.z) * ratio;
      if (dist < 2.6) {
        hurt(e.damage, 'manta');
        e.dead = true;
      }
    }
  }

  function updateLeviathan(e, speed) {
    if (!e.rage && e.hp < e.maxHp * .5) e.rage = true;
    if (e.state === 'approach') {
      e.z = Math.min(e.stopZ, e.z + speed * dt);
      e.x = Math.sin(time * .22 + e.phase) * 9 * clamp((-e.z - 50) / 40, 0, 1);
      if (e.z >= e.stopZ - .05) transition(e, 'rise');
    } else if (e.state === 'cruise') {
      e.x += clamp(e.goalX - e.x, -1, 1) * speed * .9 * dt;
      e.z = damp(e.z, e.stopZ, .8, dt);
      if (e.st > (e.rage ? 3 : 4.6)) transition(e, 'rise');
    } else if (e.state === 'rise') {
      e.y = damp(e.y, 1.3 * 1.8, .35, dt);
      if (e.st > 1.4) {
        e.volley = 0;
        e.spawned = false;
        transition(e, 'surface');
      }
    } else if (e.state === 'surface') {
      e.y = damp(e.y, 1.5 * 1.8, .25, dt);
      if (e.volley < (e.rage ? 4 : 3) && e.st > 1.1 + e.volley * 1.1) {
        launch({ ...e, y: -.62, z: e.z + 3 }, 'torpedo', e.damage,
          { x: e.x * .5 + range(worldRandom, -4, 4), y: 0, z: shore(e.x * .5) + 2 });
        e.volley++;
      }
      if (!e.spawned && e.st > 2.2) {
        e.spawned = true;
        const sharks = enemies.filter((other) => other.kind === 'shark' && !other.dead).length;
        if (sharks < 4) for (const side of [-1, 1]) {
          const shark = spawn('shark', { x: e.x + side * 10, y: 0, z: e.z + 9 });
          shark.reward = Math.round(shark.reward * .5);
        }
        if (e.rage) for (const side of [-1, 1]) {
          const manta = spawn('manta', { x: e.x + side * 2.8, y: e.y + 4, z: e.z + 1 });
          manta.reward = Math.round(manta.reward * .5);
        }
      }
      if (e.st > (e.rage ? 6.8 : 7.6)) transition(e, 'dive');
    } else {
      e.y = damp(e.y, -3.4 * 1.8, .4, dt);
      if (e.st > 1.6) {
        e.goalX = -Math.sign(e.x || 1) * range(worldRandom, 8, 24);
        transition(e, 'cruise');
      }
    }
  }

  function updateHive(e, speed) {
    if (e.z < e.stopZ) e.z = Math.min(e.stopZ, e.z + speed * dt);
    e.x = Math.sin(time * .25 + e.phase) * 15;
    e.y = 17 + Math.sin(time * .8) * 1.2;
    if (!e.rage && e.hp < e.maxHp * .5) e.rage = true;
    e.spawnTimer -= dt;
    if (e.spawnTimer <= 0) {
      e.spawnTimer = e.rage ? 3.2 : 5;
      for (let i = 0; i < (e.rage ? 3 : 2); i++) {
        const drone = spawn('drone', { x: e.x + range(worldRandom, -2, 2), y: e.y - 4.8, z: e.z + range(worldRandom, -1, 1) });
        drone.reward = Math.round(drone.reward * .5);
        drone.hp = drone.maxHp = Math.round(drone.maxHp * .7);
        if (trace) emit('reinforcement', { kind: drone.kind, hp: drone.hp, reward: drone.reward });
      }
    }
    e.fire -= dt;
    if (e.fire <= 0 && e.z > -80) {
      e.fire = range(worldRandom, 2.6, 3.4);
      launch({ ...e, y: e.y - 6.3 }, 'bomb', e.damage);
    }
  }

  function updateTurtle(e, slow, speed) {
    const moving = e.z < e.stopZ - .01;
    if (moving) e.z = Math.min(e.stopZ, e.z + speed * dt);
    e.x = Math.sin(time * .16 + e.phase) * 3.5;
    e.y = Math.max(ground(e.x, e.z), -1.9) + 2.25;
    e.headCycle += dt * slow;
    e.headOut = damp(e.headOut, !e.exposed && e.headCycle % 8.2 > 5.6 ? 0 : 1, .1, dt);
    for (const part of e.turrets) {
      if (part.hp <= 0) continue;
      part.timer -= dt * slow * (e.headOut < .4 ? 1.7 : 1);
      if (part.timer <= 0 && e.z > -100) {
        part.timer = range(worldRandom, 4.4, 5.8) * (e.rage ? .72 : 1);
        launch(e, 'shell', Math.round(e.damage * .4));
      }
    }
    if (!e.rage && e.hp < e.maxHp * .5) {
      e.rage = true;
      for (let i = 0; i < 5; i++) deferred.push({ at: time + .4 + i * .45, e, action: 'siege' });
      reinforcements(e, 3, 1, 4);
    }
    if (!moving) melee(e, slow, 2.4);
  }

  function updateEnemy(e) {
    const slow = time < frostUntil || time < e.chilledUntil ? .4 : 1;
    const speed = e.speed * slow * (e.enragedUntil > time ? 2.3 : 1);
    e.st += dt * slow;
    switch (e.kind) {
      case 'shark': updateShark(e, slow, speed); return;
      case 'manta': updateManta(e, slow, speed); return;
      case 'leviathan': updateLeviathan(e, speed); return;
      case 'hive': updateHive(e, speed); return;
      case 'turtle': updateTurtle(e, slow, speed); return;
    }
    if (e.state === 'retreat') {
      e.y = -.15 - (time - e.stateAt) ** 2 * .5;
      if (time - e.stateAt > 2.6) e.dead = true;
      return;
    }
    const moving = e.z < e.stopZ - .01;
    if (e.z < e.stopZ) e.z = Math.min(e.stopZ, e.z + speed * dt);
    const amplitude = { runner: 2.2, drone: 3, crab: 1.8 }[e.kind] ?? .8;
    const frequency = { runner: 2.4, crab: .5 }[e.kind] ?? .9;
    e.x = e.baseX * lane(e.z) + Math.sin(time * frequency + e.phase) * amplitude;
    if (e.kind === 'drone') {
      const y = e.z > -40 ? 9 + Math.sin(e.phase) * 2 : 16;
      e.y = damp(e.y, y + Math.sin(time * 2 + e.phase) * .5, .6, dt);
    } else if (e.kind === 'raft') {
      e.y = -.15;
      if (e.stopZ > -1) e.stopZ = shore(e.x) - 5;
      if (e.z >= e.stopZ - .1) {
        for (const offset of [-1, 1]) spawn('runner', { x: e.x + offset, y: 0, z: e.z + 2.5 });
        transition(e, 'retreat');
      }
      return;
    } else {
      const bodyHeight = e.kind === 'crab' ? 1.34 : e.kind === 'king' ? 4.08 : 1.63;
      e.y = Math.max(ground(e.x, e.z), e.kind === 'crab' ? -1.4 : -1.55) + bodyHeight;
    }
    if (e.kind === 'king') {
      for (const threshold of [.66, .33]) if (e.hp < e.maxHp * threshold && !e[threshold]) {
        e[threshold] = true;
        e.enragedUntil = time + 2.6;
        reinforcements(e, 3, -2, 3);
      }
      e.fire -= dt * slow;
      if (e.fire <= 0 && e.z > -90) {
        e.fire = range(worldRandom, 5, 6.5);
        for (const side of [-1, 1]) launch({ ...e, x: e.x + side * 1.55, z: e.z + 3.1 }, 'shell', 10);
      }
      if (e.z >= e.stopZ - .01) melee(e, slow, 1.6);
      return;
    }
    if (e.kind === 'mortar' || e.kind === 'drone' || e.kind === 'crab') {
      if (e.kind === 'crab' ? moving : e.z < e.stopZ - .1) return;
      e.fire -= dt * slow;
      if (e.fire > 0) return;
      if (e.kind === 'mortar') {
        e.fire = range(worldRandom, 3.8, 4.8);
        launch(e, 'shell', e.damage);
      } else if (e.kind === 'drone') {
        e.fire = range(worldRandom, 2.2, 3);
        const to = { x: range(worldRandom, -1.5, 1.5), y: 7.1, z: 21 };
        deferred.push({ at: time + distance(e, to) / 110, e, action: 'drone' });
      } else {
        e.fire = range(worldRandom, 4.6, 5.6);
        launch(e, 'siege', e.damage);
      }
      return;
    }
    if (e.z >= e.stopZ - .01) melee(e, slow);
  }

  function applyExplosion(projectile) {
    const { point, range: radius, amount, direct, zone, type } = projectile;
    let touched = false;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = Math.max(0, distance(e, point) - e.radius);
      const directHit = e === direct && d < 2;
      if (directHit || d < radius) {
        touched = true;
        damage(e, amount * (directHit ? 1 : 1 - (type === 'rocket' ? .4 : .5) * d / radius), {
          explosive: true, crit: directHit && zone?.crit, turret: directHit ? zone?.turret : undefined,
        });
      }
    }
    if (type === 'cannon' && touched) {
      hits++;
      if (zone?.crit) crits++;
    }
    for (const shell of shells) {
      if (!shell.dead && distance(shell, point) < projectile.shellRadius) intercept(shell);
    }
  }

  function rocket() {
    const point = {
      x: target.x + range(policyRandom, -1, 1) * kid.spread * distance(CAM, target),
      z: target.z,
    };
    for (let missile = 0; missile < 6; missile++) {
      const x = point.x + range(worldRandom, -1, 1) * defense.radius * .35;
      const z = point.z + range(worldRandom, -1, 1) * defense.radius * .35;
      const to = { x, z, y: surface(x, z) + .6 };
      projectiles.push({
        point: to, range: defense.radius * .6, amount: defense.rocket * .38, shellRadius: defense.radius,
        impact: time + missile * .09 + distance(CAM, to) / 90 + .15, type: 'rocket',
      });
    }
    if (trace) emit('ability', { kind: 'rocket' });
  }

  function useAbilities() {
    let live = 0;
    let close = 0;
    for (const e of enemies) if (!e.dead && e.state !== 'retreat') {
      live++;
      if (e.z > -25) close++;
    }
    if (time >= rocketReady && live >= 4 && target && !target.shell && !target.dead) {
      if (policyRandom() < kid.misses) rocketReady = time + kid.reaction + 1;
      else {
        rocketReady = time + defense.rocketCd;
        rocket();
      }
    }
    if (time >= frostReady && close >= 3) {
      if (policyRandom() < kid.misses) frostReady = time + kid.reaction + 1;
      else {
        frostReady = time + defense.frostCd;
        frostUntil = time + defense.frostTime;
        if (trace) emit('ability', { kind: 'frost' });
      }
    }
    if (fury >= 100 && time >= furyUntil) {
      if (!furyReady) furyReady = time + kid.reaction + kid.settle;
      if (time >= furyReady) {
        furyReady = 0;
        if (policyRandom() >= kid.misses) {
          furyUntil = time + 7;
          fury = 0;
          heat = 0;
          overheated = false;
          if (trace) emit('ability', { kind: 'fury' });
        }
      }
    }
  }

  function chooseTarget() {
    const changed = !target || target.dead || (!target.shell && vulnerability(target, time) === 0);
    let best = changed ? null : target;
    if (!best?.shell) {
      for (const shell of shells) {
        if (!shell.dead && shell.noticed && (shell.duration - shell.t) > kid.reaction + kid.settle * .5) {
          if (!best?.shell || shell.duration - shell.t < best.duration - best.t) best = shell;
        }
      }
    }
    if (!best?.shell) {
      const marked = enemies.find((e) => !e.dead && e.kind === 'manta' && e.noticed && e.state !== 'advance');
      if (marked) best = marked;
    }
    if (!best) {
      let boss = null;
      for (const e of enemies) if (!e.dead && e.state !== 'retreat' && vulnerability(e, time)) {
        if (e.boss && !boss) boss = e;
        if (!best || e.z > best.z) best = e;
      }
      if (boss && policyRandom() < kid.bossAttention) best = boss;
    }
    if (best === target) return;
    target = best;
    if (target) {
      const metres = distance(CAM, target);
      readyToFire = time + (kid.reaction + kid.settle * clamp(metres / 95, .45, 1.35)) * range(policyRandom, .8, 1.2);
    }
  }

  function fire() {
    shots++;
    const furyFactor = time < furyUntil ? 1.5 : 1;
    const spread = ws.spread * (ws.pellets > 1 ? 1 : 1 + heat / 100 * 1.6);
    if (gun === 'cannon') {
      const direct = target.shell ? null : target;
      const zone = direct ? shotZone(direct, kid, gun, spread, aimRandom, time) : null;
      const off = !zone && (!target.shell || !shellShot(target, kid, spread, aimRandom));
      const scatter = off ? Math.max(1, kid.spread * distance(CAM, target) * 2.5) : 0;
      const x = target.x + range(aimRandom, -scatter, scatter);
      const z = target.z + range(aimRandom, -scatter, scatter);
      const point = { x, z, y: off ? surface(x, z) : target.y };
      const flight = Math.min(3, distance(CAM, point) / look.speed);
      projectiles.push({
        point, impact: time + flight, range: ws.splash, amount: ws.damage * furyFactor,
        shellRadius: 2, direct: zone ? direct : null, zone, type: 'cannon',
      });
      return;
    }
    if (target.shell) {
      for (let pellet = 0; pellet < ws.pellets && !target.dead; pellet++) {
        if (shellShot(target, kid, spread, aimRandom)) intercept(target);
      }
      return;
    }
    const e = target;
    let combined = 0;
    let crit = false;
    let turret;
    for (let pellet = 0; pellet < ws.pellets; pellet++) {
      const zone = shotZone(e, kid, gun, spread, aimRandom, time);
      if (!zone) continue;
      const shield = zone.shield && (gun !== 'tesla' || aimRandom() < .5);
      combined += ws.damage * furyFactor * (shield ? .25 : 1);
      crit ||= zone.crit;
      turret ??= zone.turret;
    }
    if (!combined) return;
    hits++;
    if (crit) crits++;
    damage(e, combined, { crit, turret });
    const furyHit = gun === 'tesla' ? .8 : 1.2;
    fury = Math.min(100, fury + furyHit * (perk === 'charge' ? 2 : 1));
    if (gun === 'tesla') {
      let source = e;
      const chain = new Set([e]);
      for (let jump = 0; jump < ws.chain; jump++) {
        let near = null;
        let minDist = 18;
        for (const other of enemies) if (!other.dead && !chain.has(other)) {
          const d = distance(source, other);
          if (d < minDist) {
            minDist = d;
            near = other;
          }
        }
        if (!near) break;
        chain.add(near);
        damage(near, ws.damage * .6 * furyFactor);
        source = near;
      }
    } else if (perk === 'chain' && shots % 4 === 0 && !e.dead) {
      const near = enemies.find((other) => other !== e && !other.dead && distance(e, other) < 22);
      if (near) damage(near, combined * .8);
    }
  }

  function updateWeapon() {
    const firing = Boolean(target) && time >= readyToFire;
    const furyActive = time < furyUntil;
    if (ws.mode === 'heat') {
      const ht = tickHeat(heat, dt, firing && !overheated, cooling, furyActive, perk, ws.heatPerShot * ws.rate);
      heat = ht.heat;
      if (ht.overheated) overheated = true;
      if (overheated && heat < 25) overheated = false;
    } else if (time >= reloadAt) {
      reloadAt = Infinity;
      ammo = ws.mag;
    }
    if (!firing || time + 1e-9 < shootAt || overheated || (ws.mode === 'mag' && !ammo)) return;
    fire();
    shootAt = time + 1 / (ws.rate * (furyActive ? 2 : 1));
    if (ws.mode === 'mag' && --ammo === 0) {
      reloadAt = time + ws.reload * (perk === 'cool' ? .75 : 1) / (furyActive ? 3 : 1);
    }
  }

  function updateShells() {
    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      if (s.dead) continue;
      s.t += dt * (time < frostUntil ? .45 : 1);
      const u = Math.min(1, s.t / s.duration);
      s.x = s.from.x + (s.to.x - s.from.x) * u;
      s.z = s.from.z + (s.to.z - s.from.z) * u;
      s.y = s.type === 'torpedo' ? surface(s.x, s.z) + .05 :
        s.from.y + (s.to.y - s.from.y) * u + s.arc * 4 * u * (1 - u);
      if (u === 1) {
        s.dead = true;
        hurt(s.amount, s.type);
      }
    }
  }

  function updateTurrets() {
    for (let i = 0; i < 2; i++) {
      if (save.upgrades.turret < (i ? 3 : 1)) continue;
      turretTime[i] -= dt;
      if (turretTime[i] > 0) continue;
      let closest;
      for (const e of enemies) if (!e.dead && e.state !== 'retreat' && (!closest || e.z > closest.z)) closest = e;
      if (!closest) continue;
      turretTime[i] = defense.turretGap * (i ? 1.4 : 1);
      damage(closest, defense.turretDamage);
      if (trace) emit('support', { turret: i, kind: closest.kind });
    }
  }

  function result(won, reason) {
    return {
      won, reason, seconds: time, hp, maxHp: defense.hp, coins, kills, shots, hits, crits, intercepted,
      lastStand, firstStandAt: hpBeforeLastStand, damageTaken, spawnCount, pending: plan.length - nextSpawn + enemies.length,
    };
  }

  for (let frame = 1; frame * dt <= maxSeconds + 1e-9; frame++) {
    time = frame * dt;
    for (let i = deferred.length - 1; i >= 0; i--) {
      const pending = deferred[i];
      if (time < pending.at) continue;
      deferred.splice(i, 1);
      if (pending.action === 'drone') hurt(pending.e.damage, 'drone');
      else if (!pending.e.dead && !lost) launch(pending.e, 'siege', Math.round(pending.e.damage * .35));
    }
    if (lost) return result(false, 'wall');

    while (nextSpawn < plan.length && time >= plan[nextSpawn].time) {
      const entry = plan[nextSpawn++];
      spawn(entry.kind, null, entry.lane);
    }
    chooseTarget();
    useAbilities();
    updateWeapon();
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const projectile = projectiles[i];
      if (time < projectile.impact || projectile.type !== 'cannon') continue;
      projectiles.splice(i, 1);
      applyExplosion(projectile);
    }
    updateShells();
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const projectile = projectiles[i];
      if (time < projectile.impact || projectile.type !== 'rocket') continue;
      projectiles.splice(i, 1);
      applyExplosion(projectile);
    }
    updateTurrets();
    const existingEnemies = enemies.length;
    for (let i = 0; i < existingEnemies && !lost; i++) {
      if (!enemies[i].dead) updateEnemy(enemies[i]);
    }
    if (lost) return result(false, 'wall');
    for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1);
    for (let i = shells.length - 1; i >= 0; i--) if (shells[i].dead) shells.splice(i, 1);
    if (nextSpawn === plan.length && enemies.length === 0 && shells.length === 0) {
      if (clearAt === Infinity) clearAt = time + 1.2 - dt;
      if (time + 1e-9 >= clearAt) return result(true, 'clear');
    }
  }
  return result(false, 'timeout');
}
