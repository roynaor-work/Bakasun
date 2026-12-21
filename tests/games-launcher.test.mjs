import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const base = new URL('../workout/games/', import.meta.url);
const get = name => readFile(new URL(name, base), 'utf8');
const start = new URL('https://example.org/Bakasun/workout/games/?gamesHome=1');

test('the games icon launches only its own opt-in address', async () => {
  const page = await get('index.html');
  assert.match(page, /rel="manifest" href="games.webmanifest"/);
  assert.match(page, /rel="apple-touch-icon" sizes="180x180" href="icons\/pad-180.png"/);
  const manifest = JSON.parse(await get('games.webmanifest'));
  assert.equal(new URL(manifest.start_url, start).href, start.href);
  assert.equal(new URL(manifest.scope, start).pathname, start.pathname);
  assert.equal(new URL(manifest.id, start.origin).pathname, start.pathname);
  assert.equal(manifest.display, 'standalone');
  for (const {src, sizes} of [...manifest.icons,{src:'icons/pad-180.png',sizes:'180x180'}]) {
    const png = await readFile(new URL(src, base));
    assert.equal(png.readUInt32BE(0), 0x89504e47);
    assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20), sizes);
  }
  const boot = await get('design/games-home-v1/quick.mjs');
  assert.match(boot,/getAll\('gamesHome'\)\.at\(-1\)!=='1'\)location\.replace/);
  assert.equal(new URL('../../../island/', new URL('design/games-home-v1/quick.mjs',start)).pathname, '/Bakasun/workout/island/');
  assert.doesNotMatch(boot, /serviceWorker\.register/);
  assert.doesNotMatch(await get('../island/index.html'),/gamesHome|games\.webmanifest/);
});

test('the games engine and embedded campaign keep their own save keys', async () => {
  const source = await get('design/games-home-v1/model.mjs');
  assert.match(source, /'island\.gamesHome\.v1'/);
  assert.match(source, /'island\.gamesHome\.' \+ key/);
  assert.match(await get('minigames/boar-island/game.js'), /SAVE_KEY='island\.gamesHome\.boar-island-v1'/);
  assert.match(await get('design/games-home-v1/start.mjs'), /createEngine\(data, \{storage, gamesHome:true\}\)/);
});

test('the embedded game retry button works with the site script policy', async () => {
  const html = await get('minigames/boar-island/index.html');
  assert.doesNotMatch(html, /\sonclick\s*=/i);
  assert.match(html, /id="reload-game"/);
  assert.match(await get('minigames/boar-island/game.js'), /\$\('reload-game'\)\.addEventListener\('click'/);
});
