import assert from 'node:assert/strict';
import test from 'node:test';
import { soccerFramingV2Enabled, createFramingCamera, playDirection } from '../framing-v2.mjs';

const pitch = { length: 68, width: 44, goalWidth: 6, goalHeight: 2.1 };
function state(attackDir, team = 0) {
  const sign = attackDir * (team === 0 ? 1 : -1);
  const players = [{ id: 0, team: 0, role: 'striker', x: sign * 25, z: 2 },
    { id: 1, team: 1, role: 'striker', x: sign * 25, z: 3 },
    { id: 2, team: 0, role: 'keeper', x: -attackDir * 33, z: 0 },
    { id: 3, team: 1, role: 'keeper', x: attackDir * 33, z: 0 }];
  return Object.freeze({
    attackDir, players: Object.freeze(players.map(Object.freeze)), controlled: 0, phase: 'playing',
    ball: Object.freeze({ x: sign * 28, y: .6, z: 2.4, vx: 20 * sign, vz: 0, owner: team }),
  });
}
function lens() {
  return {
    aspect: 844 / 390, position: { set(...xyz) { this.xyz = xyz; } },
    lookAt(...xyz) { this.target = xyz; },
    updateProjectionMatrix() {}, updateMatrixWorld() {},
  };
}

test('exact opt-in, independent of the old camera director flag', () => {
  for (const query of ['', '?soccerFraming=0', '?soccerFraming=1', '?cameraDirector=1', '?soccerFraming=02']) {
    assert.equal(soccerFramingV2Enabled(query), false, query);
  }
  assert.equal(soccerFramingV2Enabled('?soccerFraming=2'), true);
});

test('the target belongs to the defending keeper in each half', () => {
  for (const attack of [-1, 1]) for (const team of [0, 1]) {
    const goal = playDirection(state(attack, team), pitch);
    assert.equal(goal.end, attack * (team ? -1 : 1));
    assert.equal(goal.keeper.team, 1 - team);
  }
});

test('both profiles consume immutable snapshots and preserve the joystick side', () => {
  for (const profile of ['near', 'wide']) {
    const director = createFramingCamera({ pitch, playerHeight: 1.8, profile });
    const camera = lens();
    for (const attack of [1, -1]) {
      const target = director.apply(camera, state(attack), 1 / 60, 390);
      assert(camera.position.xyz.every(Number.isFinite));
      assert.equal(Math.sign(camera.position.xyz[2] - target.z), attack);
      assert(camera.position.xyz[1] > target.y);
    }
    director.reset();
    const a = director.apply(camera, state(1), 0, 390);
    const b = director.apply(camera, state(1), 0, 390);
    assert.deepEqual(a, b);
  }
});
