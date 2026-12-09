// v25.19: the store `slim` build (store/scripts/build-web.mjs --slim) keeps the 21 files the island requests on its default path
// that offline-manifest.json does not list (Codex licence-replacements-v1, SLIM-WEBVIEW-V41.md: all 21 were 404 in a slim WebView).
// Tooling only: the live site and its offline cache do not read store/slim-include.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {slimKeep, readSlimInclude, missingIncludes, SLIM_INCLUDE_FILE} from '../store/scripts/lib/slim.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const island = path.join(repo, 'workout/island');
const manifest = JSON.parse(fs.readFileSync(path.join(island, 'offline-manifest.json'), 'utf8'));
const listed = new Set([...manifest.core, ...manifest.shell, ...Object.values(manifest.games).flat()]);
const THE_21 = ['assets/alien-v13/player-ship.glb', 'assets/audio/g6d/metal.ogg', 'assets/icons/shell-share.svg', 'design/screens/intro/soccer.svg',
  ...Array.from({length: 8}, (_, i) => ['shirt', 'shorts'].map(part => `design/screens/kits/soccer/0${i + 1}-${part}.svg`)).flat(), 'minigames/boar-island/fonts/Heebo.ttf'];

test('slim include: the 21 paths of the WebView check, each a real island file', () => {
  const include = readSlimInclude();
  assert.equal(SLIM_INCLUDE_FILE, path.join(repo, 'store/slim-include.json'));
  assert.deepEqual([...include].sort(), [...THE_21].sort());
  assert.deepEqual(missingIncludes(island, include), []);
  assert.deepEqual(missingIncludes(island, ['assets/no-such-file.glb']), ['assets/no-such-file.glb'], 'a renamed file fails the build');
});

test('slim keep: the manifest, the entry files and the include list; without the list the 21 are dropped (the old behaviour)', () => {
  const include = readSlimInclude();
  const before = slimKeep(manifest), after = slimKeep(manifest, include);
  for (const rel of THE_21) { assert.equal(before.has(rel), listed.has(rel), rel); assert.equal(after.has(rel), true, rel); }
  for (const rel of listed) if (rel) assert.equal(after.has(rel), true, rel);
  for (const rel of ['index.html', 'manifest.webmanifest', 'release.json', 'release.mjs', 'offline-manifest.json', 'credits.html']) assert.equal(after.has(rel), true, rel);
  assert.equal(after.size - before.size, THE_21.filter(rel => !listed.has(rel)).length);
});

test('slim include: every path is published by Pages (stage-pages.py), so the build can keep it', (t) => {
  let out;
  try { out = execFileSync('python3', [path.join(repo, '.github/scripts/stage-pages.py'), '--list'], {cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}); }
  catch { t.skip('stage-pages.py --list unavailable'); return; }
  const pages = new Set(out.split('\n'));
  for (const rel of readSlimInclude()) assert.ok(pages.has('workout/island/' + rel), rel);
});

test('build-web: --slim reads the include list and fails on a missing file; the web runtime does not read it', () => {
  const src = fs.readFileSync(path.join(repo, 'store/scripts/build-web.mjs'), 'utf8');
  assert.match(src, /import \{ slimKeep, readSlimInclude, missingIncludes \} from '\.\/lib\/slim\.mjs';/);
  assert.match(src, /const include = readSlimInclude\(\);\s*const missing = missingIncludes\(root, include\);\s*if \(missing\.length\) throw new Error/);
  assert.match(src, /const keep = slimKeep\(manifest, include\);/);
  for (const file of ['offline-sw.js', 'ui/offline.mjs', 'app.mjs']) assert.doesNotMatch(fs.readFileSync(path.join(island, file), 'utf8'), /slim-include/, file);
});
