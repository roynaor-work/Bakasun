import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, readdir, stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const verification = join(root, 'verification');
const read = name => readFile(join(verification, name), 'utf8').then(JSON.parse);
const [manifest, measurements] = await Promise.all([read('manifest.json'), read('measurements.json')]);
assert.equal(manifest.length, 10);
assert.deepEqual(manifest.map(m => m.game), measurements.map(r => r.id));
const hash = data => createHash('sha256').update(data).digest('hex');
const mean = samples => samples.reduce((sum, ms) => sum + ms, 0) / samples.length;
const contrastFailures = [];
const timingFailures = [];

for (const [index, entry] of manifest.entries()) {
  const bytes = await readFile(join(verification, entry.file));
  const report = measurements[index];
  assert.equal(bytes.length, entry.bytes);
  assert.equal(hash(bytes), entry.sha256);
  assert.equal(entry.frames.length, 6);
  assert.equal(report.scenes.length, 6);
  assert.deepEqual(report.blocked, []);
  assert.deepEqual(report.csp, []);
  assert(!report.failure);
  for (const scene of report.scenes) {
    const name = `${report.id}:${scene.scene}`;
    assert.equal(entry.frames[scene.scene - 1].scene, scene.scene);
    assert(scene.report.metadata.baselineRestored, name);
    const {before, outline} = scene.report.levels;
    assert(before.samples.length >= 4 && outline.samples.length === before.samples.length, name);
    assert([...before.samples, ...outline.samples].every(ms => Number.isFinite(ms) && ms > 0), name);
    if ((outline.metrics.edge?.p10 ?? 0) < 3) contrastFailures.push(name);
    if (mean(outline.samples) / mean(before.samples) > 1.15) timingFailures.push(name);
  }
}

const paths = [];
async function collect(dir) {
  for (const entry of await readdir(dir, {withFileTypes: true})) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await collect(path);
    else {
      assert(entry.isFile(), path);
      paths.push(path);
    }
  }
}
await collect(root);
const totalBytes = (await Promise.all(paths.map(path => stat(path)))).reduce((sum, file) => sum + file.size, 0);
assert(paths.length <= 60, `${paths.length} files`);
assert(totalBytes <= 10_000_000, `${totalBytes} bytes`);
for (const path of paths.filter(path => /\.(?:md|html)$/.test(path))) {
  const content = await readFile(path, 'utf8');
  assert(!/\p{Script=Arabic}/u.test(content), path);
  assert(!/[\p{Script=Hebrew}][^\r\n]*!/u.test(content), path);
}
console.log(JSON.stringify({files: paths.length, totalBytes, scenes: 60, contrastFailures, timingFailures}, null, 2));
