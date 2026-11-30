// SPDX-License-Identifier: CC0-1.0
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {browserArgs, browserPage, browserPath, command, design, extractV4, packageDir, playwright, serve} from './local.mjs';

const work = await mkdtemp(path.join(tmpdir(), 'athlete-captures-'));
const output = path.join(packageDir, 'verification');
const mount = new Map([[design + 'athlete-body-v4/', extractV4(work)]]);
const serving = process.argv.includes('--serve');
const server = await serve(serving ? 8791 : 0, mount);
const url = server.origin + design + 'athlete-body-v5/preview.html';

const motions = [
  ['soccer-run', 'soccer', 'soccer-v12/v9/run', 'ריצה בכדורגל', 'full'],
  ['soccer-shot', 'soccer', 'soccer-v9/long_shot', 'בעיטה בכדורגל', 'full'],
  ['soccer-brake', 'soccer', 'soccer-v12/v9/run_brake', 'בלימה בכדורגל', 'legs'],
  ['soccer-keeper-getup', 'goalkeeper', 'soccer-v12/v9/goalkeeper_getup', 'קימת שוער', 'full'],
  ['hoops-dribble', 'guard', 'hoops-tall-v12/guard/dribble_forward', 'כדרור בכדורסל', 'full'],
  ['hoops-jump-shot', 'guard', 'hoops-tall-v12/guard/jump_shot', 'קליעה בקפיצה', 'full'],
  ['hoops-defense', 'guard', 'hoops-tall-v12/guard/defensive_slide_left', 'צעד הגנתי', 'full'],
  ['hoops-landing', 'wing', 'hoops-tall-v12/wing/rebound_land', 'נחיתה מריבאונד', 'legs'],
  ['hoops-dunk', 'center', 'hoops-tall-v12/center/dunk_two_hands', 'הטבעה בשתי ידיים', 'full'],
];
const hands = [
  ['goalkeeper', 'soccer-v9/goalkeeper_ready', .23],
  ['soccer', 'soccer-v12/v9/run', .19],
  ['guard', 'hoops-tall-v12/guard/defensive_stance', .45],
];

async function captureAll() {
  const {chromium} = await import(playwright);
  const browser = await chromium.launch({headless: true, executablePath: browserPath, args: browserArgs});
  try {
    const {page, errors, blocked} = await browserPage(browser, server.origin, {width: 336, height: 226});
    await page.goto(url + '?capture=1');
    await page.waitForFunction(() => window.athleteReview || window.athleteReviewError);
    if (await page.evaluate(() => window.athleteReviewError)) throw Error(errors.join('\n'));
    const setClip = (role, clip) => page.evaluate(([role, clip]) => {
      window.athleteReview.selectRole(role);
      return window.athleteReview.selectClip(clip).duration;
    }, [role, clip]);
    async function frame(options, file) {
      const {dataURL, ...record} = await page.evaluate(({time, ...opts}) => {
        const result = window.athleteReview.render(time, {...opts, measure: true});
        return {...result, dataURL: document.querySelector('canvas').toDataURL('image/png')};
      }, options);
      const png = Buffer.from(dataURL.split(',')[1], 'base64');
      if (png.length < 1800) throw Error('Unexpected blank capture ' + file);
      await writeFile(path.join(work, file), png);
      return {...record, file};
    }
    const captureInfo = {browser: await browser.version(), renderer: await page.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2');
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
    }), originals: [], sizeReadability: [], mobile: []};

    for (const [slug, role, clip, label, scale] of motions) {
      const duration = await setClip(role, clip);
      const frames = [];
      const times = Array.from({length: 8}, (_, i) => duration * i / 7);
      for (let angle = 0; angle < 4; angle++) {
        const camera = await page.evaluate(({times, angle, scale}) =>
          window.athleteReview.fitSequence(times, angle, scale), {times, angle, scale});
        for (const [index, time] of times.entries()) {
          const shot = await frame({angle, time, scale, camera}, slug + '-' + angle + '-' + index + '.png');
          if (shot.boxes.some(b => b.left < 0 || b.top < 0 || b.right > shot.width / 2 || b.bottom > shot.height)) {
            throw Error('Requested view is clipped in ' + shot.file);
          }
          frames.push(shot);
        }
      }
      captureInfo.originals.push({slug, role, clip, label, scale, duration, frames});
      console.log(slug, frames.length, 'paired frames');
    }

    await page.setViewportSize({width: 260, height: 150});
    for (const [role, clip, fraction] of hands) {
      const duration = await setClip(role, clip), time = fraction * duration, frames = [];
      for (const scale of ['48', '65', '85', 'palm']) {
        frames.push(await frame({angle: 1, time, scale}, 'hands-' + role + '-' + scale + '.png'));
      }
      captureInfo.sizeReadability.push({role, clip, time, frames});
    }

    const {page: ui, errors: uiErrors, blocked: uiBlocked} = await browserPage(browser, server.origin,
      {width: 390, height: 844});
    await ui.goto(url);
    await ui.waitForFunction(() => window.athleteReview);
    await ui.selectOption('#role', 'guard');
    await ui.selectOption('#clip', 'hoops-tall-v12/guard/jump_shot');
    await ui.selectOption('#angle', '2');
    await ui.selectOption('#lod', '1');
    await ui.selectOption('#scale', '65');
    await ui.click('#play');
    await ui.waitForFunction(() => Number(document.querySelector('#time').value) > .05);
    await ui.click('#play');
    for (const [width, height] of [[390, 844], [844, 390]]) {
      await ui.setViewportSize({width, height});
      const overflow = await ui.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      if (overflow) throw Error('Horizontal overflow at ' + width + 'x' + height);
      captureInfo.mobile.push({width, height, overflow});
    }

    captureInfo.errors = [...errors, ...uiErrors];
    captureInfo.blocked = [...blocked, ...uiBlocked];
    if (captureInfo.errors.length || captureInfo.blocked.length) throw Error(JSON.stringify(captureInfo.errors.concat(captureInfo.blocked)));
    const manifest = path.join(output, 'captures.json');
    await writeFile(manifest, JSON.stringify(captureInfo, null, 2) + '\n');
    const compose = await command('python3', [path.join(packageDir, 'tools/sheets.py'), work, manifest],
      {tag: 'contact sheets'});
    if (compose.exitCode !== 0) throw Error(compose.stderr);
    const cards = motions.map(([slug, , , label]) => `
      <figure><a href="${slug}.jpg"><img src="${slug}.jpg" loading="lazy" alt="${label}"></a><figcaption>${label}</figcaption></figure>`).join('');
    await writeFile(path.join(output, 'index.html'), `<!doctype html>
<html lang="he" dir="rtl">
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>גיליונות תנועה</title>
<style>
body { margin: 0 auto; max-width: 1080px; padding: 22px; background: #101c1d; color: #e7f1e8; font-family: system-ui, sans-serif; }
a { color: #b9dbbd; } main { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr)); gap: 22px; }
figure { margin: 0; } img { display: block; width: 100%; } figcaption { padding: 6px 0; }
</style>
<h1>גיליונות תנועה</h1>
<p>v4 משמאל, v5 מימין בכל פריים. <a href="../preview.html">תצוגה בתנועה</a></p>
<main>
<figure><a href="hands.png"><img src="hands.png" alt="כפות ידיים בשלושה גבהים בפיקסלים"></a><figcaption>כפות ידיים בגודל משחק ובתקריב</figcaption></figure>
${cards}
</main>
</html>
`);
  } finally { await browser.close(); }
}

try {
  if (serving) {
    console.log(url);
    await new Promise(resolve => { process.once('SIGINT', resolve); process.once('SIGTERM', resolve); });
  } else {
    await captureAll();
  }
} finally {
  server.close();
  await rm(work, {recursive: true, force: true});
}
