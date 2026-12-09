// v25.19 (09/12/2026): ?kids68=1, the safe and local P1 items of the Codex ages 6-8 audit (design/kids-6-8-audit-v1) behind one flag that
// is off by default. The browser checks are in workout/island/tools/v25-19-browser.mjs (verification/v25-19).
// No git history is read (CI checks out one commit).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const island = path.join(repo, 'workout/island');
const read = file => readFile(path.join(island, file), 'utf8');
const load = file => import(pathToFileURL(path.join(island, file)).href);
const noArabic = text => assert.doesNotMatch(text, /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/, 'no Arabic');

// ---- a tiny DOM, enough for the two helpers ----------------------------------------------------------------------------------------
class Node {
  constructor(tag, cls = '') { this.tagName = tag.toUpperCase(); this.className = cls; this.children = []; this.parent = null; this.dataset = {}; this.listeners = {}; this.clicks = 0; }
  get classList() { return this.className.split(' ').filter(Boolean); }
  append(...nodes) { for (const n of nodes) { n.parent?.remove?.call?.(n); n.parent = this; this.children.push(n); } return this; }
  remove() { if (this.parent) { this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; } }
  after(node) { const p = this.parent; node.remove(); node.parent = p; p.children.splice(p.children.indexOf(this) + 1, 0, node); }
  get nextElementSibling() { const s = this.parent?.children; return s ? s[s.indexOf(this) + 1] ?? null : null; }
  matches(sel) { return sel.split(',').some(one => { one = one.trim(); if (one.startsWith('.')) return this.classList.includes(one.slice(1)); const attr = one.match(/^\[data-action="(.+)"\]$/); if (attr) return this.dataset.action === attr[1]; return this.tagName === one.toUpperCase(); }); }
  closest(sel) { for (let n = this; n; n = n.parent) if (n.matches(sel)) return n; return null; }
  *walk() { for (const c of this.children) { yield c; yield* c.walk(); } }
  querySelector(sel) { const scope = sel.match(/^:scope > (.+)$/); if (scope) return this.children.find(c => c.matches(scope[1])) ?? null; for (const n of this.walk()) if (n.matches(sel)) return n; return null; }
  querySelectorAll(sel) { return [...this.walk()].filter(n => n.matches(sel)); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type, target = this) { for (let n = target; n; n = n.parent) for (const fn of n.listeners[type] || []) fn({target}); }
  click() { this.clicks++; this.dispatch('click'); }
}
const el = (tag, cls, ...kids) => new Node(tag, cls).append(...kids);
const button = (action, cls = '') => { const b = el('button', cls); b.dataset.action = action; return b; };

// ---- the flag -----------------------------------------------------------------------------------------------------------------------
test('kids68: on only with =1 (last value wins); no address = off', async () => {
  const {kids68On, KIDS68_FLAG} = await load('ui/kids68.mjs');
  assert.equal(KIDS68_FLAG, 'kids68');
  for (const s of ['', '?kids68=0', '?kids68=true', '?Kids68=1', '?kids68=1&kids68=0', '?kidsPrivacy=1', '?readable=1']) assert.equal(kids68On(s), false, s);
  assert.equal(kids68On('?kids68=1'), true);
  assert.equal(kids68On('?kids68=0&kids68=1'), true);
  assert.equal(kids68On(), false, 'Node, headless tools: off');
});

test('kids68: app.mjs imports the module only with =1 (last value), installs the style before the interface and the menus after the games', async () => {
  const app = await read('app.mjs');
  assert.match(app, /const kids68 = new URLSearchParams\(location\.search\)\.getAll\('kids68'\)\.at\(-1\) === '1'\s*\? await import\('\.\/ui\/kids68\.mjs\?v=island-v2-20261107-43'\)\.catch\(error => \{ console\.warn\(error\); return null; \}\) : null;/);
  assert.match(app, /kids68\?\.installKids68Style\(document\);/);
  assert.match(app, /const games=new ActivityInterface\(\{ui,engine,activity,data,t\}\);\n  if \(kids68\) kids68\.installKids68Games\(\{games, ui\}\);/);
  assert.ok(app.indexOf('installKids68Style(document)') < app.indexOf('ui = new IslandInterface('), 'the first-run character window already has the style');
  // the module is reached only through that import; no other file names it
  const {execFileSync: run} = await import('node:child_process');
  let users = '';
  try { users = run('git', ['grep', '-l', 'kids68', '--', 'workout/island', ':!workout/island/tools/*', ':!workout/island/verification/*', ':!workout/island/design/*', ':!workout/island/CHANGELOG.md', ':!workout/island/offline-manifest.json'], {cwd: repo, encoding: 'utf8'}); } catch { return; }
  assert.deepEqual(users.trim().split('\n').sort(), ['workout/island/app.mjs', 'workout/island/ui/kids68.css', 'workout/island/ui/kids68.mjs']);
});

test('kids68.css: every rule is scoped to html[data-kids68="1"]; targets 48 px; no copy in content but the two symbols', async () => {
  const css = (await read('ui/kids68.css')).replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [...css.matchAll(/(^|[{}])\s*([^{}@]+?)\s*\{/g)].map(m => m[2].trim()).filter(s => !/^@media/.test(s));
  assert.ok(selectors.length > 20);
  for (const group of selectors) for (const one of group.split(/,(?![^(]*\))/)) assert.match(one.trim(), /^html\[data-kids68="1"\] /, one);
  for (const rule of ['.modal.modal :is(button, summary, a[href], [role="button"])', '.hud-icon-button', '.alpine-runner-themes button', '.alpine-runner-input button', '.dock-handle']) assert.ok(css.includes(rule), rule);
  for (const m of css.matchAll(/min-(?:block-size|height|inline-size|width):\s*(\d+)px/g)) assert.ok(Number(m[1]) >= 48, m[0]);
  assert.deepEqual([...css.matchAll(/content:\s*"([^"]*)"/g)].map(m => m[1]), ['🏙️', '←']);
  assert.doesNotMatch(css, /!important/);
  noArabic(css);
});

// ---- 2: the first game on the stage screen, the library cards ------------------------------------------------------------------------
test('first play: the stage map (football: the league) moves right under the hint; nothing is removed', async () => {
  const {leadWithFirstPlay, firstPlayBlock} = await load('ui/kids68.mjs');
  const soccer = el('div', 'modal', el('h2'), el('p', 'modal-subtitle'), el('p'), el('section', 'player-card'), el('section', 'soccer-league', button('stage-play')), button('soccer-training'), button('game-home-back', 'adventure-back'));
  const before = soccer.children.map(n => n.className || n.tagName);
  assert.equal(leadWithFirstPlay(soccer), true);
  assert.deepEqual(soccer.children.map(n => n.className || n.tagName), ['', 'modal-subtitle', 'soccer-league', '', 'player-card', '', 'adventure-back'].map((c, i) => c || ['H2', null, null, 'P', null, 'BUTTON'][i]));
  assert.equal(soccer.children.length, before.length, 'the same children');
  assert.equal(soccer.dataset.kids68First, 'true');
  assert.equal(leadWithFirstPlay(soccer), false, 'once');
  const tennis = el('div', 'modal', el('h2'), el('p', 'modal-subtitle'), el('p'), el('fieldset', 'soccer-difficulties'), el('p'), el('div', 'stage-map'));
  leadWithFirstPlay(tennis);
  assert.equal(tennis.children[2].className, 'stage-map');
  // basketball (its start card already leads) and screens without a map are left alone
  const hoops = el('div', 'modal', el('h2'), el('p', 'modal-subtitle'), el('div', 'hoops-start-card'), el('details', 'hoops-more', el('div', 'stage-map')));
  assert.equal(firstPlayBlock(hoops), null); assert.equal(leadWithFirstPlay(hoops), false);
  assert.equal(leadWithFirstPlay(null), false);
});

test('library: a tap on a card (not on a button) does what its "כניסה" button does; the button itself is unchanged', async () => {
  const {cardsEnter} = await load('ui/kids68.mjs');
  const enter = button('game-enter', 'adventure-enter'), other = button('x');
  const picture = el('div', 'adventure-emblem');
  const card = el('article', 'adventure-game-card', picture, el('h3'), enter, other);
  const dialog = el('div', 'modal', el('div', 'adventure-game-grid', card));
  assert.equal(cardsEnter(dialog), 1);
  assert.equal(cardsEnter(dialog), 0, 'one listener per card');
  picture.click(); assert.equal(enter.clicks, 1);
  enter.click(); assert.equal(enter.clicks, 2, 'the button: one click, not two');
  other.click(); assert.equal(enter.clicks, 2, 'another button on the card keeps its own action');
});

test('menus: installKids68Games wraps menu and stages, keeps their return values, and can be undone', async () => {
  const {installKids68Games} = await load('ui/kids68.mjs');
  const root = el('div', 'root');
  const map = el('div', 'stage-map');
  const games = {menu() { return 'menu'; }, stages(id) { root.children = []; root.append(el('div', 'modal', el('h2'), el('p', 'modal-subtitle'), el('p'), map)); root.children[0].dataset.stageMap = id; return 'stages:' + id; }};
  const {menu, stages} = games;
  root.querySelector = function (sel) { const m = sel.match(/^\.modal\[data-stage-map="(.+)"\]$/); if (m) return this.children.find(c => c.dataset.stageMap === m[1]) ?? null; return Node.prototype.querySelector.call(this, sel); };
  const undo = installKids68Games({games, ui: {modalRoot: root}});
  assert.equal(games.menu(), 'menu');
  assert.equal(games.stages('tennis'), 'stages:tennis');
  assert.equal(root.children[0].children[2], map);
  undo(); assert.equal(games.menu, menu); assert.equal(games.stages, stages);
});

// ---- release and packs --------------------------------------------------------------------------------------------------------------
test('release: offline shell, public paths, version; the two Codex packs are copied and not published', async () => {
  const manifest = JSON.parse(await read('offline-manifest.json'));
  for (const file of ['ui/kids68.mjs', 'ui/kids68.css']) assert.ok(manifest.shell.includes(file), file);
  assert.equal(JSON.parse(await read('release.json')).version, 'island-v2-20261107-43');
  assert.match(await read('release.mjs'), /island-v2-20261107-43/);
  for (const file of ['design/kids-6-8-audit-v1/REPORT.md', 'design/kids-6-8-audit-v1/INTEGRATION.md', 'design/licence-replacements-v1/REPORT.md', 'design/licence-replacements-v1/SLIM-WEBVIEW-V41.md'])
    assert.ok(existsSync(path.join(island, file)), file);
  const stage = await readFile(path.join(repo, '.github/scripts/stage-pages.py'), 'utf8');
  assert.match(stage, /kids-6-8-audit-v1 licence-replacements-v1/);
  let listed;
  try { listed = execFileSync('python3', [path.join(repo, '.github/scripts/stage-pages.py'), '--list'], {cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}); }
  catch { return; }
  const lines = listed.split('\n');
  assert.ok(lines.includes('workout/island/ui/kids68.mjs') && lines.includes('workout/island/ui/kids68.css'));
  assert.equal(lines.filter(l => /design\/(kids-6-8-audit-v1|licence-replacements-v1)\//.test(l)).length, 0, 'review packs stay off Pages');
});
