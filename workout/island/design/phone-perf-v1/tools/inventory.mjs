import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../../../../', import.meta.url));
const root = path.join(repo, 'workout', 'island');
const output = new URL('../verification/', import.meta.url);
const round = bytes => +(bytes / 2 ** 20).toFixed(3);
const readJSON = async url => JSON.parse(await readFile(url, 'utf8'));
const manifest = await readJSON(path.join(root, 'offline-manifest.json'));
const listed = Object.entries(manifest.files);
const actual = new Map();

const types = {
  font: /\.(?:woff2?|ttf|otf|eot)$/i,
  model: /\.(?:glb|gltf|fbx|obj|dae|stl|bin)$/i,
  audio: /\.(?:wav|ogg|opus|aac|m4a|mp3|flac)$/i,
  video: /\.(?:mp4|webm|mov)$/i,
  texture: /(?:textures?\/.*|(?:texture|normal|albedo|roughness|atlas)[^/]*)\.(?:png|jpe?g|webp|ktx2?|avif)$/i,
  image: /\.(?:avif|gif|jpe?g|png|svg|webp|ico|ktx2?|dds|bmp)$/i,
};

async function walk(dir) {
  for (const entry of await readdir(path.join(root, dir), { withFileTypes: true })) {
    const file = dir + '/' + entry.name;
    if (entry.isDirectory()) await walk(file);
    else if (entry.isFile()) actual.set(file, (await stat(path.join(root, file))).size);
  }
}

function add(map, key, value) {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
}

const screenPaths = new Map();
const allRoutes = new Map();
const incomplete = new Map();
function observe(name, absolute) {
  if (!absolute.startsWith('workout/island/')) return;
  const p = absolute.slice('workout/island/'.length);
  if (!allRoutes.has(name)) allRoutes.set(name, new Set());
  if (!screenPaths.has(p)) screenPaths.set(p, new Set());
  screenPaths.get(p).add(name);
  allRoutes.get(name).add(p);
}

for (const file of ['routes.json', 'performance.json']) {
  try {
    const data = await readJSON(new URL(file, output));
    for (const sample of data.samples) {
      if (sample.error) {
        for (const p of sample.assets?.assetPaths ?? []) add(incomplete, sample.scene, p);
        continue;
      }
      for (const [name, value] of [['hub', sample.hub], [sample.scene, sample.assets]]) {
        for (const absolute of value?.assetPaths ?? []) observe(name, absolute);
      }
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
for (const [scene, paths] of incomplete) {
  if (scene === 'hub') continue;
  for (const p of paths) {
    if (!allRoutes.get('hub')?.has(p.slice('workout/island/'.length))) observe(scene + ':partial', p);
  }
}

await walk('assets');
for (const p of new Set([...listed.map(([p]) => p), ...screenPaths.keys()])) {
  const file = path.join(root, p || 'index.html');
  if (!actual.has(p) && existsSync(file)) actual.set(p, (await stat(file)).size);
}

const core = new Set(manifest.core), shell = new Set(manifest.shell);
const packs = new Map();
for (const [game, paths] of Object.entries(manifest.games)) {
  for (const p of new Set(paths)) add(packs, p, game);
}
const embedded = [];
const screenPatterns = {
  splash:/^assets\/boot\//,
  'city-map':/^assets\/(?:models\/city|city-buildings-v2|city-progression-v1|ultra-hub)\//,
  'game-instructions':/^assets\/how-to-v1\//,
  'game-transitions':/^assets\/game-transitions-v1\//,
  'game-hud':/^assets\/ui-icons-v2\//,
  'learning':/^assets\/(?:learning-v[23]|logic-puzzles-v1)\//,
  'progress-board':/^assets\/progress-board-v1\//,
  'sticker-album':/^assets\/sticker-album-v1\//,
  'wardrobe':/^assets\/avatar-wardrobe-v1\//,
  'upgrade-offer':/^assets\/upgrade-offer\//,
};
const format = p => Object.entries(types).find(([, pattern]) => pattern.test(p))?.[0];
const assets = [];
const byHash = new Map();

for (const p of new Set([...actual.keys(), ...Object.keys(manifest.files), ...screenPaths.keys()])) {
  const kind = format(p);
  if (!kind) continue;
  const size = actual.get(p) ?? null;
  const listedBytes = manifest.files[p]?.[1] ?? null;
  const row = { path:p, kind, bytes:size, listedBytes, core:core.has(p), shell:shell.has(p),
    games:packs.get(p) ?? [], screens:[...screenPaths.get(p) ?? []].sort(),
    candidates:Object.keys(screenPatterns).filter(name=>screenPatterns[name].test(p)) };
  assets.push(row);
  if (size === null) continue;
  const data = await readFile(path.join(root, p));
  if (listedBytes !== null) {
    const hash = createHash('sha256').update(data).digest('hex');
    add(byHash, hash + ' ' + path.extname(p).toLowerCase(), row);
  }
  if (!p.endsWith('.glb') || data.length < 20 || data.toString('ascii', 0, 4) !== 'glTF') continue;
  const jsonBytes = data.readUInt32LE(12);
  if (data.readUInt32LE(16) !== 0x4e4f534a || 20 + jsonBytes > data.length) continue;
  const gltf = JSON.parse(data.toString('utf8', 20, 20 + jsonBytes).trim());
  for (const [i, image] of (gltf.images ?? []).entries()) {
    let bytes = null, placement = '';
    if (Number.isInteger(image.bufferView)) {
      bytes = gltf.bufferViews?.[image.bufferView]?.byteLength ?? null;
      placement = 'bufferView';
    } else if (image.uri?.startsWith('data:') && image.uri.includes(';base64,')) {
      bytes = Buffer.from(image.uri.split(',', 2)[1], 'base64').length;
      placement = 'data URI';
    } else if (image.uri) {
      placement = 'reference';
    }
    embedded.push([p, i, image.mimeType ?? '', bytes, placement, image.name ?? '']);
  }
}

assets.sort((a, b) => (b.bytes ?? b.listedBytes ?? -1) - (a.bytes ?? a.listedBytes ?? -1) || a.path.localeCompare(b.path));
const listedAssets = assets.filter(x => x.listedBytes !== null);
const meta = (paths, bytesOf = p => manifest.files[p]?.[1] ?? 0) => {
  const unique = new Set(paths);
  return { files: unique.size, bytes:[...unique].reduce((n, p) => n + bytesOf(p), 0) };
};
const networkAssets = p => actual.get(p) ?? manifest.files[p]?.[1] ?? 0;
const groups = Object.fromEntries(Object.entries(manifest.games).map(([name, paths]) => [name, {
  ...meta(paths), inventory:meta(paths.filter(format)), exclusive:meta(paths.filter(p => packs.get(p)?.length === 1 && !core.has(p) && !shell.has(p))),
}]));
const rootWorker = await readFile(path.join(repo, 'sw.js'), 'utf8');
const rootPaths = [...rootWorker.match(/const FILES = \[([\s\S]*?)\];/)?.[1].matchAll(/'\.\/([^']*)'/g) ?? []]
  .map(([, p]) => p);
const rootSizes = new Map();
for (const p of rootPaths) rootSizes.set(p, (await stat(path.join(repo, p || 'index.html'))).size);
const duplicateGroups = [...byHash.values()].filter(v => v.length > 1).map(v => ({
  paths:v.map(r => r.path), bytesPerFile:v[0].bytes, redundantBytes:(v.length - 1)*v[0].bytes,
})).sort((a, b) => b.redundantBytes - a.redundantBytes);
const lengths = listed.filter(([p, [,bytes]]) => actual.get(p) !== bytes).map(([p, [,bytes]]) =>
  ({path:p, manifest:bytes, disk:actual.get(p) ?? null}));
const summary = {
  rootWorker:{name:rootWorker.match(/const CACHE = '([^']+)'/)[1], ...meta(rootPaths, p => rootSizes.get(p))},
  manifests:{
    shell:meta(manifest.shell), core:meta(manifest.core), shellAndCore:meta([...shell, ...core]),
    games:meta([...packs.keys()]), all:meta(listed.map(([p]) => p)), manifestFileBytes:actual.get('offline-manifest.json') ?? (await stat(path.join(root, 'offline-manifest.json'))).size,
    bodyWithWasmExcluded:meta(listed.map(([p])=>p).filter(p=>!p.endsWith('.wasm'))),
    unlistedShellPaths:[...shell].filter(p => !manifest.files[p]), lengths,
  },
  assets:meta(assets.filter(a => a.bytes !== null).map(a => a.path), networkAssets),
  listedAssetTypes:Object.fromEntries(Object.keys(types).map(kind=>[kind, meta(listedAssets.filter(a=>a.kind===kind).map(a=>a.path))])),
  groups,
  indexedScreens:Object.fromEntries([...allRoutes].map(([name, paths])=>[name,{
    ...meta(paths, networkAssets), missing:[...paths].filter(p=>!actual.has(p)),
  }])),
  inferredScreens:Object.fromEntries(Object.keys(screenPatterns).map(name=>[name,
    meta(assets.filter(a=>a.candidates.includes(name)).map(a=>a.path),networkAssets)])),
  duplicateGroups:duplicateGroups.length,
  duplicateBytes:duplicateGroups.reduce((n,v)=>n+v.redundantBytes,0),
  largestDuplicates:duplicateGroups.slice(0,20),
  embeddedImages:embedded.length,
  embeddedBytes:embedded.reduce((n,row)=>n+(row[3] ?? 0),0),
  top20:assets.filter(a=>a.bytes!==null).slice(0,20),
  top20Offline:listedAssets.slice(0,20),
};
const tsv = rows => rows.map(row => row.map(value => String(value ?? '').replace(/[\t\r\n]/g, ' ').trim() || '-')
  .join('\t')).join('\n') + '\n';
await mkdir(output,{recursive:true});
await writeFile(new URL('inventory.tsv', output), tsv([
  ['path relative to Island','kind','disk bytes','manifest bytes','core','shell','manifest games','observed screens','screen inferred from directory'],
  ...assets.map(x=>[x.path,x.kind,x.bytes,x.listedBytes,+x.core,+x.shell,x.games.join(' '),x.screens.join(' '),x.candidates.join(' ')]),
]));
await writeFile(new URL('embedded-textures.tsv', output), tsv([
  ['container','image index','mime','embedded bytes','storage','name'], ...embedded,
]));
await writeFile(new URL('inventory-summary.json', output), JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({
  root:summary.rootWorker, allMiB:round(summary.manifests.all.bytes), files:summary.manifests.all.files,
  measuredAssets:summary.assets.files, mismatches:lengths.length, exactDuplicateMiB:round(summary.duplicateBytes),
}));
