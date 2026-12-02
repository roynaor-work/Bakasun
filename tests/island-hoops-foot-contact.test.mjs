// Foot contact v1 in basketball (Codex design/foot-contact-v1, wired behind ?hoopsFootContact=1, off by default).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Bone, Group} from '../workout/island/vendor/three.module.js';
import {CANON_BONES} from '../workout/island/minigames/athletes-core.mjs';
import {createCanonicalFootContact, hoopsLoopClipSpeed} from '../workout/island/minigames/hoops-foot-contact-canonical.mjs';

const island = new URL('../workout/island/', import.meta.url);
const read = p => readFile(new URL(p, island), 'utf8');
const body = text => text.split('\n').filter(line => !line.startsWith('// ')).join('\n');

test('the runtime copies match the Codex design files (only the header and import paths differ)', async () => {
  const design = await read('design/foot-contact-v1/foot-contact.mjs');
  const runtime = await read('minigames/hoops-foot-contact.mjs');
  assert.equal(body(runtime), body(design));
  const cDesign = (await read('design/foot-contact-v1/canonical-foot-contact.mjs'))
    .replace("'../../vendor/three.module.js'", "'../vendor/three.module.js'")
    .replace("'./foot-contact.mjs'", "'./hoops-foot-contact.mjs'");
  assert.equal(body(await read('minigames/hoops-foot-contact-canonical.mjs')), body(cDesign));
});

test('the flag is off by default and only "1" turns it on; runtime never imports from design/foot-contact-v1', async () => {
  const view = await read('minigames/hoops-view.mjs');
  const tall = await read('minigames/hoops-tall.mjs');
  assert.match(view, /if\(params\.get\('hoopsFootContact'\)==='1'\)assets\.footContact=true;/);
  assert.equal((view.match(/footContact/g) || []).length, 4, 'view: the flag, the reset on reappearance and the ctx field, nothing else');
  assert.match(view, /\.\.\.\(av\.footContact\?\{footLive:s\.phase==='live'&&!state\.replay\}:null\)/);
  assert.match(tall, /if\(assets\.footContact&&\(!body\|\|root\.userData\.characterVersion>=11\)\)/);
  assert.match(tall, /if\(footContact\)\{const clipSpeed=hoopsLoopClipSpeed/);
  assert.match(tall, /if\(footContact\)\{const reset=/);
  for (const text of [view, tall]) assert.doesNotMatch(text, /(?:from|import\()\s*['"][^'"]*design\/foot-contact/);
  const manifest = JSON.parse(await read('offline-manifest.json'));
  for (const file of ['minigames/hoops-foot-contact.mjs', 'minigames/hoops-foot-contact-canonical.mjs']) {
    assert.ok(manifest.shell.includes(file), file + ' is in the offline shell');
    assert.ok(manifest.files[file], file + ' is hashed');
  }
});

function rig() {
  const root = new Group();
  root.scale.setScalar(1.1);
  const bones = {};
  for (const joint of CANON_BONES) {
    const bone = new Bone();
    bone.name = joint.name;
    bone.position.fromArray(joint.rest);
    (bones[joint.parent] ?? root).add(bone);
    bones[joint.name] = bone;
  }
  return {root, bones};
}

test('the runtime adapter keeps a planted sole in place while the clip drags the hips', () => {
  const {root, bones} = rig();
  const adapter = createCanonicalFootContact(root, {soleOffsets: {left: [0, -0.076, 0.045], right: [0, -0.076, 0.045]}});
  const soles = [];
  for (let i = 0; i < 30; i++) {
    root.position.set(i * 0.004, 0, 0);
    for (const side of ['Left', 'Right']) {
      bones[side + 'UpLeg'].rotation.set(-0.3, 0, 0);
      bones[side + 'Leg'].rotation.set(0.6, 0, 0);
      bones[side + 'Foot'].rotation.set(0, 0, 0);
    }
    root.updateMatrixWorld(true);
    const groundY = adapter.sample().left.sole[1];
    const result = adapter.update({dt: 1 / 60, groundY, bodySpeed: 0.24, active: true});
    soles.push({phase: result.legs.left.phase, sole: adapter.sample().left.sole});
  }
  const planted = soles.filter(s => s.phase === 'planted');
  assert.ok(planted.length > 10, 'the left foot plants');
  const drift = Math.hypot(planted.at(-1).sole[0] - planted[0].sole[0], planted.at(-1).sole[2] - planted[0].sole[2]);
  const hips = 0.004 * 1.1 * (planted.length - 1);
  assert.ok(drift < hips * 0.25, `planted sole drift ${drift.toFixed(4)} m stays well under the hips travel ${hips.toFixed(4)} m`);
});

test('hoopsLoopClipSpeed: moving loops only', () => {
  assert.equal(hoopsLoopClipSpeed({kind: 'full', clip: 'jump_shot'}), null);
  assert.equal(hoopsLoopClipSpeed({kind: 'loop', group: 'idle', clip: 'idle'}), null);
  assert.equal(hoopsLoopClipSpeed({kind: 'loop', group: 'gait', clip: 'run'}, {profileGaits: {gaits: [{name: 'run', rate: 4}]}, scale: 1.05}), 4 * 1.05);
});
