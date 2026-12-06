const RAD = Math.PI / 180;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const mix = (a, b, t) => a + (b - a) * t;

export function soccerFramingV2Enabled(search = globalThis.location?.search ?? '') {
  return new URLSearchParams(search).get('soccerFraming') === '2';
}

export const profiles = Object.freeze({
  near: Object.freeze({ elevation: 34, fov: 40, reference: 53, goalRange: 23, goalWeight: .3 }),
  wide: Object.freeze({ elevation: 34, fov: 40, reference: 37, goalRange: 27, goalWeight: .27 }),
});

export function playDirection(state, pitch) {
  const possessor = state.players[state.ball.owner];
  const team = state.phase === 'goal' ? state.goalTeam ?? state.ball.lastTeam ?? 0
    : state.restart?.team ?? possessor?.team ?? state.ball.lastTeam ?? 0;
  const end = state.attackDir * (team === 1 ? -1 : 1);
  return { team, end, x: end * pitch.length / 2, keeper: state.players.find(p => p.role === 'keeper' && p.team !== team) };
}

/** Owns a single live camera. Snapshots are read-only and the camera stays on the input mapping's side. */
export function createFramingCamera({ pitch, playerHeight, profile = 'near', reducedMotion = false }) {
  const style = profiles[profile];
  if (!style) throw new RangeError('Unknown soccer framing profile');
  const elevation = style.elevation * RAD;
  const rise = Math.sin(elevation), run = Math.cos(elevation);
  const vertical = Math.tan(style.fov * RAD / 2);
  let focus, distance, direction;

  function apply(camera, state, dt) {
    if (!(camera.aspect > 0)) return null;
    const active = state.players[state.controlled], ball = state.ball;
    const heading = state.attackDir, toward = playDirection(state, pitch);
    const ballGap = Math.abs(toward.x - ball.x);
    const proximity = clamp(1 - (ballGap - 9) / (style.goalRange - 9), 0, 1);
    const leadX = clamp(ball.vx * .13, -4, 4), leadZ = clamp(ball.vz * .13, -3, 3);
    const x = mix(active.x, ball.x + leadX, .62);
    const z = mix(active.z, ball.z + leadZ, .62);
    const wanted = {
      x: mix(x, toward.x, proximity * style.goalWeight) + toward.end * (1 - proximity) * 1.7,
      y: clamp(mix(playerHeight * .47, ball.y, .25), .65, 2.1),
      z: mix(z, 0, proximity * style.goalWeight),
    };
    // Stay inside the goal line as the ball crosses it so the mouth doesn't collapse into a side view.
    if (ballGap < style.goalRange) {
      const inset = Math.min(9, Math.max(0, style.goalRange - ballGap));
      wanted.x = toward.x - toward.end * Math.max(inset, (toward.x - wanted.x) * toward.end);
    }
    const snap = !focus || direction !== heading;
    const ease = snap ? 1 : 1 - Math.exp(-clamp(dt, 0, .1) * (reducedMotion ? 4.5 : 8));
    focus = snap ? wanted : { x: mix(focus.x, wanted.x, ease), y: mix(focus.y, wanted.y, ease), z: mix(focus.z, wanted.z, ease) };
    // Keep a fast pass in frame during a control switch. Move the target only as far as needed.
    focus.x = clamp(focus.x, ball.x - 11, ball.x + 11);
    focus.z = clamp(focus.z, ball.z - 6, ball.z + 6);
    direction = heading;
    const nominal = playerHeight * run * 390 / (2 * vertical * style.reference);
    let required = nominal;
    function fit(px, py, pz, padX, padY) {
      const dx = px - focus.x, dy = py - focus.y, dz = (pz - focus.z) * heading;
      const back = dy * rise + dz * run;
      const up = dy * run - dz * rise;
      required = Math.max(required, back + (Math.abs(dx) + padX) / (vertical * camera.aspect * .88),
        back + (Math.abs(up) + padY) / (vertical * .72));
    }
    fit(ball.x, ball.y, ball.z, .48, .48);
    fit(active.x, playerHeight / 2, active.z, .58, playerHeight / 2);
    if (ballGap <= style.goalRange && Math.abs(ball.z) <= pitch.width * .42) {
      // Start to include the goal before the shot, on either side after halftime.
      const edge = pitch.goalWidth / 2;
      const inclusion = clamp((style.goalRange - ballGap) / 6, 0, 1);
      for (const post of [-edge, edge]) {
        fit(mix(ball.x, toward.x, inclusion), pitch.goalHeight, mix(ball.z, post, inclusion), .45, .4);
      }
      if (toward.keeper) {
        fit(mix(ball.x, toward.keeper.x, inclusion), playerHeight / 2,
          mix(ball.z, toward.keeper.z, inclusion), .55, playerHeight / 2);
      }
    }
    distance = snap ? required : Math.max(required, mix(distance, required, ease * .55));
    camera.position.set(focus.x, focus.y + distance * rise, focus.z + heading * distance * run);
    camera.lookAt(focus.x, focus.y, focus.z);
    camera.fov = style.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return focus;
  }

  return { apply, reset() { focus = distance = direction = undefined; } };
}

/** Mount only inside the soccer view. Pass the actual drawn state after replay/attachments. */
export function createFramingPresentation({ T, scene, canvas, ballRoot, config, profile, reducedMotion }) {
  const pitch = config.pitch, radius = config.physics.ballRadius;
  const playerHeight = config.view.animation.characterHeight;
  const camera = createFramingCamera({ pitch, playerHeight, profile, reducedMotion });
  const ballScale = ballRoot.scale.x;
  const point = new T.Vector3(), edge = new T.Vector3(), right = new T.Vector3();
  const overlay = document.createElement('canvas');
  overlay.className = 'soccer-framing-v2-cues';
  overlay.setAttribute('aria-hidden', 'true');
  Object.assign(overlay.style, {
    position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '1',
  });
  canvas.after(overlay);
  const pen = overlay.getContext('2d');
  const frame = new T.Group();
  const hx = pitch.length / 2, edgeZ = pitch.goalWidth / 2, height = pitch.goalHeight;
  const pale = new T.MeshBasicMaterial({ color: 0xf5faff });
  const navy = new T.MeshBasicMaterial({ color: 0x183448 });
  // Batch the two posts, bar and line by material, so the visible end adds two draws.
  const unit = new T.BoxGeometry(1, 1, 1);
  const transform = new T.Matrix4();
  const ends = new Map();
  function accent(end, material, inset, lineWidth, lineHeight, lineSpan) {
    const postX = end * (hx - inset);
    const pieces = [
      [postX, height / 2, -edgeZ, .22, height, .22],
      [postX, height / 2, edgeZ, .22, height, .22],
      [postX, height, 0, .22, .22, pitch.goalWidth + .2],
      [end * hx, lineHeight, 0, lineWidth, .01, pitch.goalWidth + lineSpan],
    ];
    const batch = new T.InstancedMesh(unit, material, pieces.length);
    for (const [i, [x, y, z, w, h, d]] of pieces.entries()) {
      transform.makeScale(w, h, d).setPosition(x, y, z);
      batch.setMatrixAt(i, transform);
    }
    batch.computeBoundingSphere();
    batch.visible = false;
    frame.add(batch);
    return batch;
  }
  for (const end of [-1, 1]) {
    ends.set(end, [
      accent(end, navy, 0, .19, .028, .36),
      accent(end, pale, .042, .079, .039, .19),
    ]);
  }
  scene.add(frame);
  function project(x, y, z, lens, viewport) {
    point.set(x, y, z).project(lens);
    return { x: viewport.x + (point.x + 1) * viewport.width / 2,
      y: viewport.y + (1 - point.y) * viewport.height / 2, front: Math.abs(point.z) < 1 };
  }
  function arrow(x, y, direction, color) {
    pen.beginPath();
    pen.moveTo(x + direction * 13, y);
    pen.lineTo(x - direction * 9, y - 7);
    pen.lineTo(x - direction * 9, y + 7);
    pen.closePath();
    pen.fillStyle = color;
    pen.fill();
    pen.strokeStyle = '#14273b';
    pen.lineWidth = 3;
    pen.stroke();
  }

  function draw(lens, state, viewport, { replaying = false, markers = true } = {}) {
    const visible = !replaying && markers;
    const { clientWidth: width, clientHeight: heightPx } = canvas;
    if (overlay.width !== width || overlay.height !== heightPx) {
      overlay.width = width;
      overlay.height = heightPx;
    }
    pen.clearRect(0, 0, width, heightPx);
    const heading = playDirection(state, pitch), gap = Math.abs(heading.x - state.ball.x);
    for (const [side, pieces] of ends) {
      const show = visible && side === heading.end && gap <= profiles[profile].goalRange;
      for (const piece of pieces) piece.visible = show;
    }
    if (!visible || !width || !heightPx) {
      ballRoot.scale.setScalar(ballScale);
      return;
    }
    const b = ballRoot.position, onScreen = project(b.x, b.y, b.z, lens, viewport);
    right.setFromMatrixColumn(lens.matrixWorld, 0);
    edge.copy(b).addScaledVector(right, radius * ballScale);
    const rim = project(edge.x, edge.y, edge.z, lens, viewport);
    const baseDiameter = Math.abs(rim.x - onScreen.x) * 2;
    const boost = clamp(11 / Math.max(1, baseDiameter), 1, 1.7);
    ballRoot.scale.setScalar(ballScale * boost);
    const halo = Math.max(7, baseDiameter * boost / 2 + 2.5);
    if (onScreen.front && onScreen.x >= halo && onScreen.x <= width - halo
        && onScreen.y >= halo && onScreen.y <= heightPx - halo) {
      pen.beginPath();
      pen.arc(onScreen.x, onScreen.y, halo, 0, Math.PI * 2);
      pen.strokeStyle = '#182839';
      pen.lineWidth = 3;
      pen.stroke();
      pen.strokeStyle = '#ffffff';
      pen.lineWidth = 1.25;
      pen.stroke();
    }
    if (heading.keeper && gap <= profiles[profile].goalRange) {
      const k = heading.keeper, badge = project(k.x, playerHeight + .38, k.z, lens, viewport);
      if (badge.front && badge.x > 12 && badge.x < width - 12 && badge.y > 54 && badge.y < heightPx - 12) {
        pen.beginPath();
        pen.moveTo(badge.x, badge.y - 5);
        pen.lineTo(badge.x + 6, badge.y);
        pen.lineTo(badge.x, badge.y + 5);
        pen.lineTo(badge.x - 6, badge.y);
        pen.closePath();
        pen.fillStyle = '#fbef9c';
        pen.fill();
        pen.strokeStyle = '#14273b';
        pen.lineWidth = 2;
        pen.stroke();
      }
    }
    // Keep the arrows clear of the score and corner buttons. Size indicates possession as well as colour.
    const y = Math.min(82, viewport.y + 71), middle = width / 2;
    for (const team of [0, 1]) {
      const sign = team === 0 ? 1 : -1, active = heading.team === team;
      pen.save();
      pen.translate(middle + sign * 21, y);
      pen.scale(active ? 1 : .73, active ? 1 : .73);
      arrow(0, 0, sign, (team === 0 ? config.team : config.opponent).colors[0]);
      pen.restore();
    }
  }

  return {
    apply: camera.apply, reset: camera.reset, draw,
    dispose() {
      ballRoot.scale.setScalar(ballScale);
      overlay.remove();
      frame.removeFromParent();
      for (const batch of frame.children) batch.dispose();
      for (const resource of [unit, pale, navy]) resource.dispose();
    },
  };
}
