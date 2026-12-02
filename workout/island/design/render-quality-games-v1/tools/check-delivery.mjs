import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdir, readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';

const root = new URL('../', import.meta.url);
const dir = 'workout/island/design/render-quality-games-v1/';
const base = '54a94b1c17751b88581f8c91a0cc8697e1498e49';
const changed = execFileSync('git', ['diff', '--name-status', base], {encoding: 'utf8'}).trim().split('\n');
assert.ok(changed.every(row => row.startsWith('A\t' + dir)));
const paths = (await readdir(root, {recursive: true, withFileTypes: true})).filter(entry => entry.isFile());
assert.ok(paths.length <= 80);
let bytes = 0;
for (const path of paths) {
  const contents = await readFile(path.parentPath + '/' + path.name);
  bytes += contents.length;
  if (/\.(md|html|mjs|css|py)$/u.test(path.name)) {
    const decoded = contents.toString('utf8');
    assert.ok(!/\p{Script=Arabic}/u.test(decoded), path.name);
    assert.ok(!/[\p{Script=Hebrew}][^\n]{0,150}\u0021(?=\s|$)/u.test(decoded), path.name);
  }
}
assert.ok(bytes <= 12_000_000);
const manifest = JSON.parse(await readFile(new URL('verification/manifest.json', root), 'utf8'));
assert.equal(manifest.games.length, 8);
for (const game of manifest.games) {
  assert.equal(game.scenes, 6, game.id);
  assert.equal(game.distinctBefore, 6, game.id);
  const contents = await readFile(new URL('verification/' + game.pairs, root));
  assert.equal(createHash('sha256').update(contents).digest('hex'), game.sha256);
  assert.equal(game.frames.length, game.scenes * 2);
  assert.equal(game.bytes, contents.length);
}
console.log(JSON.stringify({files: paths.length, bytes, pairs: manifest.games.reduce((sum, game) => sum + game.scenes, 0)}));
