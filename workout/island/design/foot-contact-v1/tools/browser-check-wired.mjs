// Claude, 02/12/2026: the wired game under the shipped CSP on a real local server (tests/helpers/island-browser.mjs), full v8 venue
// (Draco allowed), 844x390, with ?hoopsFootContact absent / 0 / 1. Reports page errors, CSP violations, how many avatars carry an
// adapter, contact phases and the adapter's own cost per update.
// ISLAND_PLAYWRIGHT=<playwright/index.mjs> node workout/island/design/foot-contact-v1/tools/browser-check-wired.mjs <out-dir>
import {serveIsland,installIslandCspMonitor,islandChromium} from '../../../../../tests/helpers/island-browser.mjs';
const out = process.argv[2] || '.';
const chromium = await islandChromium();
const server = await serveIsland();
const browser = await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
const results = {};
try {
  for (const flag of (process.env.FLAGS||'none,0,1').split(',')) {
    const context = await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});
    const monitor = await installIslandCspMonitor(context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    const q = new URLSearchParams({dev:'1',hoopsAuto:'1',seed:'4242',hoopsQuality:'2',dpr:'0.5',dur:'3600',hoopsReferee:'0'});
    if (flag !== 'none') q.set('hoopsFootContact', flag);
    await page.goto(server.url + 'tools/perf-hoops.html?' + q, {waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.__session?.debug?.view || window.__session?.snapshot?.error, null, {timeout:240000});
    await page.waitForTimeout(4000);
    await page.evaluate(() => { const t = globalThis.__fcT = {ms:0,calls:0}; for (const av of window.__session.debug.view.avatars.values()) if (av.footContact) { const u = av.footContact.update; av.footContact.update = f => { const a = performance.now(); const r = u(f); t.ms += performance.now() - a; t.calls++; return r; }; } });
    await page.waitForTimeout(6000);
    const info = await page.evaluate(() => {
      const view = window.__session.debug?.view; if(!view) return {noView:true,error:window.__session.snapshot?.error||null,phase:window.__session.snapshot?.phase}; const avs = [...view.avatars.values()];
      const phases = {};
      for (const av of avs) for (const side of ['left','right']) { const ph = av.footContactResult?.legs?.[side]?.phase; if (ph) phases[ph] = (phases[ph]||0) + 1; }
      return {error: window.__session.snapshot.error || null, avatars: avs.length, withFootContact: avs.filter(a => a.footContact).length, phases,
        arena: view.metrics().arenaSource, tick: window.__session.snapshot.tick, phase: window.__session.snapshot.phase, footContactCost: globalThis.__fcT};
    });
    await page.screenshot({path: `${out}/browser-844x390-flag-${flag}.png`, timeout:180000});
    let csp = 'clean';
    try { await monitor.assertClean(); } catch (e) { csp = String(e.message).slice(0, 400); }
    results[flag] = {...info, errors, csp};
    await monitor.dispose(); await context.close();
  }
} finally { await browser.close(); await server.close(); }
console.log(JSON.stringify(results, null, 1));
