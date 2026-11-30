import {gameContext as equipmentContext, seededRandom} from '../../../minigames/context.mjs';
import {createAlienModel} from '../../../minigames/alien-flight-model.mjs';
import {createNavalModel} from '../../../minigames/naval.mjs';
import {navalBattleEnabled} from '../../../minigames/naval-battle.mjs';
import {navalHarderEnabled} from '../../../minigames/naval-harder.mjs';
import {navalDifficulty} from '../../../minigames/naval-upgrades.mjs';
import {createAlpineRunner} from '../../../minigames/alpine-runner-engine.mjs';
import {alpineRunnerProgress} from '../../../minigames/alpine-runner-rules.mjs';
import {createTrack, getRacingStage} from '../../../minigames/racing-tracks.mjs';
import {createScore, awardPoint, buildResult} from '../../../minigames/tennis.mjs';
import {soccerHalfSeconds} from '../../../minigames/soccer-full.mjs';
import {createChaseEngine6} from '../../../minigames/catch-chase6.mjs';
import {createCatchEngine} from '../../../minigames/catch-engine.mjs';
import {kidDrive, kidThrow, KID, KID_BLIND, VERSIONS} from '../../../tools/catch-sim7.mjs';
import {PROFILES, childLayer} from '../../../tools/kids-level-bots.mjs';
import {kidBot as navalBot} from '../../../../../tests/helpers/naval-kid-bot.mjs';
import {loadRuntime as loadFire, runBot as runFire} from '../../../../../tests/helpers/fire-levels-bot.mjs';
import {INTERIOR_STAGES, TARGET_STAGES} from '../../../minigames/fire-bonus.mjs';
import {createTargetsModel, crewFor, jetImpact} from '../../../minigames/fire-targets.mjs';
import {createInteriorModel, rescueCovered} from '../../../minigames/fire-interior.mjs';

export const ages = [7, 9, 12];
export const ageProfiles = Object.fromEntries(ages.map(age => [age, PROFILES[`k${age}`]]));

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const chance = p => clamp(p, .02, .98);
const uniform = (r, a, b) => a + (b - a) * r();
const noisy = (r, amplitude) => uniform(r, -amplitude, amplitude);
const outcome = won => won ? 'win' : 'lose';
const estimate = (seconds, raw) => ({seconds: Math.round(seconds * 1000) / 1000, raw});
const binomial = (trials, p, r) => Array.from({length: trials}, () => Number(r() < p)).reduce((a, b) => a + b, 0);
const resultOf = (won, score, field, details) => ({outcome: outcome(won), score, [field]: details});

function alien({cfg, balance, stage, seed, gear, p, r}) {
  const m = createAlienModel({...gear, config: cfg, balance, level: stage, random: seededRandom(seed), completion: 'waves', roundChoices: false});
  m.effectAspect = (844 / 390) / (cfg.width / cfg.height);
  let aim = m.player.x, decide = 0, fire = 1, switchAt = 1;
  const dt = 1 / 30;
  for (let frame = 0; frame < (m.settings.seconds + 2) / dt && !m.result; frame++) {
    const live = m.aliens.filter(a => a.entry <= 0);
    if (m.time >= decide) {
      decide = m.time + uniform(r, .8, 1.2) * p.reaction;
      const target = live.reduce((a, b) => !a || b.y > a.y ? b : a, null);
      const threat = m.bolts.find(b => {
        const until = (m.player.y - b.y) / (b.vy || 1);
        return until > 0 && until < .7 && Math.abs(b.x + (b.vx || 0) * until - m.player.x) < 20;
      });
      aim = (target?.x ?? m.player.x) + noisy(r, 22 * p.noise);
      if (threat && r() < .9 - .45 * p.noise) aim = m.player.x + (m.player.x < threat.x ? -42 : 42);
    }
    const input = {moveX: clamp((aim - m.player.x) / 12, -1, 1), firing: true, vulcan: true, flight: true};
    if (m.arsenalOn && m.specialAmmo[m.special] <= 0 && m.specialAmmo.some(n => n > 0) && m.time >= switchAt) {
      switchAt = m.time + 1;
      input.switchSpecial = r() > p.miss;
    } else if (m.time >= fire && live.length) {
      fire = m.time + 2.5 + 2 * p.noise;
      input.nova = r() > p.miss;
    }
    m.update(dt, input);
  }
  return estimate(m.time, m.result ?? null);
}

function naval({cfg, balance, stage, seed, gear, ctx, p}) {
  const m = createNavalModel({...gear, config: {...cfg, width: 844, height: balance.render.height}, balance, level: stage,
    seed, random: seededRandom(seed), difficulty: ctx.engine ? navalDifficulty(ctx.engine) : stage,
    navalBattle: navalBattleEnabled(), navalHarder: navalHarderEnabled()});
  const bot = navalBot({seed, balance, notice: .85 - .35 * p.noise, forget: .05 + .2 * p.noise,
    vulcanErrorDeg: [4 + 6 * p.noise, 12 + 14 * p.noise], react: [p.reaction, p.reaction * 2],
    fireGap: [.3 + p.reaction * .8, 1 + p.reaction * 1.7], missTap: p.miss});
  for (let i = 0; i < 30 * 900 && !m.result; i++) m.update(1 / 30, bot.step(m));
  return estimate(m.time, m.result ?? null);
}

function alpine({stage, seed, p, r}) {
  const theme = 'pine';
  const runner = createAlpineRunner({seed: `economy:${seed}`, difficulty: stage, theme, kids: true});
  const plans = new Map();
  let busyUntil = 0, run = runner.snapshot();
  while (run.status === 'running' && run.elapsed < 240) {
    const {lane, distance, elapsed, speed} = run;
    const ahead = run.nextEvents.filter(e => e.startDistance !== undefined && e.endDistance > distance);
    for (const hazard of ahead) {
      if (!plans.has(hazard.id) && hazard.startDistance - distance < speed * (1.5 - .3 * p.noise)) {
        plans.set(hazard.id, {at: elapsed + uniform(r, .8, 1.2) * p.reaction, wrong: r() < .1 * p.noise});
      }
    }
    const first = ahead[0], plan = first && plans.get(first.id);
    if (plan && !plan.done && elapsed >= plan.at && elapsed >= busyUntil) {
      const row = ahead.filter(e => e.startDistance < first.startDistance + 4);
      const threat = row.find(e => e.lane === lane);
      const avoid = threat?.kind === 'block' || plan.wrong;
      const open = [lane - 1, lane + 1].filter(other => other >= 0 && other <= 2 && !row.some(e => e.lane === other));
      const escape = open[0] ?? [lane - 1, lane + 1].find(other => other >= 0 && other <= 2 && !row.some(e => e.lane === other && e.kind === 'block'));
      let action;
      if (!threat) plan.done = true;
      else if (avoid && escape !== undefined) action = escape < lane ? 'left' : 'right';
      else if (first.startDistance - distance <= Math.max(2, speed * (.3 + noisy(r, .12 * p.noise)) + 1.5)) action = threat.kind;
      if (action) {
        busyUntil = elapsed + .22;
        if (r() > p.miss) { runner.command(action); plan.done = action === 'jump' || action === 'slide'; }
        else plan.at = elapsed + .25;
      }
    }
    runner.step(1 / 60);
    run = runner.snapshot();
  }
  if (run.status !== 'crashed') return estimate(run.elapsed, null);
  const distance = Math.floor(run.distance), {score, coins} = run;
  const raw = {outcome: alpineRunnerProgress(distance, stage).outcome, score,
    runner: {distance, elapsed: Math.round(run.elapsed * 1000), coins, score, theme, difficulty: stage, crashed: true}};
  return estimate(run.elapsed, raw);
}

function catchCriminal({balance, stage, seed, gear, ctx, p, r}) {
  const v = VERSIONS.v8;
  const profile = {...(p.age === 7 ? KID_BLIND : KID), sigma: [4 + 7 * p.noise, 7 + 8 * p.noise],
    rt: [p.reaction * .75, p.reaction * 1.25], think: [.25 + .3 * p.noise, .6 + .5 * p.noise], hazardMiss: .1 + .2 * p.noise};
  const buildingLevel = typeId => (ctx.state?.buildings ?? []).filter(building => building.typeId === typeId)
    .reduce((sum, building) => sum + building.level, 0);
  const city = {police: Math.min(balance.city.policeMax, buildingLevel('police') * balance.city.policeRadiusPerLevel),
    prison: Math.min(balance.city.prisonMax, buildingLevel('prison') * balance.city.prisonCoinPerLevel)};
  const chase = kidDrive(createChaseEngine6({balance, stage, seed, equipment: gear.equipment, v8: v.chase8, v7: v.chase}), r, profile);
  const net = createCatchEngine({balance: {...balance, levels: v.levels(balance)}, stage, seed, equipment: gear.equipment, city,
    v2: true, mods: chase.mods, feel: true, arch: true});
  kidThrow(net, r, stage, {assist: v.assist, kid: profile});
  const raw = net.state.phase === 'done' ? net.summary() : null;
  const won = raw?.outcome === 'win';
  if (won) raw.score = Math.min(balance.maximumScore, Math.round(raw.score * (1 + city.prison)));
  // Countdown is separate from chase.seconds; include release's bail and result delays.
  return estimate(chase.seconds + (balance.chase.countdownSeconds ?? 0) + 2 + net.clock + (won ? 1.5 : 0), raw);
}

function fireTargets(stage, p, r) {
  const model = createTargetsModel({stage, random: r});
  let next = p.reaction, input = {}, refill = false;
  for (let step = 0; step < 30 * 240 && !model.result; step++) {
    if (model.time >= next) {
      next = model.time + uniform(r, .8, 1.2) * p.reaction;
      const target = model.targets.find(item => !item.done && !item.fall);
      if (model.pressure < .43) refill = true;
      if (model.pressure > .87) refill = false;
      if (!target) input = {};
      else {
        const desired = {x: target.x + noisy(r, 23 * p.noise), y: target.y + noisy(r, 23 * p.noise)};
        let aim = {...desired};
        // Read the current visible bend and adjust the next aim partway toward the target.
        for (let i = 0; i < 3; i++) {
          const impact = jetImpact(model.nozzles[crewFor(aim, model.nozzles)], aim, model.pressure, model.wind);
          aim = {x: aim.x + .65 * (desired.x - impact.x), y: aim.y + .65 * (desired.y - impact.y)};
        }
        input = {aimX: aim.x, aimY: aim.y, firing: !refill && r() > p.miss * .2};
      }
    }
    model.update(1 / 30, input);
  }
  return estimate(model.time, model.result ?? null);
}

function fireInterior(stage, p, r) {
  const model = createInteriorModel({stage});
  const tools = {normal: 'water', electric: 'extinguisher', oil: 'blanket', heavy: 'foam'};
  let next = p.reaction, held = {};
  for (let step = 0; step < 30 * 360 && !model.result; step++) {
    let input = held;
    if (model.time >= next) {
      next = model.time + uniform(r, .8, 1.2) * p.reaction;
      held = {};
      input = held;
      if (model.phase === 'door' && r() > p.miss) input = {enter: true};
      if (model.phase === 'victory' && r() > p.miss) input = {finish: true};
      if (model.phase === 'play') {
        const room = model.room, spot = room.spots.find(item => !item.done), rescue = room.rescue;
        const near = room.spots.find(item => item.id === rescue.near);
        const crawl = room.rule === 'smoke';
        if (rescue.state === 'waiting' && near?.done && !rescueCovered(room) && r() > p.miss) {
          input = {crawl, tap: {x: rescue.x + noisy(r, 18 * p.noise), y: rescue.y + noisy(r, 18 * p.noise)}};
        } else if (spot) {
          const tool = tools[spot.kind], aim = {x: spot.x + noisy(r, 27 * p.noise), y: spot.y + noisy(r, 27 * p.noise)};
          if (model.tool !== tool) input = r() > p.miss ? {crawl, tool} : {crawl};
          else if (tool === 'blanket') input = r() > p.miss ? {crawl, tap: aim} : {crawl};
          else input = held = {crawl, pointer: aim};
        } else input = held = {crawl};
      }
    }
    model.update(1 / 30, input);
  }
  return estimate(model.time, model.result ?? null);
}

let fireRuntime;
async function fireRescue({cfg, balance, stage, seed, ctx, gear, p, r}) {
  if (ctx.fireMode) {
    const isTargets = ctx.fireMode === 'targets';
    const row = (isTargets ? TARGET_STAGES : INTERIOR_STAGES)[ctx.fireBonusLevel - 1];
    if (!row) throw new RangeError(`Unknown fire bonus level ${ctx.fireBonusLevel}`);
    return isTargets ? fireTargets(row, p, r) : fireInterior(row, p, r);
  }
  fireRuntime ??= loadFire();
  const runtime = {...await fireRuntime, config: cfg};
  const kid = childLayer(p, seed, {taps: ['navigate', 'cancelNavigation', 'finish', 'tool', 'tap', 'rescueAction', 'skip'], aim: balance.aimRadius * .9});
  try {
    const result = await runFire(runtime, {level: stage, seed, persona: 'patient', search: globalThis.location?.search ?? '',
      equipment: {...gear.equipment, tank: (gear.equipment?.tank ?? 1) * (gear.power ?? 1)}, kid});
    const performance = result.stars < 2 ? 0 : cfg.starThresholds[result.stars - 2];
    return estimate(result.streetSeconds + result.interiorSeconds,
      {outcome: result.outcome, score: result.score, performance, ...(result.reason ? {reason: result.reason} : {})});
  } catch (error) {
    if (/time budget exceeded/.test(String(error))) return estimate(240, null);
    throw error;
  }
}

function soccer({balance, stage, seed, ctx, gear, p, r}) {
  const durationSeconds = soccerHalfSeconds(balance) * 2;
  const level = balance.levels[stage - 1];
  const equipment = gear.equipment ?? {};
  const difficulty = ctx.difficulty ?? Object.keys(balance.difficulties)[0];
  const enemySkill = level.pressure + level.keeper * .45;
  const goalsFor = binomial(8, chance(.47 - .17 * p.noise - .26 * enemySkill + .17 * ((equipment.kick ?? 1) - 1)
    + .12 * ((equipment.speed ?? 1) - 1)), r);
  const goalsAgainst = binomial(7, chance(.08 + .19 * p.noise + .22 * enemySkill - .2 * ((equipment.guard ?? 1) - 1)), r);
  const won = goalsFor > goalsAgainst;
  const stars = won && goalsAgainst === 0 ? 3 : won && goalsFor - goalsAgainst >= 2 ? 2 : 1;
  const raw = resultOf(won, goalsFor, 'soccer', {won, goalsFor, goalsAgainst, stage, stars, seed, durationSeconds, difficulty});
  const bonus = balance.league?.penalties;
  let bonusSeconds = 0;
  if (bonus && balance.league?.leagues?.length) {
    raw.penalties = {attempts: bonus.kicks, hits: binomial(bonus.kicks, chance(.8 - .36 * p.noise - .12 * enemySkill), r)};
    const attemptSeconds = bonus.attemptSeconds ?? 2.6;
    bonusSeconds = (bonus.delaySeconds ?? 1.2) + bonus.kicks * (p.reaction + attemptSeconds)
      - raw.penalties.hits * (attemptSeconds - Math.min(attemptSeconds, 1.4));
  }
  return estimate(durationSeconds + balance.match.halftimeSeconds + (goalsFor + goalsAgainst) * balance.match.goalSeconds + bonusSeconds, raw);
}

function tennis({balance, stage, seed, ctx, gear, p, r}) {
  const rules = balance.rules, level = balance.levels[stage - 1], score = createScore();
  const difficulty = ctx.difficulty ?? Object.keys(balance.difficulties)[0], equipment = gear.equipment ?? {};
  const skill = .57 - .15 * p.noise + .26 * level.missChance - .13 * level.accuracy
    + .08 * ((equipment.speed ?? 1) - 1) + .08 * ((equipment.hit ?? 1) - 1);
  const serve = .065 * (equipment.serve ?? 1);
  let seconds = 0, points = 0;
  while (!score.finished && seconds < balance.maximumSeconds) {
    const childServing = (score.games[0] + score.games[1]) % 2 === 0;
    awardPoint(score, r() < chance(skill + (childServing ? serve : -serve)) ? 0 : 1, rules);
    const touches = 1 + binomial(6, .48 - .22 * p.noise + .1 * level.rallyPace, r);
    seconds += rules.pointPause + p.reaction + touches * uniform(r, .65, 1.22) / level.rallyPace;
    points++;
  }
  const details = buildResult(score, stage, seed, seconds, rules);
  if (!details || details.durationSeconds > balance.maximumSeconds) return estimate(balance.maximumSeconds, null);
  details.difficulty = difficulty;
  const raw = resultOf(details.won, details.gamesFor, 'tennis', details);
  return {...estimate(seconds, raw), points};
}

const racingTracks = new Map();
function islandRacing({balance, stage, seed, gear, p, r}) {
  const spec = getRacingStage(stage);
  if (!racingTracks.has(stage)) racingTracks.set(stage, createTrack(stage));
  const track = racingTracks.get(stage), distance = track.length * spec.laps;
  const equipment = gear.equipment ?? {};
  const speed = spec.playerSpeed * (.63 - .14 * p.noise - track.cornerFraction * .1) * (equipment.engine ?? 1);
  const trySeconds = distance / speed + spec.laps * (3 + 6 * p.noise) * uniform(r, .8, 1.2);
  const timeLimit = Math.min(balance.maximumSeconds, spec.timeLimit);
  const durationSeconds = Math.min(timeLimit, trySeconds);
  const requiredCheckpoints = spec.laps * 16, complete = trySeconds < timeLimit;
  const checkpoints = complete ? requiredCheckpoints : Math.min(requiredCheckpoints - 1, Math.floor(requiredCheckpoints * durationSeconds / trySeconds));
  const rank = 1 + binomial(spec.opponents, chance(.38 + .35 * p.noise + (stage - 1) * .009 - .4 * ((equipment.engine ?? 1) - 1)), r);
  const won = complete && rank <= spec.targetRank, score = complete ? spec.opponents + 2 - rank : 0;
  const raw = resultOf(won, score, 'racing', {won, stars: won ? Math.max(1, 4 - rank) : 0, rank, stage, seed, durationSeconds,
    laps: Math.floor(checkpoints / 16), checkpoints, requiredCheckpoints, finished: true});
  return estimate(durationSeconds + 3 + 2, raw);
}

function streetSlam({balance, stage, seed, ctx, gear, p, r}) {
  const profile = ctx.hoops?.profile ?? 'standard', rules = balance.rules.profiles[profile];
  const gameSeconds = rules.quarterSeconds * 4;
  const level = balance.levels[stage - 1];
  const equipment = gear.equipment ?? {};
  const possessions = Math.round(gameSeconds / (11 + p.reaction));
  const scoreFor = Math.min(balance.maximumScore - 1, 2 * binomial(possessions, chance(.43 - .19 * p.noise
    + .16 * (equipment.touch ?? 0) + .1 * ((equipment.shoes ?? 1) - 1) + .08 * ((equipment.spring ?? 1) - 1)), r));
  const opponentPts = Math.min(balance.maximumScore - 1, 2 * binomial(possessions, chance(.21 + .16 * p.noise + .16 * level.ai.speed), r));
  const scoreAgainst = scoreFor === opponentPts ? opponentPts + (r() < .5 && opponentPts > 0 ? -1 : 1) : opponentPts;
  const won = scoreFor > scoreAgainst;
  const box = Array.from({length: 5}, (_, i) => ({id: `player-${i}`, pts: Math.floor(scoreFor / 5) + Number(i < scoreFor % 5),
    reb: 0, ast: 0, stl: 0, blk: 0, sec: gameSeconds, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, pf: 0, tov: 0}));
  // Box rows use actual roster ids where the seasonal hook can apply club progression.
  const lineup = ctx.hoops?.lineup ?? [];
  for (const [i, player] of box.entries()) if (typeof lineup[i] === 'string') player.id = lineup[i];
  const raw = resultOf(won, scoreFor, 'streetSlam', {won, scoreFor, scoreAgainst, quarters: 4, overtime: 0, profile, stage, seed,
    gameSeconds, gameId: ctx.hoopsGame?.id ?? null, opponent: ctx.hoopsGame?.away ?? 'opponent', box, mvp: null});
  return estimate(gameSeconds + 0.9 * (scoreFor + scoreAgainst) / 2 + 12, raw);
}

function boarDefense({p, r}) {
  // Own saving and reward domains. Only time for the first-wave comparison is estimated.
  return estimate((48 + 27 * p.noise) * uniform(r, .85, 1.15), null);
}

const estimators = {alienDefense: alien, fireRescue, navalDuel: naval, soccer, tennis, islandRacing, streetSlam,
  alpineRush: alpine, boarDefense, catchCriminal};

export async function estimateRound({id, age, stage = 1, config, gameContext: ctx = {}, random}) {
  const p = ageProfiles[age], play = estimators[id];
  if (!p || !play || !config.minigames[id]) throw new RangeError(`Unknown economy round profile: ${id}, age ${age}`);
  const seed = ctx.seed >>> 0;
  stage = ctx.level ?? stage;
  const cfg = config.minigames, balance = cfg[id];
  const gear = ctx.engine && id !== 'boarDefense' ? equipmentContext(ctx.engine, cfg, seed, id, stage) : {};
  const r = random ?? seededRandom(seed);
  return play({cfg, balance, stage, seed, gear, ctx, p, r});
}

const evidence = (method, sources, limitation) => ({method, sources, limitation});
export const gameEvidence = {
  alienDefense: evidence('מנוע ראשי ופעולות מדומות', ['tools/kids-level-bots.mjs:6', 'tools/kids-level-bots.mjs:27',
    'minigames/alien-flight-model.mjs:228', 'minigames/alien-flight-model.mjs:362', 'extensions/alien-defense.mjs:14'],
  'עמדת המסך, בחירת מטרה ותגובה לקליע משוערות. פספוסי מגע משפיעים על הנשק המיוחד.'),
  fireRescue: evidence('בוט הרחוב והכניסה לבניין, ומודלי הבונוס', ['tests/helpers/fire-levels-bot.mjs:126',
    'minigames/fire.mjs:128', 'minigames/fire-targets.mjs:49', 'minigames/fire-interior.mjs:44', 'minigames/fire-bonus.mjs:67'],
  'פעולות הכיוון, בחירת כלי ההצלה והתגובה מקורבות. בונוס תחנה לאירוע ותעודות מחוץ למדידה.'),
  navalDuel: evidence('מנוע ראשי ובוט ספינות מהמאגר', ['tests/helpers/naval-kid-bot.mjs:14', 'minigames/naval.mjs:133',
    'minigames/naval.mjs:527', 'minigames/result.mjs:6'], 'גודל תצוגה וטווח תגובה קבועים לפי פרופיל. ניסיון שטרם הסתיים אחרי 900 שניות מבוטל.'),
  soccer: evidence('אומדן שערים ופנדלים, אימות פרס מהקוד', ['minigames/soccer-session.mjs:315', 'minigames/soccer-full.mjs:28',
    'minigames/soccer-result.mjs:22', 'minigames/soccer-penalties.mjs:29'], 'מספר הזדמנויות ושיעור ההבקעה הם הנחות. שעון המשחק, הפסקה, חגיגות וקצב הפנדלים מגיעים מהקוד.'),
  tennis: evidence('חוקי ניקוד אמיתיים, נקודות ומשך חבטה משוערים', ['minigames/tennis.mjs:12', 'minigames/tennis.mjs:30',
    'minigames/tennis-result.mjs:12'], 'המודל משתמש בדיוק היריב, החטאות וקצב חילופי חבטות מהשלב, בתוספת הנחות על קצב וניצחון של הילד.'),
  islandRacing: evidence('אורך מסלול ויעד אמיתיים, מהירות ודירוג משוערים', ['minigames/racing-tracks.mjs:228',
    'minigames/racing-physics.mjs:538', 'minigames/racing-result.mjs:18', 'engine/engine.mjs:496'],
  'המסלול הרגיל צובר מטבעות, ומרוץ הליגה משתמש בניקוד ובארנק נפרד. תחרות, סטיות וטיפול בפניות מוערכים.'),
  streetSlam: evidence('רבעים מהקוד, אומדן החזקות בכדור והבקעה', ['minigames/hoops-session.mjs:281', 'minigames/hoops-result.mjs:13',
    'minigames/hoops-result.mjs:33', 'engine/engine.mjs:489'], 'עיכובים בין מהלכים והבקעה משוערים. שורת שחקנים מלאכותית נועדה לאימות החוזה.'),
  alpineRush: evidence('מנוע הגלישה הפעיל ופעולות מדומות', ['minigames/alpine-session.mjs:53', 'minigames/alpine-runner-engine.mjs:21',
    'minigames/alpine-runner-rules.mjs:40', 'engine/engine.mjs:517'], 'מגן פתיחה ברמות הראשונות לפי מצב הילדים. ליגת הסקי והמרוץ הישן שייכים למצבים אחרים.'),
  boarDefense: evidence('אימות שאין מעבר מטבעות לאי, ואומדן משך', ['extensions/boar-defense.mjs:3',
    'minigames/boar-island/game.js:88', 'minigames/boar-island/game.js:877'], 'הגלים, המטבעות והשדרוגים נשמרים בקמפיין נפרד. אין סימולציית קניות של הארנק הפנימי.'),
  catchCriminal: evidence('מנוע מרדף ומנוע רשת עם בוט מהמאגר', ['tools/catch-sim7.mjs:34', 'tools/catch-sim7.mjs:91',
    'minigames/catch-session6.mjs:122', 'minigames/catch-session6.mjs:316', 'minigames/catch-session6.mjs:360',
    'extensions/catch-criminal.mjs:19'], 'משך הטעינה מחוץ למדידה. מרווחי מעבר ותוצאה ותרומת המשטרה והכלא נכללים לפי הקוד.'),
};
