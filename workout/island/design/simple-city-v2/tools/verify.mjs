import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, until, island, overlay } from './browser.mjs';

const design = dirname(dirname(fileURLToPath(import.meta.url)));
const root = resolve(process.env.CITY_BASELINE || resolve(design, '../../../..'));
const output = resolve(process.env.CITY_VERIFICATION || join(design, 'verification'));
const swift = !process.argv.includes('native');
const auditOnly = process.argv.includes('audit');
const e2eOnly = process.argv.includes('e2e');
const hoopsOnly = process.argv.includes('hoops-contract');
const selected = process.env.CITY_GAME;
const landscape = { width: 844, height: 390 };
const viewports = [landscape, { width: 740, height: 360 }, { width: 932, height: 430 }, { width: 390, height: 844 }];
const games = ['streetSlam', 'soccer', 'tennis', 'islandRacing', 'alpineRush', 'fireRescue',
  'catchCriminal', 'alienDefense', 'boarDefense', 'navalDuel'];
const diagnosticKeys = [
  'island.hoops.lastLoadReport', 'island.soccer.lastLoadReport', 'island.alpineRunner.lastLoadReport',
  'island.quality.auto',
];

await mkdir(output, { recursive: true });
const browser = await launchBrowser({ root, design, swift });

function shot(page, name) {
  return page.capture(join(output, name + '.png'));
}

async function boot(size, layer) {
  const page = await browser.page(size);
  try {
    const query = 'dev=1&simpleCity=1&cityMissions=0' + (process.env.CITY_QUERY ? '&' + process.env.CITY_QUERY : '');
    await page.goto(island + '/index.html?' + query);
    await until(() => page.evaluate('Boolean(window.__island?.simpleCity?.kidMode())'), 'Island and simple city', 90000);
    // The audit starts on the map with a synthetic existing avatar and no gameplay history.
    await page.evaluate(() => {
      const { engine, ui } = window.__island;
      engine.state.avatar.created = true;
      engine.save();
      if (ui.modalRoot.children.length) ui.closeModal();
    });
    await page.evaluate(async ({ overlay, layer }) => (await import(overlay + '/tools/page.mjs')).prepare(layer), { overlay, layer });
    return page;
  } catch (error) {
    await page.close();
    throw error;
  }
}

async function launch(page, id) {
  await page.click(`[data-city-venue="${id}"]`);
  await until(() => page.visible(`dialog[open] [data-city-play="${id}"]`), id + ' card');
  await page.click(`[data-city-play="${id}"]`);
  const active = async () => page.evaluate(id => {
    const { games, engine } = window.__island;
    const screen = document.querySelector(`.game-screen[data-game="${id}"]`);
    const sh = games.shell;
    if (!screen || !engine.isMinigameActive() || !games.current?.session || sh?.starting) return null;
    const ready = cityV2QA.loadState(games.current.session) === 'ready';
    const campaign = games.current.session.snapshot?.campaign;
    if (!ready || (id === 'boarDefense' && campaign?.mode !== 'battle')) return null;
    return { stage: +screen.dataset.stage, league: screen.dataset.league === 'true', campaign, ready };
  }, id);
  try {
    return await until(active, id + ' running', 35000);
  } catch (error) {
    const diagnostics = await page.evaluate(() => ({
      failed: window.__island.games.current?.session?.loadFailed,
      latest: Object.fromEntries(Object.entries(localStorage).filter(([key]) => key.endsWith('.lastLoadReport'))),
    }));
    throw new Error(error.message + ' ' + JSON.stringify(diagnostics), { cause: error });
  }
}

async function measure(page, area) {
  return page.evaluate(area => {
    const selectors = {
      map: '#simple-city .city-bar, #simple-city .city-map, #simple-city button:not(.city-sheet button), #simple-city .scv2-lot-label',
      card: 'dialog[open].city-sheet, dialog[open].city-sheet h2, dialog[open].city-sheet button',
      result: '[data-result][data-simple-city], [data-result][data-simple-city] :is(h2,h3,button,summary,.modal-subtitle,.scv2-note)',
    };
    const geometry = r => ({ x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) });
    const rows = Array.from(document.querySelectorAll(selectors[area]), node => {
      const css = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      const label = node.getAttribute('aria-label') || node.textContent.trim();
      const range = document.createRange();
      range.selectNodeContents(node);
      return { label: label.slice(0, 100), tag: node.tagName, class: node.className, ...geometry(rect),
        textBox: geometry(range.getBoundingClientRect()), color: css.color, bg: css.backgroundColor,
        fontSize: css.fontSize, scrollHeight: node.scrollHeight, clientHeight: node.clientHeight };
    }).filter(row => row.w && row.h);
    return { rows, viewport: [innerWidth, innerHeight], mapScrollHeight: document.querySelector('#simple-city').scrollHeight };
  }, area);
}

async function audit() {
  const report = [];
  const page = await boot(landscape, false);
  try {
    for (const layer of [false, true]) {
      if (layer) await page.evaluate(async overlay => (await import(overlay + '/tools/page.mjs')).applyLayer(), overlay);
      for (const size of viewports) {
        await page.size(size);
      const tag = `${layer ? 'after' : 'before'}-${size.width}x${size.height}`;
        const map = await measure(page, 'map');
        await shot(page, tag + '-map');
        await page.click('[data-city-venue="alpineRush"]');
        const card = await measure(page, 'card');
        await shot(page, tag + '-card');
        await page.click('.city-sheet[open] .sheet-close');
        // Open a real app result dialog with a standard accepted result payload.
        // Result audits are orientation-independent, while some games require landscape to run.
        await page.evaluate(async ({ layer, overlay }) => {
          const { games, engine } = window.__island;
          games.sound.setMuted(true);
          const id = 'alpineRush';
          const result = { outcome: 'win', score: 300, stage: 1, stars: 3, money: 30, parts: 0 };
          if (layer) (await import(overlay + '/city-v2.mjs')).showSimpleCityV2Result(games, id, result);
          else games.simpleResult(id, result, engine.registry.minigames.get(id));
        }, { layer, overlay });
        await page.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
        const result = await measure(page, 'result');
        await shot(page, tag + '-result');
        report.push({ tag, map, card, result, pageErrors: [...page.errors] });
        await page.evaluate('window.__island.ui.closeModal()');
        console.log(tag);
      }
    }
  } finally {
    await page.close();
  }
  const preview = await browser.page(landscape);
  try {
    await preview.goto(overlay + '/result.html');
    await until(() => preview.visible('.scv2-again'), 'standalone result');
    await shot(preview, 'prototype');
    await preview.click('[data-action=game-again]');
    await preview.click('.demo-button');
    await preview.click('[data-action=game-exit]');
    assert.equal(await preview.evaluate("document.querySelector('h1').textContent"), 'העיר שלי');
  } finally {
    await preview.close();
  }
  return report;
}

async function snapshot(page) {
  return page.evaluate('cityV2QA.snapshot()');
}

function changed(before, after) {
  return Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
    .filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key])).sort();
}

function checkChanges(path, actual, allowed) {
  assert.deepEqual(actual.filter(key => !allowed.includes(key)), [], path + ': unexpected fields');
}

async function input(page, id) {
  if (id === 'boarDefense') {
    await page.click('.boar-game-frame');
    return page.evaluate(() => {
      const qa = document.querySelector('.boar-game-frame').contentWindow.__boar;
      const before = qa.state.shots;
      qa.fire(true);
      qa.sim(0.65);
      qa.fire(false);
      return qa.state.shots - before;
    });
  }
  const before = await page.evaluate('cityV2QA.input');
  await page.click('.game-stage');
  return (await page.evaluate('cityV2QA.input')) - before;
}

async function endViaPause(page) {
  await page.click('.game-screen [data-action=game-pause]');
  await page.click('.game-pause-sheet [data-action=game-exit]');
  await until(() => page.evaluate('!window.__island.engine.isMinigameActive() && !document.querySelector("#modal-root").children.length'), 'pause to map');
}

async function settle(page, id) {
  if (id !== 'boarDefense') return page.evaluate(() => {
    const first = cityV2QA.finish();
    const duplicate = cityV2QA.finish();
    return { first, duplicate };
  });
  return page.evaluate(() => {
    const qa = document.querySelector('.boar-game-frame').contentWindow.__boar;
    qa.hold(true);
    for (let i = 0; i < 72 && qa.state.mode === 'battle'; ++i) {
      qa.sim(0.5);
      qa.killAll();
    }
    return { first: { ok: qa.state.mode === 'shop', reward: qa.state.coins, bestWave: qa.state.save.bestWave } };
  });
}

async function e2e() {
  const rows = [];
  const page = await boot(landscape, true);
  try {
  for (const id of selected ? [selected] : games) {
    const row = { id, pass: false };
    rows.push(row);
    try {
      const errorCount = page.errors.length;
      const before = await snapshot(page);
      row.cancelRun = await launch(page, id);
      row.inputCancel = await input(page, id);
      assert.ok(row.inputCancel > 0, 'input on cancel run');
      await endViaPause(page);
      const cancelled = await snapshot(page);
      row.cancelFields = changed(before.state, cancelled.state);
      row.cancelStorage = changed(before.storage, cancelled.storage);
      checkChanges(id + ' cancel fields', row.cancelFields, []);
      checkChanges(id + ' cancel storage', row.cancelStorage,
        [...diagnosticKeys, ...(id === 'boarDefense' ? ['boar-island-v1'] : [])]);
      row.run = await launch(page, id);
      assert.equal(row.run.league, id === 'islandRacing');
      row.inputAward = await input(page, id);
      assert.ok(row.inputAward > 0, 'input on award run');
      row.settlement = await settle(page, id);
      assert.equal(row.settlement.first.ok, true);
      if (id !== 'boarDefense') {
        assert.equal(row.settlement.duplicate.ok, false);
        assert.equal(row.settlement.duplicate.reason, 'reason.duplicate');
      }
      await until(() => page.visible(`.scv2-result[data-result="${id}"]`), id + ' short result');
      await shot(page, 'e2e-' + id);
      const accepted = await snapshot(page);
      row.awardFields = changed(cancelled.state, accepted.state);
      row.awardStorage = changed(cancelled.storage, accepted.storage);
      if (id === 'boarDefense') {
        checkChanges(id + ' parent state', row.awardFields, []);
        assert.deepEqual(row.awardStorage, ['boar-island-v1']);
        const boarBefore = JSON.parse(cancelled.storage['boar-island-v1']);
        const boarAfter = JSON.parse(accepted.storage['boar-island-v1']);
        row.boarFields = changed(boarBefore, boarAfter);
        assert.equal(boarAfter.bestWave, boarBefore.bestWave + 1);
        assert.equal(boarAfter.coins, row.settlement.first.reward);
      } else if (id === 'islandRacing') {
        assert.deepEqual(row.awardFields, ['islandRacingLeague']);
        const a = accepted.state.islandRacingLeague;
        const b = cancelled.state.islandRacingLeague;
        assert.equal(a.race, b.race + 1);
        assert.equal(a.history.length, b.history.length + 1);
        assert.equal(a.coins - b.coins, row.settlement.first.result.league.coins);
      } else {
        const perGame = { streetSlam: ['hoops'], soccer: ['team', 'soccerCard'], tennis: ['team'],
          alienDefense: ['hangar'], fireRescue: ['fireCertificates'] };
        checkChanges(id + ' result', row.awardFields, ['money', 'parts', 'world', 'highScores',
          'minigameProgress', 'minigameWins', ...(perGame[id] || [])]);
        assert.equal(accepted.state.money - cancelled.state.money, row.settlement.first.result.money);
        assert.equal(accepted.state.minigameWins[id], (cancelled.state.minigameWins[id] || 0) + 1);
        for (const field of ['highScores', 'minigameProgress', 'minigameWins']) {
          checkChanges(id + ' ' + field, changed(cancelled.state[field], accepted.state[field]), [id]);
        }
      }
      if (id !== 'boarDefense') {
        assert.deepEqual(row.awardStorage.filter(key => !diagnosticKeys.includes(key)), ['island.v1']);
        const saved = JSON.parse(accepted.storage['island.v1']);
        for (const field of row.awardFields) assert.deepEqual(saved[field], accepted.state[field], id + ' persisted ' + field);
      }
      await page.click('.scv2-result [data-action=game-exit]');
      await until(() => page.evaluate('!document.querySelector("#modal-root").children.length'), 'result to map');
      assert.deepEqual(await snapshot(page), accepted, id + ' no change after returning to map');
      row.focusReturned = await page.evaluate(id => document.activeElement.dataset.cityVenue === id, id);
      assert.ok(row.focusReturned);
      row.pageErrors = page.errors.slice(errorCount);
      row.pass = true;
    } catch (error) {
      row.error = error.stack;
      await shot(page, 'failure-' + id).catch(() => {});
      await page.evaluate(() => {
        window.__island.ui.closeModal();
        document.querySelector('dialog.city-sheet[open]')?.close();
      }).catch(() => {});
    }
    console.log(id, row.pass ? 'PASS' : row.error);
    await writeFile(join(output, 'e2e.json'), JSON.stringify(rows, null, 2) + '\n');
  }
  } finally {
    await page.close();
  }
  return rows;
}

async function hoopsContract() {
  const page = await boot(landscape, true);
  try {
    const before = await snapshot(page);
    await page.click('[data-city-venue=streetSlam]');
    await page.click('dialog[open] [data-city-play=streetSlam]');
    const failed = await until(() => page.evaluate('window.__island.games.current?.session?.loadFailed'), 'basketball renderer refusal');
    assert.match(String(failed), /requires WebAssembly/);
    const settlement = await settle(page, 'streetSlam');
    assert.equal(settlement.first.ok, true);
    assert.equal(settlement.duplicate.reason, 'reason.duplicate');
    await until(() => page.visible('.scv2-result[data-result=streetSlam]'), 'basketball result without renderer');
    const after = await snapshot(page);
    const fields = changed(before.state, after.state);
    checkChanges('basketball result', fields, ['money', 'highScores', 'minigameProgress', 'minigameWins', 'hoops', 'parts', 'world']);
    assert.equal(after.state.money - before.state.money, settlement.first.result.money);
    assert.equal(after.state.minigameWins.streetSlam, (before.state.minigameWins.streetSlam || 0) + 1);
    await shot(page, 'hoops-contract-result');
    await page.click('.scv2-result [data-action=game-exit]');
    assert.deepEqual(await snapshot(page), after);
    await writeFile(join(output, 'hoops-contract.json'),
      JSON.stringify({ failed, settlement, fields, storage: changed(before.storage, after.storage) }, null, 2) + '\n');
    console.log('Basketball result contract PASS; renderer refused without WASM');
  } finally {
    await page.close();
  }
}

try {
  const metadata = { browser: await browser.version(), gpu: (await browser.gpu()).gpu.devices, swift };
  console.log(JSON.stringify(metadata));
  if (!e2eOnly && !hoopsOnly) await writeFile(join(output, 'audit.json'), JSON.stringify(await audit(), null, 2) + '\n');
  if (!auditOnly && !hoopsOnly && (await e2e()).some(row => !row.pass)) process.exitCode = 1;
  if (hoopsOnly) await hoopsContract();
  Object.assign(metadata, { blocked: [...browser.requests.blocked], missing: [...browser.requests.missing],
    wasmRequests: browser.requests.wasm });
  const mode = hoopsOnly ? 'hoops-contract' : auditOnly ? 'audit' : e2eOnly ? 'e2e' : 'all';
  metadata.query = process.env.CITY_QUERY || '';
  await writeFile(join(output, `browser-${mode}${swift ? '' : '-native'}.json`), JSON.stringify(metadata, null, 2) + '\n');
} finally {
  await browser.close();
}
