"use strict";

// Locations in the captured 844 × 390 images. The game is never run in this page.
const fixtures = {
  soccer: { shot: "soccer-baseline-1.png", x: 296, y: 192, diameter: 11 },
  hoops: { shot: "hoops-baseline-1.png", x: 428, y: 252, diameter: 12 },
};

const params = new URLSearchParams(location.search);
const sport = params.get("sport") === "hoops" ? "hoops" : "soccer";
const fixture = fixtures[sport];
const canvas = document.querySelector("#frame");
const context = canvas.getContext("2d", { alpha: false });
const checkbox = document.querySelector("#locator");
const status = document.querySelector("#status");
const photo = new Image();
const outer = "#0a1119";
const inner = "#fafcff";
const arcHalf = Math.PI / 8;
const maxDiameter = 14;

checkbox.checked = params.get("ballLocator") === "1";
document.getElementById(sport).setAttribute("aria-current", "page");
document.documentElement.classList.toggle("capture", params.get("capture") === "1");

function locatorPath(width, height, { x, y, diameter }) {
  if (diameter <= 0 || diameter > maxDiameter) return null;
  const radius = diameter / 2 + 5;
  const margin = radius + 5;
  if (x < margin || y < margin || x > width - margin || y > height - margin) return null;
  const path = new Path2D();
  for (let cardinal = 0; cardinal < 4; cardinal++) {
    const angle = cardinal * Math.PI / 2;
    const start = angle - arcHalf;
    path.moveTo(x + Math.cos(start) * radius, y + Math.sin(start) * radius);
    path.arc(x, y, radius, start, angle + arcHalf);
  }
  return path;
}

const marker = locatorPath(canvas.width, canvas.height, fixture);

function draw(enabled, target = context) {
  target.drawImage(photo, 0, 0);
  if (!enabled || !marker) return;
  target.lineCap = "round";
  target.strokeStyle = outer;
  target.lineWidth = 8;
  target.stroke(marker);
  target.strokeStyle = inner;
  target.lineWidth = 3.5;
  target.stroke(marker);
}

function show() {
  draw(checkbox.checked);
  status.textContent = checkbox.checked && marker ? "הרמז מוצג" : "צילום הבסיס";
}

function percentile(values, portion) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * portion) - 1];
}

function summarize(values) {
  return { medianMs: percentile(values, 0.5), p95Ms: percentile(values, 0.95) };
}

async function measure() {
  if (!marker) throw new Error("Fixture does not activate the locator");
  const batches = [];
  const synchronized = document.createElement("canvas");
  synchronized.width = canvas.width;
  synchronized.height = canvas.height;
  const target = synchronized.getContext("2d", { alpha: false, willReadFrequently: true });
  const sampleX = Math.floor(fixture.x + fixture.diameter / 2 + 5);
  const draws = 100;
  const synchronizedDraws = 20;
  for (const order of [[false, true], [true, false], [true, false], [false, true]]) {
    const group = { order, before: [], after: [] };
    const raster = { before: [], after: [] };
    for (let repeat = 0; repeat < 5; repeat++) {
      for (const enabled of order) {
        const state = enabled ? "after" : "before";
        await new Promise(requestAnimationFrame);
        for (let index = 0; index < 20; index++) draw(enabled);
        const start = performance.now();
        for (let index = 0; index < draws; index++) draw(enabled);
        group[state].push((performance.now() - start) / draws);
        // Force completion in a separate software-oriented Canvas 2D context.
        for (let index = 0; index < 5; index++) {
          draw(enabled, target);
          target.getImageData(sampleX, fixture.y, 1, 1);
        }
        const rasterStart = performance.now();
        for (let index = 0; index < synchronizedDraws; index++) {
          draw(enabled, target);
          target.getImageData(sampleX, fixture.y, 1, 1);
        }
        raster[state].push((performance.now() - rasterStart) / synchronizedDraws);
      }
    }
    batches.push({ ...group, raster });
  }
  const result = { fixture, drawsPerBatch: draws, warmupPerBatch: 20, synchronizedDraws, batches };
  const raster = { warmupPerBatch: 5 };
  for (const name of ["before", "after"]) {
    result[name] = summarize(batches.flatMap(batch => batch[name]));
    raster[name] = summarize(batches.flatMap(batch => batch.raster[name]));
  }
  const delta = batches.flatMap(batch => batch.after.map((value, i) => value - batch.before[i]));
  const rasterDelta = batches.flatMap(({ raster: times }) =>
    times.after.map((value, i) => value - times.before[i]));
  result.pairedDelta = summarize(delta);
  raster.pairedDelta = summarize(rasterDelta);
  result.raster = raster;
  show();
  return result;
}

photo.addEventListener("load", () => {
  if (photo.naturalWidth !== canvas.width || photo.naturalHeight !== canvas.height) {
    status.textContent = "מידות צילום שונות ממידות הבדיקה";
    return;
  }
  show();
  checkbox.addEventListener("change", show);
  window.benchmark = { ready: true, measure };
});
photo.addEventListener("error", () => { status.textContent = "צילום הבסיס לא נטען"; });
photo.src = "verification/" + fixture.shot;
