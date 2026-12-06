import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { venues, SAVE_KEY } from '../city-model.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CITY_PLAYWRIGHT || 'playwright');
const previewDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
const baselineDir = process.env.CITY_BASELINE ? resolve(process.env.CITY_BASELINE) : resolve(previewDir, '../../../..');
const output = fileURLToPath(new URL('../verification/', import.meta.url));
const mode = process.argv[2] || 'all';
const mime = {
  '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};
const landscape = { width: 844, height: 390 };
const portrait = { width: 390, height: 844 };
const origin = 'http://localhost';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  headless: true, executablePath: process.env.CITY_CHROMIUM || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'],
});
const blocked = [];
const csv = (columns, rows) => [columns, ...rows].map(row => row.map(x => '"' + String(x).replaceAll('"', '""') + '"').join(',')).join('\n') + '\n';

async function newContext(viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      blocked.push(url.href);
      return route.abort();
    }
    try {
      const path = decodeURIComponent(url.pathname);
      const isPreview = path.startsWith('/prototype/');
      const dir = isPreview ? previewDir : baselineDir;
      const file = resolve(dir, '.' + (isPreview ? path.slice('/prototype'.length) : path));
      if (!file.startsWith(dir + sep)) throw new Error('Invalid path');
      const body = await readFile(file);
      return route.fulfill({ body, contentType: mime[extname(file)] || 'application/octet-stream' });
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
  });
  return context;
}

async function shot(page, name) {
  await page.screenshot({ path: join(output, name + '.png'), animations: 'disabled', timeout: 20000 });
}

async function assertMap(page, size) {
  const lots = page.locator('[data-city-venue]');
  assert.equal(await lots.count(), venues.length);
  for (const lot of await lots.all()) {
    assert.equal(await lot.isEnabled(), true);
    const box = await lot.boundingBox();
    assert.ok(box && box.width >= 48 && box.height >= 48, JSON.stringify(box));
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= size.width + 1 && box.y + box.height <= size.height + 1);
  }
  const dimensions = await page.evaluate(() => [document.body.scrollWidth, document.body.scrollHeight]);
  assert.deepEqual(dimensions, [size.width, size.height]);
}

async function preview() {
  const context = await newContext(landscape);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const previewURL = origin + '/prototype/index.html';
  const url = previewURL + '?simpleCity=1';
  await page.goto(previewURL);
  await page.getByRole('link', { name: 'פתיחת האב־טיפוס' }).waitFor();
  assert.equal(await page.locator('[data-city-venue]').count(), 0);
  await page.goto(previewURL + '?simpleCity=0');
  assert.equal(await page.locator('[data-city-venue]').count(), 0);
  await page.goto(url);
  await page.locator('[data-city-venue]').first().waitFor();
  await assertMap(page, landscape);
  await shot(page, 'map_landscape');
  const rows = [];
  for (const venue of venues) {
    const target = page.locator('[data-city-venue="' + venue.id + '"]');
    await target.click();
    const sheet = page.locator('dialog[data-screen=play]');
    await sheet.waitFor();
    const options = sheet.getByRole('button', { name: 'שחק', exact: true });
    assert.equal(await options.count(), 1);
    assert.equal(await sheet.locator('button').count(), 2);
    assert.equal(await sheet.locator('p:visible, select:visible, input:visible').count(), 0);
    await shot(page, venue.id + '_after');
    await options.click();
    const demo = page.locator('[data-demo-game="' + venue.id + '"]');
    await demo.waitFor();
    assert.equal(await demo.getAttribute('data-stage'), '1');
    if (['tennis', 'streetSlam'].includes(venue.id)) assert.equal(await demo.getAttribute('data-difficulty'), 'easy');
    await page.getByRole('button', { name: 'חזרה לעיר' }).click();
    assert.equal(await target.evaluate(element => document.activeElement === element), true);
    rows.push([venue.id, 1, 2, 0, true, 1, ['tennis', 'streetSlam'].includes(venue.id) ? 'easy' : 'stage defaults']);
  }
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), []);
  const fixture = {
    version: 18, money: 1296, buildings: [{ id: 'test-harbor', typeId: 'harbor', x: 4, z: 7, level: 2 }],
    minigameProgress: { tennis: { stage: 4, stars: [3, 2, 1, 0] } },
    minigameEquipment: { tennis: { racket: 2 } }, tennisDifficulty: 'hard',
  };
  await page.evaluate(([key, raw]) => {
    localStorage.setItem(key, raw);
    localStorage.setItem('unrelated', 'keep');
  }, [SAVE_KEY, JSON.stringify(fixture, null, 2)]);
  const snapshot = () => page.evaluate(() => Object.entries(localStorage).sort());
  const old = await snapshot();
  await page.reload();
  await page.locator('[data-city-venue=tennis]').click();
  await page.locator('[data-city-play=tennis]').click();
  assert.equal(await page.locator('[data-demo-game=tennis]').getAttribute('data-stage'), '4');
  assert.equal(await page.locator('[data-demo-game=tennis]').getAttribute('data-difficulty'), 'easy');
  await page.getByRole('button', { name: 'חזרה לעיר' }).click();
  assert.deepEqual(await snapshot(), old);
  const adult = page.locator('[data-city-adult]');
  await adult.click();
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await adult.focus();
  await page.keyboard.down('Enter');
  await page.locator('[data-screen=challenge]').waitFor();
  await page.keyboard.up('Enter');
  const answer = page.locator('#city-adult-answer');
  const numbers = (await page.locator('label[for=city-adult-answer]').innerText()).match(/\d+/g).map(Number);
  await answer.fill('0');
  await answer.press('Enter');
  assert.equal(await page.locator('[data-screen=challenge] [role=status]').innerText(), 'נסו שוב');
  await answer.fill(String(numbers[0] + numbers[1]));
  await answer.press('Enter');
  await page.locator('[data-screen=adult]').waitFor();
  await shot(page, 'adult_after');
  await page.keyboard.press('Escape');
  const point = await adult.boundingBox();
  await page.mouse.move(point.x + point.width / 2, point.y + point.height / 2);
  await page.mouse.down();
  await page.locator('[data-screen=challenge]').waitFor();
  await page.mouse.up();
  await page.keyboard.press('Escape');
  assert.deepEqual(await snapshot(), old);
  await page.goto(previewURL + '?simpleCity=0');
  assert.deepEqual(await snapshot(), old);

  await page.setViewportSize(portrait);
  await page.goto(url);
  await page.locator('[data-city-venue]').first().waitFor();
  await assertMap(page, portrait);
  await shot(page, 'map_portrait');
  await page.locator('[data-city-venue=fireRescue]').click();
  await shot(page, 'play_portrait');
  await page.keyboard.press('Escape');
  for (const size of [landscape, portrait]) {
    await page.setViewportSize(size);
    await page.goto(origin + '/prototype/cards.html?simpleCity=1');
    await page.locator('[data-city-venue]').first().waitFor();
    assert.equal(await page.locator('[data-city-venue]').count(), 10);
    await shot(page, size === portrait ? 'cards_portrait' : 'cards_landscape');
    await page.getByRole('button', { name: 'המשחקים הבאים' }).click();
    await page.waitForFunction(() => document.querySelector('.ribbon').scrollLeft < -1);
    await page.locator('[data-city-venue=navalDuel]').click();
    await page.locator('[data-city-play=navalDuel]').click();
    await page.locator('[data-demo-game=navalDuel]').waitFor();
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(blocked, []);
  await writeFile(join(output, 'after.csv'), csv(['game', 'preplay_screens', 'actions', 'options_for_play', 'demo_started', 'stage', 'difficulty'], rows));
  await writeFile(join(output, 'prototype-checks.json'), JSON.stringify({
    browser: browser.version(), viewport: [landscape, portrait], enabledTargets: 10,
    existingSaveByteIdentical: true, existingSaveMoney: fixture.money, existingSaveBuildings: fixture.buildings.length,
    newSaveKeysCreated: 0, parentGate: ['short click denied', 'keyboard hold', 'wrong answer denied', 'correct answer allowed', 'pointer hold'],
    externalRequests: blocked, pageErrors: errors,
  }, null, 2) + '\n');
  await context.close();
  console.log('Prototype: 10 launches, save preserved, 2 orientations and adult gate verified');
}

// The baseline's own dev flag exposes the normal UI and engine for observation.
async function baseline() {
  const context = await newContext(landscape);
  const page = await context.newPage();
  page.on('pageerror', error => console.error('Baseline page:', error.message));
  page.setDefaultTimeout(15000);
  await page.goto(origin + '/workout/island/index.html?dev=1');
  await page.waitForFunction(() => Boolean(window.__island), null, { timeout: 45000 });
  const avatar = page.locator('[data-action=avatar-start]');
  const onboarding = await avatar.isVisible();
  if (onboarding) {
    await shot(page, 'avatar_before');
    await avatar.click();
  }
  const firstCity = page.locator('[data-action=quick-games]');
  await firstCity.waitFor();
  await shot(page, 'city_before');

  const lockRows = await page.evaluate(ids => {
    const { games, engine } = window.__island;
    const defaultAvailability = ids.map(id => games.availability(id));
    const oldURL = location.href;
    const strict = new URL(location.href);
    strict.searchParams.set('openStages', '0');
    history.replaceState(null, '', strict);
    const strictAvailability = ids.map(id => games.availability(id));
    history.replaceState(null, '', oldURL);
    return ids.map((id, i) => [id, defaultAvailability[i], strictAvailability[i],
      engine.state.buildings.map(building => building.typeId).includes(strictAvailability[i].buildingId)]);
  }, venues.map(venue => venue.id));
  for (const [id, normal, strict, built] of lockRows) {
    const required = venues.find(venue => venue.id === id).requiresBuilding;
    assert.equal(normal.ok, true, id);
    assert.equal(strict.ok, !required, id);
    if (required) {
      assert.equal(strict.buildingId, required, id);
      assert.equal(built, false, id);
    }
  }
  await writeFile(join(output, 'locks.csv'), csv(['game', 'default_open', 'openStages_0_open', 'required_building', 'lock_reason'],
    lockRows.map(([id, normal, strict]) => [id, normal.ok, strict.ok, strict.buildingId || '', strict.reason || ''])));

  const before = [];
  const starts = [];
  async function dismiss() {
    await page.evaluate(() => window.__island.ui.closeModal());
    await page.waitForFunction(() => !window.__island.engine.isMinigameActive());
  }
  async function session(id) {
    await page.waitForFunction(game => {
      const { games, engine } = window.__island;
      return engine.isMinigameActive() && games.current?.session
        && document.querySelector('.game-screen[data-game="' + game + '"]');
    }, id, { timeout: 20000 });
    const loadState = await page.evaluateHandle(async () => {
      const module = await import('/workout/island/ui/load-rescue.mjs?v=island-v2-20261107-39');
      return module.loadState;
    });
    try {
      await page.waitForFunction(stateOf => stateOf(window.__island.games.current?.session) === 'ready',
        loadState, { timeout: 25000 });
    } finally {
      await loadState.dispose();
    }
    const state = await page.evaluate(() => {
      const active = window.__island.games.current.session;
      return {
        measuredStage: document.querySelector('.game-screen').dataset.stage,
        canvasWidth: document.querySelector('.game-screen canvas')?.width || 0,
        iframes: document.querySelectorAll('.game-screen iframe').length,
        rendererReady: active.ready ?? 'no ready flag',
      };
    });
    assert.ok(state.canvasWidth > 0 || state.iframes > 0);
    return state;
  }
  async function nextOf(selectors) {
    await page.waitForFunction(items => items.some(item => {
      const candidate = document.querySelector(item);
      return candidate && candidate.getClientRects().length;
    }), selectors, { timeout: 17000 });
    for (const selector of selectors) {
      const next = page.locator(selector).first();
      if (await next.isVisible()) return selector;
    }
    throw new Error('Expected one of: ' + selectors.join(', '));
  }

  for (const venue of venues) {
    const id = venue.id;
    console.log('Baseline route:', id);
    let actions = 0;
    const screens = [];
    const go = async selector => {
      await page.locator(selector).first().click();
      actions++;
    };
    await go('[data-action=quick-games]');
    screens.push('library');
    await go('[data-action=game-enter][data-game-id="' + id + '"]');
    let stages = 0, guide = false, illustrated = false;
    if (id !== 'boarDefense') {
      screens.push('game-home');
      await go('[data-game-home] [data-action=game-play]');
      screens.push(id === 'streetSlam' ? 'club' : id === 'soccer' ? 'leagues' : 'stages');
      const stage = id === 'streetSlam' ? '[data-action=hoops-play-next]' : '[data-action=stage-play][data-stage="1"]';
      await page.locator(stage).waitFor();
      stages = await page.locator('[data-stage-map] [data-action=stage-play]:visible:not([disabled])').count();
      await shot(page, id + '_before');
      await go(stage);
    } else {
      await shot(page, id + '_before');
    }
    const gameOrGuide = [
      '[data-intro="' + id + '"] [data-action=game-understood]',
      '[data-action=howto-skip]',
      '.game-screen[data-game="' + id + '"]',
    ];
    let step = await nextOf(gameOrGuide);
    if (step === gameOrGuide[0]) {
      guide = true;
      screens.push('guide');
      await go(step);
      step = await nextOf(gameOrGuide.slice(1));
    }
    if (step === gameOrGuide[1]) {
      illustrated = true;
      screens.push('illustrated');
      await go('[data-action=howto-skip]');
    }
    await session(id);
    before.push([id, onboarding, screens.join(' > '), screens.length, actions, actions + Number(onboarding), stages, guide, illustrated]);
    await dismiss();
  }
  await writeFile(join(output, 'before.csv'), csv(['game', 'fresh_avatar', 'sequence_after_city', 'preplay_screens_after_city', 'actions_from_city', 'actions_fresh', 'enabled_stage_buttons_on_primary_view', 'guide', 'illustrated'], before));

  // Test-only bridge: one browser page dispatches the launch request. The other
  // page runs the baseline ActivityInterface through its normal launch method.
  const simple = await context.newPage();
  await simple.exposeFunction('testLaunch', request => page.evaluate(({ id, stage }) => {
    const { games } = window.__island;
    games.launch(id, undefined, stage, undefined, { attempts: 0, lite: false, howToDone: true });
    return Boolean(games.current?.ok);
  }, request));
  await simple.goto(origin + '/prototype/index.html');
  await simple.evaluate(async () => {
    const { mountSimpleCity } = await import('/prototype/city-view.mjs');
    mountSimpleCity(document.querySelector('#city'), { enabled: true, begin: window.testLaunch });
  });
  for (const venue of venues) {
    console.log('Launch through test bridge:', venue.id);
    await simple.locator('[data-city-venue="' + venue.id + '"]').click();
    await simple.locator('[data-city-play="' + venue.id + '"]').click();
    const ready = await session(venue.id);
    assert.equal(ready.measuredStage, '1');
    await simple.locator('dialog[open]').waitFor({ state: 'hidden' });
    if (!['islandRacing', 'alpineRush', 'catchCriminal'].includes(venue.id)) {
      await page.bringToFront();
      await page.waitForTimeout(950);
      await shot(page, venue.id + '_run');
    }
    starts.push([venue.id, true, ready.measuredStage, ready.canvasWidth, ready.iframes, ready.rendererReady]);
    await dismiss();
  }
  await writeFile(join(output, 'launches.csv'), csv(['game', 'engine_session', 'stage', 'canvas_width', 'iframe_count', 'session_ready'], starts));
  await context.close();
  console.log('Baseline: 10 routes, 10 launches from isolated UI bridge, 10 lock checks');
}

async function compatibility() {
  const app = origin + '/workout/island/index.html?dev=1&cityMissions=0';
  const ctx = await newContext(landscape);
  const baselinePage = await ctx.newPage();
  await baselinePage.goto(app);
  await baselinePage.waitForFunction(() => Boolean(window.__island));
  const older = await baselinePage.evaluate(() => {
    const { engine } = window.__island;
    const size = engine.state.world.size;
    const candidates = Array.from({ length: size * size }, (_, i) => [i % size, Math.floor(i / size)]);
    const cell = candidates.find(([x, z]) => engine.validatePlacement('house', x, z).ok);
    if (!cell || !engine.place('house', ...cell).ok) throw new Error('Could not build fixture house');
    const state = JSON.parse(engine.exportJSON());
    state.version = 18;
    delete state.islandRacingLeague;
    state.avatar.created = true;
    state.money = 4317;
    state.minigameProgress.tennis.stars.splice(0, 3, 3, 2, 1);
    state.minigameProgress.tennis.stage = 4;
    state.highScores.tennis = 211;
    state.tennisDifficulty = 'hard';
    return state;
  });
  await ctx.close();

  const returning = await newContext(landscape);
  const page = await returning.newPage();
  await page.goto(origin + '/prototype/index.html');
  const raw = JSON.stringify(older, null, 2);
  await page.evaluate(([key, raw]) => {
    localStorage.setItem(key, raw);
    localStorage.setItem('boar-island-v1', 'untouched');
  }, [SAVE_KEY, raw]);
  const snapshots = () => page.evaluate(() => Object.entries(localStorage).sort());
  const saved = await snapshots();
  await page.goto(origin + '/prototype/index.html?simpleCity=1');
  await page.locator('[data-city-venue=tennis]').click();
  await page.locator('[data-city-play=tennis]').click();
  const demo = page.locator('[data-demo-game=tennis]');
  assert.equal(await demo.getAttribute('data-stage'), '4');
  assert.equal(await demo.getAttribute('data-difficulty'), 'easy');
  await page.getByRole('button', { name: 'חזרה לעיר' }).click();
  await page.goto(origin + '/prototype/index.html?simpleCity=0');
  assert.deepEqual(await snapshots(), saved);
  await page.goto(app + '&simpleCity=0');
  await page.waitForFunction(() => Boolean(window.__island));
  const reopened = await page.evaluate(() => {
    const { engine } = window.__island;
    const { money, buildings, highScores, minigameProgress, tennisDifficulty, version } = engine.state;
    return { money, buildings, highScores, minigameProgress, tennisDifficulty, version, storageOK: engine.storageStatus.ok };
  });
  for (const key of ['money', 'buildings', 'highScores', 'minigameProgress', 'tennisDifficulty']) {
    assert.deepEqual(reopened[key], older[key]);
  }
  assert.equal(reopened.version, 19);
  assert.equal(reopened.storageOK, true);
  await writeFile(join(output, 'roundtrip.json'), JSON.stringify({
    originalVersion: older.version, reopenedVersion: reopened.version, exactStorageAfterPrototype: true,
    money: reopened.money, buildings: reopened.buildings.length, house: reopened.buildings.find(b => b.typeId === 'house'),
    tennisStage: reopened.minigameProgress.tennis.stage, firstStageStars: reopened.minigameProgress.tennis.stars[0],
    highScore: reopened.highScores.tennis, adultDifficulty: reopened.tennisDifficulty,
    overlapWithOtherSave: false,
  }, null, 2) + '\n');
  await returning.close();
  console.log('Compatibility: v18 fixture survived exact-byte comparison and reopened in the v19 engine');
}

async function boarCampaign() {
  const context = await newContext(landscape);
  const page = await context.newPage();
  await page.goto(origin + '/workout/island/index.html?dev=1');
  await page.waitForFunction(() => Boolean(window.__island));
  await page.evaluate(() => {
    const { ui, games } = window.__island;
    ui.closeModal();
    games.launch('boarDefense', undefined, 1, undefined, { attempts: 0, howToDone: true });
  });
  await page.waitForFunction(() => window.__island.games.current?.session?.snapshot?.ready === true);
  const frame = page.frameLocator('iframe.boar-game-frame');
  await frame.locator('#start').click();
  const stages = frame.locator('[data-level]:visible:not([disabled])');
  await stages.first().waitFor();
  const enabledStages = await stages.count();
  assert.ok(enabledStages > 1);
  await shot(page, 'boarDefense_campaign_before');
  await frame.locator('[data-level="1"]').first().click();
  await page.waitForFunction(() => {
    const current = window.__island.games.current?.session?.snapshot?.campaign;
    return current?.mode === 'battle' && current.wave === 1 && current.time > 0;
  }, null, { timeout: 30000 });
  await shot(page, 'boarDefense_battle');
  await writeFile(join(output, 'boar-campaign.csv'), csv(['game', 'additional_screens', 'additional_actions', 'stages_enabled', 'battle_wave', 'simulation_time_advanced'],
    [['boarDefense', 'iframe-menu > iframe-levels', 2, enabledStages, 1, true]]));
  await context.close();
  console.log('Boar iframe: menu, stage picker, battle and advancing clock verified');
}


async function nativeOpenings() {
  const ctx = await newContext(landscape);
  const page = await ctx.newPage();
  await page.goto(origin + '/workout/island/index.html?dev=1');
  await page.waitForFunction(() => Boolean(window.__island));
  const checks = [
    { id: 'islandRacing', start: '[data-action=racing-intro-go]', choices: null, name: 'race-grid' },
    { id: 'alpineRush', start: '[data-action=alpine-start]', choices: '.alpine-runner-themes button', name: 'ski-runner-menu' },
    { id: 'catchCriminal', start: '.catch-kid-skip, .catch-help .catch-help-ok', choices: null, name: 'first-chase-practice' },
  ];
  const results = [];
  for (const game of checks) {
    await page.evaluate(id => {
      const { ui, games } = window.__island;
      ui.closeModal();
      games.launch(id, undefined, 1, undefined, { attempts: 0, howToDone: true });
    }, game.id);
    const start = page.locator(game.start);
    await start.waitFor();
    await page.waitForFunction(selector => {
      const node = document.querySelector(selector);
      if (!node || node.disabled) return false;
      const { x, y, width, height } = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    }, game.start);
    const choices = game.choices ? await page.locator(game.choices).count() : 0;
    await shot(page, game.id + '_opening_before');
    await start.click();
    await start.waitFor({ state: 'hidden' });
    if (game.id === 'alpineRush') {
      await page.waitForFunction(() => window.__island.games.current?.session?.snapshot?.phase === 'racing');
    }
    if (game.id === 'islandRacing') {
      await page.waitForFunction(() => {
        const scene = window.__island.games.current?.session?.snapshot;
        return scene?.phase === 'racing' && scene.time > 0;
      });
    }
    if (game.id === 'catchCriminal') {
      await page.waitForFunction(() => window.__island.games.current?.session?.debug?.chase?.state?.phase === 'run');
    }
    await page.waitForTimeout(600);
    await shot(page, game.id + '_run');
    results.push([game.id, game.name, 1, choices]);
  }
  await writeFile(join(output, 'game-openings.csv'), csv(['game', 'additional_screen', 'additional_actions', 'optional_choices'], results));
  await ctx.close();
  console.log('Racing grid, ski runner menu and first chase practice verified');
}

async function nativeFrames() {
  const context = await newContext(landscape);
  const page = await context.newPage();
  await page.goto(origin + '/workout/island/index.html?dev=1');
  await page.waitForFunction(() => Boolean(window.__island));
  for (const id of ['navalDuel', 'alienDefense', 'tennis', 'boarDefense']) {
    await page.evaluate(game => {
      const { ui, games } = window.__island;
      ui.closeModal();
      games.launch(game, undefined, 1, undefined, { attempts: 0, howToDone: true });
    }, id);
    const loadState = await page.evaluateHandle(async () => {
      const module = await import('/workout/island/ui/load-rescue.mjs?v=island-v2-20261107-39');
      return module.loadState;
    });
    try {
      await page.waitForFunction(stateOf => stateOf(window.__island.games.current?.session) === 'ready', loadState);
    } finally {
      await loadState.dispose();
    }
    // Allow the app's entry cover to finish before photographing the game.
    await page.waitForTimeout(4000);
    await shot(page, id + '_run');
  }
  await context.close();
}

try {
  if (mode === 'all' || mode === 'preview') await preview();
  if (mode === 'all' || mode === 'baseline') await baseline();
  if (mode === 'all' || mode === 'supplement') {
    await compatibility();
    await boarCampaign();
  }
  if (['all', 'supplement', 'openings'].includes(mode)) await nativeOpenings();
  if (['all', 'frames'].includes(mode)) await nativeFrames();
} finally {
  await browser.close();
}