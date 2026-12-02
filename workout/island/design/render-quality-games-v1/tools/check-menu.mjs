import assert from 'node:assert/strict';
import {islandChromium, serveIsland} from '../../../../../tests/helpers/island-browser.mjs';

assert(!process.env.ISLAND_URL);
const chromium = await islandChromium();
const server = await serveIsland('/workout/island/');
let browser;
try {
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox']});
  const page = await browser.newPage({viewport: {width: 390, height: 844}});
  const origin = new URL(server.url).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(server.url + 'design/render-quality-games-v1/verification/index.html');
  const group = page.getByRole('group', {name: 'איכות תצוגה'});
  assert.deepEqual(await group.getByRole('button').allTextContents(), ['1', '2', '3']);
  assert.equal(await group.getByRole('button', {name: '2'}).getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), '1');
  await page.keyboard.press('Space');
  assert.equal(await group.getByRole('button', {name: '1'}).getAttribute('aria-pressed'), 'true');
  await group.getByRole('button', {name: '3'}).click();
  assert.equal(await group.getByRole('button', {name: '3'}).getAttribute('aria-pressed'), 'true');
  const bounds = await group.getByRole('button', {name: '3'}).boundingBox();
  assert.ok(bounds.width >= 48 && bounds.height >= 48);
  const first = page.locator('details').first();
  await first.locator('summary').click();
  await first.locator('img').evaluate(async image => { await image.decode(); });
  assert.deepEqual(errors, []);
  console.log('Menu, keyboard, click, 48px targets and one full image checked at 390×844');
} finally {
  await browser?.close();
  await server.close();
}
