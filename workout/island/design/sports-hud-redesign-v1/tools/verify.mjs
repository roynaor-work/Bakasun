import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.resolve(process.argv[2] || path.join(root, 'verification'));
const origin = 'http://sports-preview.test';
const files = new Map([
  ['/preview.html', 'text/html'], ['/hud.css', 'text/css'], ['/preview.css', 'text/css'],
  ['/art/court.svg', 'image/svg+xml'], ['/art/pitch.svg', 'image/svg+xml'],
]);
const states = ['hoops-live', 'hoops-shot', 'soccer-live', 'soccer-shot'];
const themes = ['arena', 'line', 'pulse'];
const profiles = [
  {name:'target', width:844, height:390, safe:[0, 0, 0, 0], dir:'rtl'},
  {name:'left-notch', width:844, height:390, safe:[44, 0, 0, 21], dir:'rtl'},
  {name:'right-notch', width:844, height:390, safe:[0, 8, 44, 21], dir:'rtl'},
  {name:'left-to-right', width:844, height:390, safe:[0, 0, 0, 0], dir:'ltr'},
  {name:'narrow-preview', width:390, height:844, safe:[0, 0, 0, 0], dir:'rtl'},
];

function boxesOverlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function edgeGap(a, b) {
  const horizontal = Math.max(0, a.x - b.x - b.width, b.x - a.x - a.width);
  const vertical = Math.max(0, a.y - b.y - b.height, b.y - a.y - a.height);
  return Math.hypot(horizontal, vertical);
}

function colorRatio(fg, bg) {
  const luminance = color => {
    let channels = color.startsWith('#')
      ? color.slice(1).match(/../g).map(channel => parseInt(channel, 16))
      : color.match(/[\d.]+/g).map(Number);
    assert.equal(channels.length, 3, 'Opaque RGB pair expected: ' + color);
    channels = channels.map(value => {
      const v = value / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
  };
  const light = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (light[0] + .05) / (light[1] + .05);
}

function sample(hud) {
  function describe(node, origin) {
    const rect = node.getBoundingClientRect(), css = getComputedStyle(node);
    return {
      x:rect.x - origin.x, y:rect.y - origin.y, width:rect.width, height:rect.height,
      fontSize:parseFloat(css.fontSize), color:css.color, background:css.backgroundColor,
    };
  }
  const origin = hud.getBoundingClientRect(), one = selector => hud.querySelector(selector);
  const board = one('.sh-board');
  const boxes = Object.fromEntries(Array.from(
    hud.querySelectorAll('[data-hit], [data-box]'),
    el => [el.dataset.hit || el.dataset.box, describe(el, origin)],
  ));
  const hitTests = Array.from(hud.querySelectorAll('[data-hit]'), el => {
    const r = el.getBoundingClientRect();
    return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
  });
  const scoreboardItems = Array.from(board.querySelectorAll('.sh-team-mark,.sh-score,.sh-clock,.sh-shotclock,.sh-period'),
    el => describe(el, origin));
  const style = (el, property) => getComputedStyle(el).getPropertyValue(property).trim();
  const css = getComputedStyle(hud);
  const color = token => css.getPropertyValue('--sh-' + token).trim();
  const contrasts = [
    ['score and clock', style(board, 'color'), style(board, 'background-color')],
    ['period and court clock icon', color('board-muted'), color('board-surface')],
    ['home team circle', color('board-home'), color('board-surface')],
    ['away team diamond', color('board-away'), color('board-surface')],
    ['stamina icon', color('accent'), color('surface')],
    ['locked status icon', color('alert'), color('surface')],
    ['stamina fill', color('accent'), color('track')],
    ['special fill', color('rim'), color('track')],
    ['status track outline', color('edge'), color('track')],
    ['joystick direction', color('ink'), color('raised')],
    ['white focus outline and dark outer ring', '#ffffff', '#141c2b'],
  ];
  for (const el of hud.querySelectorAll('[data-hit]')) {
    const bg = getComputedStyle(el.querySelector('.sh-icon')).backgroundColor;
    contrasts.push([el.dataset.hit + ' icon', style(el.querySelector('.sh-icon'), 'color'),
      bg === 'rgba(0, 0, 0, 0)' ? style(el, 'background-color') : bg]);
  }
  const shotClock = one('.sh-shotclock');
  if (shotClock) contrasts.push(['shot clock', style(shotClock, 'color'), style(shotClock, 'background-color')]);
  const gauge = one('.sh-gauge');
  let gaugeDetails = null;
  if (gauge) {
    const vector = new DOMMatrixReadOnly(style(one('.sh-vector'), 'transform'));
    const ring = hud.dataset.direction === 'pulse';
    gaugeDetails = {
      kind:gauge.dataset.kind,
      value:Number(one('.sh-gauge-meter').getAttribute('aria-valuenow')),
      angle:Math.round(Math.atan2(vector.b, vector.a) * 180 / Math.PI),
      length:ring ? 2 * Math.PI * 21 : one('.sh-linear').getBoundingClientRect().width,
      track:ring ? 'circular' : 'linear',
      ideal:one('.sh-zone-ideal') !== null,
      hatched:one('.sh-zone-good') === null || style(one('.sh-zone-good'), 'background-image').includes('repeating-linear-gradient'),
      ticks:one('.sh-track') !== null && style(one('.sh-track'), 'background-image').includes('repeating-linear-gradient'),
      meterUsesShape:ring ? one('.sh-arc-marker').getAttribute('d').length > 0 : style(one('.sh-marker'), 'transform') !== 'none',
    };
    contrasts.push(['aim arrow', color('accent'), color('raised')],
      ['aim reticle', color('edge'), color('raised')], ['marker dark core against white', '#101825', '#ffffff']);
    if (gaugeDetails.kind === 'timing') {
      contrasts.push(['ideal timing window', '#9ee6f5', color('track')],
        ['timing hatch', '#f7bb82', ring ? color('track') : '#49332d']);
    }
  }
  return {
    stage:{width:origin.width, height:origin.height}, boxes, hitTests, scoreboardItems, contrasts,
    text:hud.innerText.trim(), labelText:Array.from(hud.querySelectorAll('[aria-label]'), el => el.getAttribute('aria-label')).join(' '),
    textDirection:css.direction, digits:style(one('.sh-score'), 'direction'),
    clockSize:Number.parseFloat(style(one('.sh-clock'), 'font-size')),
    scoreSize:Number.parseFloat(style(one('.sh-score'), 'font-size')),
    scoreDigits:style(one('.sh-score'), 'font-variant-numeric'),
    teamDistinct:style(one('.sh-home .sh-team-mark'), 'border-radius') === '50%' &&
      style(one('.sh-away .sh-team-mark'), 'transform') !== 'none',
    stageDistinct:style(one('.sh-period [data-step="current"]'), 'transform') !== 'none',
    warningIcon:shotClock?.querySelector('svg use')?.getAttribute('href'),
    lockedShape:one('.sh-sprint[aria-disabled=true]')?.querySelector('svg use')?.getAttribute('href'),
    gauge:gaugeDetails,
  };
}

const runtime = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--disable-background-networking', '--js-flags=--no-expose-wasm',
    '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>'],
});

await mkdir(out, {recursive:true});
const report = {browser:runtime.version(), dpr:1, physicalDevice:false, cases:[], requests:[], keyboard:[]};
try {
  for (const profile of profiles) {
    const {width, height, dir, safe} = profile;
    const context = await runtime.newContext({
      viewport:{width, height}, deviceScaleFactor:1, isMobile:true, hasTouch:true,
      reducedMotion:'reduce', locale:'he-IL', serviceWorkers:'block',
    });
    const requests = new Set(), blocked = [], errors = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url()), type = files.get(url.pathname);
      if (url.origin !== origin || !type) {
        blocked.push(url.href);
        return route.abort();
      }
      requests.add(url.pathname);
      return route.fulfill({path:path.join(root, url.pathname), contentType:type});
    });
    await context.routeWebSocket('**/*', async route => {
      blocked.push(route.url());
      await route.close();
    });
    await context.addInitScript(() => Object.defineProperty(globalThis, 'WebAssembly', {value:undefined}));
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(origin + '/preview.html');
    const environment = await page.evaluate(() => ({
      wasm:typeof WebAssembly, js:document.scripts.length,
      text:document.body.innerText, noXScroll:document.documentElement.scrollWidth === innerWidth,
    }));
    assert.deepEqual([environment.wasm, environment.js, environment.noXScroll], ['undefined', 0, true]);
    assert.doesNotMatch(environment.text, /[!\p{Script=Arabic}]/u);
    const variables = safe.map((n, i) => '--sh-safe-' + ['left','top','right','bottom'][i] + ':' + n + 'px');
    if (safe.some(Boolean)) await page.addStyleTag({content:'.sh-hud{' + variables.join(';') + '}'});
    if (dir === 'ltr') await page.locator('.sh-hud').evaluateAll(nodes => nodes.forEach(n => n.dir = 'ltr'));
    assert.equal(await page.locator('.sh-scene').count(), 12);
    const stateChoices = await page.locator('.scene-options input').evaluateAll(nodes =>
      nodes.map(n => [n.offsetWidth, n.offsetHeight]));
    assert.ok(stateChoices.every(dimensions => dimensions.every(n => n >= 44)));

    if (profile.name === 'target') {
      await page.keyboard.press('Tab');
      assert.equal(await page.locator(':focus').getAttribute('id'), states[0]);
      await page.keyboard.press('ArrowDown');
      assert.equal(await page.locator('input:checked').getAttribute('id'), states[1]);
      await page.keyboard.press('Tab');
      assert.equal(await page.locator(':focus').getAttribute('data-hit'), 'pause');
      assert.equal(await page.locator(':focus').evaluate(el => getComputedStyle(el).outlineWidth), '3px');
      report.keyboard.push('tab to radio', 'arrow key switches all three previews', 'tab to pause', 'visible pause focus ring');
    }

    for (const state of states) {
      const radio = page.locator('#' + state);
      await radio.scrollIntoViewIfNeeded();
      const radioRect = await radio.boundingBox();
      await page.touchscreen.tap(radioRect.x + radioRect.width / 2, radioRect.y + radioRect.height / 2);
      assert.equal(await radio.isChecked(), true, profile.name + '/' + state + ' touch selector');
      assert.equal(await page.locator('.sh-scene:visible').count(), 3);
      for (const direction of themes) {
        const hud = page.locator(`[data-scene="${state}"] > [data-direction="${direction}"]`);
        const tag = [profile.name, state, direction].join('/');
        await hud.scrollIntoViewIfNeeded();
        const raw = await hud.evaluate(sample);
        const {stage, boxes, hitTests, scoreboardItems, contrasts, text, labelText, ...metrics} = raw;
        if (width === 844) assert.deepEqual(stage, {width:844, height:390}, tag);
        assert.equal(metrics.textDirection, dir, tag);
        assert.equal(metrics.digits, 'ltr', tag);
        assert.equal(metrics.scoreDigits, 'tabular-nums', tag);
        assert.match(text, /^[0-9:/\s]+$/, tag);
        assert.doesNotMatch(labelText, /[!\p{Script=Arabic}]/u, tag);
        assert.ok(hitTests.every(Boolean), tag + ' center hits');
        assert.ok(metrics.teamDistinct && metrics.stageDistinct, tag + ' redundant shapes');
        if (state === 'hoops-shot') assert.equal(metrics.warningIcon, '#sh-alert', tag);
        if (state === 'soccer-shot') assert.equal(metrics.lockedShape, '#sh-lock', tag);
        if (state.endsWith('-shot')) {
          assert.ok(metrics.gauge.meterUsesShape && metrics.gauge.hatched && metrics.gauge.ticks, tag);
          assert.equal(metrics.gauge.angle, state === 'hoops-shot' ? 46 : -54, tag);
        } else {
          assert.equal(metrics.gauge, null, tag);
        }

        const targets = Object.entries(boxes);
        const hitTargets = targets.filter(([id]) => !['board','status','gauge','objective'].includes(id));
        const hitGaps = [];
        for (const [i, [id, box]] of targets.entries()) {
          const [left, top, right, bottom] = safe.map(n => n + 12);
          assert.ok(box.x >= left - .1 && box.y >= top - .1 &&
            box.x + box.width <= stage.width - right + .1 && box.y + box.height <= stage.height - bottom + .1, tag + '/' + id);
          for (const [other, next] of targets.slice(i + 1)) {
            assert.ok(!boxesOverlap(box, next), tag + '/' + id + ' over ' + other);
          }
        }
        for (const [i, [id, box]] of hitTargets.entries()) {
          assert.ok(Math.min(box.width, box.height) >= 44, tag + '/' + id);
          for (const [, next] of hitTargets.slice(i + 1)) hitGaps.push(edgeGap(box,next));
        }
        const close = (actual, expected) => Math.abs(actual - expected) <= .1;
        assert.ok(close(boxes.pause.y, safe[1] + 12) && close(boxes.pause.x + boxes.pause.width, stage.width - safe[2] - 12), tag);
        assert.ok(close(boxes.primary.y + boxes.primary.height, stage.height - safe[3] - 12) &&
          close(boxes.primary.x + boxes.primary.width, stage.width - safe[2] - 12), tag);
        assert.ok(close(boxes.joystick.x, safe[0] + 12), tag);
        for (const [i, item] of scoreboardItems.entries()) {
          assert.ok(item.x >= boxes.board.x && item.x + item.width <= boxes.board.x + boxes.board.width, tag + ' board bounds');
          assert.ok(scoreboardItems.slice(i+1).every(next => !boxesOverlap(item,next)), tag + ' board item overlap');
        }
        const contrastRows = contrasts.map(([label, fg, bg]) => ({label, fg, bg, ratio:colorRatio(fg,bg)}));
        const worstContrast = contrastRows.reduce((a,b) => a.ratio < b.ratio ? a : b);
        assert.ok(worstContrast.ratio >= 4.5, tag + ' contrast ' + JSON.stringify(worstContrast));
        report.cases.push({
          profile:profile.name, state, direction, stage, safe, ...metrics,
          boxes:Object.fromEntries(targets.map(([id,{x,y,width,height}]) => [id,[x,y,width,height]])),
          hitCount:hitTargets.length, hitGap:Math.min(...hitGaps),
          gaugeGap:boxes.gauge ? edgeGap(boxes.gauge,boxes.primary) : null, worstContrast,
          ...(profile.name === 'target' ? {contrastRows} : {}),
        });

        if (profile.name === 'target') {
          await hud.screenshot({path:path.join(out, `after-${direction}-${state}.png`)});
        } else if (profile.name === 'left-notch' && direction === 'arena' && state.endsWith('-shot')) {
          await hud.screenshot({path:path.join(out, `notch-${state}.png`)});
        }
      }
      if (profile.name === 'target' && state.endsWith('-shot')) {
        const hud = page.locator(`[data-scene="${state}"] > [data-direction="arena"]`);
        await hud.evaluate(el => el.parentElement.style.filter = 'grayscale(1)');
        await hud.locator('..').screenshot({path:path.join(out, `gray-${state}.png`)});
        await hud.evaluate(el => el.parentElement.style.removeProperty('filter'));
      }
    }

    // Three-digit scores can occur in a full basketball match. Verify fit at the target size.
    if (profile.name === 'target') {
      await page.locator('#hoops-shot').check();
      for (const direction of themes) {
        const hud = page.locator(`[data-scene="hoops-shot"] > [data-direction="${direction}"]`);
        await hud.locator('.sh-score').evaluateAll(nodes => nodes.forEach(n => n.textContent = '128'));
        const {scoreboardItems,boxes} = await hud.evaluate(sample);
        for (const [i, item] of scoreboardItems.entries()) {
          assert.ok(item.x >= boxes.board.x && item.x + item.width <= boxes.board.x + boxes.board.width, direction + ' wide score fits');
          assert.ok(scoreboardItems.slice(i+1).every(next => !boxesOverlap(item,next)), direction + ' wide score no overlaps');
        }
      }
      report.wideScore = '128 on both sides, all three boards fit and do not overlap';
    }

    assert.deepEqual(errors, []);
    assert.deepEqual(blocked, []);
    assert.deepEqual([...requests].sort(), [...files.keys()].sort());
    report.requests.push({profile:profile.name, local:[...requests].sort(), blocked, errors});
    await context.close();
  }
  await writeFile(path.join(out, 'after.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`Measured ${report.cases.length} scene and layout combinations in Chromium ${report.browser}`);
} finally {
  await runtime.close();
}
