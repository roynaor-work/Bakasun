import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const {chromium} = process.env.ISLAND_PLAYWRIGHT
  ? await import(process.env.ISLAND_PLAYWRIGHT)
  : createRequire(import.meta.url)('playwright');
const directory = new URL('../', import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name, directory), 'utf8'));
const catalog = await read('wardrobe.json');
const results = {
  categoryCounts:{}, itemSelections:0, visualModes:[], sizes:[], layouts:[], requests:[],
  source:'Chromium offline, virtual origin fulfilled from files',
};
const screenshot = (page, file) => page.screenshot({
  path:fileURLToPath(new URL('verification/' + file + '.png', directory)),
});
const origin = 'http://wardrobe.test/';
const types = {html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml'};
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args:['--no-sandbox'],
});
results.chromium = browser.version();
try {
  const context = await browser.newContext({offline:true, viewport:{width:1280,height:900}});
  const page = await context.newPage();
  const errors = [];
  const requests = new Set();
  page.on('request', request => requests.add(request.url()));
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.route('**/*', async route => {
    const url = route.request().url();
    try {
      const name = url.slice(origin.length);
      assert.ok(url.startsWith(origin) && !name.includes('..'));
      const body = await readFile(new URL(name, directory));
      await route.fulfill({body,contentType:types[name.split('.').at(-1)]});
    } catch (error) {
      errors.push(String(error));
      await route.abort();
    }
  });
  await page.goto(origin + 'preview.html');
  await page.locator('#catalog canvas[data-ready]').last().waitFor();
  await page.locator('#closeup[data-ready]').waitFor();
  await screenshot(page,'preview-desktop');

  const dimensions = await page.locator('.sizes canvas').evaluateAll(canvases => canvases.map(canvas => ({
    source:canvas.width, displayed:canvas.getBoundingClientRect().width,
  })));
  assert.deepEqual(dimensions, [68,85,105].map(size => ({source:size, displayed:size})));

  const bars = {
    all:38, head:12, shoes:10, accessory:8, ball:8,
  };
  for (const [category,count] of Object.entries(bars)) {
    await page.locator('[data-category="' + category + '"]').click();
    assert.equal(await page.locator('#catalog button').count(), count);
    assert.equal(await page.locator('[data-category="' + category + '"]').getAttribute('aria-pressed'), 'true');
    results.categoryCounts[category] = count;
  }
  await page.locator('[data-category="all"]').click();
  for (const size of [48,65,85]) {
    await page.locator('#catalog-size').selectOption(String(size));
    await page.waitForFunction(n => document.querySelectorAll('#catalog canvas[data-ready^="kid-' + n + '-"]').length === 38, size);
    results.sizes.push(size);
  }
  let normalStage;
  for (const mode of ['normal','protan','deutan','tritan','gray']) {
    await page.locator('#vision').selectOption(mode);
    const filter = await page.locator('.stage').evaluate(node => getComputedStyle(node).filter);
    const sample = await page.locator('.stage').screenshot();
    if (mode === 'normal') {
      assert.equal(filter,'none');
      normalStage = sample;
    } else {
      assert.ok(filter.includes('#vision-' + mode));
      assert.ok(!sample.equals(normalStage), mode + ' did not change the displayed pixels');
    }
    results.visualModes.push(mode);
  }
  await page.locator('#vision').selectOption('normal');
  await page.locator('#background').selectOption('dark');
  assert.equal(await page.locator('body').getAttribute('data-background'),'dark');

  for (const model of ['kid','athlete']) {
    await page.locator('#body').selectOption(model);
    for (let i = 0; i < catalog.items.length; i++) {
      const item = catalog.items[i];
      const button = page.locator('button[data-item="' + item.id + '"]');
      await button.evaluate(el => el.click());
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#item-name').textContent(), item.nameHe);
      assert.match(await page.locator('#item-price').textContent(), new RegExp('^' + item.priceCoins + ' '));
      await page.locator('#closeup[data-ready="' + model + '-216-' + (i+1) + '"]').waitFor();
      for (const size of [48,65,85]) {
        await page.locator('#sizes canvas[data-ready="' + model + '-' + size + '-' + (i+1) + '"]').waitFor();
      }
      results.itemSelections++;
    }
    await page.locator('#compare').click();
    await page.locator('#closeup[data-ready="' + model + '-216-0"]').waitFor();
    assert.equal(await page.locator('#compare').getAttribute('aria-pressed'), 'true');
    await page.locator('#compare').click();
  }
  await page.locator('#body').selectOption('kid');
  await page.locator('#catalog-size').selectOption('65');
  await page.locator('#background').selectOption('light');
  await page.locator('[data-item="rib-beanie"]').evaluate(el => el.click());
  for (const width of [360,390,768,1280]) {
    await page.setViewportSize({width,height:844});
    const layout = await page.evaluate(() => ({
      inner:innerWidth, scroll:document.documentElement.scrollWidth,
      controls:[...document.querySelectorAll('button,select')].every(node => node.getBoundingClientRect().height >= 44),
    }));
    assert.ok(layout.scroll <= layout.inner, JSON.stringify(layout));
    assert.equal(layout.controls,true);
    results.layouts.push(width);
    if (width === 390) {
      await page.evaluate(() => scrollTo(0,0));
      await page.locator('#closeup[data-ready^="kid-216-"]').waitFor();
      await screenshot(page,'preview-mobile');
    }
  }
  await page.locator('#vision').selectOption('tritan');
  await page.locator('[data-category="ball"]').click();
  await page.locator('[data-item="pitch-panels"]').click();
  const soccerIndex = catalog.items.findIndex(item => item.id === 'pitch-panels') + 1;
  await page.locator('#closeup[data-ready="kid-216-' + soccerIndex + '"]').waitFor();
  await page.locator('[data-item="court-dark"]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#item-name').textContent(),'כדורסל תפרים בהירים');

  const blocked = [...requests].filter(url => !url.startsWith(origin));
  assert.deepEqual(blocked, []);
  assert.deepEqual(errors, []);
  const stored = await page.evaluate(() => ({local:localStorage.length, session:sessionStorage.length}));
  assert.deepEqual(stored, {local:0,session:0});
  results.storageEntries = stored;
  assert.equal(await page.locator('#load-error').isVisible(),false);
  results.requests = [...requests].map(url => decodeURIComponent(url.replace(origin, ''))).sort();
  results.externalRequests = blocked.length;
  results.consoleErrors = errors.length;
  await writeFile(new URL('verification/browser-results.json',directory),JSON.stringify(results,null,2)+'\n');
  console.log('Verified ' + results.itemSelections + ' offline item selections at all preview sizes.');
} finally {
  await browser.close();
}
