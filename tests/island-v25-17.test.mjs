// v25.17 (07/12/2026): Node 24 test fix (already on main), ?offlineResilience=1 (Codex offline-resilience-v1),
// ?sportsAudio=1 (Codex sports-audio-v1) and the readable result buttons. Flags are off by default.
// The browser checks are in workout/island/tools/v25-17-browser.mjs (verification/v25-17).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const island = path.join(repo, 'workout/island');
const read = file => readFile(path.join(island, file), 'utf8');
const load = file => import(pathToFileURL(path.join(island, file)).href);
const noArabic = text => assert.doesNotMatch(text, /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/, 'no Arabic');
const noBang = text => assert.doesNotMatch(text.replace(/!==|!=|!\w|!\(|!\[|!\./g, ''), /[א-ת][^'"`\n]*!/, 'no exclamation marks in Hebrew copy');

// ---- 1: Node 24 -------------------------------------------------------------------------------------------------------------------
test('node24: the nested camera replay asks for TAP, so its summary lines read the same under Node 22 and 24', async () => {
  const src = await readFile(path.join(repo, 'tests/workout-camera-v1.test.mjs'), 'utf8');
  assert.match(src, /spawnSync\(process\.execPath, \['--test', '--test-reporter=tap',/);
});

// ---- 2: ?offlineResilience=1 ------------------------------------------------------------------------------------------------------
test('offlineResilience: every runtime change sits behind the flag', async () => {
  const rescue = await read('boot-rescue.js');
  assert.match(rescue, /get\('offlineResilience'\)==='1'\)\{/);
  const app = await read('app.mjs');
  assert.match(app, /const offlineResilience = !cityPreview && query\.get\('offlineResilience'\) === '1';/);
  assert.match(app, /\(offlineResilience && query\.get\('saveGuard'\) !== '0'\)/);
  // without the flag the engine and the interface get exactly the options they got before
  assert.match(app, /\.\.\.\(offlineResilience \? \{ offlineResilience \} : \{\}\)/);
  assert.match(app, /new IslandInterface\(offlineResilience \? \{ root, engine, view, data, t, offlineResilience, saveGuard \} : \{ root, engine, view, data, t \}\)/);
  assert.match(app, /const switchClock=offlineResilience\?\(\)=>performance\.now\(\):Date\.now;/);
  const ui = await read('ui/interface.mjs');
  assert.match(ui, /else this\.saveBadge\.textContent = message;/);
  assert.match(ui, /!\(offlineResilience && engine\.storageStatus\.reason === 'reason\.invalid'\)\) this\.showAvatar\(\);/);
  const engine = await read('engine/engine.mjs');
  assert.match(engine, /state\.updatedAt = options\.offlineResilience\s*\? Math\.max\(at, Number\(state\.createdAt\) \|\| 0, Number\(state\.updatedAt\) \|\| 0\)\s*: at;/);
  const strings = JSON.parse(await read('data/strings.he.json'));
  for (const key of ['resilience.damagedTitle', 'resilience.damagedHint']) assert.ok(strings[key], key);
  for (const text of [rescue, ui, JSON.stringify(strings)]) { noArabic(text); noBang(text); }
  const css = await read('styles.css');
  assert.match(css, /\.resilience-recovery\{/);
});

const fakeCache = () => { const map = new Map(); return { map, async match(href) { return map.get(href); }, async put(href, res) { map.set(href, res); }, async delete(href) { map.delete(href); } }; };
async function progressWith(search) {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { value: { search }, configurable: true, writable: true });
  try {
    const { downloadSet } = await load('ui/offline.mjs');
    const urls = Array.from({ length: 200 }, (_, i) => 'f' + i), seen = [];
    const fetcher = async href => href === 'f199' ? new Response('no', { status: 503 }) : new Response('x');
    const result = await downloadSet({ urls, cache: fakeCache(), fetcher, onProgress: p => seen.push(p.percent), attempts: 1, wait: async () => {} });
    return { seen, failed: result.failed?.length ?? null };
  } finally { if (saved) Object.defineProperty(globalThis, 'location', saved); else delete globalThis.location; }
}
test('offlineResilience: download percent stops at 99 while a file is missing; without the flag it rounds to 100 as before', async () => {
  const on = await progressWith('?offlineResilience=1');
  assert.ok(Math.max(...on.seen) <= 99, String(Math.max(...on.seen)));
  for (const search of ['', '?offlineResilience=0']) {
    const off = await progressWith(search);
    assert.equal(Math.max(...off.seen), 100, search || 'no flag');
  }
});

// ---- 3: ?sportsAudio=1 ------------------------------------------------------------------------------------------------------------
test('sportsAudio: runtime kit = the Codex files; sessions import the wire only behind the flag', async () => {
  for (const file of ['catalog.mjs', 'synthesis.mjs', 'sports-audio.mjs'])
    assert.equal(await read('minigames/sports-audio-v1/' + file), await read('design/sports-audio-v1/' + file), file);
  const { CATALOG } = await load('minigames/sports-audio-v1/catalog.mjs');
  assert.equal(Object.keys(CATALOG.soccer).length + Object.keys(CATALOG.hoops).length, 29);
  for (const session of ['minigames/soccer-session.mjs', 'minigames/hoops-session.mjs']) {
    const src = await read(session);
    assert.doesNotMatch(src, /^import[^\n]*sports-audio/m, session + ': no static import');
    assert.match(src, /get\('sportsAudio'\)==='1'/, session);
    assert.match(src, /import\('\.\/sports-audio-wire\.mjs'\)/, session);
  }
  const soccer = await read('minigames/soccer-session.mjs');
  assert.match(soccer, /let audio=sportsAudio\?createSoccerDesignAudio\(\{storage,pitchLength:balance\.pitch\.length,show:showOn,bedEnabled:false\}\):createSoccerDesignAudio\(\{storage,pitchLength:balance\.pitch\.length,show:showOn\}\);/);
  const { sportsAudioOn } = await load('minigames/sports-audio-wire.mjs');
  for (const s of ['', '?sportsAudio=0', '?sportsAudio=true', '?sportsaudio=1']) assert.equal(sportsAudioOn(s), false, s);
  assert.equal(sportsAudioOn('?sportsAudio=1'), true);
});

function fakeKit(log) {
  return opts => ({ opts, prepare: async () => {}, unlock: async () => true, play: (cue, o) => { log.push(['kit', cue, o?.intensity ?? null]); return true; },
    setLive: v => log.push(['live', v]), setActivity: () => {}, setPaused: v => log.push(['paused', v]), setMuted: v => log.push(['muted', v]), dispose: () => log.push(['kitDispose']),
    get status() { return { fake: true }; } });
}
function fakeBase(log, extra = {}) {
  return { unlock: () => log.push(['baseUnlock']), play: () => {}, event: e => log.push(['base', e.type]), whistle: () => log.push(['baseWhistle']), update: () => {},
    setPaused: v => log.push(['basePaused', v]), get snapshot() { return { base: true }; }, get ready() { return true; }, dispose: () => log.push(['baseDispose']), ...extra };
}
const store = value => ({ getItem: key => key === 'island.sound' ? value : null });

test('sportsAudio soccer: one source per replaced event, the rest stays on the old mixer, mute follows island.sound', async () => {
  const { wrapSoccerAudio } = await load('minigames/sports-audio-wire.mjs');
  const log = [];
  let t = 0;
  const audio = wrapSoccerAudio(fakeBase(log), fakeKit(log), { storage: store('off'), clock: () => t });
  audio.unlock();
  assert.ok(log.some(e => e[0] === 'muted' && e[1] === true));
  log.length = 0;
  audio.event({ type: 'shot', team: 0, power: .7 });
  audio.event({ type: 'post', kind: 'crossbar' });
  audio.event({ type: 'restart', restart: 'goalKick' });
  audio.event({ type: 'slide' });
  audio.event({ type: 'goal', team: 1 });
  audio.event({ type: 'halftime' });
  assert.deepEqual(log, [['kit', 'kick', .7], ['kit', 'bar', null], ['kit', 'crowd-groan', 1], ['base', 'slide'], ['kit', 'net', null], ['kit', 'crowd-cheer', .5], ['kit', 'whistle-double', null]]);
  assert.ok(!log.some(e => e[0] === 'baseWhistle'));
  log.length = 0; audio.dispose();
  assert.deepEqual(log, [['baseDispose'], ['kitDispose']]);
});

test('sportsAudio hoops: contacts, score, miss and calls go to the kit once; final stays on the old mixer', async () => {
  const { wrapHoopsAudio } = await load('minigames/sports-audio-wire.mjs');
  const log = [];
  const base = fakeBase(log, { events: list => log.push(['baseEvents', list.map(e => e.type)]), metrics: () => ({ bed: null }), sync: () => {}, dribble: () => log.push(['baseDribble']) });
  const audio = wrapHoopsAudio(base, fakeKit(log), { storage: store(null), clock: () => 10 });
  audio.events([{ type: 'release' }, { type: 'contact', what: 'rim', speed: 2 }, { type: 'miss', shotId: 4 }, { type: 'miss', shotId: 4 }, { type: 'foul' }, { type: 'final', won: true }], { userTeam: 0 });
  const kit = log.filter(e => e[0] === 'kit').map(e => e[1]);
  assert.deepEqual(kit, ['release', 'rim', 'crowd-groan', 'whistle-short']);
  assert.deepEqual(log.find(e => e[0] === 'baseEvents'), ['baseEvents', ['final']]);
  audio.live(true);
  assert.deepEqual(log.at(-1), ['live', true]);
});

// ---- 5: readable result buttons ---------------------------------------------------------------------------------------------------
test('readable: the upgrade-offer buttons keep 52px, only under the readable flag', async () => {
  const css = await read('ui/readable/readable.css');
  assert.match(css, /html\[data-island-readable="1"\] :is\(\.modal\.modal, \.game-screen\) \.uo-controls \.uo-button \{\s*min-block-size: 52px;\s*\}/);
});

// ---- release ------------------------------------------------------------------------------------------------------------------------
const PACKS = ['node24-test-fix-v1', 'offline-resilience-v1', 'sports-audio-v1', 'sports-arena-art-v1'];
test('release: offline shell, public paths and the review packs kept out of Pages', async () => {
  const manifest = JSON.parse(await read('offline-manifest.json'));
  for (const file of ['boot-rescue.js', 'minigames/sports-audio-wire.mjs', 'minigames/sports-audio-v1/catalog.mjs', 'minigames/sports-audio-v1/synthesis.mjs', 'minigames/sports-audio-v1/sports-audio.mjs'])
    assert.ok(manifest.shell.includes(file), file);
  assert.ok(!manifest.shell.some(f => PACKS.some(p => f.startsWith('design/' + p + '/')) || f.startsWith('assets/arena-art')), 'no review pack in the shell');
  const stage = await readFile(path.join(repo, '.github/scripts/stage-pages.py'), 'utf8');
  for (const pack of PACKS) assert.match(stage, new RegExp('\\b' + pack + '\\b'), pack);
  assert.equal(JSON.parse(await read('release.json')).version, 'island-v2-20261107-41');
  let listed;
  try { listed = execFileSync('python3', [path.join(repo, '.github/scripts/stage-pages.py'), '--list'], {cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}); }
  catch { return; } // no python3 or git index: covered by the Pages workflow
  const published = new Set(listed.split('\n'));
  for (const file of ['minigames/sports-audio-wire.mjs', 'minigames/sports-audio-v1/sports-audio.mjs', 'ui/readable/readable.css'])
    assert.ok(published.has('workout/island/' + file), file);
  assert.ok(![...published].some(f => PACKS.some(p => f.includes('/design/' + p + '/'))));
});
