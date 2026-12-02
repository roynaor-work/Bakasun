import {execFileSync, spawnSync} from 'node:child_process';
import {readFile, writeFile, mkdtemp, rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {extname, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const tools = fileURLToPath(new URL('./', import.meta.url));
const pathPrefix = '/workout/island/design/avatar-wardrobe-v1/tools/';
const origin = 'http://wardrobe.test';
const athleteCommit = 'acc90c1da8485b26e8f7ef94063be3d97a4bfba4';
const athleteDir = 'workout/island/design/athlete-body-v4/runtime';
const sizes = [48, 65, 85, 216];
const knownModels = ['soccer', 'goalkeeper', 'guard', 'wing', 'center', 'hair'];
const contentTypes = {
  '.html':'text/html', '.mjs':'text/javascript', '.js':'text/javascript',
  '.svg':'image/svg+xml', '.json':'application/json', '.glb':'model/gltf-binary',
};
const {chromium} = process.env.ISLAND_PLAYWRIGHT
  ? await import(process.env.ISLAND_PLAYWRIGHT)
  : createRequire(import.meta.url)('playwright');
const output = await mkdtemp(resolve(tmpdir(), 'wardrobe-renders-'));
const captured = {sizes, bodies:['kid','athlete'], sourceCommit:athleteCommit};

function athleteFile(name) {
  return execFileSync('git', ['show', athleteCommit + ':' + athleteDir + '/' + name + '.glb'], {
    cwd:root, maxBuffer:8_000_000,
  });
}

function anchorReport() {
  const anchors = {};
  for (const role of knownModels.slice(0, -1)) {
    const bytes = athleteFile(role);
    const data = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
    const names = new Set(data.nodes.map(node => node.name));
    const required = ['Root','Head','RightFoot','LeftFoot','LeftHand','RightHand'];
    const missing = required.filter(name => !names.has(name));
    if (missing.length) throw new Error(role + ' lacks ' + missing.join(', '));
    anchors[role] = required;
  }
  return anchors;
}

let browser;
try {
  captured.athleteAnchors = anchorReport();
  browser = await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  });
  captured.chromium = browser.version();
  const page = await browser.newPage({offline:true});
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const file = url.pathname;
    try {
      if (url.origin !== origin || !file.startsWith('/workout/island/')) throw new Error('Unexpected URL: ' + url.href);
      const source = pathPrefix + 'source/';
      const body = file.startsWith(source)
        ? athleteFile(file.slice(source.length, -4))
        : await readFile(resolve(root, '.' + file));
      await route.fulfill({body, contentType:contentTypes[extname(file)]});
    } catch (error) {
      errors.push(String(error));
      await route.abort();
    }
  });
  await page.goto(origin + pathPrefix + 'render.html');
  await page.waitForFunction(() => window.wardrobe);
  const catalog = await page.evaluate(() => window.wardrobe.catalog);
  for (const body of captured.bodies) {
    for (const size of sizes) {
      const ids = [null, ...catalog.items.map(item => item.id)];
      const frames = await page.evaluate(
        ({body, size, ids}) => ids.map(id => window.wardrobe.render({body,size,id})),
        {body,size,ids},
      );
      await Promise.all(frames.map((frame, index) => writeFile(
        resolve(output, body + '-' + size + '-' + index + '.png'), Buffer.from(frame, 'base64'),
      )));
    }
  }
  if (errors.length) throw new Error(errors.join('\n'));
  await writeFile(resolve(output, 'capture.json'), JSON.stringify(captured));
  const pack = spawnSync('python3', [resolve(tools, 'pack-sprites.py'), output], {stdio:'inherit'});
  if (pack.status !== 0) throw pack.error ?? new Error('Packing failed');
} finally {
  await browser?.close();
  await rm(output,{recursive:true,force:true});
}
