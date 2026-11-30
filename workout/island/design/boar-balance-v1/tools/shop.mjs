// SPDX-License-Identifier: CC0-1.0
import {
  buyUpgrade, buyWeapon, fam, freshSave, PERKS, stats, sustainedDps,
  UPGRADE_DEFS, upgradeCost, waveBonus, weaponCost, WEAPON_ORDER, weaponStats,
} from '../../../minigames/boar-island/chain.mjs';
import {
  applyWeaponUpgrades, buyLevelUpgrade, completeLevel, LEVELS, levelEnemyStats,
  levelFor, levelPlan, sanitizeProgress, upgradeStatus, WEAPON_UPGRADES,
} from '../../../minigames/boar-island/levels.mjs';

const PURCHASE_WEIGHT = { mg: 1, shotgun: 1.4, cannon: 1, tesla: 1.4 };
// The single-target shop estimate is adjusted for aiming and a projected
// 1.25 targets per successful cannon splash.
const WEAPON_WEIGHT = { mg: 0.85, shotgun: 0.52, cannon: 0.92 * 1.25, tesla: 0.71 };
const PERK_ORDER = ['pierce', 'cool', 'eagle', 'chill', 'charge', 'chain', 'bounty'];

function checkStage(stage) {
  if (levelFor(stage) === null) throw new RangeError(`Unknown campaign stage ${stage}`);
}

function shopRandom(seed, stage) {
  let state = (seed + Math.imul(stage, 0x9e3779b9)) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

// The game offers three IDs after a win. Use a seeded uniform shuffle here
// because the browser's random sort comparator has implementation-defined bias.
export function perkOffers(seed, completedStage) {
  checkStage(completedStage);
  const random = shopRandom(seed, completedStage);
  const perks = PERKS.map(perk => perk.id);
  for (let i = perks.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [perks[i], perks[j]] = [perks[j], perks[i]];
  }
  return perks.slice(0, 3);
}

function preferredPerk(seed, stage) {
  const offers = perkOffers(seed, stage);
  return PERK_ORDER.find(perk => offers.includes(perk)) ?? '';
}

function cheapestPolicyOffer(save, progress) {
  const offers = [];
  for (const id of WEAPON_ORDER) {
    const cost = weaponCost(save, id);
    if (cost <= save.coins) {
      offers.push({ type: 'weapon', id, cost, priority: cost * PURCHASE_WEIGHT[fam(id)] });
    }
  }
  for (const [id, definition] of Object.entries(UPGRADE_DEFS)) {
    const cost = upgradeCost(save, id);
    if (save.upgrades[id] < definition.max && cost <= save.coins) {
      offers.push({ type: 'general', id, cost, priority: cost });
    }
  }
  for (const { id, cost } of WEAPON_UPGRADES) {
    if (upgradeStatus(progress, save, id) === 'available') {
      offers.push({ type: 'campaign', id, cost, priority: cost * 0.7 });
    }
  }
  return offers.sort((a, b) => a.priority - b.priority)[0];
}

function chooseWeapon(save, progress) {
  const cooling = stats(save).cooling;
  let best = 'mg';
  let bestScore = -Infinity;
  for (const key of WEAPON_ORDER) {
    if (!save.weapons[key]) continue;
    const equipped = applyWeaponUpgrades(weaponStats(save, key), progress, key);
    const score = sustainedDps(equipped, cooling) * WEAPON_WEIGHT[fam(key)];
    if (score > bestScore) {
      best = key;
      bestScore = score;
    }
  }
  return best;
}

function buyForNextAttempt(save, progress) {
  const purchases = [];
  let offer;
  while ((offer = cheapestPolicyOffer(save, progress))) {
    const { type, id, cost } = offer;
    const paid = type === 'weapon' ? buyWeapon(save, id)
      : type === 'general' ? buyUpgrade(save, id) : buyLevelUpgrade(progress, save, id);
    if (!paid) throw new Error(`Quoted purchase failed for ${type} ${id}`);
    purchases.push({ type, id, cost });
  }
  return purchases;
}

// The combat result supplies actual kill and interception loot, before any
// first-clear bonus. The shop is visited after wins and, by policy, losses.
export function settleAttempt(loadout, stage, { won, coins, kills = 0 }, { seed = 1, buy = true } = {}) {
  checkStage(stage);
  if (!Number.isSafeInteger(coins) || coins < 0 || !Number.isSafeInteger(kills) || kills < 0) {
    throw new RangeError('Combat loot and kill count must be nonnegative integers');
  }

  const { save, progress } = structuredClone(loadout);
  save.coins += coins;
  save.kills += kills;
  const firstClear = won && completeLevel(progress, stage);
  if (firstClear) {
    save.coins += waveBonus(stage);
    save.bestWave = Math.max(save.bestWave, stage);
    save.nextWave = Math.max(save.nextWave, stage + 1);
  }
  const purchases = buy ? buyForNextAttempt(save, progress) : [];
  const current = buy ? chooseWeapon(save, progress) : loadout.current;
  const perk = won ? preferredPerk(seed, stage) : '';
  return { save, progress, current, perk, firstClear, purchases };
}

// Fixed first-clear progression makes each before/after pair start in the
// same shop state. The projected wallet counts scheduled enemies only and
// assumes intercepted rafts; spawned reinforcements and perk loot are omitted.
let projected;
function projectCampaign() {
  const save = freshSave();
  let loadout = { save, progress: sanitizeProgress(null, save), current: 'mg' };
  return LEVELS.map(({ id }) => {
    const starting = loadout;
    if (id < LEVELS.length) {
      const plan = levelPlan(id);
      const coins = plan.reduce((sum, { kind }) => sum + levelEnemyStats(kind, id).reward, 0);
      loadout = settleAttempt(starting, id, { won: true, coins, kills: plan.length });
    }
    return starting;
  });
}

export function stageLoadout(stage, { seed = 1 } = {}) {
  checkStage(stage);
  projected ??= projectCampaign();
  const { save, progress, current } = structuredClone(projected[stage - 1]);
  const perk = stage === 1 ? '' : preferredPerk(seed, stage - 1);
  return { save, progress, current, perk };
}
