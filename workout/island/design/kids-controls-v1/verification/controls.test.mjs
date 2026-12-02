import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {test} from 'node:test';
import {growActions, hoopBalance, hoopDrive, kidsControls, soccerBuffer, soccerShot} from '../controls.mjs';
import {overlay} from '../tools/overlay.mjs';

const selected = age => kidsControls(`?kidsControls=1&kidsControlsAge=${age}`);
const rad = degrees => degrees * Math.PI / 180;
const vec = degrees => ({x:Math.cos(rad(degrees)), z:Math.sin(rad(degrees))});
const heading = vector => Math.atan2(vector.z, vector.x) * 180 / Math.PI;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);

test('explicit switch, validated ages and zero assistance at age 12', () => {
  assert.equal(kidsControls(''), null);
  assert.equal(kidsControls('?kidsControls=0&kidsControlsAge=7'), null);
  assert.equal(kidsControls('?kidsControls=2'), null);
  assert.deepEqual(kidsControls('?kidsControls=1'), selected(9));
  assert.deepEqual(selected('07'), selected(9));
  assert.equal(selected(7).swipe, 16);
  assert.equal(selected(12).swipe, 24);
  assert.equal(selected(12).strength, 0);
});

test('action targets grow without overlap in both orientations and both games', async () => {
  for (const game of ['hoops', 'soccer']) {
    const source = JSON.parse(await readFile(new URL(`../../controls/${game}.json`, import.meta.url)));
    assert.equal(growActions(source, selected(12)), source);
    for (const layout of Object.values(growActions(source, selected(7)).layouts)) {
      const slots = Object.entries(layout.slots).filter(([, slot]) => slot.anchor_x === 'right');
      for (const [i, [id, a]] of slots.entries()) {
        assert.ok(a.width >= 48 && a.height >= 48, id);
        assert.ok(a.x >= 0 && a.x + a.width <= layout.viewport.width, id);
        assert.ok(a.y >= 0 && a.y + a.height <= layout.viewport.height, id);
        for (const [next, b] of slots.slice(i + 1)) {
          const sep = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width),
            b.y - (a.y + a.height), a.y - (b.y + b.height));
          assert.ok(sep >= 8, `${id} / ${next}: ${sep}`);
        }
      }
    }
  }
});

test('duration, timing grade and buffers keep their original bounds at age 12', () => {
  const input = {player:{bufferTicks:6}, shot:{window:.28, green:.35, yellow:.80, minHold:.12}};
  assert.equal(hoopBalance(input, null), input);
  assert.equal(hoopBalance(input, selected(12)), input);
  const eased = hoopBalance(input, selected(7));
  assert.equal(eased.player.bufferTicks, 9);
  near(eased.shot.green * .28, .163);
  near(eased.shot.yellow * .28, .250);
  near(eased.shot.window, .28);
  near(eased.shot.minHold, .12);
  const live = {phase:'playing', role:'field'};
  near(soccerBuffer(.18, selected(7), 'shot', live, {}), .25);
  near(soccerBuffer(.18, selected(7), 'pass', live, {}), .25);
  near(soccerBuffer(.18, selected(7), 'steal', live, {}), .18);
  near(soccerBuffer(.18, selected(7), 'shot', {...live, phase:'restartReady'}, {}), .18);
  near(soccerBuffer(.18, selected(7), 'shot', {...live, role:'keeper'}, {}), .18);
  near(soccerBuffer(.18, selected(12), 'shot', live, {}), .18);
});

test('bounded aim preserves magnitude, side, intentional wide input and age 12', () => {
  const forward = {x:5, z:0}, off = vec(20), assist = hoopDrive(off, forward, selected(7));
  near(heading(assist), 12);
  near(Math.hypot(assist.x, assist.z), 1);
  assert.equal(hoopDrive(off, forward, selected(12)), off);
  assert.deepEqual(hoopDrive(vec(52), forward, selected(7)), vec(52));
  const goal = {x:12, z:0}, raw = vec(24);
  const help = soccerShot(raw, goal, 3.66, selected(7));
  assert.ok(heading(help) < 24 && heading(help) >= 11);
  assert.ok(heading(soccerShot(raw, goal, 3.66, selected(9))) > heading(help));
  near(heading(soccerShot(vec(-24), goal, 3.66, selected(7))), -heading(help));
  assert.equal(soccerShot(raw, goal, 3.66, selected(12)), raw);
  assert.deepEqual(soccerShot(vec(10), goal, 3.66, selected(7)), vec(10));
  assert.deepEqual(soccerShot(vec(90), goal, 3.66, selected(7)), vec(90));
  assert.deepEqual(soccerShot(vec(180), goal, 3.66, selected(7)), vec(180));
  const reflected = soccerShot({x:-raw.x,z:raw.z},{x:-12,z:0},3.66,selected(7));
  near(reflected.x, -help.x);
  near(reflected.z, help.z);
});

test('soccer thumb cancellation is local and the legacy flag restores shared cancel', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'kids-controls-test-'));
  try {
    const dir = join(tmp, 'island');
    await overlay(dir);
    const {createSoccerGestureRecognizer} =
      await import(pathToFileURL(join(dir, 'minigames', 'soccer-design-controls.mjs')));
    const contract = JSON.parse(await readFile(join(dir, 'design', 'controls', 'interaction.json')));
    const rect = {left:0,top:0,width:100,height:100,right:100,bottom:100};
    const action = {left:200,top:0,width:80,height:80,right:280,bottom:80};
    for (const profile of [null, selected(7), selected(12)]) {
      const cancels = [];
      const gesture = createSoccerGestureRecognizer({
        thresholds:contract.gesture_thresholds, kids:profile, onCancel:kind=>cancels.push(kind),
      });
      gesture.setEnabled(true);
      gesture.setState('attack', ['stick', 'kick', 'pass']);
      assert.ok(gesture.beginStick(11, 50, 50, rect, 0));
      gesture.move(11, 80, 50, 30, []);
      assert.ok(gesture.begin('kick', 12, 240, 40, action, 31));
      assert.ok(gesture.sample(1, 40).kickHeld);
      gesture.cancelPointer(12);
      assert.ok(!gesture.sample(1, 50).kickHeld);
      assert.equal(gesture.sample(1, 50).moveX > 0, Boolean(profile?.strength));
      assert.equal(cancels.at(-1), profile?.strength ? 'kick' : undefined);
      gesture.reset();
      assert.equal(gesture.sample(1, 60).moveX, 0);
    }
  } finally {
    await rm(tmp,{recursive:true,force:true});
  }
});
