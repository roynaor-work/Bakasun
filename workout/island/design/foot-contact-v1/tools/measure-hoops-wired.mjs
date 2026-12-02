// Claude, 02/12/2026: the same measurement as measure-hoops.mjs (Codex), run against the WIRED game code
// (minigames/hoops-tall.mjs + hoops-view.mjs behind ?hoopsFootContact=1) instead of an in-memory patch.
//
//   MODE=wired      (default) serve this branch's files; only read-only probes are added (sample, bind, result).
//   MODE=reference  serve hoops-tall.mjs / hoops-view.mjs from REF_DIR (origin/main copies) and apply Codex's own
//                   in-memory patch, i.e. Codex's reference numbers on today's main.
//   FINGERPRINT=1   additionally step the game with the flag OFF and hash every bone quaternion, root transform and
//                   one rendered frame, to prove the flag-off path is identical to main (compare wired vs reference).
//   POSES=1         capture 8 close-ups of one moving player, flag off and on, into OUT/poses-{off,on}.png.
//
// node workout/island/design/foot-contact-v1/tools/measure-hoops-wired.mjs <out-dir>
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachAudit, sampleGame } from './hoops-audit-page.mjs';
import { compareRuns } from './hoops-audit-metrics.mjs';
import { offlineVenue } from './hoops-audit-venue.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(fileURLToPath(new URL('../../../../../', import.meta.url)));
const island = '/workout/island';
const origin = 'http://127.0.0.1:39123';
const seed = Number(process.env.SEED || 4242);
const flag = 'hoopsFootContact';
const mode = process.env.MODE || 'wired';
const refDir = process.env.REF_DIR;
const ticks = Number(process.env.FOOT_CONTACT_TICKS || 900);
const out = path.resolve(process.argv[2] || '.');
const mime = {
  '.mjs': 'text/javascript', '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary',
};
if (mode === 'reference' && !refDir) throw new Error('MODE=reference needs REF_DIR with hoops-tall.mjs and hoops-view.mjs from origin/main');

function replaceOnce(source, from, to) {
  if (source.indexOf(from) < 0 || source.indexOf(from) !== source.lastIndexOf(from)) throw new Error('Insertion point: ' + from);
  return source.replace(from, to);
}

async function body(pathname, filename) {
  if (mode === 'reference' && /\/minigames\/hoops-(tall|view)\.mjs$/.test(pathname)) return readFile(path.join(refDir, path.basename(pathname)));
  return readFile(filename);
}

function instrument(pathname, buffer) {
  if (pathname === island + '/minigames/hoops-session.mjs') return replaceOnce(buffer.toString(), 'holdReplay:false};', 'hold:true,holdReplay:true};');
  if (pathname === island + '/minigames/hoops-view.mjs') {
    let source = replaceOnce(buffer.toString(), 'av.root.visible=true;av.root.position.set(p.x,p.y*0.85,p.z);av.root.rotation.y=p.face;',
      'av.root.visible=true;if (!globalThis.__footAuditPicture) { av.root.position.set(p.x,p.y*0.85,p.z);av.root.rotation.y=p.face; }');
    source = replaceOnce(source, 'av.pose(p,{defending,dribbling:', mode === 'reference'
      ? 'if (!globalThis.__footAuditPicture) av.pose(p,{footAuditLive:s.phase === \'live\' && !state.replay,defending,dribbling:'
      : 'if (!globalThis.__footAuditPicture) av.pose(p,{defending,dribbling:');
    return offlineVenue(source, replaceOnce);
  }
  if (pathname !== island + '/minigames/hoops-tall.mjs') return buffer;
  const source = buffer.toString().replaceAll('performance.now()', 'globalThis.__footAuditMs');
  if (mode === 'wired') {
    // read-only probes: a second adapter instance only samples joint and sole positions; the result is the game's own
    return replaceOnce(source, ' av.pose=function(p,ctx={},dt){',
      ' const footAuditProbe=createCanonicalFootContact(root);av.footAuditSample=()=>footAuditProbe.sample();av.footAuditBind=footAuditProbe.sample();\n' +
      ' Object.defineProperty(av,"footAuditResult",{get:()=>av.footContactResult});\n' +
      ' av.pose=function(p,ctx={},dt){');
  }
  // reference: Codex's patch from measure-hoops.mjs, verbatim
  const imports = 'import {createCanonicalFootContact,hoopsLoopClipSpeed} from "' + island + '/design/foot-contact-v1/canonical-foot-contact.mjs";\n';
  let updated = replaceOnce(source, ' av.pose=function(p,ctx={},dt){',
    ' const footContact=createCanonicalFootContact(root);\n av.footAuditSample=()=>footContact.sample();\n av.footAuditBind=footContact.sample();\n' +
    ' const useFootContact=new URLSearchParams(location.search).get("' + flag + '")==="1";\n let footAuditPrevious=null;\n av.pose=function(p,ctx={},dt){');
  updated = replaceOnce(updated, '  // weights and times:',
    '   const footAuditSpeed=Math.hypot(p.vx||0,p.vz||0);\n' +
    '   const footAuditClipSpeed=hoopsLoopClipSpeed(plan,{profileGaits:assets.gaits13?.[profile],clipData:clipData(plan.clip),stopClips:SCa,scale});\n' +
    '   if(useFootContact){const active=ctx.footAuditLive&&footAuditClipSpeed!=null;\n' +
    '    const rate=footContact.playbackRate({dt,bodySpeed:footAuditSpeed,clipSpeed:footAuditClipSpeed,active,previousRate:plan.rate});\n' +
    '    if(active)plan={...plan,rate};}\n   // weights and times:');
  updated = replaceOnce(updated, '  // for the view: state name',
    '   if(useFootContact){\n' +
    '    const reset=!ctx.footAuditLive||!footAuditPrevious||Math.hypot(p.x-footAuditPrevious.x,p.z-footAuditPrevious.z)>=.3;\n' +
    '    footAuditPrevious={x:p.x,z:p.z};\n' +
    '    const frame={dt,groundY:0.008,bodySpeed:footAuditSpeed,active:ctx.footAuditLive&&!ownsJump&&p.y<.02&&!p.air,reset};\n' +
    '    av.footAuditResult=footContact.update(frame);\n   }\n   // for the view: state name');
  return imports + updated;
}

function compressedGLB(file) {
  if (file.length < 20 || file.toString('ascii', 0, 4) !== 'glTF') return null;
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
  return gltf.extensionsUsed?.find(name => /draco|meshopt|basisu|ktx2/i.test(name));
}
const digest = value => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');

// in page: step with the flag as given, hash every bone quaternion and root transform of every visible avatar per tick,
// then render one frame at 844x390 and hash its pixels
function fingerprintGame({ ticks }) {
  const debug = window.__session.debug, audit = globalThis.__footAudit, view = debug.view;
  const draw = view.renderer.render;
  view.renderer.render = () => {};
  audit.warmup(debug);
  const perTick = [];
  let snap;
  for (let i = 0; i < ticks; i++) {
    snap = audit.step(debug, i);
    const values = [];
    for (const [id, av] of [...view.avatars].sort((a, b) => String(a[0]).localeCompare(String(b[0])))) {
      if (!av.root.visible) continue;
      values.push(id, ...av.root.matrixWorld.elements.map(n => n.toFixed(7)));
      av.root.traverse(node => { if (node.isBone) values.push(node.name, ...node.quaternion.toArray().map(n => n.toFixed(7))); });
    }
    perTick.push(values.join(','));
  }
  view.renderer.render = draw;
  view.resize(844, 390, 1);
  view.render(snap, snap, 1, 0);
  const gl = view.renderer.getContext();
  const pixels = new Uint8Array(844 * 390 * 4);
  gl.readPixels(0, 0, 844, 390, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  let h = 2166136261;
  for (let i = 0; i < pixels.length; i++) h = Math.imul(h ^ pixels[i], 16777619) >>> 0;
  const flagged = [...view.avatars.values()].filter(av => av.footContact).length;
  return { perTick, pixelHash: h.toString(16), avatarsWithFootContact: flagged, engine: audit.signature(snap) };
}

// in page: 8 close-ups of one player at the given ticks (or pick a fast grounded player at the first tick)
function poseShots({ ticks, id }) {
  const debug = window.__session.debug, audit = globalThis.__footAudit, view = debug.view;
  const draw = view.renderer.render;
  view.renderer.render = () => {};
  audit.warmup(debug);
  const shots = [];
  let snap, chosen = id;
  const last = Math.max(...ticks);
  for (let i = 0; i <= last; i++) {
    snap = audit.step(debug, i);
    if (!ticks.includes(i)) continue;
    if (!chosen) chosen = snap.players.filter(p => p.y < 0.02).sort((a, b) => Math.hypot(b.vx, b.vz) - Math.hypot(a.vx, a.vz))[0].id;
    const p = snap.players.find(q => q.id === chosen);
    const az = (p.face || 0) + 1.35;
    view.renderer.render = draw;
    view.setCameraOverride({ x: p.x + Math.sin(az) * 2.4, y: 0.75, z: p.z + Math.cos(az) * 2.4 }, { x: p.x, y: 0.55, z: p.z }, 34);
    view.snapCamera();
    view.resize(422, 390, 1);
    globalThis.__footAuditPicture = true;
    view.render(snap, snap, 1, 0);
    globalThis.__footAuditPicture = false;
    shots.push({ tick: i, speed: Math.hypot(p.vx, p.vz), image: view.renderer.domElement.toDataURL('image/png') });
    view.renderer.render = () => {};
  }
  return { id: chosen, shots };
}

const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--disable-background-networking'],
});
try {
  await mkdir(out, { recursive: true });
  const cache = new Map();
  async function withGame(enabled, fn) {
    const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, serviceWorkers: 'block' });
    try {
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin || !url.pathname.startsWith('/workout/')) return route.abort();
        const pathname = decodeURIComponent(url.pathname);
        const filename = path.resolve(root, '.' + pathname), ext = path.extname(filename);
        if (!filename.startsWith(root + path.sep) || /\.(wasm|ktx2)$/i.test(ext) || /\/(draco|meshopt|ktx2)(\/|\.)/i.test(pathname)) return route.abort();
        if (!cache.has(pathname)) {
          const bytes = await body(pathname, filename).catch(e => (e.code === 'ENOENT' || e.code === 'EISDIR' ? null : Promise.reject(e)));
          cache.set(pathname, !bytes ? null : ext === '.glb' && compressedGLB(bytes) ? false : instrument(pathname, bytes));
        }
        const b = cache.get(pathname);
        if (b === false) return route.abort();
        if (b == null) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ status: 200, contentType: mime[ext] || 'application/octet-stream', body: b });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(attachAudit, seed);
      const query = new URLSearchParams({ dev: '1', dur: '3600', seed: String(seed), hoopsAuto: '1', hoopsQuality: '2', hoopsProfile: 'quick', hoopsReferee: '0', dpr: '0.15' });
      if (enabled != null) query.set(flag, String(Number(enabled)));
      await page.goto(origin + island + '/tools/perf-hoops.html?' + query, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__session?.debug?.view || window.__session?.snapshot?.error, null, { timeout: 180_000 });
      const error = await page.evaluate(() => window.__session.snapshot.error);
      if (error) throw new Error(error);
      const result = await fn(page);
      if (errors.length) throw new Error(errors.join('\n'));
      return result;
    } finally { await context.close(); }
  }

  const report = { mode, seed, ticks, browser: browser.version() };
  if (process.env.SKIP_METRICS !== '1') {
    const baseline = await withGame(false, page => page.evaluate(sampleGame, { ticks }));
    const corrected = await withGame(true, page => page.evaluate(sampleGame, { ticks }));
    if (digest(baseline.engine) !== digest(corrected.engine)) throw new Error('Seed replay generated different engine trajectories');
    const { metrics } = compareRuns(baseline, corrected);
    Object.assign(report, { engineTrajectorySha256: digest(baseline.engine), baselineRowsSha256: digest(baseline.rows), view: corrected.view, ...metrics });
    console.log('rows', baseline.rows.length, corrected.rows.length);
  }
  if (process.env.FINGERPRINT === '1') {
    const fp = {};
    for (const [name, enabled] of [['noFlag', null], ['flag0', false], ['flag1', true]]) {
      const r = await withGame(enabled, page => page.evaluate(fingerprintGame, { ticks: Number(process.env.FP_TICKS || 600) }));
      fp[name] = { poseSha256: digest(r.perTick.join('\n')), pixelHash: r.pixelHash, engineSha256: digest(r.engine), avatarsWithFootContact: r.avatarsWithFootContact };
      if (name === 'noFlag') fp.firstTicks = r.perTick.slice(0, 1).map(digest);
    }
    report.fingerprint = fp;
  }
  if (process.env.POSES === '1') {
    const shotTicks = [300, 306, 312, 318, 324, 330, 336, 342];
    const off = await withGame(false, page => page.evaluate(poseShots, { ticks: shotTicks, id: null }));
    const on = await withGame(true, page => page.evaluate(poseShots, { ticks: shotTicks, id: off.id }));
    const sheet = await browser.newPage({ viewport: { width: 4 * 422, height: 2 * 420 } });
    for (const [name, run] of [['off', off], ['on', on]]) {
      await sheet.setContent(`<!doctype html><html lang="he"><style>body{margin:0;background:#111;color:#eee;font:15px system-ui;display:grid;grid-template-columns:repeat(4,422px)}
        figure{margin:0;position:relative}img{display:block;width:422px;height:390px}figcaption{height:30px;line-height:30px;padding:0 8px;direction:rtl}</style>
        ${run.shots.map(s => `<figure><img src="${s.image}"><figcaption>${name === 'on' ? 'דגל דלוק' : 'דגל כבוי'} · טיק ${s.tick} · ${s.speed.toFixed(2)} מ׳/ש · ${run.id}</figcaption></figure>`).join('')}</html>`);
      await sheet.screenshot({ path: path.join(out, `poses-${name}.png`) });
    }
    report.poses = { player: off.id, ticks: shotTicks };
  }
  await writeFile(path.join(out, `hoops-feet-${mode}-${seed}.json`), JSON.stringify(report, null, 2) + '\n');
  const brief = { ...report };
  console.log(JSON.stringify(brief, (k, v) => (k === 'clips' ? undefined : v), 1).slice(0, 6000));
} finally { await browser.close(); }
