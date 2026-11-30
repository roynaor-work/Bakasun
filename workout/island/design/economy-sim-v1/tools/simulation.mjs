import {upgradeAvailability} from '../../../engine/rules.mjs';
import {equipmentOffer} from '../../../activity/equipment.mjs';
import {createOfferMemory, moneyCandidates, pickOffer, settle, stageEligible, stageKey} from '../../../ui/upgrade-offer-core.mjs';
import {createWorld, gameIds, requireOk} from './world.mjs';

export const seed = 24681357;
export const horizon = 600;
const timing = {7: {switch: 12, purchase: 7}, 9: {switch: 9, purchase: 5}, 12: {switch: 7, purchase: 4}};
const excludedPower = new Set(['islandRacing', 'streetSlam', 'alpineRush', 'catchCriminal', 'tennis']);
const excludedTracks = new Set(['streetSlam.spring']);

export function priceOffers(world, prompt) {
  const {engine, activity} = world;
  const {state, registry, data} = engine;
  const label = key => (data.strings[key] ?? key).replaceAll('!', '');
  const offers = [];
  for (const plot of engine.readyPlots()) {
    const building = registry.buildings.get(plot.typeId);
    offers.push({kind: 'building', id: plot.id, item: building.id, name: label(building.title), price: building.cost, rank: 1,
      reason: plot.ok ? null : plot.reason, buy: () => engine.buildReadyPlot(plot.id)});
  }
  for (const building of state.buildings) {
    const type = registry.buildings.get(building.typeId);
    const result = upgradeAvailability(state, registry, building.id);
    if (!result.nextLevel) continue;
    const rank = building.level + 1;
    offers.push({kind: 'building', id: `${building.id}:${rank}`, item: type.id, name: `${label(type.title)} · דרגה ${rank}`, rank,
      price: result.nextLevel.cost, reason: result.ok ? null : result.reason, buy: () => engine.upgrade(building.id)});
  }
  for (const id of gameIds(world)) {
    const level = state.minigameLevels[id];
    if (!level) continue;
    const rank = level + 1;
    const price = data.config.minigameLevels[id][level]?.cost;
    const title = label(registry.minigames.get(id).title);
    if (price !== undefined && !excludedPower.has(id)) {
      offers.push({kind: 'equipment', id: `${id}:power:${rank}`, item: `${id}.power`, name: `${title} · דרגה ${rank}`, rank, price,
        reason: state.money < price ? 'reason.money' : null, buy: () => activity.upgrade(id)});
    }
    if (id === 'alpineRush') continue;
    for (const key of Object.keys(data.config.minigames[id].equipment ?? {})) {
      if (excludedTracks.has(`${id}.${key}`)) continue;
      const promptOnly = id === 'islandRacing' || (id === 'navalDuel' && key === 'shield');
      if (promptOnly && (prompt?.gameId !== id || prompt.track !== key)) continue;
      const offer = equipmentOffer(state, data, id, key);
      if (offer.cost === undefined) continue;
      offers.push({kind: 'equipment', id: `${id}:${key}:${offer.rank}`, item: `${id}.${key}`, rank: offer.rank,
        name: `${title} · ${label(offer.title)} ${offer.rank}`, price: offer.cost, reason: offer.ok ? null : offer.reason, promptOnly,
        buy: () => activity.upgrade(id, key)});
    }
  }
  return offers.sort((a, b) => a.price - b.price || (a.kind !== b.kind ? (a.kind === 'building' ? -1 : 1) : a.id < b.id ? -1 : Number(a.id !== b.id)));
}

function gradeWindow(from, to, source) {
  const waits = to - from;
  return waits > 45 ? {from, to, minutes: waits, source} : null;
}

const round2 = n => Math.round(n * 100) / 100;
const emptyGame = () => ({attempts: 0, wins: 0, seconds: 0, coins: 0, stage: 1});
function summary(stats) {
  return {...stats, seconds: round2(stats.seconds), coinsPerMinute: stats.seconds ? round2(stats.coins * 60 / stats.seconds) : 0};
}

export async function simulate(data, {age, scenario, estimateRound, hours = 10}) {
  const world = createWorld(data, {seed: seed + age});
  const {engine} = world;
  const {state} = engine;
  const ids = gameIds(world);
  const stats = Object.fromEntries(ids.map(id => [id, emptyGame()]));
  const unlocks = [], points = [], decisions = [], finance = {starting: state.money, games: 0, city: 0, missions: 0, spent: 0};
  const offerMemory = createOfferMemory();
  const end = hours * 3600;
  let buildings = 0, equipment = 0, nextMinute = 60, nextGame = 0, unfinished = null, prompt;
  const gross = () => finance.games + finance.city + finance.missions;
  const point = minute => ({minute, balance: round2(state.money), earned: round2(gross()), buildings, equipment});
  points.push(point(0));
  const timeLeft = () => end - world.elapsed > 0.000001;

  async function passTime(seconds) {
    const target = Math.min(end, world.elapsed + seconds);
    while (world.elapsed < target - 0.000001) {
      const duration = Math.min(10, target - world.elapsed, nextMinute - world.elapsed);
      world.advance(duration);
      const before = state.money;
      const result = requireOk(engine.tick(duration), 'economy tick');
      finance.city += result.gained.money ?? 0;
      finance.missions += state.money - before - (result.gained.money ?? 0);
      if (world.elapsed >= nextMinute - 0.000001) {
        points.push(point(nextMinute / 60));
        nextMinute += 60;
      }
    }
    return target >= end - 0.000001;
  }

  function eventPoint() {
    const sample = points.at(-1);
    if (Math.abs(sample.minute * 60 - world.elapsed) < 0.000001) points[points.length - 1] = point(sample.minute);
  }

  function decision(offers) {
    const purchasable = offers.find(offer => !offer.reason);
    const saving = offers.find(offer => offer.reason === 'reason.money');
    const gates = [...new Set(offers.map(offer => offer.reason).filter(reason => reason && reason !== 'reason.money'))].sort();
    decisions.push({minute: world.elapsed / 60, available: purchasable?.item ?? null, saving: saving ? {item: saving.item, price: saving.price} : null, gates});
    return purchasable;
  }

  async function buyAvailable() {
    while (timeLeft()) {
      const offer = decision(priceOffers(world, prompt));
      if (!offer) return;
      // A purchase is made from the city or game menu, outside an active round.
      if (end - world.elapsed < timing[age].purchase) { await passTime(end - world.elapsed); return; }
      await passTime(timing[age].purchase);
      const before = state.money;
      requireOk(offer.buy(), `buy ${offer.id}`);
      if (offer.promptOnly) settle(offerMemory, prompt.key);
      prompt = undefined;
      finance.spent += offer.price;
      finance.missions += state.money - before + offer.price;
      const {kind, id, item, name, price, rank} = offer;
      unlocks.push({minute: world.elapsed / 60, kind, id, item, name, price, rank, source: 'purchase'});
      if (kind === 'building' && rank === 1) buildings++;
      if (kind === 'equipment') equipment++;
      eventPoint();
    }
  }

  while (timeLeft()) {
    await buyAvailable();
    if (!timeLeft()) break;
    const id = ids[nextGame++ % ids.length];
    prompt = undefined;
    const score = stats[id];
    const stage = state.minigameProgress[id]?.stage ?? 1;
    const planningSeconds = Math.min(timing[age].switch, end - world.elapsed);
    score.seconds += planningSeconds;
    await passTime(planningSeconds);
    if (!timeLeft()) break;
    const session = requireOk(world.start(id, stage), `start ${id} stage ${stage}`);
    const {context} = session.session;
    const modeled = await estimateRound({id, age, stage, attempt: score.attempts + 1, config: data.config, gameContext: context, random: context.random});
    if (!Number.isFinite(modeled?.seconds) || modeled.seconds <= 0) throw new Error(`Invalid duration for ${id}`);
    const seconds = Math.min(modeled.seconds, end - world.elapsed);
    await passTime(seconds);
    score.seconds += seconds;
    if (modeled.seconds > seconds + 0.000001) {
      session.cancel();unfinished = {id, stage, seconds: round2(seconds)};break;
    }
    score.attempts++;
    const before = state.money;
    const oldLevel = state.minigameLevels[id];
    if (modeled.raw === null) {
      requireOk(session.cancel(), `close ${id}`);
      continue;
    }
    const {result} = requireOk(context.finish(modeled.raw), `settle ${id} stage ${stage} age ${age}`);
    score.wins += Number(result.outcome === 'win');
    score.coins += result.money;
    score.stage = state.minigameProgress[id]?.stage ?? 1;
    finance.games += result.money;
    finance.missions += state.money - before - result.money;
    if (stageEligible(result)) {
      const key = stageKey(id, result);
      const candidate = pickOffer({gameId: id, key, candidates: moneyCandidates(state, engine.data, id), memory: offerMemory});
      if (candidate?.track) prompt = {...candidate, key};
    }
    if (!excludedPower.has(id) && oldLevel < state.minigameLevels[id]) {
      for (let rank = oldLevel + 1; rank <= state.minigameLevels[id]; rank++) {
        const key = engine.registry.minigames.get(id).title;
        const title = (data.strings[key] ?? key).replaceAll('!', '');
        unlocks.push({minute: world.elapsed / 60, kind: 'equipment', id: `${id}:power:${rank}`, item: `${id}.power`, name: `${title} · דרגה ${rank}`, price: 0, rank, source: 'stars'});
        equipment++;
      }
    }
    eventPoint();
  }

  const endingOffers = priceOffers(world);
  decision(endingOffers);
  const paid = unlocks.filter(event => event.price > 0);
  const walls = [0, ...paid.map(event => event.minute)].flatMap((from, index) => {
    const to = paid[index]?.minute ?? end / 60;
    const window = gradeWindow(from, to, paid[index]?.item ?? 'horizon');
    if (!window) return [];
    const interval = decisions.filter(d => d.minute >= from && d.minute < to && !d.available);
    return [{...window, savingObserved: interval.some(row => row.saving), gates: [...new Set(interval.flatMap(row => row.gates))],
      nextPaidPrice: paid[index]?.price ?? null}];
  });
  requireOk(world.validate(), 'island.v1 validation');
  const persisted = world.readSave();
  if (persisted.money !== state.money || persisted.playSeconds !== state.playSeconds || Math.abs(finance.starting + gross() - finance.spent - state.money) > 0.000001) throw new Error('Save or coin ledger mismatch');
  world.activity.dispose();
  return {age, scenario, points, unlocks, finance: Object.fromEntries(Object.entries(finance).map(([key,value]) => [key, round2(value)])),
    walls, unfinished, stats: Object.fromEntries(Object.entries(stats).map(([id, score]) => [id, summary(score)])),
    final: {cityStage: state.world.stage, parts: state.parts[engine.data.world.partGroup], balance: round2(state.money), incomePerMinute: round2(engine.incomePerMinute()),
      resources: Object.fromEntries(Object.entries(state.resources).map(([key,value]) => [key, round2(value)])),
      tutorial: state.tutorial, saveVersion: persisted.version, paid: paid.length, endingOffers: endingOffers.map(({item, rank, price, reason}) => ({item, rank, price, reason}))}};
}

export async function benchmark(data, {age, id, estimateRound, minutes = 60, extra = {}, stageOne = false}) {
  const world = createWorld(data, {seed: seed + age});
  const {state} = world.engine;
  const stats = emptyGame();
  const end = minutes * 60;
  while (world.elapsed < end - 0.000001) {
    world.advance(Math.min(timing[age].switch, end - world.elapsed));
    if (world.elapsed >= end - 0.000001) break;
    const stage = stageOne ? 1 : state.minigameProgress[id]?.stage ?? 1;
    const session = requireOk(world.start(id, stage, extra), `benchmark start ${id}`);
    const {context} = session.session;
    const modeled = await estimateRound({id, age, stage, attempt: stats.attempts + 1, config: data.config, gameContext: context, random: context.random});
    if (!Number.isFinite(modeled?.seconds) || modeled.seconds <= 0) throw new Error(`Invalid benchmark duration for ${id}`);
    if (modeled.seconds > end - world.elapsed + 0.000001) { session.cancel();world.advance(end - world.elapsed);break; }
    world.advance(modeled.seconds);
    stats.attempts++;
    if (modeled.raw === null) {session.cancel();continue;}
    const {result} = requireOk(context.finish(modeled.raw), `benchmark settle ${id} stage ${stage} age ${age}`);
    stats.coins += result.money;
    stats.wins += Number(result.outcome === 'win');
    stats.stage = state.minigameProgress[id]?.stage ?? 1;
  }
  stats.seconds = end;
  world.activity.dispose();
  return summary(stats);
}
