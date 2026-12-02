export const STEP = .02;
const TOOL = {electric: 'extinguisher', oil: 'blanket', heavy: 'foam'};
const round = value => Number(value.toFixed(3));

// A new button press or aim target needs a reaction. A missed press is retried after another reaction.
export function player(profile, random, metrics) {
  let action, readyAt, offset;
  return (key, time) => {
    if (key !== action) {
      action = key;
      readyAt = time + profile.reaction;
      offset = null;
    }
    if (!key || time < readyAt) return null;
    if (offset) return offset;
    metrics.attempts++;
    if (random() < profile.miss) {
      metrics.missedPresses++;
      readyAt = time + Math.max(STEP, profile.reaction);
      return null;
    }
    offset = [(random() * 2 - 1) * profile.noise, (random() * 2 - 1) * profile.noise];
    return offset;
  };
}

const distanceToTruck = (truck, [x, , z]) => Math.hypot(x - truck.x, z - truck.z);
const distanceToHose = (model, spot) => Math.hypot(spot.x - model.nozzle.x, spot.y - model.nozzle.y);

function closest(items, distance) {
  return items.reduce((best, item) => best === undefined || distance(item) < distance(best) ? item : best, undefined);
}

export function route(model, kind, index) {
  if (model.navigation.active && model.navigation.kind === kind && model.navigation.targetIndex === index) return {};
  return {navigate: {kind, index}};
}

export function streetInput(model, memory) {
  if (model.canFinish && model.rescues.every(rescue => rescue.rescued || rescue.expired)) return {finish: true};
  const fires = model.flames.filter(fire => fire.active && fire.heat > 0);
  const pending = model.rescues.filter(rescue => !rescue.rescued && !rescue.expired);
  const descending = model.rescues.some(rescue => rescue.rescued && rescue.descent < 1);
  const distance = point => distanceToTruck(model.truck, point);
  const rescue = model.ladder.mode === 'sequence' ? (descending ? undefined : pending[0]) : closest(pending, r => distance(r.world));
  const windowFire = rescue && model.flames[rescue.fireIndex];
  if (model.water <= 1) memory.refilling = true;
  if (model.water >= model.maxWater - .1) memory.refilling = false;
  if (model.pressure <= model.maxPressure * .65) memory.pumping = true;
  if (model.pressure >= model.maxPressure * .96) memory.pumping = false;

  if (rescue && windowFire.heat === 0 && windowFire.warning === 0) {
    if (distance(rescue.world) > model.balance.rescue.truckRadius - .12) return route(model, 'rescue', model.rescues.indexOf(rescue));
    if (model.navigation.active) return {cancelNavigation: true};
    if (!model.truck.driving && model.ladder.target === rescue) return {rescue: model.rescues.indexOf(rescue)};
    return {};
  }

  if (memory.refilling && fires.length) {
    if (model.atHydrant && !model.truck.driving) return {refill: true};
    const hydrants = model.balance.city.hydrants;
    return route(model, 'hydrant', hydrants.indexOf(closest(hydrants, distance)));
  }

  const selected = model.selectedObjective;
  const selectedFire = selected?.kind === 'fire' && model.flames[selected.index];
  const fire = windowFire?.heat > 0 ? windowFire : selectedFire?.heat > 0 ? selectedFire : closest(fires, f => distanceToHose(model, f));
  if (!fire) return {};
  const index = model.flames.indexOf(fire);
  if (distanceToHose(model, fire) > model.range * .92) return route(model, 'fire', index);
  if (model.navigation.active) return {cancelNavigation: true};
  if (model.truck.driving || memory.pumping) return {};
  return {spray: index};
}

export function streetStep(model, intent, react, metrics) {
  const {navigate, cancelNavigation, spray, rescue, finish, refill} = intent;
  const action = navigate ? `street:${navigate.kind}:${navigate.index}` : spray !== undefined ? `street:spray:${spray}` :
    rescue !== undefined ? `street:rescue:${rescue}` : cancelNavigation ? 'street:park' : finish ? 'street:finish' : null;
  const offset = react(action, model.time);
  const input = {charge: model.pressure < model.maxPressure};
  if (refill) input.refill = true;
  if (offset) {
    if (navigate) input.navigate = navigate;
    if (cancelNavigation) input.cancelNavigation = true;
    if (rescue !== undefined) Object.assign(input, {rescue: true, charge: false});
    if (finish) input.finish = true;
    if (spray !== undefined) {
      const {x, y} = model.flames[spray];
      const scale = model.aimRadius * .6;
      Object.assign(input, {x: x + offset[0] * scale, y: y + offset[1] * scale, firing: true, charge: false});
    }
  }
  model.update(STEP, input);
  if (model.spraying) metrics.streetSpraySeconds += STEP;
  if (model.refilling) metrics.hydrantSeconds += STEP;
}

export function roomInput(model, react, aim) {
  const press = action => react(`room:${model.roomIndex}:${action}`, model.time);
  if (model.phase === 'intro') return press('intro') ? {skip: true} : {};
  if (model.phase === 'play') {
    const spot = model.room.spots.find(spot => !spot.done);
    if (spot) {
      const tool = TOOL[spot.kind] ?? 'water';
      if (model.tool !== tool && model.tools.includes(tool)) return press(`tool:${tool}`) ? {tool} : {};
      if (!model.empty) {
        if (aim.spot !== spot || aim.heat !== spot.heat || !aim.startedAt) {
          Object.assign(aim, {spot, heat: spot.heat, startedAt: model.time});
        }
        if (model.time - aim.startedAt > .8 + 2 * aim.reaction) {
          aim.startedAt = model.time;
          aim.retry++;
        }
        const target = `${model.roomIndex}:${spot.id}:${aim.retry}`;
        const offset = press(`aim:${target}`);
        if (!offset) return {};
        const [x, y, z] = spot.pos;
        const scale = (spot.r + model.tuning.reach) * .95;
        const point = [x + offset[0] * scale, y, z + offset[1] * scale];
        if (model.tool === 'blanket') {
          if (aim.tapped === target) return {};
          aim.tapped = target;
          return {tap: point};
        }
        return {aim: model.assist(point).point};
      }
    } else {
      const rescue = model.rescueAction;
      if (rescue && !rescue.active) return press(`rescue:${rescue.id}`) ? {rescueAction: rescue.id} : {};
      if (!model.plan.rescueActions && model.room.friend.state === 'waiting') {
        const [x, , z] = model.room.friend.pos;
        return press('friend') ? {tap: [x, .5, z]} : {};
      }
    }
  }
  react(null, model.time);
  return {};
}

async function waitFor(advance, getValue, attempts = 100) {
  for (let i = 0; i < attempts; i++) {
    await advance(16);
    const value = getValue();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  return null;
}

export const roomHorizon = model => model.rooms.reduce((total, room) => total + room.limit + 10, 0);

async function runInterior(interior, advance, react, reaction) {
  const {model} = interior;
  const horizon = roomHorizon(model);
  const aim = {reaction, retry: 0};
  let index = model.roomIndex;
  while (!model.result && model.time < horizon) {
    model.update(STEP, roomInput(model, react, aim));
    if (index === model.roomIndex) continue;
    index = model.roomIndex;
    // The live room renderer consumes the floor event and waits for local assets.
    if (!await waitFor(advance, () => interior.ready || interior.loadFailed, 300) || interior.loadFailed) {
      throw new Error(`טעינת פנים הבניין נכשלה בקומה ${index + 1}`);
    }
  }
  return model.result;
}

async function openDoor({session, model, advance, touch}) {
  await advance(16);
  const button = document.querySelector('#fire-enter');
  const box = button?.getBoundingClientRect();
  if (!box?.width || button.hidden) throw new Error('כפתור הכניסה לכיבוי אש לא הופיע לאחר ההגעה');
  await touch('touchStart', [{x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1}]);
  await touch('touchEnd', []);
  model.update(STEP, {});
  const interior = await waitFor(advance, () => {
    const {interior, flow} = session.debug;
    if (interior?.loadFailed || flow.done && flow.result?.failed) throw new Error('טעינת פנים הבניין נכשלה');
    return interior?.ready && interior;
  }, 400);
  if (!interior) throw new Error('נקודת הבדיקה של פנים הבניין לא נטענה');
  return interior;
}

async function run({session, stage, profile, random, touch, advance}) {
  const model = session.debug?.model;
  const flow = session.debug?.flow;
  if (!model) throw new Error('נקודת הבדיקה של כיבוי אש לא נטענה');
  const equipment = {...model.equipment};
  const metrics = {attempts: 0, missedPresses: 0, streetSpraySeconds: 0, hydrantSeconds: 0};
  const react = player(profile, random, metrics);
  const insideReact = player(profile, random, metrics);
  const memory = {};
  const horizon = model.remaining + 1;
  let inside = null, insideElapsed = 0;

  if (model.requiredRescues > model.rescues.length) return {
    outcome: 'impossible', seconds: 0,
    reason: `המשימה מחייבת ${model.requiredRescues} חילוצים ויוצרת ${model.rescues.length} יעדי חילוץ בלבד`,
    details: {equipment, requiredRescues: model.requiredRescues, availableRescues: model.rescues.length},
  };

  while (!model.result && model.time < horizon) {
    if (flow && !flow.done) {
      if (flow.state === 'ready' && react('street:door', model.time)) {
        const interior = await openDoor({session, model, advance, touch});
        inside = await runInterior(interior, advance, insideReact, profile.reaction);
        insideElapsed = interior.model.time;
        if (!inside) return {outcome: 'timeout', seconds: round(model.time + insideElapsed), reason: 'שעון המדידה הסתיים בפנים הבניין'};
        // The production room session hands over after its 420 ms exit fade.
        await advance(16);
        if (!flow.done) await new Promise(resolve => setTimeout(resolve, 430));
        if (!flow.done) throw new Error('סיום פנים הבניין לא הוחזר לשלב הרחוב');
        if (flow.result?.failed) throw new Error('טעינת פנים הבניין נכשלה לפני החזרה לרחוב');
      } else if (flow.state === 'ready') model.update(STEP, {});
      else streetStep(model, route(model, 'building', 0), react, metrics);
      continue;
    }
    streetStep(model, streetInput(model, memory), react, metrics);
  }

  const result = model.result;
  const details = {
    equipment, streetSeconds: round(model.time), streetSpraySeconds: round(metrics.streetSpraySeconds),
    hydrantSeconds: round(metrics.hydrantSeconds), attempts: metrics.attempts, missedPresses: metrics.missedPresses,
    extinguished: result?.summary?.out ?? null, streetRescues: model.rescues.filter(r => r.rescued).length,
    requiredRescues: model.requiredRescues, floors: inside?.floors ?? inside?.rooms ?? 0,
    interiorRescues: inside?.rescued ?? 0, handovers: inside?.handovers ?? 0,
    insideClockSeconds: round(inside?.seconds ?? 0), insideElapsed: round(insideElapsed),
  };
  const seconds = round(model.time + insideElapsed);
  if (!result) return {outcome: 'timeout', seconds, reason: 'שעון המדידה הסתיים בשלב הרחוב', details};
  await advance(16); // Production finishes and settles the merged result in the island shell.
  if (!document.querySelector('[data-result="fireRescue"]')) throw new Error(`מסך התוצאה של כיבוי אש לא הופיע בשלב ${stage}`);
  const reason = result.reason === 'rescue' ? 'יעד חילוץ חובה פג' : result.outcome === 'lose' ? 'שעון שלב הרחוב הסתיים' : null;
  return {outcome: result.outcome === 'win' ? 'win' : 'loss', seconds, ...(reason ? {reason} : {}), details};
}

export const adapters = {fireRescue: {run}};
