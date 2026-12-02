import assert from 'node:assert/strict';
import {test} from 'node:test';
import {arenaArtEnabled, createBasketNet, createGoalNet} from '../arena-art.mjs';

const pitch = {length: 105, width: 68, goalWidth: 7.32, goalHeight: 2.44, goalDepth: 2};
const court = {hx: 14, hz: 7.5, rimX: 12.425, rimY: 3.05, rimR: .225};

test('arena flag is explicitly opt-in', () => {
  for (const query of ['', '?arenaArt', '?arenaArt=0', '?arenaArt=true', '?renderQ=1']) {
    assert.equal(arenaArtEnabled(query), false, query);
  }
  assert.equal(arenaArtEnabled('?kitsV1=1&arenaArt=1'), true);
});

function checkNet(net, attached) {
  const attr = net.mesh.geometry.attributes.position;
  const before = attr.array.slice();
  const initialVersion = attr.version;
  net.update(0, 0);
  assert.equal(attr.version, initialVersion);
  net.update(.13, 1);
  assert.ok(attr.array.some((coord, i) => Math.abs(coord - before[i]) > .02));
  for (let i = 0; i < before.length; i += 3) {
    if (attached(before[i], before[i + 1], before[i + 2])) {
      assert.deepEqual(attr.array.slice(i, i + 3), before.slice(i, i + 3));
    }
  }
  net.update(.8, 0);
  assert.deepEqual(attr.array, before);
  const settled = attr.version;
  net.update(1, 0);
  assert.equal(attr.version, settled);
  return net.mesh.geometry.index.count / 2;
}

test('goal net only moves its interior and high adds subdivisions', () => {
  for (const side of [-1, 1]) {
    const attach = (x, y) => x === side * pitch.length / 2 || y === 0;
    const mid = checkNet(createGoalNet(pitch, side, 'mid'), attach);
    const high = checkNet(createGoalNet(pitch, side, 'high'), attach);
    assert.ok(mid < high && high < 1100);
  }
});

test('basket net stays attached to the rim and high adds strings', () => {
  for (const side of [-1, 1]) {
    const mid = createBasketNet(court, side, 'mid');
    const high = createBasketNet(court, side, 'high');
    assert.equal(mid.mesh.position.x, side * court.rimX);
    assert.equal(mid.mesh.position.y, court.rimY - .012);
    const attach = (_, y) => y === 0;
    assert.ok(checkNet(mid, attach) < checkNet(high, attach));
  }
});
