import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const localRoot = new URL('../', import.meta.url);
const virtual = process.env.ALBUM_VIRTUAL_ORIGIN === '1';
const url = virtual ? new URL('https://sticker-album.invalid/preview.html') :
  new URL('preview.html', localRoot);
const data = JSON.parse(await readFile(new URL('../achievements.json', import.meta.url), 'utf8'));
const evidence = resolve(process.argv[2] || '/tmp/island-sticker-album-verification');
await mkdir(evidence, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined,
  headless: true, args: ['--no-sandbox'] });
const errors = [];
const remoteRequests = [];
const decodedAssets = new Set();
const metrics = { engine: browser.version(), transport: virtual ? 'in-memory route fulfillment' : url.protocol, viewports: [],
  pageCount: data.pages.length, slotChecks: 0, placementsByInput: {}, animation: {} };

async function open(options) {
  const context = await browser.newContext({ offline: true, ...options });
  if (virtual) {
    await context.route('**/*', async route => {
      const request = new URL(route.request().url());
      const rel = request.pathname.slice(1);
      const localFile = /^(?:preview(?:-data)?\.(?:html|css|js)|animation\.css|(?:pages|stickers)\/[a-z/-]+\.svg)$/;
      if (request.origin !== url.origin || !localFile.test(rel)) return route.abort();
      const types = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
        js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml' };
      const contentType = types[rel.split('.').at(-1)];
      return route.fulfill({ contentType, body: await readFile(new URL(rel, localRoot)) });
    });
  }
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', event => { if (event.type() === 'error') errors.push(event.text()); });
  page.on('request', request => {
    if (!request.url().startsWith(new URL('./', url).href)) remoteRequests.push(request.url());
  });
  await page.goto(url.href);
  await page.locator('#board .page-art').waitFor();
  await checkImages(page);
  return page;
}

async function checkImages(page) {
  const urls = await page.locator('img').evaluateAll(async images => {
    await Promise.all(images.map(image => image.decode()));
    return images.map(image => ({ url: image.src, width: image.naturalWidth }));
  });
  for (const image of urls) {
    assert.ok(image.width > 0);
    assert.ok(image.url.startsWith(new URL('./', url).href), image.url);
    decodedAssets.add(image.url);
  }
}

async function checkLayout(page, theme) {
  const result = await page.locator('#board').evaluate((board, pageData) => {
    const b = board.getBoundingClientRect();
    const slots = [...board.querySelectorAll('.slot')].map(el => {
      const s = el.getBoundingClientRect();
      return { id: el.dataset.sticker, x: (s.left - b.left + s.width / 2) * pageData.width / b.width,
        y: (s.top - b.top + s.height / 2) * pageData.height / b.height,
        width: s.width, height: s.height };
    });
    return { horizontalOverflow: document.documentElement.scrollWidth - innerWidth, slots };
  }, theme);
  assert.equal(result.horizontalOverflow, 0);
  for (const slot of result.slots) {
    const expected = data.stickers.find(row => row.id === slot.id).position;
    assert.ok(Math.abs(slot.x - expected.cx) < 0.2, slot.id);
    assert.ok(Math.abs(slot.y - expected.cy) < 0.2, slot.id);
    assert.ok(slot.width >= 44 && slot.height >= 44, `${slot.id}: ${slot.width} x ${slot.height}`);
    metrics.slotChecks += 1;
  }
  return Math.min(...result.slots.map(slot => Math.min(slot.width, slot.height)));
}

function placed(page, id) {
  return page.locator(`#board [data-sticker="${id}"][data-state="pasted"]`);
}

function target(page, id) {
  return page.locator(`#board button[data-sticker="${id}"]`);
}

function tile(page, id) {
  return page.locator(`#tray button[data-sticker="${id}"]`);
}

try {
  const desktop = await open({ viewport: { width: 1280, height: 900 }, reducedMotion: 'no-preference' });
  await desktop.screenshot({ path: join(evidence, 'desktop.png'), fullPage: true });
  assert.equal(await desktop.locator('#board [data-state="pasted"]').count(), 3);
  assert.equal(await desktop.locator('#tray button').count(), 3);
  assert.ok(await target(desktop, 'soccer.boot').isDisabled());
  await tile(desktop, 'soccer.boot').click();
  assert.ok(await target(desktop, 'soccer.boot').isEnabled());
  assert.ok(await target(desktop, 'soccer.glove').isDisabled());
  await target(desktop, 'soccer.boot').click();
  assert.equal(await placed(desktop, 'soccer.boot').count(), 1);
  assert.equal(await tile(desktop, 'soccer.boot').count(), 0);
  metrics.placementsByInput.mouse = 1;
  const animation = await placed(desktop, 'soccer.boot').locator('img').evaluate(async image => {
    const styles = getComputedStyle(image);
    const active = image.getAnimations()[0];
    const result = { name: styles.animationName, duration: styles.animationDuration,
      iterationCount: styles.animationIterationCount, hasAnimation: Boolean(active) };
    if (active) await active.finished;
    return { ...result, endTransform: getComputedStyle(image).transform };
  });
  assert.deepEqual(animation, { name: 'sticker-press', duration: '0.34s', iterationCount: '1',
    hasAnimation: true, endTransform: 'none' });
  metrics.animation.normal = animation;
  assert.match(await desktop.locator('#announcement').textContent(), /הודבקה/);

  await tile(desktop, 'soccer.glove').focus();
  await desktop.keyboard.press('Enter');
  assert.ok(await target(desktop, 'soccer.glove').evaluate(element => document.activeElement === element));
  await desktop.keyboard.press('Space');
  assert.equal(await placed(desktop, 'soccer.glove').count(), 1);
  assert.ok(await tile(desktop, 'soccer.whistle').evaluate(element => document.activeElement === element));
  metrics.placementsByInput.keyboard = 1;

  await desktop.locator('#showcase').click();
  assert.ok(await desktop.locator('#panel').isHidden());
  let desktopMin = Infinity;
  for (const theme of data.pages) {
    const nav = desktop.getByRole('button', { name: theme.labelHe, exact: true });
    await nav.click();
    assert.equal(await nav.getAttribute('aria-current'), 'true');
    assert.equal(await desktop.locator('#board [data-state="showcase"]').count(), 10);
    await checkImages(desktop);
    desktopMin = Math.min(desktopMin, await checkLayout(desktop, theme));
    await desktop.locator('#board').screenshot({ path: join(evidence, `page-${theme.id}.png`) });
  }
  metrics.viewports.push({ width: 1280, height: 900, minimumSlotCssPx: Number(desktopMin.toFixed(2)) });
  await desktop.getByRole('button', { name: 'כדורגל', exact: true }).click();
  await desktop.locator('#demo').click();
  assert.equal(await placed(desktop, 'soccer.glove').count(), 1);
  await desktop.locator('#reset').click();
  assert.equal(await desktop.locator('#board [data-state="pasted"]').count(), 3);
  assert.equal(await desktop.locator('#tray button').count(), 3);
  await desktop.reload();
  assert.equal(await desktop.locator('#board [data-state="pasted"]').count(), 3);

  const mobile = await open({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
    hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  await tile(mobile, 'soccer.boot').tap();
  assert.ok(await target(mobile, 'soccer.boot').isEnabled());
  await target(mobile, 'soccer.boot').tap();
  assert.equal(await placed(mobile, 'soccer.boot').count(), 1);
  const reduced = await placed(mobile, 'soccer.boot').locator('img').evaluate(image => ({
    name: getComputedStyle(image).animationName, activeAnimations: image.getAnimations().length,
  }));
  assert.deepEqual(reduced, { name: 'none', activeAnimations: 0 });
  metrics.placementsByInput.touch = 1;
  metrics.animation.reducedMotion = reduced;
  let mobileMin = Infinity;
  await mobile.locator('#showcase').tap();
  for (const theme of data.pages) {
    await mobile.getByRole('button', { name: theme.labelHe, exact: true }).tap();
    await checkImages(mobile);
    mobileMin = Math.min(mobileMin, await checkLayout(mobile, theme));
  }
  metrics.viewports.push({ width: 390, height: 844, minimumSlotCssPx: Number(mobileMin.toFixed(2)) });
  await mobile.getByRole('button', { name: 'חלליות', exact: true }).tap();
  await mobile.locator('#demo').tap();
  const firstSpaceTile = 'space.ring-planet';
  await tile(mobile, firstSpaceTile).tap();
  await checkImages(mobile);
  await mobile.screenshot({ path: join(evidence, 'mobile.png'), fullPage: true });

  const narrow = await open({ viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true });
  await narrow.locator('#showcase').tap();
  await checkImages(narrow);
  const narrowMin = await checkLayout(narrow, data.pages[0]);
  metrics.viewports.push({ width: 320, height: 700, minimumSlotCssPx: Number(narrowMin.toFixed(2)) });

  const rasterPage = await desktop.context().newPage();
  const vectors = await Promise.all(data.stickers.map(async sticker => ({
    id: sticker.id,
    url: 'data:image/svg+xml;base64,' + (await readFile(new URL(sticker.asset, localRoot))).toString('base64'),
  })));
  const raster = await rasterPage.evaluate(async rows => {
    const canvas = document.createElement('canvas');
    const size = 120;
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    return Promise.all(rows.map(async ({ id, url }) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      context.clearRect(0, 0, size, size);
      context.drawImage(image, 0, 0, size, size);
      const pixels = context.getImageData(0, 0, size, size).data;
      let margin = size;
      let visible = 0;
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if (!pixels[(y * size + x) * 4 + 3]) continue;
          visible += 1;
          margin = Math.min(margin, x, y, size - 1 - x, size - 1 - y);
        }
      }
      return { id, margin, visible };
    }));
  }, vectors);
  for (const row of raster) {
    assert.ok(row.visible > 0 && row.margin >= 1, JSON.stringify(row));
  }
  metrics.raster = { tested: raster.length, rasterSizePx: 120,
    minimumTransparentBorderPx: Math.min(...raster.map(row => row.margin)) };

  const storageKeys = await desktop.evaluate(async () => ({
    local: localStorage.length, session: sessionStorage.length,
    indexed: (await indexedDB.databases()).length,
  }));
  assert.deepEqual(storageKeys, { local: 0, session: 0, indexed: 0 });
  assert.equal(decodedAssets.size, 66);
  assert.deepEqual(errors, []);
  assert.deepEqual(remoteRequests, []);
  Object.assign(metrics, { decodedAssets: decodedAssets.size, storageKeys,
    browserErrors: errors.length, remoteRequests: remoteRequests.length });
  await writeFile(join(evidence, 'browser.json'), JSON.stringify(metrics, null, 2) + '\n');
  console.log(JSON.stringify(metrics, null, 2));
} finally {
  await browser.close();
}
