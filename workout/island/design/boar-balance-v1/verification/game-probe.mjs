// SPDX-License-Identifier: CC0-1.0
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const origin = 'https://boar.test';
const game = origin + '/minigames/boar-island/index.html?qa&island=1';
const island = fileURLToPath(new URL('../../../', import.meta.url));
const commandLimit = 60_000;
const mimeTypes = {
  '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.webp': 'image/webp',
};

function connect(browser) {
  const input = browser.stdio[3];
  const output = browser.stdio[4];
  const pending = new Map();
  const listeners = new Map();
  let nextId = 0;
  let buffer = '';

  output.setEncoding('utf8');
  output.on('data', chunk => {
    buffer += chunk;
    let separator = buffer.indexOf('\0');
    while (separator >= 0) {
      const message = JSON.parse(buffer.slice(0, separator));
      buffer = buffer.slice(separator + 1);
      separator = buffer.indexOf('\0');
      if (message.method) {
        listeners.get(message.method)?.(message.params);
        continue;
      }
      const request = pending.get(message.id);
      if (!request) continue;
      pending.delete(message.id);
      clearTimeout(request.timer);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    }
  });

  function failAll(error) {
    for (const request of pending.values()) {
      clearTimeout(request.timer);
      request.reject(error);
    }
    pending.clear();
  }
  browser.on('error', failAll);
  input.on('error', failAll);
  browser.on('close', () => failAll(new Error('Chromium closed its DevTools pipe')));

  function call(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Timed out during ' + method));
      }, commandLimit);
      pending.set(id, { resolve, reject, timer });
      input.write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });
  }

  return { call, on(method, listener) { listeners.set(method, listener); } };
}

async function route(page, requestId, requestUrl) {
  const url = new URL(requestUrl);
  const source = resolve(island, '.' + decodeURIComponent(url.pathname));
  const path = relative(island, source);
  if (url.origin !== origin || path === '..' || path.startsWith('..' + sep)) {
    await page('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
    return false;
  }
  let body;
  try {
    body = await readFile(source);
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'EISDIR') throw error;
  }
  const mime = mimeTypes[extname(source)] ?? 'application/octet-stream';
  await page('Fetch.fulfillRequest', {
    requestId, responseCode: body ? 200 : 404, body: body?.toString('base64') ?? '',
    responseHeaders: [{ name: 'Content-Type', value: mime }],
  });
  return true;
}

// Runs in the page through the pipe. All mechanics below execute the original game.
async function runProbe() {
  const qa = window.__boar;
  const root = new URL('./', location.href);
  const { freshSave, stats, waveBonus } = await import(new URL('chain.mjs', root));
  const { levelPlan, levelEnemyStats, WEAPON_UPGRADES } = await import(new URL('levels.mjs', root));
  const frame = 1 / 30;
  const elapsed = () => qa.clock().t;
  const step = () => qa.sim(frame, frame);
  const rounded = value => Math.round(value * 1000) / 1000;
  const waitFor = (condition, maxSeconds) => {
    const start = elapsed();
    for (let n = 0; n <= maxSeconds * 30; n++) {
      if (condition()) return rounded(elapsed() - start);
      step();
    }
    throw new Error('Game condition was not observed within ' + maxSeconds + ' seconds');
  };
  qa.hold(true);
  window.__boarIsland.setMuted(true);

  function seedRandom(seed) {
    Math.random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function sandbox(stage, kind, z, seed) {
    qa.bot(false);
    qa.setSave(freshSave());
    seedRandom(seed);
    qa.sandbox(stage);
    qa.spawn(kind, z);
  }

  // Docking or reaching the frontline is unnecessary for these attacks.
  sandbox(5, 'king', -87, 501);
  const kingSeconds = waitFor(() => qa.shellTypes().includes('shell'), 6);
  const king = { seconds: kingSeconds, z: qa.bossInfo().z, shells: qa.shellTypes().length };

  sandbox(10, 'hive', -110, 1001);
  const hiveSeconds = waitFor(() => qa.state.enemies.some(enemy => enemy.kind === 'drone'), 5);
  const hive = {
    seconds: hiveSeconds,
    z: qa.bossInfo().z,
    childHp: qa.state.enemies.filter(enemy => enemy.kind === 'drone').map(enemy => enemy.hp),
    expectedHp: Math.round(levelEnemyStats('drone', 10).hp * 0.7),
  };

  sandbox(15, 'turtle', -95, 1501);
  const turtleSeconds = waitFor(() => qa.shellTypes().includes('shell'), 8);
  const initialTurtle = qa.bossInfo();
  for (let i = 0; i < 3; i++) qa.hitTurret(i, initialTurtle.maxHp * 0.35);
  const exposedTurtle = qa.bossInfo();
  const turtle = {
    seconds: turtleSeconds,
    z: initialTurtle.z,
    armorBefore: initialTurtle.armor,
    armorAfter: exposedTurtle?.armor ?? null,
    turretsBefore: initialTurtle.turrets,
    turretsAfter: exposedTurtle?.turrets ?? null,
    exposed: exposedTurtle?.exposed ?? false,
  };

  // A normal stage 1, without inputs, eventually spends its one emergency reset.
  qa.bot(false);
  const starter = freshSave();
  qa.setSave(starter);
  seedRandom(1300);
  qa.start(1);
  let previousHp = qa.state.hp;
  const recoveries = [];
  const defeatSeconds = waitFor(() => {
    const { hp, mode } = qa.state;
    if (hp > previousHp) recoveries.push({ from: rounded(previousHp), to: hp });
    previousHp = hp;
    return mode === 'dead';
  }, 160);
  const lastStand = { recoveries, expectedHp: Math.round(stats(starter).hp * 0.3), defeatSeconds };

  // Kill immediately through the QA hook to exercise the real shop transition and reward gates.
  qa.setSave(starter);
  function clearStageOne(seed) {
    seedRandom(seed);
    qa.start(1);
    const startCoins = qa.state.coins;
    waitFor(() => {
      if (qa.state.enemies.length) qa.killAll();
      return qa.state.mode === 'shop';
    }, 55);
    const { coins, killed, campaignProgress } = qa.state;
    return { earned: coins - startCoins, killed, unlocked: campaignProgress.unlocked };
  }
  const first = clearStageOne(1101);
  const replay = clearStageOne(1101);
  const rewards = { first, replay, expectedBonus: waveBonus(1), expectedKills: levelPlan(1).length };

  const upgrade = WEAPON_UPGRADES[0];
  const shopper = freshSave();
  shopper.coins = 5000;
  shopper.weapons[upgrade.weapon] = upgrade.requiredWeaponLevel;
  qa.setSave(shopper);
  const lockedPurchase = qa.buy('special', upgrade.id);
  shopper.nextWave = upgrade.minLevel;
  shopper.bestWave = upgrade.minLevel - 1;
  qa.setSave(shopper);
  const legalPurchase = qa.buy('special', upgrade.id);
  const repeatedPurchase = qa.buy('special', upgrade.id);
  const saved = JSON.parse(localStorage.getItem('boar-island-v1'));
  const purchase = {
    id: upgrade.id, lockedPurchase, legalPurchase, repeatedPurchase,
    debit: shopper.coins - saved.coins, expectedDebit: upgrade.cost,
    persisted: saved.campaignLevelsV1.upgrades.includes(upgrade.id),
  };

  // Observer smoke runs for the built-in coordinate bot, independent of measured model cohorts.
  const botTrials = [];
  for (const reaction of [0.6, 0.25]) {
    for (const seed of [7001, 7002]) {
      qa.setSave(starter);
      seedRandom(seed);
      qa.start(1);
      qa.bot(true, { reaction, error: reaction === 0.6 ? 0.035 : 0.013, stay: true });
      const start = elapsed();
      while (qa.state.mode === 'battle' && elapsed() - start < 75) qa.sim(0.5, frame);
      const { mode, shots, hits, hp } = qa.state;
      botTrials.push({ reaction, seed, mode, shots, hits, seconds: rounded(elapsed() - start), hp: rounded(hp) });
      qa.bot(false);
    }
  }

  const variantSave = freshSave();
  variantSave.weapons.mg = 10;
  variantSave.weapons.mg2 = 1;
  qa.setSave(variantSave);
  seedRandom(2101);
  qa.sandbox(21);
  qa.weapon('mg2');
  qa.aim(0, 0.95);
  qa.fire(true);
  const start = elapsed();
  let variantError = null;
  try {
    waitFor(() => qa.state.overheated, 20);
  } catch (error) {
    variantError = { name: error.name, message: error.message };
  }
  qa.fire(false);
  const variantOverheat = {
    weapon: qa.state.current,
    overheat: qa.state.overheated,
    seconds: rounded(elapsed() - start),
    error: variantError,
  };

  return { king, hive, turtle, lastStand, rewards, purchase, botTrials, variantOverheat };
}

// A fresh document for each A/B run resets the real game's global animation clock.
async function preparePatchTrial({ stage, profile, condition, seed, loadout, difficulty }) {
  const qa = window.__boar;
  qa.hold(true);
  window.__boarIsland.setMuted(true);
  const levelsUrl = new URL('levels.mjs', new URL('./', location.href));
  const { levelFor, levelPlan } = await import(levelsUrl);
  if (difficulty) Object.assign(levelFor(stage).difficulty, difficulty);
  let randomState = seed;
  Math.random = () => {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  };

  qa.setSave({ ...loadout.save, campaignLevelsV1: loadout.progress });
  qa.perk(loadout.perk);
  qa.start(stage);
  qa.weapon(loadout.current);
  const options = profile === 'younger'
    ? { reaction: 0.6, error: 0.035 }
    : { reaction: 0.25, error: 0.013 };
  qa.bot(true, { ...options, abilities: true, stay: true });

  const start = qa.clock().t;
  const maxSeconds = levelPlan(stage).at(-1).time + 120;
  let interruptedTicks = 0;
  window.__boarBalanceAdvance = () => {
    const sliceEnd = Math.min(start + maxSeconds, qa.clock().t + 3);
    while (qa.clock().mode === 'battle' && qa.clock().t < sliceEnd) {
      try {
        qa.sim(0.5);
      } catch (error) {
        // The normal animation loop schedules its next frame before updating.
        if (error.name !== 'TypeError' || !/muzzles/.test(error.message) || !qa.state.overheated) throw error;
        interruptedTicks++;
      }
    }
    const clock = qa.clock();
    if (clock.mode === 'battle' && clock.t - start < maxSeconds) return null;
    qa.bot(false);
    const { mode, shots, hits, hp, killed, current, coins } = qa.state;
    const seconds = +(clock.t - start).toFixed(3);
    return { stage, profile, condition, seed, mode, shots, hits, hp: +hp.toFixed(3), killed, current,
      walletGain: coins - loadout.save.coins, seconds, interruptedTicks };
  };
}

function verify(result) {
  const { king, hive, turtle, lastStand, rewards, purchase, botTrials, variantOverheat } = result;
  assert(king.z < -6 && king.shells > 0, 'King fired while approaching');
  assert(hive.z < -58, 'Hive released drones while approaching');
  assert.deepEqual(hive.childHp, [hive.expectedHp, hive.expectedHp]);
  assert(turtle.z < -9 && turtle.exposed, 'Turtle fired on approach and its core opened');
  assert.deepEqual([turtle.turretsBefore, turtle.turretsAfter, turtle.armorAfter], [3, 0, 0.18]);
  assert.equal(lastStand.recoveries.length, 1);
  assert.equal(lastStand.recoveries[0].to, lastStand.expectedHp);
  assert.equal(rewards.first.killed, rewards.expectedKills);
  assert.equal(rewards.replay.killed, rewards.expectedKills);
  assert.equal(rewards.first.earned - rewards.replay.earned, rewards.expectedBonus);
  assert.equal(rewards.first.unlocked, 2);
  assert.equal(rewards.replay.unlocked, 2);
  assert.deepEqual([purchase.lockedPurchase, purchase.legalPurchase, purchase.repeatedPurchase], [false, true, false]);
  assert.equal(purchase.debit, purchase.expectedDebit);
  assert.equal(purchase.persisted, true);
  assert(botTrials.every(trial => trial.shots > 0 && trial.hits > 0), 'Built-in QA bot fired and hit targets');
  assert.equal(variantOverheat.weapon, 'mg2');
  assert.equal(variantOverheat.overheat, true);
  if (variantOverheat.error) {
    assert.equal(variantOverheat.error.name, 'TypeError');
    assert.match(variantOverheat.error.message, /muzzles/);
  }
}

async function main() {
  const args = process.argv.slice(2);
  assert(args.length === 0 || (args.length < 3 && args[0] === '--patch'),
    'Expected no arguments or --patch [path]');
  const includePatch = args.includes('--patch');
  const profile = await mkdtemp(join(tmpdir(), 'boar-chromium-'));
  const browser = spawn(process.env.BOAR_CHROMIUM ?? 'chromium', [
    '--headless', '--no-sandbox', '--no-first-run', '--disable-extensions',
    '--disable-background-networking', '--disable-sync', '--mute-audio',
    '--host-resolver-rules=MAP * ~NOTFOUND',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--window-size=960,720', '--remote-debugging-pipe', '--user-data-dir=' + profile,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

  const closed = new Promise(resolve => browser.once('close', resolve));
  try {
    const { call, on } = connect(browser);
    const version = await call('Browser.getVersion');
    const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
    const page = (method, params) => call(method, params, sessionId);
    await page('Page.enable');
    const routes = [];
    on('Fetch.requestPaused', ({ requestId, request: { url } }) => {
      routes.push(route(page, requestId, url).then(isLocal => ({ isLocal }), error => ({ error })));
    });
    await page('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await page('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        requestAnimationFrame = () => 0;
        if (new URLSearchParams(location.search).has('probe')) {
          localStorage.setItem('boar-island-quality', 'normal');
        }
      `,
    });
    function evaluate(expression) {
      return page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    }
    async function openGame(url) {
      const navigation = await page('Page.navigate', { url });
      assert.equal(navigation.errorText, undefined);
      for (let i = 0; i < 150; i++) {
        const response = await evaluate('Boolean(location.href === ' + JSON.stringify(url) +
          ' && window.__boar && window.__boarIsland?.ready)');
        if (response.result?.value) return;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      throw new Error('Game initialization did not reach its QA entrypoint');
    }
    async function run(operation, ...input) {
      const expression = '(' + operation.toString() + ')(...' + JSON.stringify(input) + ')';
      const response = await evaluate(expression);
      assert.equal(response.exceptionDetails, undefined, response.result?.description);
      return response.result.value;
    }
    let result;
    if (includePatch) {
      const patchPath = args[1] ?? new URL('../level-patch.json', import.meta.url);
      const patch = JSON.parse(await readFile(patchPath, 'utf8'));
      const { stageLoadout } = await import('../tools/shop.mjs');
      const patchTrials = [];
      const stage = 20;
      const seed = 9421;
      const loadout = stageLoadout(stage, { seed });
      const patchedDifficulty = patch.levels.find(level => level.stage === stage).difficulty;
      for (const profile of ['younger', 'older']) {
        for (const condition of ['before', 'after']) {
          await openGame(game + '&probe=' + patchTrials.length);
          const difficulty = condition === 'after' ? patchedDifficulty : undefined;
          await run(preparePatchTrial, { stage, profile, condition, seed, loadout, difficulty });
          let trial;
          do trial = await run(() => window.__boarBalanceAdvance()); while (trial === null);
          patchTrials.push(trial);
        }
      }
      result = { patchedDifficulty, patchTrials };
    } else {
      await openGame(game);
      result = await run(runProbe);
      verify(result);
    }

    const served = [];
    while (served.length < routes.length) served.push(...await Promise.all(routes.slice(served.length)));
    const error = served.find(resource => resource.error)?.error;
    if (error) throw error;
    const externalRequests = served.filter(resource => !resource.isLocal).length;
    assert.equal(externalRequests, 0);
    console.log(JSON.stringify({ browser: version.product, localResources: served.length, externalRequests, ...result }, null, 2));
  } finally {
    browser.kill();
    await closed;
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}

await main();
