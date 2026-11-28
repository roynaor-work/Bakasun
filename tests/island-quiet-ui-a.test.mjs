// Quiet game screens, group A (Roy, 28/11/2026: "the words on the screen hide the game"): soccer (both sizes), basketball, tennis, ski (runner and
// league) and racing show no sentence, explaining word or caption while they are played. ?quietUi=0 brings the earlier labels back.
// The first tests read the sources. The browser tests (ISLAND_CSP_BROWSER=1) open every game in Chromium with a phone viewport and touch,
// play a few seconds and list every visible element of the game screen that carries a letter.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {browserCleanup, serveIsland, islandChromium} from './helpers/island-browser.mjs';

const root = new URL('../workout/island/', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const enabled = process.env.ISLAND_CSP_BROWSER === '1';

// game: the key of the rules in quiet-ui-a.mjs (the data-game of the screen). allow: short names on the players or the rivals, part of the field.
const GAMES = [
  {name: 'soccer small', game: 'soccer', session: 'minigames/soccer-session.mjs', start: {id: 'soccer', stage: 1}, playing: ['playing']},
  {name: 'soccer 11 v 11', game: 'soccer', session: 'minigames/soccer-session.mjs', start: {id: 'soccer', stage: 3}, playing: ['playing']},
  {name: 'basketball', game: 'streetSlam', session: 'minigames/hoops-session.mjs', start: {id: 'streetSlam'}, playing: ['live'], allow: '.hoops-role-label'},
  {name: 'tennis', game: 'tennis', session: 'minigames/tennis-session.mjs', start: {id: 'tennis', stage: 1}, playing: ['serve', 'toss', 'rally', 'point'], allow: '.tennis-player-dot'},
  {name: 'racing', game: 'islandRacing', session: 'minigames/racing-session.mjs', start: {id: 'islandRacing', stage: 3}, playing: ['racing'], go: '[data-action=racing-intro-go]'},
  {name: 'ski runner', game: 'alpineRunner', session: 'minigames/alpine-runner-session.mjs', start: {alpine: 'runner'}, playing: ['racing'], go: '[data-action=alpine-start]', screen: 'alpineRush'},
  {name: 'ski league', game: 'alpineRush', session: 'minigames/alpine-session.mjs', start: {alpine: 'league'}, playing: ['racing'], go: '[data-action=alpine-start]'},
];

test('quietUi: on by default, ?quietUi=0 turns it off', async () => {
  const {quietUiOn, quietMark, quietHelpLine} = await import(new URL('minigames/quiet-ui-a.mjs', root));
  assert.equal(quietUiOn(''), true);
  assert.equal(quietUiOn('?dev=1'), true);
  assert.equal(quietUiOn('?quietUi=1'), true);
  assert.equal(quietUiOn('?quietUi=0'), false);
  assert.equal(quietUiOn('?dev=1&quietUi=0'), false);
  // off: the screen is not marked and no line is added to the opening card
  const screen = {dataset: {}, ownerDocument: {head: {append() { throw Error('no style when the flag is off'); }}, createElement() { throw Error('no style when the flag is off'); }}};
  quietMark(screen, 'soccer', false)();
  assert.deepEqual(screen.dataset, {});
  assert.equal(quietHelpLine('soccer', false), null);
});

test('quietUi: the mark is set on the screen of the game, its rules are installed once, and dispose removes the mark', async () => {
  const {quietMark, QUIET_CSS} = await import(new URL('minigames/quiet-ui-a.mjs', root));
  const styles = [], doc = {head: {append: node => styles.push(node)}, createElement: () => ({dataset: {}})};
  const screen = {dataset: {}, ownerDocument: doc};
  const undo = quietMark(screen, 'tennis', true);
  assert.equal(screen.dataset.quietA, 'tennis');
  assert.equal(styles.length, 1);
  assert.ok(styles[0].textContent.includes(QUIET_CSS.tennis));
  quietMark(screen, 'tennis', true);
  assert.equal(styles.length, 1, 'the rules of a game are installed once');
  undo();
  assert.equal('quietA' in screen.dataset, false);
});

test('quietUi: every rule is scoped to the marked screen of its own game, so ?quietUi=0 and the other games are untouched', async () => {
  const {QUIET_CSS} = await import(new URL('minigames/quiet-ui-a.mjs', root));
  for (const [game, css] of Object.entries(QUIET_CSS)) {
    const screen = GAMES.find(g => g.game === game)?.screen || game;
    for (const rule of css.split('}').map(r => r.trim()).filter(Boolean)) {
      const selector = rule.split('{')[0].trim();
      if (selector.startsWith('@')) continue;
      const parts = []; let depth = 0, from = 0;
      [...selector].forEach((ch, i) => { if (ch === '(') depth++; else if (ch === ')') depth--; else if (ch === ',' && !depth) { parts.push(selector.slice(from, i)); from = i + 1; } });
      parts.push(selector.slice(from));
      for (const part of parts) assert.ok(part.trim().startsWith(`.game-screen[data-game=${screen}][data-quiet-a=${game}]`), `${game}: ${part.trim().slice(0, 90)}`);
    }
  }
});

test('quietUi: every game of the group marks its screen and has rules and a line for the opening card', async () => {
  const {QUIET_CSS, QUIET_HELP} = await import(new URL('minigames/quiet-ui-a.mjs', root));
  for (const g of GAMES) {
    const source = read(g.session);
    assert.match(source, /from '\.\/quiet-ui-a\.mjs\?v=island-v2-\d+-\d+'/, g.name + ': imports the flag');
    assert.match(source, new RegExp(`quietMark\\(.*'${g.game}'`), g.name + ': marks its screen');
    assert.ok(QUIET_CSS[g.game], g.name + ': rules');
    assert.ok(QUIET_HELP[g.game], g.name + ': a line on the opening card');
    assert.doesNotMatch(QUIET_HELP[g.game], /!/, 'no exclamation marks');
  }
  assert.match(read('ui/activity.mjs'), /quietHelpLine\(/, 'the opening card asks for the line');
});

test('quietUi: the words stay in the dictionary', () => {
  const strings = JSON.parse(read('data/strings.he.json'));
  for (const key of ['minigame.soccer.shoot', 'soccer.sprint', 'minigame.soccer.switch', 'tennis.hit', 'tennis.serve', 'tennis.lob', 'tennis.receiveHint', 'racing.lap', 'racing.auto', 'racing.offroad'])
    assert.ok(strings[key], key);
});

// ------------------------------------------------------------------------------------------------ real browser
/** In the page: every visible element of the game screen whose own text (or pseudo-element text) has a letter.
 * A caption kept for screen readers is clipped to one pixel (a pressed button scales it a little): under 2 px is not on the picture. */
function lettersOnScreen(allow) {
  const screen = document.querySelector('.game-screen');
  const visible = el => {
    if (!el.checkVisibility({opacityProperty: true, visibilityProperty: true})) return false;
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  };
  const out = [];
  for (const el of screen.querySelectorAll('*')) {
    if (['SCRIPT', 'STYLE', 'LINK'].includes(el.tagName) || (allow && el.closest(allow)) || !visible(el)) continue;
    const text = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').trim();
    if (text && /\p{L}/u.test(text) && parseFloat(getComputedStyle(el).fontSize) >= 1) out.push(String(el.className || el.tagName).slice(0, 50) + ': ' + text.slice(0, 50));
    for (const pseudo of ['::before', '::after']) {
      const style = getComputedStyle(el, pseudo), content = style.content.replace(/url\([^)]*\)/g, '');
      if (style.display !== 'none' && !['none', 'normal'].includes(style.content) && /\p{L}/u.test(content) && parseFloat(style.fontSize) >= 1) out.push(String(el.className) + pseudo + ': ' + content.slice(0, 50));
    }
  }
  return out;
}

async function open(t, query = '') {
  const defer = browserCleanup(t);
  const chromium = await islandChromium(), server = await serveIsland('/workout/island/');
  defer(() => server.close());
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  defer(() => browser.close());
  const context = await browser.newContext({viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true, deviceScaleFactor: 1, serviceWorkers: 'block'});
  defer(() => context.close());
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(300000);
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(server.url + '?dev=1' + query, {waitUntil: 'load'});
  await page.waitForFunction(() => window.__island?.view.metrics().avatarLoaded);
  await page.evaluate(() => {
    const {engine: e, ui, data} = window.__island;
    document.querySelector('[data-action=avatar-start]')?.click();
    e.setAvatar({name: 'בדיקה', created: true}); e.skipTutorial(); e.state.money = 100000; e.state.learning.required = false; e.tick = () => ({ok: true});
    data.featureFlags.events = false; ui.activityInterface.requireDaily = () => false;
    for (const type of ['soccer', 'basketball', 'tennis']) if (!e.state.buildings.some(b => b.typeId === type)) { e.enableReadyBuilding(); const plot = e.readyPlotForType(type); if (plot.ok) e.buildReadyPlot(plot.id); }
    for (const p of Object.values(e.state.minigameProgress)) if (typeof p?.stage === 'number') p.stage = Math.max(p.stage, 5);
    for (const id of ['soccer', 'streetSlam', 'tennis', 'islandRacing']) if (!e.state.instructionsSeen.includes(id)) e.state.instructionsSeen.push(id);
    // software GL: a small picture, so the game reaches play in the time of the test (the words are DOM, the picture size does not change them)
    const set = (o, k, v) => { if (o && k in o) o[k] = typeof v === 'function' ? v(o[k]) : v; };
    for (const id of ['islandRacing', 'alpineRush', 'soccer', 'tennis', 'streetSlam']) for (const part of ['render', 'view']) {
      const o = data.config.minigames[id]?.[part];
      for (const k of ['maxDpr', 'lowDpr', 'maxPixelRatio', 'lowPixelRatio', 'dprCap', 'mobileDprCap']) set(o, k, .5);
      set(o, 'slowFrameMs', 1e6); set(o, 'pixelRatios', a => a.map(() => .5)); set(o, 'shadowEnabled', a => a.map(() => false));
    }
    ui.closeModal();
  });
  const cdp = await context.newCDPSession(page);
  const tap = async selector => {
    const target = page.locator(selector).first();
    await target.waitFor({state: 'visible'});
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox(), point = {x: box.x + box.width / 2, y: box.y + box.height / 2, id: 9, radiusX: 6, radiusY: 6, force: 1};
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [point]});
    await page.waitForTimeout(60);
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    await page.waitForTimeout(250);
  };
  const session = () => page.evaluate(() => { const s = window.__island.games.current?.session || window.__island.ui.activityInterface.current?.session; return {phase: s?.snapshot?.phase ?? null, starting: document.querySelector('.game-screen')?.dataset.starting, quiet: document.querySelector('.game-screen')?.dataset.quietA ?? null}; });
  return {page, cdp, tap, session, errors};
}

async function play(f, g) {
  const {page, cdp, tap} = f;
  if (g.start.alpine) {
    await page.evaluate(() => { const {view, ui} = window.__island; view.paused = true; ui.activityInterface.menu(); });
    await tap('[data-action=game-enter][data-game-id=alpineRush]');
    await tap('[data-action=game-play]');
    await tap(g.start.alpine === 'league' ? '[data-action=alpine-league-go]' : '[data-action=stage-play][data-stage="1"]');
    await tap('[data-action=game-understood]');   // the opening card of the game (the first visit)
  } else await page.evaluate(({id, stage}) => window.__island.games.start(id, undefined, stage), g.start);
  await page.locator('.game-screen').waitFor();
  const until = (label, fn, arg) => page.waitForFunction(fn, arg, {timeout: 240000}).catch(async cause => { throw new Error(`${g.name}: waiting for ${label}: ${JSON.stringify(await f.session())}`, {cause}); });
  if (g.go) {
    await until('the start button', sel => { const b = document.querySelector(sel); return document.querySelector('.game-screen')?.dataset.starting !== 'true' && b && !b.disabled && b.checkVisibility(); }, g.go);
    await page.waitForTimeout(500);   // the shell hands the screen to the game after its own countdown
    await tap(g.go);
  }
  // a finger on the stick side, so the game is really being played while it is read
  await until('play', phases => { const s = window.__island.games.current?.session || window.__island.ui.activityInterface.current?.session; return document.querySelector('.game-screen')?.dataset.starting !== 'true' && phases.includes(s?.snapshot?.phase) && s.ready !== false; }, g.playing);
  const finger = (x, y) => [{x, y, id: 1, radiusX: 6, radiusY: 6, force: 1}];
  await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: finger(120, 290)});
  const seen = new Set(), phases = new Set(); let quiet = null;
  for (let i = 0; i < 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: finger(120 + 40 * Math.cos(i), 290 + 40 * Math.sin(i))});
    await page.waitForTimeout(700);
    const {phase, quiet: mark} = await f.session();
    if (!g.playing.includes(phase)) continue;   // a short run can end inside the loop: only what is read during play counts
    phases.add(phase); quiet = mark;
    for (const line of await page.evaluate(lettersOnScreen, g.allow || '')) seen.add(line);
  }
  await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  return {seen: [...seen], phases: [...phases], quiet};
}

for (const g of GAMES) test(`quietUi in the browser: ${g.name} shows no word while it is played`, {skip: !enabled, timeout: 900000}, async t => {
  const f = await open(t), result = await play(f, g);
  assert.ok(result.phases.length, 'the game was read while it was played');
  assert.equal(result.quiet, g.game, 'the screen is marked');
  assert.deepEqual(result.seen, [], 'no visible word on the game screen');
  assert.deepEqual(f.errors, []);
});

test('quietUi in the browser: ?quietUi=0 keeps the earlier labels (soccer)', {skip: !enabled, timeout: 900000}, async t => {
  const f = await open(t, '&quietUi=0'), result = await play(f, GAMES[0]);
  assert.equal(result.quiet, null, 'the screen is not marked');
  assert.ok(result.seen.some(line => line.startsWith('soccer-action-label')), 'the button labels are back');
  assert.ok(result.seen.some(line => line.startsWith('soccer-half')), 'the half label is back');
});
