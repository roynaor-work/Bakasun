import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';
import { browser, create } from './chromium.mjs';

const [direction, name, ...customActions] = process.argv.slice(2);
let dimensions = direction === 'landscape' ? [844, 390] : [390, 844];
const debugPort = Number(process.env.ISLAND_CHROME_PORT ?? 9317);
const chrome = await browser(debugPort);
const tab = await create(chrome, ...dimensions, debugPort);
await tab.send('Page.bringToFront');
const output = process.env.ISLAND_AUDIT_OUTPUT ?? path.join(import.meta.dirname, '..', 'verification');
await mkdir(output, { recursive: true });

async function waitFor(expression, timeout = 110000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await tab.evaluate(expression)) return; } catch {}
    await sleep(120);
  }
  throw new Error('Timed out: ' + expression);
}

async function screenshot(label, expectViewport = dimensions) {
  const result = await tab.snapshot();
  if (result.viewport.join() !== expectViewport.join() || result.dpr !== 1 || result.scale !== 1) {
    throw new Error('Unexpected viewport: ' + JSON.stringify(result.viewport));
  }
  const file = path.join(output, [direction, name, label].filter(Boolean).join('-') + '_before');
  await tab.shot(file + '.png');
  await writeFile(file + '.json', JSON.stringify(result, null, 2));
  console.log(label, result.viewport, result.scope.className, 'touches=' + result.trace.contacts.length,
    'words=' + result.words.reduce((sum, item) => sum + item.count, 0));
}

async function swipe(selector) {
  const box = await tab.evaluate('(() => { const t=document.querySelector(' + JSON.stringify(selector) + '); if(!t)return null; const r=t.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()');
  if (!box) throw new Error('Missing scroll area: ' + selector);
  const [l, t, r, b] = box;
  const height = await tab.evaluate('innerHeight');
  const x = Math.round(l + (r - l) * .62);
  const bottom = Math.round(Math.min(b - 12, height - 8));
  const top = Math.round(Math.max(t + 12, 8));
  await tab.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: bottom }] });
  for (let n = 1; n <= 9; n++) {
    const y = Math.round(bottom - (bottom - top) * n / 9);
    await tab.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await sleep(32);
  }
  await tab.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await tab.evaluate('auditTrace.contacts.at(-1).gesture = "swipe"');
  await sleep(480);
}

function recipe() {
  const common = [
    'wait=window.__islandBooted && document.querySelector(".avatar-modal")',
    'sleep=1900',
    ...(name === 'common' ? ['shot=avatar'] : []),
    'tap=[data-action=avatar-start]',
    ...(name === 'common' ? ['shot=city'] : []),
    'tap=[data-action=quick-games]',
    'wait=[...document.querySelectorAll(".adventure-emblem img")].every(img=>img.complete)',
    'sleep=550',
  ];
  if (name === 'common') {
    return ['wait=document.querySelector("[data-boot-splash]") && !document.querySelector("[data-boot-splash]").hidden',
      'shot=boot', ...common, 'shot=library'];
  }
  const start = name === 'streetSlam' ? '[data-action=hoops-play-next]' : '[data-action=stage-play][data-stage="1"]';
  const sound = '[data-action=game-help-again]';
  const play = '[data-action=game-understood]';
  const shell = 'document.querySelector(".game-screen")';
  const ready = shell + ' && !document.querySelector(".shell-countdown") && !document.querySelector(".game-pause-sheet")';
  return [
    ...common,
    'reveal=[data-game-id=' + name + ']|[data-game-library]|library',
    'tap=[data-game-id=' + name + ']',
    'sleep=600',
    'shot=home',
    'reveal=[data-action=game-play]|[data-game-home]|home-scroll',
    'tap=[data-action=game-play]',
    'shot=stages',
    'reveal=' + start + '|[data-stage-map]|stages-scroll',
    'tap=' + start,
    'shot=help',
    'reveal=' + play + '|[data-intro]|help-scroll',
    ...(name === 'soccer' ? ['tap=' + sound, 'mark=audio', 'sleep=650', 'shot=help-audio'] : []),
    'tap=' + play,
    'wait=document.querySelector(".howto-frame img")?.naturalWidth > 0',
    'shot=demo',
    'wait=' + shell,
    ...(name === 'tennis' && direction === 'portrait'
      ? ['wait=' + shell + '?.dataset.orientationBlocked==="true"', 'shot=rotate', 'rotate=landscape'] : []),
    'wait=' + ready,
    ...(name === 'streetSlam' ? [
      'shot=loading',
      'wait=document.querySelector(".hoops-loading")?.hidden===true',
    ] : []),
    ...(name === 'alpineRush' ? [
      'wait=document.querySelector(".game-screen").dataset.alpinePhase==="menu" && !document.querySelector("[data-action=alpine-start]")?.disabled',
      'shot=theme',
      'tap=[data-action=alpine-start]',
      'wait=document.querySelector(".game-screen").dataset.alpinePhase==="racing"',
    ] : []),
    ...(name === 'islandRacing' ? ['optional=[data-action=race-start]|start-grid'] : []),
    'sleep=1050',
    'shot=first-play',
  ];
}

function testHit(selector) {
  const element = document.querySelector(selector);
  if (!element || element.disabled) return false;
  const r = element.getBoundingClientRect();
  return element.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
}

try {
  await tab.send('Page.navigate', { url: process.env.ISLAND_AUDIT_URL ?? 'http://127.0.0.1:8768/workout/island/' });
  for (const action of customActions.length ? customActions : recipe()) {
    const split = action.indexOf('=');
    const key = action.slice(0, split);
    const value = action.slice(split + 1);
    if (key === 'shot') await screenshot(value);
    else if (key === 'wait') await waitFor(value);
    else if (key === 'sleep') await sleep(Number(value));
    else if (key === 'expr') console.log(JSON.stringify(await tab.evaluate(value)));
    else if (key === 'swipe') await swipe(value);
    else if (key === 'mark') await tab.evaluate('auditTrace.contacts.at(-1).purpose=' + JSON.stringify(value));
    else if (key === 'optional') {
      const [selector, label] = value.split('|');
      if (await tab.evaluate('(' + testHit.toString() + ')(' + JSON.stringify(selector) + ')')) {
        await screenshot(label);
        await tab.tapSelector(selector);
      }
    }
    else if (key === 'rotate') {
      dimensions = dimensions.slice().reverse();
      const [width, height] = dimensions;
      await tab.send('Emulation.setDeviceMetricsOverride', {
        width, height, deviceScaleFactor: 1, mobile: true,
        screenOrientation: { type: width > height ? 'landscapePrimary' : 'portraitPrimary', angle: width > height ? 90 : 0 },
      });
      await sleep(600);
    } else if (key === 'reveal') {
      const [target, region, label] = value.split('|');
      for (let n = 1; n <= 8; n++) {
        const present = await tab.evaluate('(' + testHit.toString() + ')(' + JSON.stringify(target) + ')');
        if (present) break;
        await swipe(region);
        if (label) await screenshot(label + '-' + n);
        if (n === 8) throw new Error('Cannot reveal ' + target);
      }
    }
    else if (key === 'tap') {
      const target = value.split(',');
      if (target.length === 2 && target.every(Number)) await tab.tap(...target.map(Number));
      else await tab.tapSelector(value);
      await sleep(240);
    } else throw new Error('Unknown action: ' + key);
  }
} catch (error) {
  console.error(error.message);
  try { await screenshot('stopped'); } catch (other) { console.error(other.message); }
  console.error(JSON.stringify(tab.events.filter(event =>
    event.method === 'Runtime.exceptionThrown' || event.method === 'Network.loadingFailed' || event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error' || (event.method === 'Network.responseReceived' && event.params.response.status >= 400)
  ).map(event => event.params.response?.url ?? event.params.exceptionDetails?.text ?? event.params.errorText ?? event.params.args?.[0]?.description).slice(0, 35)));
  process.exitCode = 1;
} finally {
  tab.close();
  await tab.dispose().catch(() => {});
  chrome.close();
}
