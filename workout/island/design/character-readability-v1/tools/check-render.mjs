import assert from 'node:assert/strict';
import {islandChromium, serveIsland} from '../../../../../tests/helpers/island-browser.mjs';

assert(!process.env.ISLAND_URL);
const server = await serveIsland('/workout/island/');
const origin = new URL(server.url).origin;
const chromium = await islandChromium();
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--js-flags=--no-expose-wasm'],
  });
  const page = await browser.newPage({serviceWorkers: 'block'});
  await page.addInitScript(() => Object.defineProperty(globalThis, 'WebAssembly', {value: undefined}));
  const blocked = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || /\.wasm$/i.test(url.pathname)) {
      blocked.push(url.pathname);
      await route.abort();
    } else if (url.pathname.endsWith('/readability-check.html')) {
      await route.fulfill({
        contentType: 'text/html',
        headers: {'content-security-policy': server.csp},
        body: '<!doctype html><html lang="en"><title>Local render fixture</title><link rel="icon" href="data:,"></html>',
      });
    } else await route.continue();
  });
  await page.goto(server.url + 'readability-check.html');
  const results = await page.evaluate(async () => {
    const T = await import('./vendor/three.module.js');
    const {createCharacterReadability} = await import('./design/character-readability-v1/readability.mjs');
    const renderer = new T.WebGLRenderer();
    const gl = renderer.getContext();
    const scene = new T.Scene();
    scene.background = new T.Color(0x40546a);
    const camera = new T.OrthographicCamera(-2, 2, 2, -2, .1, 15);
    camera.position.z = 5;
    const focus = new T.Mesh(new T.BoxGeometry(1.7, 1.7, .2), new T.MeshBasicMaterial({color: 0x6e8597}));
    scene.add(focus);
    const front = new T.Mesh(new T.PlaneGeometry(1.3, 3), new T.MeshBasicMaterial({color: 0x333333}));
    front.position.set(.65, 0, 1);
    scene.add(front);
    const adapter = createCharacterReadability({three: T, renderer});
    const draw = (active, enabled) => {
      if (active) adapter.render(scene, camera, enabled ? focus : null);
      else renderer.render(scene, camera);
      const {width, height} = renderer.domElement;
      const bytes = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      return bytes;
    };
    const results = [];
    for (const [width, height, dpr] of [[96, 80, 1], [148, 116, 1.5]]) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      const before = draw(false);
      const after = draw(true, true);
      const restored = draw(true, false);
      const pixelWidth = renderer.domElement.width;
      let changed = 0, paintedThroughOccluder = 0;
      for (let pixel = 0; pixel < before.length / 4; pixel++) {
        const i = pixel * 4;
        if (before[i] === after[i] && before[i + 1] === after[i + 1] && before[i + 2] === after[i + 2]) continue;
        changed++;
        const x = pixel % pixelWidth;
        if (x >= pixelWidth * .52 && x <= pixelWidth * .8) paintedThroughOccluder++;
      }
      results.push({changed, paintedThroughOccluder, restored: before.every((n, i) => n === restored[i])});
    }
    const beforeDispose = draw(false);
    adapter.dispose();
    const afterDispose = draw(true, true);
    renderer.dispose();
    return {results, disposed: beforeDispose.every((value, index) => value === afterDispose[index]), wasm: typeof WebAssembly};
  });
  for (const result of results.results) {
    assert(result.changed > 0);
    assert.equal(result.paintedThroughOccluder, 0);
    assert.equal(result.restored, true);
  }
  assert(results.disposed);
  assert.equal(results.wasm, 'undefined');
  assert.deepEqual(blocked, []);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(results));
} finally {
  await browser?.close();
  await server.close();
}
