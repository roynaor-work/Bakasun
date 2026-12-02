import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachAudit, sampleGame, captureGame } from './hoops-audit-page.mjs';
import { compareRuns } from './hoops-audit-metrics.mjs';
import { offlineVenue } from './hoops-audit-venue.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(fileURLToPath(new URL('../../../../../', import.meta.url)));
const island = '/workout/island';
const auditPath = island + '/design/foot-contact-v1';
const origin = 'http://127.0.0.1:39123';
const seed = 4242;
const groundY = 0.008;
const flag = 'hoopsFootContact';
const ticks = Number(process.env.FOOT_CONTACT_TICKS || 900);
if (!Number.isInteger(ticks) || ticks < 2) throw new Error('FOOT_CONTACT_TICKS must be an integer of at least 2');
const out = path.resolve(process.argv[2] || fileURLToPath(new URL('../verification/', import.meta.url)));
const trace = process.env.FOOT_CONTACT_TRACE;
const mime = {
  '.mjs': 'text/javascript', '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary',
};

function replaceOnce(source, from, to) {
  if (source.indexOf(from) < 0 || source.indexOf(from) !== source.lastIndexOf(from)) {
    throw new Error('The base source does not match the audit insertion point: ' + from);
  }
  return source.replace(from, to);
}

function instrument(pathname, buffer) {
  if (pathname === island + '/minigames/hoops-session.mjs') {
    return replaceOnce(buffer.toString(), 'holdReplay:false};',
      'hold:true,holdReplay:true};');
  }
  if (pathname === island + '/minigames/hoops-view.mjs') {
    let source = replaceOnce(buffer.toString(), 'av.root.visible=true;av.root.position.set(p.x,p.y*0.85,p.z);av.root.rotation.y=p.face;',
      'av.root.visible=true;if (!globalThis.__footAuditPicture) { av.root.position.set(p.x,p.y*0.85,p.z);av.root.rotation.y=p.face; }');
    source = replaceOnce(source, 'av.pose(p,{defending,dribbling:',
      'if (!globalThis.__footAuditPicture) av.pose(p,{footAuditLive:s.phase === \'live\' && !state.replay,defending,dribbling:');
    return offlineVenue(source, replaceOnce);
  }
  if (pathname !== island + '/minigames/hoops-tall.mjs') return buffer;
  const source = buffer.toString().replaceAll('performance.now()', 'globalThis.__footAuditMs');
  const imports = 'import {createCanonicalFootContact,hoopsLoopClipSpeed} from "' + auditPath + '/canonical-foot-contact.mjs";\n';
  let updated = replaceOnce(source, ' av.pose=function(p,ctx={},dt){',
    ' const footContact=createCanonicalFootContact(root);\n' +
    ' av.footAuditSample=()=>footContact.sample();\n' +
    ' av.footAuditBind=footContact.sample();\n' +
    ' const useFootContact=new URLSearchParams(location.search).get("' + flag + '")==="1";\n' +
    ' let footAuditPrevious=null;\n' +
    ' av.pose=function(p,ctx={},dt){');
  updated = replaceOnce(updated, '  // weights and times:',
    '   const footAuditSpeed=Math.hypot(p.vx||0,p.vz||0);\n' +
    '   const footAuditClipSpeed=hoopsLoopClipSpeed(plan,{profileGaits:assets.gaits13?.[profile],clipData:clipData(plan.clip),stopClips:SCa,scale});\n' +
    '   if(useFootContact){const active=ctx.footAuditLive&&footAuditClipSpeed!=null;\n' +
    '    const rate=footContact.playbackRate({dt,bodySpeed:footAuditSpeed,clipSpeed:footAuditClipSpeed,active,previousRate:plan.rate});\n' +
    '    if(active)plan={...plan,rate};}\n' +
    '   // weights and times:');
  updated = replaceOnce(updated, '  // for the view: state name',
    '   if(useFootContact){\n' +
    '    const reset=!ctx.footAuditLive||!footAuditPrevious||Math.hypot(p.x-footAuditPrevious.x,p.z-footAuditPrevious.z)>=.3;\n' +
    '    footAuditPrevious={x:p.x,z:p.z};\n' +
    '    const frame={dt,groundY:' + groundY + ',bodySpeed:footAuditSpeed,active:ctx.footAuditLive&&!ownsJump&&p.y<.02&&!p.air,reset};\n' +
    '    globalThis.__footAuditFrames?.push({index:globalThis.__footAuditIndex,id:p.id,clip:plan.clip??plan.lower,frame:{...frame,legs:footContact.sample()}});\n' +
    '    av.footAuditResult=footContact.update(frame);\n' +
    '   }\n' +
    '   // for the view: state name');
  return imports + updated;
}

function compressedGLB(file) {
  if (file.length < 20 || file.toString('ascii', 0, 4) !== 'glTF') return null;
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
  return gltf.extensionsUsed?.find(name => /draco|meshopt|basisu|ktx2/i.test(name));
}

function engineDigest(engine) {
  return createHash('sha256').update(JSON.stringify(engine)).digest('hex');
}

function imagePanel(capture, title, speed) {
  const [prior, current] = capture.points;
  const deltaX = current.x - prior.x;
  const deltaY = current.y - prior.y;
  const path = prior.visible && current.visible ? `
      <i class="track" style="left:${prior.x}px;top:${prior.y}px;width:${Math.hypot(deltaX, deltaY)}px;transform:rotate(${Math.atan2(deltaY, deltaX)}rad)"></i>
      <i class="prior" style="left:${prior.x}px;top:${prior.y}px"></i>
      <i class="current" style="left:${current.x}px;top:${current.y}px"></i>` : '';
  return `<figure><figcaption dir="rtl">${title} · ${speed.toFixed(2)} מ׳/ש</figcaption>
    <div class="shot"><img alt="${title}" src="${capture.image}">${path}</div></figure>`;
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--disable-background-networking'],
});
try {
  await mkdir(out, { recursive: true });
  const assetCache = new Map();
  async function withGame(enabled, fn) {
    const context = await browser.newContext({
      viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true,
      deviceScaleFactor: 1, serviceWorkers: 'block',
    });
    const blocked = new Set();
    try {
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin || !url.pathname.startsWith('/workout/')) {
          blocked.add(url.origin === origin ? url.pathname : url.origin);
          return route.abort();
        }
        const pathname = decodeURIComponent(url.pathname);
        const filename = path.resolve(root, '.' + pathname);
        const ext = path.extname(filename);
        if (!filename.startsWith(root + path.sep) || /\.(wasm|ktx2)$/i.test(ext) || /\/(draco|meshopt|ktx2)(\/|\.)/i.test(pathname)) {
          blocked.add(pathname);
          return route.abort();
        }
        if (!assetCache.has(pathname)) {
          const bytes = await readFile(filename).catch(error => {
            if (error.code === 'ENOENT' || error.code === 'EISDIR') return null;
            throw error;
          });
          if (!bytes) assetCache.set(pathname, null);
          else if (ext === '.glb' && compressedGLB(bytes)) assetCache.set(pathname, false);
          else assetCache.set(pathname, instrument(pathname, bytes));
        }
        const body = assetCache.get(pathname);
        if (body === false) {
          blocked.add(pathname);
          return route.abort();
        }
        if (body == null) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ status: 200, contentType: mime[ext] || 'application/octet-stream', body });
      });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', error => pageErrors.push(error.message));
      await page.addInitScript(attachAudit, seed);
      const query = new URLSearchParams({
        dev: '1', dur: '3600', seed: String(seed), hoopsAuto: '1', hoopsQuality: '2',
        hoopsProfile: 'quick', hoopsReferee: '0', dpr: '0.15', [flag]: String(Number(enabled)),
      });
      await page.goto(origin + island + '/tools/perf-hoops.html?' + query, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__session?.debug?.view || window.__session?.snapshot?.error,
        null, { timeout: 120_000 });
      const error = await page.evaluate(() => window.__session.snapshot.error);
      if (error) throw new Error(error);
      const result = await fn(page);
      if (pageErrors.length) throw new Error(pageErrors.join('\n'));
      return { ...result, blockedRequests: [...blocked].sort() };
    } finally {
      await context.close();
    }
  }

  const baseline = await withGame(false, page => page.evaluate(sampleGame, { ticks }));
  console.log('Baseline captured:', baseline.rows.length, 'eligible player-ticks');
  const corrected = await withGame(true, page => page.evaluate(sampleGame, { ticks, recordFK: Boolean(trace) }));
  console.log('Correction captured:', corrected.rows.length, 'eligible player-ticks');
  if (trace) await writeFile(trace, JSON.stringify({ baseline, corrected }));
  const baselineDigest = engineDigest(baseline.engine);
  const correctedDigest = engineDigest(corrected.engine);
  if (baselineDigest !== correctedDigest) throw new Error('Seed replay generated different engine trajectories');
  const { metrics, example } = compareRuns(baseline, corrected);
  const report = {
    base: 'c59996e92114cbe2f5d1d7dae6c311126e6bef71',
    seed, ticks, rateHz: 60, groundYMeters: groundY, featureFlag: flag,
    warmup: [32, 120], engineTrajectorySha256: baselineDigest,
    browser: browser.version(), before: baseline.view, after: corrected.view,
    blockedRequests: [...new Set([...baseline.blockedRequests, ...corrected.blockedRequests])],
    ...metrics, example,
  };
  await writeFile(path.join(out, 'hoops-feet-4242.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));

  if (process.env.FOOT_CONTACT_SKIP_CAPTURE !== '1') {
    if (!example) throw new Error('No moving stance frame was available for the capture');
    const before = await withGame(false, page => page.evaluate(captureGame, example));
    const after = await withGame(true, page => page.evaluate(captureGame, example));
    if (before.signature !== after.signature || before.signature !== example.signature) {
      throw new Error('Screenshot replay did not reproduce the selected engine frame');
    }
    if (Math.abs(before.speed - example.before) > 1e-5 || Math.abs(after.speed - example.after) > 1e-5) {
      throw new Error('Screenshot replay did not reproduce the selected sole speeds');
    }
    const composition = await browser.newPage({ viewport: { width: 1712, height: 468 } });
    await composition.setContent(`<!doctype html><html lang="he"><style>
      body{margin:0;background:#121823;color:#f5f7fb;font:17px system-ui}
      main{display:flex;gap:8px;padding:8px} figure{margin:0;flex:1}
      figcaption{padding:5px 8px 8px;text-align:right}
      .shot{position:relative;overflow:hidden}img{display:block;width:844px;height:390px}
      i{position:absolute;display:block;color:#32e3d5;filter:drop-shadow(0 1px 2px #11202c)}
      .track{height:0;border-top:2px solid currentColor;transform-origin:left}
      .prior,.current{box-sizing:border-box;transform:translate(-50%,-50%);border-radius:50%}
      .prior{width:16px;height:16px;border:2px solid currentColor}
      .current{width:8px;height:8px;background:currentColor}
      footer{padding:0 16px;text-align:right;font-size:14px;color:#c6d2e2}
      </style><main>
      ${imagePanel(before, 'לפני', example.before)}
      ${imagePanel(after, 'אחרי', example.after)}
      </main><footer dir="rtl">עיגול חלול מסמן את הדגימה הקודמת. נקודה מלאה מסמנת את הדגימה הנוכחית.</footer></html>`);
    await composition.screenshot({ path: path.join(out, 'before-after.png'), animations: 'disabled' });
    await composition.close();
  }
} finally {
  await browser.close();
}
