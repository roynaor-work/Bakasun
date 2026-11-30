import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const read = async name => JSON.parse(await readFile(new URL('../verification/' + name, import.meta.url)));
const runtime = process.argv[2] ? JSON.parse(await readFile(pathToFileURL(process.argv[2]))) : await read('runtime.json');
const assets = await read('assets.json');
const opportunities = await read('opportunities.json');
const names = ['city','soccer','hoops','alpine','tennis','racing','naval','fire','alien','boar'];
const p95 = values => [...values].sort((a, b) => a - b)[Math.ceil(.95 * values.length) - 1];

assert.equal(runtime.base, '6806a715a5507a62b6e07193e89c91b2519187be');
assert.deepEqual(runtime.viewport, {width: 844, height: 390});
assert(runtime.flags.includes('--use-angle=swiftshader'));
assert(runtime.flags.includes('--use-gl=angle'));
for (const name of names) assert(runtime.runs.some(row => row.scene === name && row.summary), 'Missing measurement: ' + name);

for (const row of runtime.runs) {
  const {environment, frames, load, scene, summary} = row;
  assert.deepEqual([environment.width, environment.height, environment.dpr, environment.tier.tier], [844, 390, 1, 'low']);
  assert.equal(environment.wasm, 'undefined');
  assert.deepEqual(row.external, []);
  assert.deepEqual(row.missing, []);
  assert(!row.served.some(path => /(?:\.wasm|draco_wasm_wrapper\.js|meshopt_decoder\.module\.js)$/i.test(path)));
  if (row.failure) {
    assert.equal(scene, 'hoopsDefault');
    assert.match(row.failure, /Basketball Draco requires WebAssembly/);
    assert(load.failureMs > 0);
    continue;
  }
  assert(load.firstDrawMs > 0 && load.readyMs > 0);
  assert(frames.length >= 5);
  assert.equal(summary.frames, frames.length);
  assert.deepEqual(row.unknownFormats, []);
  assert(row.contexts.some(gl => /SwiftShader/i.test(gl.renderer)), 'Missing renderer: ' + scene);
  if (['naval', 'fire', 'alien'].includes(scene)) assert(row.contexts.some(gl => gl.composited), 'Missing composited WebGL: ' + scene);
  assert(summary.modes.WebGL > 0, 'Missing WebGL: ' + scene);
  for (const frame of frames) {
    assert(frame.triangles >= frame.offscreenTriangles);
    assert(frame.calls >= frame.offscreenCalls);
    assert(frame.textureBytes >= 0 && Number.isFinite(frame.textureBytes));
  }
  assert.equal(summary.stats.triangles.p95, p95(frames.map(frame => frame.triangles)));
  assert.equal(summary.stats.calls.p95, p95(frames.map(frame => frame.calls)));
  assert.equal(summary.stats.textureBytes.max, Math.max(...frames.map(frame => frame.textureBytes)));
  const seconds = (frames.at(-1).stamp - frames[0].stamp) / 1000;
  assert(Math.abs(summary.relativeFps - (frames.length - 1) / seconds) < 1e-9);
}

assert.deepEqual(assets.mismatches, []);
assert.equal(assets.total.bytes, 116832413);
assert(opportunities.resizeSavedBytes > 0);
assert(opportunities.simplify.savedTriangles > 0);
console.log(JSON.stringify({scenes: names.length, runs: runtime.runs.length, assetPaths: assets.total.files,
  assetBytes: assets.total.bytes, checkedFrames: runtime.runs.reduce((count, row) => count + (row.frames?.length ?? 0), 0)}));
