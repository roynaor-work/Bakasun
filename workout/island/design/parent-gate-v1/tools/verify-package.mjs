import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const base = '54a94b1c17751b88581f8c91a0cc8697e1498e49';
const prefix = 'workout/island/design/parent-gate-v1/';
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const pack = fileURLToPath(new URL('../', import.meta.url));
function walk(dir) { return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(resolve(dir, e.name)) : [resolve(dir, e.name)]); }
const paths = walk(pack), bytes = paths.reduce((n, p) => n + statSync(p).size, 0);
// Reserve room for this report itself, which is generated after the budget check.
assert.ok(paths.length + (paths.some(p => p.endsWith('/package.json')) ? 0 : 1) <= 40, '40-file budget');
assert.ok(bytes + 16384 <= 3000000, '3MB decimal budget with report headroom');
const changes = execFileSync('git', ['diff', '--name-status', '--no-renames', base], { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
assert.ok(changes.every(row => row.startsWith('A\t' + prefix)), 'only additions below the authorized path');
const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
assert.ok(dirty.every(row => row.slice(3).startsWith(prefix)), 'no outside edits or new files');
const baseline = execFileSync('git', ['ls-tree', '-r', '--name-only', base, '--', prefix], { cwd: root, encoding: 'utf8' });
assert.equal(baseline, '', 'pack does not replace an existing base file');
for (const path of paths) {
  assert.ok(!path.endsWith('.wasm'), 'no WASM');
  if (/\.(mjs|html|css|md|json|tap)$/.test(path)) assert.ok(!/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/u.test(readFileSync(path, 'utf8')), `no Arabic script: ${path}`);
  if (path.endsWith('.mjs')) assert.equal(spawnSync(process.execPath, ['--check', path]).status, 0, `module syntax ${path}`);
}
const runtime = ['parent-gate.mjs', 'metrics.mjs', 'icons.mjs', 'preview.mjs'];
for (const name of runtime) {
  const source = readFileSync(resolve(pack, name), 'utf8');
  assert.ok(!/\b(?:fetch|XMLHttpRequest|WebSocket|WebAssembly|sendBeacon|localStorage|indexedDB)\s*[.(]|navigator\.(?:share|mediaDevices)/.test(source), 'runtime has no network, storage or media access');
  for (const m of source.matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)) assert.ok(m[1].startsWith('./'), 'local ESM imports only');
}
for (const name of ['preview.html', 'parents.html']) {
  const source = readFileSync(resolve(pack, name), 'utf8');
  assert.ok(source.includes("connect-src 'none'"), 'CSP blocks network APIs');
  assert.ok(!/<a\b|https?:\/\//i.test(source), 'no external links or services in HTML');
}
const output = resolve(pack, 'verification/package.json');
writeFileSync(output, JSON.stringify({ base, status: 'passed', addedFilesOnly: true, outsideChanges: 0, fileCount: paths.length + (paths.includes(output) ? 0 : 1), bytesBeforeThisReport: bytes, ceilingBytes: 3000000, runtimeNoNetworkOrStorage: true, moduleSyntax: 'passed', files: paths.map(p => relative(pack, p)).sort() }, null, 2) + '\n');
console.log(`package passed: ${paths.length} existing files, ${bytes} bytes before report`);
