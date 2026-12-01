import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {CURRENT, OLDER, REVISIONS, serve, sources} from './server.mjs';
import {assertSave, cold, device, install} from './browser.mjs';
const {scenarios} = await import(process.env.SCENARIOS==='strict'?'./scenarios.mjs':'./measure.mjs');

const require = createRequire(import.meta.url);
const {chromium} = require('/opt/node-tools/node_modules/playwright');
const playwright = require('/opt/node-tools/node_modules/playwright/package.json').version;
const repo = process.env.REPO;
const output = process.env.OFFLINE_RESULTS;
const filters = process.argv.slice(2);
const known = {...scenarios, control: async d => {
  const setup = await install(d, CURRENT);
  const after = await cold(d, CURRENT);
  assertSave(after);
  assert.ok(after.open.booted && after.game.ready, JSON.stringify(after));
  assert.equal(after.panel.boar, 'ready');
  return {downloaded: setup.download, after};
}};
const ordered = ['control', ...Object.keys(scenarios)];
for (const id of filters) assert.ok(ordered.includes(id), 'Unknown scenario: ' + id);
const source = await sources(repo);
let browser;
try {
  browser = await chromium.launch({headless: true, executablePath: process.env.CHROMIUM_PATH || undefined,
    args: [
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio',
      '--proxy-server=http://127.0.0.1:1', '--proxy-bypass-list=127.0.0.1',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--disable-background-networking', '--disable-component-update',
    ]});
  const results = {playwright, chromium: browser.version(), node: process.version,
    platform: process.platform, viewport: [1024, 620], revisions: REVISIONS, cases: {}};
  for (const id of ordered.filter(id => !filters.length || filters.includes(id))) {
    const from = ['control', 'interruption', 'rollback'].includes(id) ? CURRENT : OLDER;
    const server = await serve(source, from);
    let d;
    try {
      d = await device(browser, server);
      if (process.env.EXTRA_QUERY) d.appURL += '&' + process.env.EXTRA_QUERY;
      process.stderr.write(id + ' started\n');
      let limit;
      try {
        results.cases[id] = await Promise.race([
          known[id](d, source),
          new Promise((_, reject) => { limit = setTimeout(() => reject(Error('Scenario exceeded 300s')), 300000); }),
        ]);
      } finally {
        clearTimeout(limit);
      }
      assert.deepEqual([...d.forbidden], [], 'External HTTP(S) requests');
      assert.deepEqual([...d.wasmRequests], [], 'WASM/Draco browser requests');
      assert.equal(server.events.filter(event => event.result === 'wasm-blocked').length, 0, 'WASM/Draco requests');
      results.cases[id].guards = {externalRequests: d.forbidden.size, wasmOrDracoRequests: d.wasmRequests.size};
      process.stderr.write(id + ' measured\n');
    } catch (error) {
      results.cases[id] = {harnessError: error.stack};
      process.stderr.write(id + ': ' + error.stack + '\n');
      process.exitCode = 1;
    } finally {
      await d?.context.close();
      await server.close();
    }
    if (output) await writeFile(output, JSON.stringify(results, null, 2) + '\n');
  }
  if (!output) process.stdout.write(JSON.stringify(results, null, 2) + '\n');
} finally {
  await browser?.close();
  source.close();
}
