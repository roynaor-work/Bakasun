// v25.16 (06/12/2026): two flags, both off by default. A) ?assetDiet=1 (Codex asset-diet-v1): packed copies of 22 sports assets,
// decoded and hash checked, original request when anything is missing. B) ?credits=1 (Codex credits-screen-v1): "תודות ורישיונות"
// in the parent window. The browser checks are in workout/island/tools/v25-16-browser.mjs (verification/v25-16).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const island = path.join(repo, 'workout/island');
const read = file => readFile(path.join(island, file), 'utf8');
const bytes = file => readFile(path.join(island, file));
const sha = buf => createHash('sha256').update(buf).digest('hex');
const diet = await import(pathToFileURL(path.join(island, 'minigames/asset-diet.mjs')).href);
const {decodeAsset} = await import(pathToFileURL(path.join(island, 'minigames/asset-diet-decode.mjs')).href);
const index = JSON.parse(await read('assets/asset-diet-v1/index.json'));
const ab = buf => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);

// ---- A: ?assetDiet=1 ------------------------------------------------------------------------------------------------------------
test('assetDiet: runtime copies are the Codex files (decoder, index, 22 packed files)', async () => {
  assert.equal(await read('minigames/asset-diet-decode.mjs'), await read('design/asset-diet-v1/tools/decode.mjs'));
  assert.equal(await read('assets/asset-diet-v1/index.json'), await read('design/asset-diet-v1/assets/index.json'));
  assert.equal(Object.keys(index).length, 22);
  for (const entry of Object.values(index)) {
    const packed = await bytes('assets/asset-diet-v1/' + entry.file);
    assert.ok(packed.equals(await bytes('design/asset-diet-v1/assets/' + entry.file)), entry.file);
    assert.equal(packed.length, entry.candidateBytes, entry.file);
  }
});

test('assetDiet: every packed file decodes to the original bytes (crowd: the documented Draco-free GLB)', async () => {
  const decoded = new Map();
  const source = async p => decoded.get(p) ?? decodeAsset(ab(await bytes('assets/asset-diet-v1/' + index[p].file)), index[p], source);
  let saved = 0;
  for (const [p, entry] of Object.entries(index)) {
    const out = Buffer.from(await decodeAsset(ab(await bytes('assets/asset-diet-v1/' + entry.file)), entry, source));
    decoded.set(p, ab(out));
    assert.equal(sha(out), entry.decodedSha256, p);
    const original = await bytes(p);
    if (p === 'design/hoops-v5/models/crowd.glb') assert.equal(out.subarray(0, 4).toString(), 'glTF');
    else assert.ok(out.equals(original), `${p} is byte identical`);
    saved += original.length - entry.candidateBytes;
  }
  assert.ok(saved > 18e6, `saved ${saved}`);
});

const fakeFetch = (files, log) => async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  log.push(url);
  const key = Object.keys(files).find(k => url.split('?')[0].endsWith(k));
  return key ? new Response(files[key]) : new Response('missing', {status: 404});
};

test('assetDiet: the wrapper serves listed paths, ignores the query for the lookup and falls back to the original request', async () => {
  const root = new URL('https://x.test/island/'), pack = new URL('https://x.test/island/assets/asset-diet-v1/');
  const p = 'assets/soccer-v11/clips.json', entry = index[p];
  const files = {[entry.file]: await bytes('assets/asset-diet-v1/' + entry.file), [p]: await bytes(p), 'other.json': '{"a":1}'};
  const log = [];
  const fetch = diet.createAssetDietFetch({fetch: fakeFetch(files, log), index, decode: decodeAsset, root, pack});
  const r = await fetch(new URL(p + '?v=x', root).href);
  assert.equal(r.status, 200);
  assert.equal(sha(Buffer.from(await r.arrayBuffer())), entry.decodedSha256);
  assert.match(log.at(-1), /assets\/asset-diet-v1\/07-clips\.bin\?v=/);
  assert.equal(fetch.stats.hits, 1);
  // a Request object (three.js FileLoader) is recognised too
  await fetch(new Request(new URL(p, root).href));
  assert.equal(fetch.stats.hits, 2);
  // not listed / other origin / not GET: untouched
  await fetch(new URL('other.json', root).href); assert.equal(log.at(-1), 'https://x.test/island/other.json');
  await fetch('https://y.test/island/' + p); assert.equal(log.at(-1), 'https://y.test/island/' + p);
  await fetch(new URL(p, root).href, {method: 'POST'}); assert.equal(log.at(-1), new URL(p, root).href);
  assert.equal(fetch.stats.hits, 2);
  // truncated packed file -> the original URL, bytes as before
  const cut = {...files, [entry.file]: files[entry.file].subarray(0, 1000)}, log2 = [];
  const f2 = diet.createAssetDietFetch({fetch: fakeFetch(cut, log2), index, decode: decodeAsset, root, pack});
  const r2 = await f2(new URL(p + '?v=y', root).href);
  assert.ok(Buffer.from(await r2.arrayBuffer()).equals(files[p]));
  assert.equal(log2.at(-1), new URL(p + '?v=y', root).href, 'the original URL with its query');
  assert.equal(f2.stats.fallbacks, 1);
  // hash mismatch -> original
  const bad = {...index, [p]: {...entry, decodedSha256: '0'.repeat(64)}}, log3 = [];
  const f3 = diet.createAssetDietFetch({fetch: fakeFetch(files, log3), index: bad, decode: decodeAsset, root, pack});
  assert.ok(Buffer.from(await (await f3(new URL(p, root).href)).arrayBuffer()).equals(files[p]));
  assert.match(f3.stats.errors[0], /mismatch/);
});

test('assetDiet: a paired file rebuilds from its verified base; a missing base falls back to the original', async () => {
  const root = new URL('https://x.test/island/'), pack = new URL('https://x.test/island/assets/asset-diet-v1/');
  const p = 'assets/racing-pit-v1/models/wheel_front_right.glb', base = index[p].anchor;
  const files = {[index[p].file]: await bytes('assets/asset-diet-v1/' + index[p].file), [index[base].file]: await bytes('assets/asset-diet-v1/' + index[base].file), [p]: await bytes(p)};
  const fetch = diet.createAssetDietFetch({fetch: fakeFetch(files, []), index, decode: decodeAsset, root, pack});
  assert.ok(Buffer.from(await (await fetch(new URL(p, root).href)).arrayBuffer()).equals(files[p]));
  assert.equal(fetch.stats.fallbacks, 0);
  const noBase = {...files}; delete noBase[index[base].file];
  const f2 = diet.createAssetDietFetch({fetch: fakeFetch(noBase, []), index, decode: decodeAsset, root, pack});
  assert.ok(Buffer.from(await (await f2(new URL(p, root).href)).arrayBuffer()).equals(files[p]));
  assert.equal(f2.stats.fallbacks, 1);
});

test('assetDiet: flag and capability gates; app.mjs imports the module only behind the flag', async () => {
  assert.equal(diet.assetDietEnabled(''), false);
  assert.equal(diet.assetDietEnabled('?assetDiet=0'), false);
  assert.equal(diet.assetDietEnabled('?assetDiet=1'), true);
  assert.equal(diet.assetDietCapable({}), false);
  assert.equal(diet.assetDietCapable({DecompressionStream: function () {}, crypto: {}}), false);
  assert.equal(await diet.installAssetDiet({location: {search: ''}, fetch: () => assert.fail('no request without the flag')}), null);
  assert.equal(await diet.installAssetDiet({location: {search: '?assetDiet=1'}, fetch: () => assert.fail('no request without the capability')}), null);
  assert.equal(diet.islandPath('https://x.test/island/a/b.json?v=1', new URL('https://x.test/island/')), 'a/b.json');
  assert.equal(diet.islandPath('https://x.test/other/a.json', new URL('https://x.test/island/')), null);
  const app = await read('app.mjs');
  assert.ok(app.includes("if(new URLSearchParams(location.search).get('assetDiet')==='1')await import('./minigames/asset-diet.mjs?v=island-v2-20261107-41').then(m=>m.installAssetDiet()).catch(()=>null);"));
  assert.equal(app.match(/asset-diet/g).length, 2, 'one comment and one gated import, no static import');
  for (const file of ['minigames/asset-diet.mjs', 'minigames/asset-diet-decode.mjs']) {
    const text = await read(file);
    assert.doesNotMatch(text, /(?:from|import\()\s*['"][^'"]*design\//);
  }
});

// ---- B: ?credits=1 ----------------------------------------------------------------------------------------------------------------
test('credits: runtime copies, scoped style and the parent window entry behind the flag', async () => {
  assert.equal(await read('ui/credits/credits.mjs'), await read('design/credits-screen-v1/credits.mjs'));
  assert.equal(await read('data/credits.json'), await read('design/credits-screen-v1/credits.json'));
  const css = await read('ui/credits/credits.css');
  for (const rule of css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map(r => r.trim()).filter(Boolean)) {
    const selector = rule.split('{')[0].trim();
    if (selector.startsWith('@media')) continue;
    for (const part of selector.split(',')) assert.match(part.trim(), /^\.island-credits\b/, part);
  }
  const iface = await read('ui/interface.mjs');
  assert.ok(iface.includes("    if (creditsEnabled()) addCreditsEntry(modal, controls); // v25.16: ?credits=1 only (ui/credits-entry.mjs)"));
  const entry = await import(pathToFileURL(path.join(island, 'ui/credits-entry.mjs')).href);
  assert.equal(entry.creditsEnabled(''), false);
  assert.equal(entry.creditsEnabled('?credits=0'), false);
  assert.equal(entry.creditsEnabled('?credits=1'), true);
  assert.equal(entry.addCreditsEntry({}, {}, {search: '', doc: {}}), null);
  const credits = JSON.parse(await read('data/credits.json'));
  assert.deepEqual(credits.map(c => c.name), ['Car Concept', 'Three.js', 'meshoptimizer', 'Draco', 'Heebo']);
  for (const text of [await read('ui/credits-entry.mjs'), await read('ui/credits/credits.mjs'), await read('data/credits.json')]) {
    assert.doesNotMatch(text, /[؀-ۿ]/, 'no Arabic');
    assert.doesNotMatch(text.replace(/!==|!=|!\w|!\(|!\[/g, ''), /[א-ת][^'"\n]*!/, 'no exclamation marks in Hebrew copy');
  }
});

// ---- release ------------------------------------------------------------------------------------------------------------------------
test('release: offline shell, public paths and the review packs kept out of Pages', async () => {
  const manifest = JSON.parse(await read('offline-manifest.json'));
  for (const file of ['minigames/asset-diet.mjs', 'minigames/asset-diet-decode.mjs', 'ui/credits-entry.mjs', 'ui/credits/credits.mjs', 'ui/credits/credits.css', 'data/credits.json'])
    assert.ok(manifest.shell.includes(file), file);
  assert.ok(!manifest.shell.some(f => f.startsWith('assets/asset-diet-v1/')), 'packed files are fetched only with the flag');
  const stage = await readFile(path.join(repo, '.github/scripts/stage-pages.py'), 'utf8');
  assert.match(stage, /\basset-diet-v1\b/);
  assert.match(stage, /\bcredits-screen-v1\b/);
  let listed;
  try { listed = execFileSync('python3', [path.join(repo, '.github/scripts/stage-pages.py'), '--list'], {cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}); }
  catch { return; } // no python3 or git index: covered by the Pages workflow
  const published = new Set(listed.split('\n'));
  for (const file of ['minigames/asset-diet.mjs', 'minigames/asset-diet-decode.mjs', 'assets/asset-diet-v1/index.json', ...Object.values(index).map(e => 'assets/asset-diet-v1/' + e.file), 'ui/credits-entry.mjs', 'ui/credits/credits.mjs', 'ui/credits/credits.css', 'data/credits.json'])
    assert.ok(published.has('workout/island/' + file), file);
  assert.ok(![...published].some(f => f.includes('/design/asset-diet-v1/') || f.includes('/design/credits-screen-v1/')));
  assert.equal(JSON.parse(await read('release.json')).version, 'island-v2-20261107-41');
});
