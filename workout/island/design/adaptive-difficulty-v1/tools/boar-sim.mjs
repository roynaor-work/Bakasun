import {seededRandom} from '../../../minigames/context.mjs';
import {
  buyUpgrade, buyWeapon, computeDamage, freshSave, isBoss, stats, sustainedDps,
  waveBonus, weaponStats,
} from '../../../minigames/boar-island/chain.mjs';
import {levelEnemyStats, levelPlan} from '../../../minigames/boar-island/levels.mjs';

const TICK = .1;
const TIME_BUDGET = 600;
const LOADOUTS = new Map();

function loadout(stage) {
  if (LOADOUTS.has(stage)) return LOADOUTS.get(stage);
  const save = freshSave();
  const guns = ['mg', 'mg2', 'mg3'];
  for (let previous = 1; previous < stage; previous++) {
    save.coins += waveBonus(previous);
    for (const item of levelPlan(previous)) save.coins += levelEnemyStats(item.kind, previous).reward;
    buyUpgrade(save, 'armor');
    buyUpgrade(save, 'cooling');
    for (const gun of guns) buyWeapon(save, gun);
  }
  const gun = guns.findLast(key => save.weapons[key] > 0);
  const defense = stats(save);
  const dps = sustainedDps(weaponStats(save, gun), defense.cooling);
  const result = {hp: defense.hp, dps};
  LOADOUTS.set(stage, result);
  return result;
}

// Headless approximation. The production wave calendar, stats and shop supply the
// inputs. Routes, aim and contact are modeled without a renderer.
export function playBoarStage({stage, seed, profile, enemyHpScale}) {
  const random = seededRandom(seed * 131 + stage);
  const plan = levelPlan(stage);
  const {hp: maxHp, dps} = loadout(stage);
  const enemies = [];
  let health = maxHp;
  let target = null;
  let nextPlan = 0;
  let next = 0;
  let aim = 0;

  for (let tick = 0; tick < TIME_BUDGET / TICK; tick++) {
    const time = tick * TICK;
    while (plan[next]?.time <= time) {
      const {kind, lane} = plan[next++];
      const enemy = levelEnemyStats(kind, stage);
      const ranged = ['mortar', 'manta', 'drone', 'shark', 'hive', 'leviathan'].includes(kind);
      const startZ = isBoss(kind) ? -115 : lane?.[1] ?? -104 + 20 * random();
      const attackZ = ranged ? -38 : 0;
      const arrival = time + Math.max(2, (attackZ - startZ) / enemy.speed);
      enemies.push({
        hp: enemy.hp * enemyHpScale, armor: enemy.armor, damage: enemy.damage,
        arrival, attackAt: arrival, attackPeriod: ranged ? 3.4 : 2.5,
      });
    }

    if (time >= nextPlan) {
      nextPlan = time + profile.reaction * (.8 + .4 * random());
      target = null;
      for (const enemy of enemies) {
        if (enemy.hp > 0 && (!target || enemy.arrival < target.arrival)) target = enemy;
      }
      aim = random() < profile.miss ? 0 : 1 - profile.noise * (.24 + .48 * random());
    }
    if (target?.hp > 0) target.hp -= computeDamage(dps * TICK * aim, {armor: target.armor});

    for (const enemy of enemies) {
      if (enemy.hp <= 0 || time < enemy.attackAt) continue;
      enemy.attackAt += enemy.attackPeriod;
      health -= enemy.damage;
    }
    if (health <= 0) return {won: false};
    if (next === plan.length && enemies.every(enemy => enemy.hp <= 0)) {
      return {won: true, margin: health / maxHp};
    }
  }
  return {censored: true};
}
