// SPDX-License-Identifier: CC0-1.0
import {execFileSync, spawn} from 'node:child_process';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const packageDir = fileURLToPath(new URL('../', import.meta.url));
export const repo = path.resolve(packageDir, '../../../..');
export const island = '/workout/island/';
export const design = island + 'design/';
export const v4Ref = 'acc90c1da8485b26e8f7ef94063be3d97a4bfba4';
export const playwright = process.env.ISLAND_PLAYWRIGHT ||
  '/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
export const browserPath = process.env.CHROMIUM_PATH || '/usr/bin/chromium';
export const browserArgs = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1', '--no-proxy-server'];

const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
};

export async function serve(port = 0, overlays = new Map()) {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      const pathname = decodeURIComponent(url.pathname);
      const mounted = [...overlays].find(([prefix]) => pathname.startsWith(prefix));
      const [root, part] = mounted ? [mounted[1], pathname.slice(mounted[0].length)] : [repo, pathname.slice(1)];
      const file = path.resolve(root, part);
      if (!file.startsWith(path.resolve(root) + path.sep) || !mimeTypes[path.extname(file)] ||
          !(await stat(file)).isFile()) throw Error('File not served');
      response.writeHead(200, {'Content-Type': mimeTypes[path.extname(file)], 'Cache-Control': 'no-store'});
      const stream = createReadStream(file);
      stream.on('error', () => response.destroy());
      stream.pipe(response);
    } catch {
      if (!response.headersSent) response.writeHead(404);
      response.end();
    }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  return {origin: 'http://127.0.0.1:' + server.address().port, close: () => server.close()};
}

export function extractV4(destination) {
  const relative = design.slice(1) + 'athlete-body-v4';
  const archive = execFileSync('git', ['archive', v4Ref, relative], {cwd: repo, maxBuffer: 20_000_000});
  execFileSync('tar', ['-x', '-C', destination], {input: archive});
  return path.join(destination, relative);
}

export async function browserPage(browser, origin, viewport = {width: 844, height: 390}) {
  const page = await browser.newPage({viewport, deviceScaleFactor: 1});
  const blocked = [], errors = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    blocked.push(url.href);
    return route.abort('blockedbyclient');
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !/^Failed to load resource:.*404/.test(message.text())) errors.push(message.text());
  });
  return {page, blocked, errors};
}

export function command(program, args, {cwd = repo, env = {}, tag = program, timeout = 540_000} = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, {cwd, env: {...process.env, ...env}, stdio: ['ignore', 'pipe', 'pipe']});
    let stdout = '', stderr = '', timedOut = false;
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', reject);
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); }, timeout);
    child.on('close', (exitCode, signal) => {
      clearTimeout(timer);
      console.log(tag, exitCode ?? signal, timedOut ? 'timeout' : '');
      resolve({exitCode, signal, timedOut, stdout: stdout.slice(-16_000), stderr: stderr.slice(-6500)});
    });
  });
}
