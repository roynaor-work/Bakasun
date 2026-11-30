import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const island = new URL('../../../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('offline-manifest.json', island)));
assert.equal(manifest.schema, 2);
const unique = items => [...new Set(items)];
const asset = path => /^(assets|design)\//.test(path) && !/\.(?:m?js|css|html|md)$/i.test(path);
const bytes = paths => paths.reduce((sum, path) => sum + (manifest.files[path]?.[1] ?? 0), 0);
const report = paths => ({
  files: paths.length, bytes: bytes(paths), assets: paths.filter(asset).length, assetBytes: bytes(paths.filter(asset))
});
const coreShell = unique([...manifest.core, ...manifest.shell]);
const all = unique([...coreShell, ...Object.values(manifest.games).flat()]);
const buckets = {...manifest.games, alpineAll: unique([...manifest.games.alpine, ...manifest.games.alpineLeague, ...manifest.games.alpineRunner])};
const groups = new Map();
const missingInventory = [];
const mismatches = [];
for (const path of all) {
  const data = await readFile(new URL(path || 'index.html', island));
  const hash = createHash('sha256').update(data).digest('hex');
  const entry = manifest.files[path];
  if (!entry) missingInventory.push({path, diskBytes: data.length});
  else if (data.length !== entry[1] || !hash.startsWith(entry[0])) mismatches.push({path, expected: entry, actualBytes: data.length, actualSha256: hash});
  if (!asset(path)) continue;
  if (!groups.has(hash)) groups.set(hash, {hash, bytes: data.length, paths: []});
  groups.get(hash).paths.push(path);
}
const duplicates = [...groups.values()].filter(group => group.paths.length > 1).map(group => ({
  ...group, redundantBytes: (group.paths.length - 1) * group.bytes
})).sort((a, b) => b.redundantBytes - a.redundantBytes);
const output = {
  total: report(all), core: report(unique(manifest.core)), shell: report(unique(manifest.shell)), shared: report(coreShell),
  packs: Object.fromEntries(Object.entries(buckets).map(([id, paths]) => [id, {
    ...report(unique(paths)), incrementalBytes: bytes(unique(paths).filter(path => !coreShell.includes(path)))
  }])),
  missingInventory, mismatches, duplicates,
  totalRedundantBytes: duplicates.reduce((sum, group) => sum + group.redundantBytes, 0)
};
const destination = process.argv[2] ? pathToFileURL(process.argv[2]) : new URL('../verification/assets.json', import.meta.url);
await mkdir(dirname(fileURLToPath(destination)), {recursive: true});
await writeFile(destination, JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({total: output.total, packs: output.packs, missingInventory, mismatches: mismatches.length}));
if (mismatches.length) process.exitCode = 1;
