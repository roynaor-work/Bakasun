import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs');
const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, 'verification');
const mime = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = resolve(root, '.' + pathname);
    if (!file.startsWith(root) || !mime[extname(file)]) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': mime[extname(file)], 'Cache-Control': 'no-store' }); res.end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const results = { engine: await browser.version(), localOnly: true, externalAttempts: [], errors: [], viewports: [], checks: [] };
function check(name, condition) { assert.ok(condition, name); results.checks.push(name); }
async function screenshot(page, file) { await page.screenshot({ path: resolve(output, file), fullPage: true }); }
async function waitChallenge(page) { await page.waitForSelector('dialog[data-phase="challenge"]', { timeout: 5000 }); }
async function keyboardHold(page) {
  await page.locator('.pad').first().focus(); await page.keyboard.down('Space');
  await waitChallenge(page); await page.keyboard.up('Space');
}
async function solve(page) {
  for (let i = 0; i < 4; i++) {
    const dir = Number(await page.locator('.reference').getAttribute('data-direction'));
    await page.locator(`.direction[data-direction="${(dir + 2) % 4}"]`).click();
  }
}
async function touchHold(page, early = false) {
  const cdp = await page.context().newCDPSession(page);
  const boxes = await page.locator('.pad').evaluateAll(nodes => nodes.map(n => { const r = n.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
  const points = boxes.map((p, id) => ({ ...p, id: id + 1 }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points.slice(0, 1) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
  const start = performance.now();
  if (early) {
    await page.waitForTimeout(400);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(3100);
    check('early touch release stays locked', await page.locator('dialog').getAttribute('data-phase') === 'hold');
  } else {
    await waitChallenge(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await cdp.detach(); return performance.now() - start;
}
try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1280, height: 800 }, { width: 320, height: 568 }]) {
    const context = await browser.newContext({ viewport, hasTouch: true, reducedMotion: 'reduce' });
    await context.route('**/*', route => {
      if (!route.request().url().startsWith(origin + '/')) { results.externalAttempts.push(route.request().url()); return route.abort(); }
      return route.continue();
    });
    const page = await context.newPage();
    if (viewport.width === 320) await page.clock.install();
    page.on('pageerror', error => results.errors.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') results.errors.push(msg.text()); });
    await page.addInitScript(() => {
      // Sentinel belongs to the test origin, never to an island origin.
      localStorage.setItem('island-save-sentinel', 'untouched');
      window.__cspViolations = [];
      document.addEventListener('securitypolicyviolation', e => window.__cspViolations.push(e.violatedDirective));
    });
    await page.goto(origin + '/preview.html');
    check(`${viewport.width}: parent metrics absent before gate`, await page.locator('.dashboard').count() === 0);
    await page.locator('.portal').click();
    check(`${viewport.width}: ordinary click cannot open parents`, await page.locator('.dashboard').count() === 0);
    await page.keyboard.press('Tab');
    check(`${viewport.width}: focus remains inside modal`, await page.evaluate(() => Boolean(document.activeElement.closest('dialog'))));
    if (viewport.width === 390) {
      await screenshot(page, 'gate-hold-390.png');
      await touchHold(page, true);
    }
    const start = performance.now();
    const touchMs = viewport.width === 390 ? await touchHold(page) : null;
    if (touchMs === null) await keyboardHold(page);
    const holdObservedMs = performance.now() - start;
    check(`${viewport.width}: four direction buttons`, await page.locator('.direction:visible').count() === 4);
    if (viewport.width === 390) await screenshot(page, 'gate-direction-390.png');
    if (viewport.width === 844) await screenshot(page, 'gate-direction-844.png');
    const minGateTarget = await page.locator('dialog button:visible').evaluateAll(nodes => Math.min(...nodes.map(n => { const r = n.getBoundingClientRect(); return Math.min(r.width, r.height); })));
    check(`${viewport.width}: gate targets at least 44 CSS px`, minGateTarget >= 44);
    await solve(page); await page.waitForSelector('.dashboard');
    check(`${viewport.width}: demo metrics`, await page.locator('.ratio').innerText() === '3 / 6');
    const visibleWords = await page.locator('body').innerText();
    check(`${viewport.width}: no visible prose`, !/[A-Za-z\u0590-\u05ff]/u.test(visibleWords));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    check(`${viewport.width}: no horizontal overflow`, !overflow);
    if (viewport.width === 844) check('landscape dashboard fits viewport height', await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
    const minTarget = await page.locator('button:visible').evaluateAll(nodes => Math.min(...nodes.map(n => { const r = n.getBoundingClientRect(); return Math.min(r.width, r.height); })));
    check(`${viewport.width}: visible actions at least 44 CSS px`, minTarget >= 44);
    await screenshot(page, `parents-${viewport.width}.png`);
    if (viewport.width === 390) {
      await context.setOffline(true);
      await page.locator('[data-action="reset"]').click();
      check('reset requires a fresh gate', await page.locator('dialog[data-phase="hold"]').count() === 1 && await page.locator('[data-confirm]').count() === 0);
      await keyboardHold(page); await solve(page); await page.waitForSelector('[data-confirm]');
      await screenshot(page, 'reset-confirm-390.png');
      await page.locator('[data-cancel]').first().click();
      check('cancel reset preserves fixture', await page.locator('.ratio').innerText() === '3 / 6');
      await page.locator('[data-action="reset"]').click(); await keyboardHold(page); await solve(page);
      await page.locator('[data-confirm]').click();
      check('confirm clears only fixture', await page.locator('.ratio').innerText() === '0 / 6');
      check('island sentinel untouched', await page.evaluate(() => localStorage.getItem('island-save-sentinel')) === 'untouched');
      await screenshot(page, 'parents-empty-390.png');
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      check('blur immediately removes parent metrics', await page.locator('.dashboard').count() === 0);
      await context.setOffline(false);
      await page.locator('.portal').click(); await keyboardHold(page);
      const d = await page.locator('.reference').getAttribute('data-direction');
      await page.locator(`.direction[data-direction="${d}"]`).click();
      check('wrong direction enters cooldown', await page.locator('dialog').getAttribute('data-phase') === 'cooldown');
      await page.keyboard.press('Escape'); await page.locator('.portal').click();
      check('close and reopen cannot bypass cooldown', await page.locator('dialog').getAttribute('data-phase') === 'cooldown');
      await page.keyboard.press('Escape');
      // A direct page address must never reveal the dashboard.
      await page.goto(origin + '/parents.html');
      check('direct parents page starts locked', await page.locator('.dashboard').count() === 0);
      // Blur during a partly completed hold must revoke it.
      await page.locator('.portal').click(); await page.locator('.pad').first().focus(); await page.keyboard.down('Space');
      await page.waitForTimeout(200); await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await page.keyboard.up('Space');
      check('blur cancels an in-progress gate', await page.locator('dialog').count() === 0);
    }
    check(`${viewport.width}: CSP clean`, await page.evaluate(() => window.__cspViolations.length) === 0);
    if (viewport.width === 320) {
      await page.clock.fastForward(65000);
      check('parent view relocks after inactivity', await page.locator('.dashboard').count() === 0);
    }
    results.viewports.push({ ...viewport, input: touchMs === null ? 'keyboard hold' : 'CDP multi-touch', holdObservedMs: Math.round(holdObservedMs), minTargetCssPx: minTarget, minGateTargetCssPx: minGateTarget, horizontalOverflow: overflow });
    await context.close();
  }
  check('no external requests attempted', results.externalAttempts.length === 0);
  check('no browser errors', results.errors.length === 0);
  results.status = 'passed';
} catch (error) {
  results.status = 'failed'; results.failure = error.stack; throw error;
} finally {
  await writeFile(resolve(output, 'browser.json'), JSON.stringify(results, null, 2) + '\n');
  await browser.close(); await new Promise(r => server.close(r));
  console.log(JSON.stringify({ status: results.status, checks: results.checks.length, errors: results.errors, failure: results.failure }));
}
