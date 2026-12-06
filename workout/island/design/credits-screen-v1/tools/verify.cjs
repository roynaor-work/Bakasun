const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'verification');
const url = pathToFileURL(path.join(root, 'index.html')).href;

async function run() {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH, headless: true});
  const results = [];
  try {
    fs.mkdirSync(out, {recursive: true});
    for (const [width, height] of [[844,390], [390,844]]) {
      const page = await browser.newPage({viewport: {width, height}, offline: true});
      const requests = [];
      const errors = [];
      page.on('request', r => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
      page.on('pageerror', e => errors.push(e.message));
      async function hold(key) {
        await page.getByRole('button', {name:'כניסה לאזור המבוגרים'}).focus();
        await page.keyboard.down(key);
        await page.getByRole('heading', {name:'הגדרות הורים'}).waitFor();
        await page.keyboard.up(key);
      }
      await page.goto(url);
      await hold('Enter');
      assert.equal(await page.getByRole('button', {name:'תודות ורישיונות'}).count(), 0);
      await page.goto(url + '?credits=1');
      const gate = page.getByRole('button', {name:'כניסה לאזור המבוגרים'});
      await gate.click();
      await page.waitForTimeout(1480);
      assert.equal(await gate.count(), 1);
      if (width > height) {
        const box = await gate.boundingBox();
        await page.mouse.move(box.x + 25, box.y + 20);
        await page.mouse.down();
        await page.getByRole('heading', {name:'הגדרות הורים'}).waitFor();
        await page.mouse.up();
      } else await hold('Space');
      const entry = page.getByRole('button', {name:'תודות ורישיונות'});
      await entry.click();
      for (const lang of ['he','en']) {
        if (lang === 'en') await page.getByRole('button', {name:'English'}).click();
        assert.equal(await page.locator('.credits').getAttribute('lang'), lang);
        assert.equal(await page.locator('article').count(), 5);
        await page.screenshot({path: path.join(out, lang + '-' + width + 'x' + height + '.png')});
        await page.locator('summary').click();
        const metrics = await page.evaluate(() => {
          const size = el => el.getBoundingClientRect();
          const controls = [...document.querySelectorAll('button,summary')];
          const rgb = color => color.match(/[\d.]+/g).slice(0, 3).map(Number);
          const luminance = color => rgb(color).reduce((sum, v, index) => {
            const c = v / 255;
            return sum + [0.2126, 0.7152, 0.0722][index] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
          }, 0);
          const ratios = [...document.querySelectorAll('button,h1,h2,.licence,p,strong,summary')].map(el => {
            let parent = el;
            while (getComputedStyle(parent).backgroundColor === 'rgba(0, 0, 0, 0)') parent = parent.parentElement;
            const pair = [getComputedStyle(el).color,getComputedStyle(parent).backgroundColor].map(luminance).sort((a,b) => a-b);
            return (pair[1]+0.05)/(pair[0]+0.05);
          });
          return {
            minWidth: Math.min(...controls.map(el => size(el).width)),
            minHeight: Math.min(...controls.map(el => size(el).height)),
            minContrast: Number(Math.min(...ratios).toFixed(3)),
            overflow: document.documentElement.scrollWidth - innerWidth
          };
        });
        assert.ok(metrics.minWidth >= 48 && metrics.minHeight >= 48 && metrics.minContrast >= 4.5);
        assert.equal(metrics.overflow, 0);
        await page.locator('article').last().scrollIntoViewIfNeeded();
        assert.ok(await page.evaluate(() => scrollY > 0));
        results.push({width, height, lang, ...metrics});
      }
      await page.getByRole('button', {name:'Back'}).click();
      assert.ok(await entry.evaluate(el => document.activeElement === el));
      await page.getByRole('button', {name:'יציאה מאזור המבוגרים'}).click();
      assert.equal(await gate.count(), 1);
      assert.deepEqual(errors, []);
      assert.deepEqual(requests, []);
      await page.close();
    }
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({browser: browser.version(), results}, null, 2) + '\n');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
