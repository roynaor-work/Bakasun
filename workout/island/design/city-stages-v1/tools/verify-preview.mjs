import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const origin = "https://city-stages.invalid";
const capture = process.argv.includes("--capture");
const root = new URL("../", import.meta.url);
const expected = [
  ["01-village", "כפר קטן", "שלב פתיחה"],
  ["02-town", "עיירה", "6 כוכבים ומעלה"],
  ["03-city", "עיר", "12 כוכבים ומעלה"],
  ["04-large-city", "עיר גדולה", "18 כוכבים ומעלה"],
  ["05-metropolis", "מטרופולין", "30 כוכבים ומעלה"]
];
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".png": "image/png"
};
const allowed = new Set(["index.html", "preview.css", "preview.js"]);
for (const [id] of expected) {
  for (const suffix of ["", "-build", "-sign"]) allowed.add(`assets/${id}${suffix}.png`);
}

const browser = await chromium.launch({
  executablePath: process.env.CITY_CHROMIUM || undefined,
  args: ["--disable-background-networking"]
});

async function setup(viewport, reducedMotion = "no-preference") {
  const context = await browser.newContext({ viewport, reducedMotion, offline: true, serviceWorkers: "block" });
  const page = await context.newPage();
  const blocked = [];
  const errors = [];
  const loaded = new Set();
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    const relative = url.pathname.slice(1);
    if (url.origin !== origin || !allowed.has(relative) || url.search) {
      blocked.push(url.href);
      return route.abort();
    }
    const body = await readFile(new URL(relative, root));
    loaded.add(relative);
    return route.fulfill({ body, contentType: types[extname(relative)] });
  });
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(`${origin}/index.html`);
  await decodeImages(page.locator("main"));
  assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
  assert.equal(await page.getByRole("heading", {level: 1}).count(), 1);
  assert.equal(await page.getByRole("button").count(), 6);
  return {
    page, loaded,
    async close() {
      assert.deepEqual(blocked, []);
      assert.deepEqual(errors, []);
      const storage = await page.evaluate(() => [localStorage.length, sessionStorage.length]);
      assert.deepEqual(storage, [0, 0]);
      await context.close();
    }
  };
}

async function decodeImages(locator) {
  await locator.locator("img").evaluateAll(images => Promise.all(images.map(image => image.decode())));
}

async function verifyStage(page, id, title, condition) {
  const featured = page.locator("#featured");
  await decodeImages(page.locator(".stage"));
  assert.equal(await page.locator("#stage-title").textContent(), title);
  assert.equal(await page.locator("#stage-condition").textContent(), condition);
  assert.equal(await featured.getAttribute("aria-label"), `תצוגת ${title}`);
  assert.equal(await featured.locator(".scene-background").getAttribute("src"), `assets/${id}.png`);
  assert.equal(await featured.locator(".scene-building").getAttribute("src"), `assets/${id}-build.png`);
  assert.equal(await page.locator("#stage-sign").getAttribute("src"), `assets/${id}-sign.png`);
  assert.equal(await page.locator('button[aria-pressed="true"]').count(), 1);
  assert.equal(await page.locator('button[aria-pressed="true"] .card-name').textContent(), title);
}

async function screenshot(target, name, options = {}) {
  if (capture) {
    await target.screenshot({
      path: fileURLToPath(new URL(`verification/${name}.png`, root)),
      ...options
    });
  }
}

async function frame(page, time) {
  const featured = page.locator("#featured");
  await page.locator("#replay").click();
  return featured.evaluate((figure, time) => {
    const animations = figure.getAnimations({ subtree: true });
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = time;
    }
    const css = selector => getComputedStyle(figure.querySelector(selector));
    return {
      tracks: animations.length,
      clip: parseFloat(css(".scene-building").clipPath.slice(6)),
      glow: Number(css(".cue-light").opacity),
      foundation: Number(css(".cue-foundation").opacity),
      ring: Number(css(".cue-ring").opacity),
      spark: Number(css(".cue-spark").opacity),
      text: figure.innerText.trim()
    };
  }, time);
}

async function buildingBounds(page) {
  return page.locator("#stage-building").evaluate(image => {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const first = data.findIndex((value, index) => index % 4 === 3 && value > 192);
    const last = data.findLastIndex((value, index) => index % 4 === 3 && value > 192);
    const row = byteIndex => 100 * Math.floor(byteIndex / (canvas.width * 4)) / canvas.height;
    return { top: row(first), bottom: row(last) };
  });
}

async function verifyWidth(page, width) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  for (const button of await page.getByRole("button").all()) {
    assert.ok((await button.boundingBox()).height >= 44);
  }
}

try {
  const desktop = await setup({ width: 1360, height: 930 });
  const { page } = desktop;
  const featured = page.locator("#featured");
  const cards = page.locator(".stage-card");
  await verifyWidth(page, 1360);
  assert.equal(await featured.evaluate(figure => figure.getAnimations({ subtree: true }).length), 0);

  for (const [index, [id, title, condition]] of expected.entries()) {
    await cards.nth(index).focus();
    await page.keyboard.press("Enter");
    await verifyStage(page, id, title, condition);
    const { top, bottom } = await buildingBounds(page);
    const margin = (bottom - top) * .2;
    await screenshot(page, id, { fullPage: true });
    const flash = await frame(page, 175);
    const foundation = await frame(page, 340);
    const built = await frame(page, 740);
    const done = await frame(page, 1330);
    const end = await frame(page, 1749);
    assert.equal(flash.tracks, 5);
    assert.ok(flash.glow >= .7 && flash.clip > bottom - margin);
    assert.ok(foundation.foundation >= .7 && foundation.glow < flash.glow);
    assert.ok(built.clip > top + margin && built.clip < bottom - margin);
    assert.ok(done.ring > .2 && done.spark > .9);
    assert.ok(done.clip <= top);
    assert.ok(end.ring + end.spark + end.glow + end.foundation < .02);
    assert.equal(done.text, "");
  }

  await cards.nth(2).click();
  for (const [time, name] of [[175, "city-01-light"], [340, "city-02-foundation"],
    [740, "city-03-building"], [1330, "city-04-finish"]]) {
    await frame(page, time);
    await screenshot(featured, name);
  }
  await cards.nth(1).click();
  assert.equal(await featured.evaluate(figure => figure.classList.contains("celebrating")), false);
  await page.locator("#replay").click();
  await page.waitForFunction(() => !document.querySelector("#featured").classList.contains("celebrating"));
  const desktopResources = desktop.loaded.size;
  assert.equal(desktopResources, allowed.size);
  await desktop.close();

  const mobile = await setup({ width: 390, height: 230 }, "reduce");
  await verifyWidth(mobile.page, 390);
  await mobile.page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  assert.ok(await mobile.page.locator("#featured").evaluate(figure => figure.getBoundingClientRect().bottom < 64));
  await mobile.page.locator(".stage-card").last().click();
  await verifyStage(mobile.page, ...expected.at(-1));
  assert.ok(await mobile.page.locator("#featured").evaluate(figure => figure.getBoundingClientRect().top >= 0));
  const reduced = await frame(mobile.page, 175);
  assert.equal(reduced.tracks, 0);
  assert.equal(reduced.glow, 0);
  assert.equal(reduced.ring, .82);
  await mobile.page.setViewportSize({ width: 390, height: 844 });
  await mobile.page.evaluate(() => scrollTo(0, 0));
  await screenshot(mobile.page, "mobile-390", { fullPage: true });
  await mobile.page.setViewportSize({ width: 320, height: 568 });
  await verifyWidth(mobile.page, 320);
  await mobile.close();
  console.log(JSON.stringify({
    chromium: browser.version(), stages: expected.length, phaseSamples: 25,
    localResources: desktopResources, externalRequests: 0, errors: 0,
    viewports: ["1360×930", "390×230", "390×844", "320×568"], captures: capture ? 10 : 0
  }, null, 2));
} finally {
  await browser.close();
}
