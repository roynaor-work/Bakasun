import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AUDIT_PLAYWRIGHT || 'playwright');
const credits = new URL('../credits.html', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.AUDIT_CHROMIUM || '/usr/bin/chromium',
  headless: true,
  args: ['--disable-background-networking', '--disable-component-update', '--no-first-run'],
});
const results = [];
let fileNavigation = "passed";
try {
  for (const viewport of [
    { width: 320, height: 640 },
    { width: 844, height: 390 },
    { width: 1440, height: 900 },
  ]) {
    const context = await browser.newContext({ viewport, offline: true, serviceWorkers: 'block' });
    const requests = [];
    const errors = [];
    const openPage = async () => {
      const page = await context.newPage();
      page.on('request', request => requests.push(request.url()));
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => {
        if (message.type() === 'error') errors.push(message.text());
      });
      return page;
    };
    await context.route('**/*', route => route.abort());
    let page = await openPage();
    if (fileNavigation === 'passed') {
      try {
        await page.goto(credits.href, { waitUntil: 'load' });
      } catch (error) {
        if (!error.message.includes('ERR_BLOCKED_BY_ADMINISTRATOR')) throw error;
        fileNavigation = 'blocked by Chromium administrator policy';
        await page.close();
        page = await openPage();
      }
    }
    if (fileNavigation !== 'passed') {
      await page.setContent(await readFile(credits, 'utf8'), { waitUntil: 'load' });
    }

    const heading = page.getByRole('heading', { name: 'מקורות וזכויות יוצרים', exact: true });
    assert.equal(await heading.isVisible(), true);
    assert.equal(await page.locator('html').getAttribute('lang'), 'he');
    assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
    const content = await page.locator('main').textContent();
    assert.match(content, /Eric Chadwick/);
    assert.match(content, /Creative Commons Attribution 4.0 International/);
    assert.match(content, /NSF EIA-0196217/);
    assert.equal(/\p{Script=Arabic}/u.test(content), false);
    assert.equal(content.split('\n').some(line => /\p{Script=Hebrew}/u.test(line) && /[！!]/u.test(line)), false);
    assert.equal(await page.locator('a, script, iframe, form, audio, video, object, embed, [src], [srcset]').count(), 0);
    assert.deepEqual(await page.locator('[href]').evaluateAll(nodes => nodes.map(node => node.getAttribute('href'))), ['data:,']);

    const details = page.locator('details');
    assert.ok(await details.count() >= 6);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'SUMMARY');
    await page.keyboard.press('Enter');
    assert.equal(await details.first().getAttribute('open'), '');
    await details.evaluateAll(nodes => nodes.forEach(node => { node.open = true; }));
    const width = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }));
    assert.equal(width.scroll, width.viewport);
    assert.deepEqual(requests.filter(url => url !== credits.href && url !== 'about:blank' && !url.startsWith('data:')), []);
    assert.deepEqual(errors, []);
    results.push({ ...viewport, expandedNotices: await details.count(), horizontalOverflow: false, outboundRequests: 0, errors: 0 });
    await context.close();
  }
  console.log(JSON.stringify({ browser: browser.version(), file: fileURLToPath(credits).split('/').at(-1), offline: true, fileNavigation, results }, null, 2));
} finally {
  await browser.close();
}
