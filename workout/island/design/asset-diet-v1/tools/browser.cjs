/* Offline Chromium proof using local file bytes supplied directly by Playwright. */
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(__dirname, "../../..");
const pkg = path.resolve(__dirname, "..");
const prefix = "https://island.invalid/";
const packagePath = "design/asset-diet-v1/";

async function main() {
  const rows = JSON.parse(await fs.readFile(path.join(pkg,"verification/sizes.json")));
  const release = JSON.parse(await fs.readFile(path.join(pkg,"assets/index.json")));
  const byPath = {};
  for (const row of rows.filter(row => row.asset)) {
    const item = release[row.path];
    if (!item || "assets/"+item.file !== row.asset) throw new Error("Index mismatch: "+row.path);
    byPath[row.path] = {...item,rank:row.rank,asset:"assets/"+item.file};
  }
  if (Object.keys(release).length !== Object.keys(byPath).length) throw new Error("Unexpected release entry");
  const local = new Set(["vendor/GLTFLoader.js", "vendor/BufferGeometryUtils.js", "vendor/three.module.js",
    "assets/athlete-body-v22/textures/athlete-atlas.png", packagePath+"tools/decode.mjs",
    ...rows.filter(row => row.asset).map(row => packagePath+row.asset)]);
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_BIN || undefined,
    args:["--disable-background-networking","--disable-component-update"]});
  try {
    const context = await browser.newContext({offline:true,serviceWorkers:"block"});
    await context.addInitScript(() => Object.defineProperty(globalThis,"WebAssembly",{value:undefined}));
    const unexpected = [];
    const counts = {};
    await context.route("**/*", async route => {
      const url = route.request().url(), name = url.slice(prefix.length);
      if (url === prefix) return route.fulfill({contentType:"text/html",body:"<title>Offline asset check</title>"});
      if (url.startsWith(prefix) && local.has(name)) {
        counts[name] = (counts[name] || 0) + 1;
        const type = /\.(?:js|mjs)$/.test(name) ? "text/javascript" : name.endsWith(".png") ? "image/png" : "application/octet-stream";
        return route.fulfill({contentType:type,body:await fs.readFile(path.join(root,name))});
      }
      unexpected.push(url);
      return route.abort();
    });
    const page = await context.newPage();
    await page.goto(prefix);
    const checks = await page.evaluate(async ({byPath,packagePath}) => {
      const {decodeAsset} = await import("./"+packagePath+"tools/decode.mjs");
      const {GLTFLoader} = await import("./vendor/GLTFLoader.js");
      const {LoadingManager} = await import("./vendor/three.module.js");
      const manager = new LoadingManager();
      manager.setURLModifier(url => url.endsWith("/textures/athlete-atlas.png")
        ? new URL("assets/athlete-body-v22/textures/athlete-atlas.png",location).href : url);
      const loader = new GLTFLoader(manager);
      const cache = new Map();
      function read(name) {
        if (!cache.has(name)) {
          const row = byPath[name];
          cache.set(name, fetch(packagePath+row.asset).then(r => r.arrayBuffer())
            .then(bytes => decodeAsset(bytes,row,read)).catch(error => { cache.delete(name); throw error; }));
        }
        return cache.get(name);
      }
      const outcomes = [];
      // Request dependents first to exercise concurrent anchor de-duplication.
      await Promise.all(Object.keys(byPath).reverse().map(read));
      for (const [name,row] of Object.entries(byPath)) {
        const bytes = await read(name);
        if (name.endsWith(".json")) {
          const doc = JSON.parse(new TextDecoder().decode(bytes));
          outcomes.push({rank:row.rank, keys:Object.keys(doc).length});
        } else {
          const base = new URL(".",new URL(name,location)).href;
          const model = await loader.parseAsync(bytes,base);
          let meshes = 0;
          model.scene.traverse(obj => { if (obj.isMesh) meshes++; });
          if (!meshes) throw new Error("Empty model "+name);
          outcomes.push({rank:row.rank, meshes,animations:model.animations.length});
        }
      }
      const first = Object.values(byPath)[0];
      const bytes = await (await fetch(packagePath+first.asset)).arrayBuffer();
      async function rejects(operation) {
        try { await operation(); return false; } catch { return true; }
      }
      const truncated = await rejects(() => decodeAsset(bytes.slice(0,-1),first,read));
      const wrongDigest = await rejects(() => decodeAsset(bytes,{...first,decodedSha256:"0".repeat(64)},read));
      const pair = Object.values(byPath).find(e => e.anchor);
      const delta = await (await fetch(packagePath+pair.asset)).arrayBuffer();
      const wrongAnchor = await rejects(() => decodeAsset(delta,pair,() => new ArrayBuffer(64)));
      if (!truncated || !wrongDigest || !wrongAnchor || typeof WebAssembly !== "undefined") throw new Error("Negative control failed");
      return {outcomes,truncated,wrongDigest,wrongAnchor,wasmAvailable:typeof WebAssembly!=="undefined"};
    },{byPath,packagePath});
    if (unexpected.length) throw new Error("Unexpected resource request "+unexpected.join(", "));
    const anchors = Array.from(new Set(Object.values(byPath).map(row => row.anchor).filter(Boolean)));
    for (const anchor of anchors) {
      if (counts[packagePath+byPath[anchor].asset] !== 1) throw new Error("Anchor fetched twice: "+anchor);
    }
    await fs.writeFile(path.join(pkg,"verification/browser.json"),JSON.stringify({
      chromium:browser.version(), offline:true, externalRequests:unexpected.length, anchorsFetchedOnce:anchors,...checks
    },null,2)+"\n");
    console.log(checks.outcomes.length+" assets decoded and parsed offline");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode=1; });
