import {execFile, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {extname} from 'node:path';
import {promisify} from 'node:util';

const git = promisify(execFile);
export const PREFIX = '/workout/island/';
export const CURRENT = 'island-v2-20261107-30';
export const OLDER = 'island-v2-20261107-29';
export const REVISIONS = {
  [CURRENT]: 'c59996e92114cbe2f5d1d7dae6c311126e6bef71',
  [OLDER]: '6806a715a5507a62b6e07193e89c91b2519187be',
};
export const sha = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2', '.glb': 'model/gltf-binary',
};
const excluded = name => /\.wasm$/i.test(name) || name.startsWith('vendor/draco/');
const inScope = name => name !== '' && !name.startsWith('design/offline-robustness-v1/');

export async function sources(cwd) {
  const trees = new Map();
  const child = spawn('git', ['cat-file', '--batch'], {cwd, stdio: ['pipe', 'pipe', 'inherit']});
  const chunks = child.stdout[Symbol.asyncIterator]();
  let remaining = Buffer.alloc(0);
  let queued = Promise.resolve();
  const memo = new Map();
  async function fill() {
    const {value, done} = await chunks.next();
    if (done) throw Error('git cat-file closed its output');
    remaining = Buffer.concat([remaining, value]);
  }
  async function readBlob(oid) {
    child.stdin.write(oid + '\n');
    while (remaining.indexOf(10) < 0) await fill();
    const newline = remaining.indexOf(10);
    const [, type, size] = remaining.subarray(0, newline).toString().split(' ');
    if (type !== 'blob') throw Error('Missing Git blob ' + oid);
    remaining = remaining.subarray(newline + 1);
    const result = Buffer.alloc(Number(size));
    let offset = 0;
    while (offset < result.length + 1) {
      if (!remaining.length) await fill();
      const take = Math.min(remaining.length, result.length + 1 - offset);
      remaining.copy(result, offset, 0, Math.min(take, result.length - offset));
      offset += take;
      remaining = remaining.subarray(take);
    }
    return result;
  }
  function blob(oid) {
    if (memo.has(oid)) return memo.get(oid);
    const read = queued.then(() => readBlob(oid));
    queued = read.catch(() => {});
    memo.set(oid, read);
    read.then(bytes => { if (bytes.length > 1024 * 1024) memo.delete(oid); }, () => memo.delete(oid));
    return read;
  }
  try {
    await Promise.all(Object.entries(REVISIONS).map(async ([version, revision]) => {
      const {stdout} = await git('git', ['ls-tree', '-rz', revision, '--', 'workout/island'], {cwd, maxBuffer: 16 * 1024 * 1024});
      const files = new Map(stdout.split('\0').filter(Boolean).map(line => {
        const [meta, name] = line.split('\t');
        return [name.slice(PREFIX.length - 1), meta.split(' ')[2]];
      }));
      trees.set(version, files);
      const release = JSON.parse(await blob(files.get('release.json')));
      if (release.version !== version) throw Error('Unexpected release for ' + revision);
    }));
  } catch (error) {
    child.stdin.end();
    throw error;
  }
  return {
    read(version, name) {
      const oid = trees.get(version)?.get(name);
      return oid ? blob(oid) : null;
    },
    close: () => child.stdin.end(),
  };
}

function send(res, req, bytes, contentType) {
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'no-store');
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  if (range) {
    const start = Number(range[1]);
    if (start >= bytes.length) {
      res.writeHead(416, {'Content-Range': 'bytes */' + bytes.length}).end();
      return;
    }
    const end = Math.min(range[2] ? Number(range[2]) : bytes.length - 1, bytes.length - 1);
    if (end < start) {
      res.writeHead(416, {'Content-Range': 'bytes */' + bytes.length}).end();
      return;
    }
    res.writeHead(206, {'Content-Range': `bytes ${start}-${end}/${bytes.length}`, 'Content-Length': end + 1 - start});
    res.end(bytes.subarray(start, end + 1));
    return;
  }
  res.writeHead(200, {'Content-Length': bytes.length});
  res.end(bytes);
}

export async function serve(source, version) {
  let live = version;
  let fault = () => null;
  let disconnected = false;
  const events = [];
  const held = new Map();
  const manifests = new Map();
  const edits = new Map();
  for (const release of Object.keys(REVISIONS)) {
    const m = JSON.parse(await source.read(release, 'offline-manifest.json'));
    m.shell = m.shell.filter(name => !excluded(name));
    m.core = m.core.filter(name => !excluded(name));
    for (const [id, paths] of Object.entries(m.games)) m.games[id] = paths.filter(name => !excluded(name));
    for (const name of Object.keys(m.files)) if (excluded(name)) delete m.files[name];
    manifests.set(release, m);
  }
  async function handle(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1');
    const pathname = decodeURIComponent(url.pathname);
    const name = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) || 'index.html' : null;
    const entry = {path: name ?? pathname, query: url.search, live, result: null};
    events.push(entry);
    if (disconnected) {
      entry.result = 'offline-drop';
      req.socket.destroy();
      return;
    }
    const action = fault({name, url, live, req}) || {};
    if (action.drop) {
      disconnected = true;
      entry.result = 'cut';
      req.socket.destroy();
      return;
    }
    if (action.hold) {
      entry.result = 'held';
      held.set(req.socket, {entry, req, res});
      req.socket.once('close', () => held.delete(req.socket));
      return;
    }
    if (action.status) {
      entry.result = action.status;
      res.writeHead(action.status, {'Cache-Control': 'no-store'}).end();
      return;
    }
    if (pathname === '/__verify') {
      entry.result = 200;
      send(res, req, Buffer.from('<!doctype html><meta charset=utf-8>'), 'text/html');
      return;
    }
    if (name === null || excluded(name) || !inScope(name)) {
      entry.result = excluded(name || '') ? 'wasm-blocked' : 404;
      res.writeHead(404, {'Cache-Control': 'no-store'}).end();
      return;
    }
    const release = live;
    const contentType = types[extname(name)] || 'application/octet-stream';
    const edited = edits.get(release)?.get(name);
    const upstream = name === 'offline-manifest.json' ? Buffer.from(JSON.stringify(manifests.get(release))) :
      edited ?? await source.read(release, name);
    if (!upstream) {
      entry.result = 404;
      res.writeHead(404, {'Cache-Control': 'no-store'}).end();
      return;
    }
    const bytes = action.append ? Buffer.concat([upstream, Buffer.from(action.append)]) : upstream;
    entry.result = req.headers.range ? 206 : 200;
    send(res, req, bytes, contentType);
  }
  const server = createServer((req, res) => {
    handle(req, res).catch(error => { res.destroy(error); });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    origin: `http://127.0.0.1:${server.address().port}`, events,
    manifest: release => manifests.get(release),
    deploy: release => { live = release; },
    fault: rule => { fault = rule; },
    edit(release, name, bytes) {
      if (!edits.has(release)) edits.set(release, new Map());
      edits.get(release).set(name, bytes);
    },
    releaseHolds() {
      for (const {entry, req, res} of held.values()) {
        entry.result = "released";
        send(res, req, Buffer.from("ready"), "text/plain");
      }
      held.clear();
    },
    disconnect(value = true) {
      disconnected = value;
      if (value) for (const socket of held.keys()) socket.destroy();
    },
    close() {
      server.closeAllConnections();
      return new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    },
  };
}
