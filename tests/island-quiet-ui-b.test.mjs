// v25.3 quiet UI, group B (Roy 28/11/2026: "the words in all the games simply should not appear and get in the way in the games themselves").
// Ships, aliens, fire rescue, catch the criminal and the boar defence: while playing there is no sentence, explaining word, caption or tool
// name over the field. Numbers, clocks, bars, rings, drawings and icon buttons stay; the explanations live on the opening card.
// One address flag, ?quietUi=0, brings the previous screen back; every module reads it locally.
// The browser part (a real phone-size page, each game played, no visible letters over the field) runs with ISLAND_QUIET_BROWSER=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../workout/island/', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const load = path => import(new URL(path, root));
const LETTERS = /[A-Za-z֐-׿]/;
const ARABIC = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
const withPage = async (search, run) => { const old = globalThis.location; globalThis.location = {search}; try { return await run(); } finally { if (old === undefined) delete globalThis.location; else globalThis.location = old; } };
/** A 2D context that records every piece of text it is asked to draw. */
function paint() { const texts = []; const p = new Proxy({texts, measureText: text => ({width: String(text).length * 7}), fillText: text => texts.push(String(text)), strokeText: text => texts.push(String(text))}, {get: (o, k) => k in o ? o[k] : () => {}, set: () => true}); return p; }
const words = p => p.texts.filter(text => LETTERS.test(text));

// ---- 1. The flag ----
const FLAGS = [['minigames/naval-hud.mjs', 'navalQuietUi'], ['minigames/naval-lockon-hud.mjs', 'navalLockQuietUi'], ['minigames/naval-v24-hud.mjs', 'navalV24QuietUi'], ['minigames/naval-v241-hud.mjs', 'navalV241QuietUi'],
  ['minigames/fire-ui.mjs', 'fireQuietUi'], ['minigames/fire-v24-flow.mjs', 'fireFlowQuietUi'], ['minigames/ultra-alien-feedback.mjs', 'alienBossQuietUi']];
test('the flag: quiet by default on a page, ?quietUi=0 brings the words back, each module reads it on its own', async () => {
  for (const [path, name] of FLAGS) {
    const quiet = (await load(path))[name];
    assert.equal(typeof quiet, 'function', path + ' exports ' + name);
    assert.equal(quiet(''), true, name + ': quiet by default');
    assert.equal(quiet('?dev=1'), true);
    assert.equal(quiet('?quietUi=0'), false, name + ': the flag');
    assert.equal(quiet('?dev=1&quietUi=0'), false);
    assert.equal(quiet('?quietUi=1'), true);
    assert.equal(quiet(undefined), false, name + ': no page address (unit tests of the drawing) keeps the words');
    assert.match(read(path), /new URLSearchParams\(search\)\.get\('quietUi'\)!=='0'/, path + ' reads the address itself');
  }
  for (const path of ['minigames/alien-session.mjs', 'minigames/fire-v24-session.mjs', 'minigames/fire-bonus-session.mjs', 'minigames/catch-session6.mjs'])
    assert.match(read(path), /URLSearchParams\(search\)\.get\('quietUi'\)\s*!==\s*'0'/, path + ' reads the address itself');
  assert.match(read('minigames/catch-session.mjs'), /get\('quietUi'\) !== '0'/);
  assert.match(read('minigames/boar-island/game.js'), /const QUIET_UI=new URLSearchParams\(location\.search\)\.get\('quietUi'\)!=='0';if\(QUIET_UI\)\$\('game'\)\.dataset\.quietUiB='';/);
  assert.match(read('minigames/boar-session.mjs'), /if\(urlFlags\.get\('quietUi'\)==='0'\)url\.searchParams\.set\('quietUi','0'\)/, 'the flag reaches the boar frame');
});

// ---- 2. Ships: nothing written on the battle canvas ----
const project = (x, z) => ({x: 400 + x, y: 200 + z, depth: 1});
const emptyShip = () => ({ammoState: {level: 'empty'}, magazines: {ammo: [13], belt: 100}, ammoIndex: 0, loaded: 0, ammo: [0, 0], buoys: [{x: 30, z: 20}], time: 2, settings: {}});
test('ships: an empty magazine and the supply buoy say it without words (red pulse, a crate in the ring); ?quietUi=0 writes the sentence', async () => {
  const {drawNavalAmmoHud} = await load('minigames/naval-hud.mjs');
  await withPage('', () => { const p = paint(), shown = drawNavalAmmoHud(p, emptyShip(), {}, project, 844, 390); assert.deepEqual(words(p), [], 'no word on the water'); assert.equal(shown.emptyPulse, true); assert.equal(shown.buoyIcon, true); assert.equal(shown.message, null); assert.ok(p.texts.includes('0/13'), 'the count stays'); });
  await withPage('?quietUi=0', () => { const p = paint(), shown = drawNavalAmmoHud(p, emptyShip(), {}, project, 844, 390); assert.ok(words(p).some(text => /אספקה/.test(text))); assert.match(shown.message, /נגמרה התחמושת/); });
});

test('ships: the lock hint, the lock status and the lost-lock reason draw brackets, padlock and rings only', async () => {
  const {drawNavalLockHud} = await load('minigames/naval-lockon-hud.mjs'), {drawNavalV241} = await load('minigames/naval-v241-hud.mjs'), {drawNavalV24} = await load('minigames/naval-v24-hud.mjs');
  const enemy = {index: 0, active: true, hp: 5, x: 0, z: -40, heading: 0}, balance = {aim: {hullLength: 34, hullBeam: 16}};
  const hintModel = {lockEnabled: true, aimV24: true, enemies: [enemy], time: 2, locksMade: 0, selectedTargetIndex: 0};
  const lockedModel = {lockEnabled: true, aimV24: true, enemies: [enemy], time: 5, homing: {index: 0, status: 'far', at: 4}};
  const lostModel = {radarOn: true, radarLost: {index: 0, time: 4.9, reason: 'range'}, enemies: [enemy], time: 5, playerShip: {x: 0, z: 60}, ammoIndex: 0, airFinale: true, air: [{state: 'in', kind: 'plane', x: 0, z: 0, h: 10}]};
  const aimModel = {aimV24: true, enemies: [enemy], time: 3, aimHint: {index: 0, chance: .2, status: 'far', from: {x: 0, z: -40}, to: {x: 20, z: -40}}};
  await withPage('', () => {
    const a = paint(), hint = drawNavalLockHud(a, hintModel, balance, project, 844, 390); assert.ok(hint?.hint, 'the first-lock hint still marks the nearest hull'); assert.deepEqual(words(a), []);
    const b = paint(), lock = drawNavalLockHud(b, lockedModel, balance, project, 844, 390); assert.equal(lock.lock.status, 'far'); assert.deepEqual(words(b), [], 'the bracket colour says "too far"');
    const c = paint(), lost = drawNavalV241(c, lostModel, balance, project, 844, 390); assert.equal(lost.lost.reason, 'range'); assert.ok(lost.air, 'the clear-sky wait is still tracked'); assert.deepEqual(words(c), []);
    const d = paint(); drawNavalV24(d, aimModel, balance, project, 844, 390); assert.deepEqual(words(d), []);
  });
  await withPage('?quietUi=0', () => {
    const a = paint(); drawNavalLockHud(a, hintModel, balance, project, 844, 390); assert.ok(words(a).length > 0, 'the old hint words');
    const b = paint(); drawNavalLockHud(b, lockedModel, balance, project, 844, 390); assert.ok(words(b).length > 0);
    const c = paint(); drawNavalV241(c, lostModel, balance, project, 844, 390); assert.ok(words(c).length >= 2);
    const d = paint(); drawNavalV24(d, aimModel, balance, project, 844, 390); assert.ok(words(d).length > 0);
  });
});

/** Every selector in `hidden` must sit in a rule of `css` that is scoped by the quiet attribute and hides it. */
function hides(css, scope, hidden, label) {
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selector, body]) => selector.includes('[data-quiet-ui-b]') && /display:none!important|font-size:0!important/.test(body)).map(([, selector]) => selector);
  for (const name of hidden) assert.ok(rules.some(selector => selector.includes(scope) && selector.includes(name)), `${label}: ${name} is hidden while playing`);
}
test('ships: the weapon hint chip, the weapon names and the pause caption are hidden by the quiet attribute only', async () => {
  const css = read('minigames/naval.css'), hud = read('minigames/naval-hud.mjs');
  hides(css, '[data-game=navalDuel]', ['.naval-weapon-hint', '.naval-picked-name', '.naval-ammo-name', '.naval-vulcan-label', '.game-pause::after'], 'ships');
  assert.match(hud, /const quietScreen=navalQuietUi\(\)\?controls\.closest\?\.\('\.game-screen'\)\|\|controls:null;if\(quietScreen\)quietScreen\.dataset\.quietUiB=''/);
  assert.match(hud, /if\(quietScreen\)delete quietScreen\.dataset\.quietUiB/, 'cleaned on dispose');
  assert.match(hud, /&&!navalQuietUi\(\)\)\{p\.fillStyle='#ffd2a6';p\.font='bold 10px sans-serif'/, 'no "press the Vulcan" line');
});

// ---- 3. Fire rescue ----
test('fire: the coach sentence shows only before the first action; afterwards the distance, the bar and the cancel button at most', async () => {
  const {fireCoachQuiet, FIRE_HINT_SECONDS} = await load('minigames/fire-ui.mjs');
  const opening = {key: 'fire.guide.select', brief: null, active: false, progress: null, distance: null}, memory = {key: null, age: 0, acted: false};
  const seconds = () => memory.acted ? 0 : FIRE_HINT_SECONDS; // what updateFireUI passes in quiet mode
  assert.equal(fireCoachQuiet(memory, opening, 'ready', 0, seconds()), 'full', 'the opening instruction, before any action');
  assert.equal(fireCoachQuiet(memory, opening, 'driving', .1, seconds()), 'hidden', 'gone at the first action');
  const route = {key: 'fire.guide.approachFire', brief: null, active: true, progress: null, distance: 14};
  assert.equal(fireCoachQuiet(memory, route, 'driving', .1, seconds()), 'compact', 'a new instruction is never a sentence again: the distance and the cancel button only');
  const cool = {key: 'fire.guide.cool', brief: null, active: false, progress: .4, distance: null};
  assert.equal(fireCoachQuiet(memory, cool, 'spraying', .1, seconds()), 'compact');
  assert.equal(fireCoachQuiet(memory, {...cool, progress: null}, 'ready', .1, seconds()), 'hidden');
  const ui = read('minigames/fire-ui.mjs');
  assert.match(ui, /fireCoachQuiet\(ui\.hintMemory,coach,ui\.dialog\.dataset\.fireAction,dt,fireQuietUi\(\)&&ui\.hintMemory\.acted\?0:FIRE_HINT_SECONDS\)/);
  assert.match(ui, /if\(fireQuietUi\(\)\)dialog\.dataset\.quietUiB=''/);
  assert.match(read('minigames/fire.css'), /\.fire-coach\[data-quiet=compact\] \.fire-coach-text\{display:none\}/, 'compact has no sentence');
});

test('fire: captions, the door word, the room words and the interior coach are hidden while playing; cards before the action keep their words', async () => {
  const css = read('minigames/fire.css'), inside = read('minigames/fire-v24.css'), session = read('minigames/fire-v24-session.mjs'), bonus = read('minigames/fire-bonus-session.mjs');
  hides(css, '.fire-play', ['.fire-control-label', '.fv-button-label', '.game-pause::after'], 'fire street');
  hides(css, '.fire-v23', ['.fv-coach'], 'fire bonus');
  assert.match(css, /\.fire-v23\[data-quiet-ui-b\]\[data-quiet-acted\] \.fv-coach\{display:none!important\}/, 'the bonus coach is an opening line: it leaves at the first touch');
  assert.match(bonus, /dialog\.addEventListener\('pointerdown',\(\)=>\{if\(dialog\.dataset\.quietUiB!==undefined\)dialog\.dataset\.quietActed='';\},\{\.\.\.options,capture:true\}\)/);
  hides(inside, '.fv24', ['.fv24-coach', '.fv24-tool-label', '.fv24-rescue-caption', '.fv24-kid-tool-demo'], 'fire interior');
  hides(inside, '.fire-v24-enter', ['.fire-v24-enter-label'], 'fire entry button');
  assert.ok(!/\[data-quiet-ui-b\][^{]*\.fv24-card/.test(inside), 'the lesson card and the room card are not touched');
  assert.match(session, /roomChip\.lastChild\.textContent=quiet\?\(s\.floorCount\?s\.floor\+'\/'\+s\.floorCount:\(s\.roomIndex\+1\)\+'\/'\+s\.roomCount\)/, 'the room chip is numbers');
  const {drawDoorMarker} = await load('minigames/fire-v24-flow.mjs'), options = {state: 'ready', time: 1, width: 844, height: 390, label: 'דלת הבניין', enterLabel: 'כניסה'};
  await withPage('', () => { const a = paint(); assert.equal(drawDoorMarker(a, {x: 300, y: 200}, options), 'marker'); assert.deepEqual(a.texts, []); const b = paint(); assert.equal(drawDoorMarker(b, {x: 3000, y: 200}, options), 'arrow'); assert.deepEqual(b.texts, []); });
  await withPage('?quietUi=0', () => { const a = paint(); drawDoorMarker(a, {x: 300, y: 200}, options); assert.ok(a.texts.includes('כניסה')); });
});

// ---- 4. Aliens ----
test('aliens: captions, the press banner and the notice line are hidden; the boss bar has no label', async () => {
  const css = read('minigames/alien.css'), session = read('minigames/alien-session.mjs'), boss = read('minigames/ultra-alien-feedback.mjs');
  hides(css, '[data-game=alienDefense]', ['.alien-fire-caption', '.alien-kid-caption', '.alien-kid-demo', '.alien-flight-feedback', '.game-pause::after'], 'aliens');
  assert.match(session, /if\(alienQuietUi\(\)\)dialog\.dataset\.quietUiB=''/);
  assert.equal((boss.match(/if\(!alienBossQuietUi\(\)\)p\.fillText\(/g) || []).length, 3, 'the three boss labels are behind the flag');
  assert.match(boss, /p\.fillText\(`\$\{Math\.ceil\(boss\.hp\)\} \/ \$\{Math\.ceil\(boss\.maxHp\)\}`/, 'numbers are not behind it');
});

// ---- 5. Catch the criminal ----
test('catch: an event is a small sign, readouts are numbers, captions and hints are hidden', async () => {
  const session = read('minigames/catch-session6.mjs'), css = read('minigames/catch.css');
  assert.match(session, /if \(quiet\) \{ const sign = \{good: '✓', perfect: '★', bad: '✕', warn: '⚠'\}\[kind\]; if \(!sign\) return; popup\.textContent = sign;/);
  assert.match(session, /count\.textContent = quiet \? '▶' : t\('catch\.go'\)/);
  assert.match(session, /gapText\.textContent = quiet \? Math\.max\(0, Math\.round\(st\.gap\)\) \+ ' מ׳'/);
  assert.match(session, /hudNodes\.windText\.textContent = quiet \? Math\.abs\(w\)\.toFixed\(1\)/);
  assert.match(session, /if \(quiet\) hud\.dataset\.quietUiB = ''; if \(quietScreen\) quietScreen\.dataset\.quietUiB = '';/);
  hides(css, '.catch-hud', ['.catch-throw', '.catch-boost', '.catch-brake', '.catch-fire>span', '.catch-tool>span', '.catch-drag-hint', '.catch-bend>bdi', '.catch-damage>small', '.catch-weapon>strong', '.catch-reticle>em', '.catch-close7', '.catch-lock-hint7', '.catch-behind8>span', '.catch-bow-hint', '.catch-bow-lead>b', '.catch-bow-close'], 'catch');
  hides(css, '[data-game=catchCriminal]', ['.game-pause::after'], 'catch');
  const pop = css.match(/\.catch-hud\[data-quiet-ui-b\] \.catch-popup\{([^}]*)\}/)?.[1] || '';
  assert.match(pop, /right:max\(84px/, 'on the side, off the road'); assert.match(pop, /background:#0c183099/, 'half transparent');
  const seconds = Number(css.match(/\.catch-hud\[data-quiet-ui-b\] \.catch-popup\.show\{animation:catch-pop-quiet ([\d.]+)s/)?.[1]);
  assert.ok(seconds > 0 && seconds <= 1.5, 'a sign lives 1.5 seconds at most: ' + seconds);
  assert.match(read('minigames/catch-arsenal-hud.mjs'), /chance\.textContent = hud\.dataset\.quietUiB !== undefined \? ''/);
  assert.match(read('minigames/catch-bow-hud.mjs'), /dist\.textContent = hud\.dataset\.quietUiB !== undefined \? Math\.round\(Math\.hypot\(c\.x, c\.z\)\) \+ ' מ׳'/);
});

// ---- 6. Boar defence ----
test('boars: in battle the titles, names, hint, banner and toast are hidden and the readouts are numbers; the garage and the briefing keep their words', () => {
  const css = read('minigames/boar-island/style.css'), game = read('minigames/boar-island/game.js');
  const rule = css.match(/#game\[data-quiet-ui-b\]\[data-mode=battle\] :is\(([^)]*)\)\{display:none!important\}/)?.[1] || '';
  for (const name of ['.brand', '.health-block span', '.wave-block small', '.coin-block small', '#banner', '#toast', '#boss-name', '#weapon-name', '.ability strong', '.wslot strong', '#battle-hint', '.enemy-label span', '#weapon-btn .wname', '#fire-btn span']) assert.ok(rule.split(',').includes(name), 'boars: ' + name);
  assert.ok(!/data-quiet-ui-b\](?!\[data-mode=battle\])/.test(css), 'only the battle is touched: menu, garage, pause and briefing are not');
  assert.match(game, /\(QUIET_UI\?String\(remaining\(\)\):`נותרו \$\{remaining\(\)\}`\)/);
  assert.match(read('minigames/boar-session.mjs'), /if\(urlFlags\.get\('quietUi'\)!=='0'&&ctx\.dialog\.dataset\)\{ctx\.dialog\.dataset\.quietUiB='';/, 'the pause caption of the shell goes too');
  assert.match(game, /\$\('rocket-cd'\)\.textContent=QUIET_UI\?\(rocketCooldown>0\?String\(Math\.ceil\(rocketCooldown\)\):''\)/);
});

// ---- 7. The explanations moved to the opening card ----
test('opening card: the signs of the ships battle are explained there, in plain words', () => {
  const strings = JSON.parse(read('data/strings.he.json')), line = strings['minigame.navalDuel.help.quiet'], activity = read('ui/activity.mjs');
  assert.ok(line && line.length > 40);
  for (const word of ['מנעול', 'ירוקים', 'כתומים', 'אדומים', 'אספקה']) assert.ok(line.includes(word), word);
  assert.ok(!/!/.test(line) && !ARABIC.test(line));
  assert.match(activity, /const QUIET_HELP_B=\{navalDuel:'minigame\.navalDuel\.help\.quiet'\}/);
  assert.match(activity, /if\(QUIET_HELP_B\[id\]&&quietUiB\(\)\)keys\.push\(QUIET_HELP_B\[id\]\)/, 'only when the words left the game');
  // fire: the third help line used to point at "the instruction at the top"; the quiet line points at the signs on the map instead
  const fire = strings['minigame.fireRescue.help.3.quiet'];
  assert.ok(fire && !/ההנחיה למעלה/.test(fire) && /סימני האש/.test(fire) && !/!/.test(fire) && !ARABIC.test(fire));
  assert.match(strings['minigame.fireRescue.help.3'], /ההנחיה למעלה/, 'the old line is still in the dictionary for ?quietUi=0');
  assert.match(activity, /if\(id==='fireRescue'&&quietUiB\(\)\)keys\[2\]\+='\.quiet'/);
  for (const id of ['navalDuel', 'alienDefense', 'fireRescue', 'catchCriminal', 'boarDefense']) for (const n of [1, 2, 3]) assert.ok(strings[`minigame.${id}.help.${n}`], `the dictionary still holds minigame.${id}.help.${n}`);
  for (const key of ['naval.weapon.reloading', 'fire.guide.select', 'catch.pop.miss', 'catch.dragHintArch', 'catch.steerHint6', 'catch.go', 'fire.v24.enter']) assert.ok(strings[key], 'nothing was deleted from the dictionary: ' + key);
});

// ---- 8. A real page: every game played, no letters over the field ----
const browser = process.env.ISLAND_QUIET_BROWSER === '1';
/** Visible text with letters inside the game screen (and inside the boar frame), outside cards that stop the game. */
const visibleWords = () => {
  const out = [], inCard = el => el.closest('.catch-help,.fv24-card,.fv-card,.game-pause-sheet,.overlay,.shell-countdown,.soccer-rotate,.catch-loading,.fv24-fade');
  const seen = el => { for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < .05 || n.hidden) return false; } return true; };
  const scope = window === window.top ? document.querySelector('.game-screen') : document.body; if (!scope) return out;
  if (window !== window.top && document.getElementById('game') && document.getElementById('game').dataset.mode !== 'battle') return out; // the boar menu and garage are not the game
  const walk = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) { const text = n.textContent.trim(), el = n.parentElement; if (!/[A-Za-z֐-׿]/.test(text) || ['SCRIPT', 'STYLE'].includes(el.tagName) || inCard(el) || !seen(el)) continue;
    const box = el.getBoundingClientRect(); if (parseFloat(getComputedStyle(el).fontSize) < 2 || box.width < 2 || box.height < 2 || box.right < 0 || box.bottom < 0 || box.left > innerWidth || box.top > innerHeight) continue;
    if (/^\d+(\.\d+)? מ׳$/.test(text) || el.closest('kbd')) continue; // a distance with its unit is a number
    out.push(text.slice(0, 60)); }
  for (const el of scope.querySelectorAll('*')) for (const pseudo of ['::before', '::after']) { const style = getComputedStyle(el, pseudo), content = style.content; if (content && content !== 'none' && content !== 'normal' && style.display !== 'none' && /[A-Za-z֐-׿]/.test(content) && seen(el) && !inCard(el) && el.getBoundingClientRect().width > 1) out.push('pseudo ' + content.slice(0, 40)); }
  return out;
};
for (const id of ['navalDuel', 'alienDefense', 'fireRescue', 'catchCriminal', 'boarDefense']) {
  test(`browser: ${id} at 844x390 with touch shows no words over the field while playing; ?quietUi=0 shows them`, {skip: !browser, timeout: 900000}, async t => {
    const {serveIsland, islandChromium, browserCleanup} = await import('./helpers/island-browser.mjs');
    const defer = browserCleanup(t), chromium = await islandChromium(), server = await serveIsland('/workout/island/'); defer(() => server.close());
    const launched = await chromium.launch({headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']}); defer(() => launched.close());
    const play = async query => {
      const context = await launched.newContext({viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true, deviceScaleFactor: 1, serviceWorkers: 'block'}), page = await context.newPage(); page.setDefaultTimeout(300000);
      await page.goto(server.url + '?dev=1' + query, {waitUntil: 'domcontentloaded'}); await page.waitForFunction(() => window.__island?.view.metrics().avatarLoaded);
      await page.evaluate(id => { const {engine: e, ui, data} = window.__island; e.setAvatar({name: 'בדיקה', created: true}); e.skipTutorial(); e.state.money = 100000; e.state.learning.required = false; data.featureFlags.events = false; ui.closeModal();
        const type = data.config.minigames[id]?.requiresBuilding; if (type && !e.state.buildings.some(b => b.typeId === type)) { let placed = false; for (let z = 0; z < e.state.world.size && !placed; z++) for (let x = 0; x < e.state.world.size && !placed; x++) placed = e.place(type, x, z).ok; }
        if (!e.state.instructionsSeen.includes(id)) e.state.instructionsSeen.push(id); window.__island.games.start(id, undefined, 1); }, id);
      await page.waitForFunction(() => window.__island.games.current?.session); await page.waitForTimeout(8000);
      const cdp = await context.newCDPSession(page), tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y, id: 0}]}); await page.waitForTimeout(80); await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); };
      // cards that stop the game (lesson, briefing, garage) are opened and closed by the child before the action
      const practice = page.locator('.catch-kid-skip').first(); if (await practice.isVisible().catch(() => false)) { await practice.click({timeout: 5000}).catch(() => {}); await page.waitForTimeout(1500); }
      for (const frame of page.frames()) { if (frame === page.mainFrame()) continue; // the boar frame: menu, stage choice, briefing, then the battle
        for (let k = 0; k < 8; k++) { const mode = await frame.evaluate(() => document.getElementById('game')?.dataset.mode).catch(() => null); if (mode === 'battle' || mode == null) break;
          for (const selector of ['#help-close', '.levels-choice:not([disabled])', '#next-wave', '#start']) { const button = frame.locator(selector).first(); if (await button.isVisible().catch(() => false)) { await button.click({timeout: 5000}).catch(() => {}); await page.waitForTimeout(1500); break; } } }
        if (id === 'boarDefense') assert.equal(await frame.evaluate(() => document.getElementById('game')?.dataset.mode), 'battle', 'the boar battle started'); }
      const found = new Set();
      for (let i = 0; i < 6; i++) { await tap(140 + 40 * Math.cos(i), 290 + 30 * Math.sin(i)); await tap(420 + 60 * Math.cos(i * 2), 180); await page.waitForTimeout(4000); for (const frame of page.frames()) for (const text of await frame.evaluate(visibleWords).catch(() => [])) found.add(text); }
      await context.close(); return [...found];
    };
    assert.deepEqual(await play(''), [], id + ': quiet by default');
    assert.ok((await play('&quietUi=0')).length > 0, id + ': the flag brings the words back');
  });
}
