// These functions execute in the instrumented browser page. They use the same
// debug step and player/ankle inclusion rules as hoops-v250-touch.mjs feet=1.
export function attachAudit(seed) {
  let state = seed >>> 0;
  Math.random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  globalThis.__footAuditMs = 0;
  globalThis.__footAudit = {
    signature(snap) {
      return [snap.tick, snap.phase, snap.score, snap.ball.state,
        snap.ball.x, snap.ball.y, snap.ball.z,
        snap.players.map(p => [p.id, p.x, p.y, p.z, p.face, p.vx, p.vz, p.act, p.actT])];
    },
    warmup(debug) {
      for (let i = 0; i < 32; i++) {
        globalThis.__footAuditIndex = i - 152;
        globalThis.__footAuditMs = i * 1000 / 60;
        debug.step(1);
      }
      globalThis.__footAuditIndex = -1;
      globalThis.__footAuditMs = 152 * 1000 / 60;
      debug.step(120);
    },
    step(debug, index) {
      globalThis.__footAuditIndex = index;
      globalThis.__footAuditMs = (153 + index) * 1000 / 60;
      return debug.step(1);
    },
  };
}

export function sampleGame({ ticks, recordFK = false }) {
  const debug = window.__session.debug;
  const audit = globalThis.__footAudit;
  // Keep the regular view pose path but avoid rasterizing each sample.
  const renderer = debug.view.renderer;
  const draw = renderer.render;
  renderer.render = () => {};
  if (recordFK) globalThis.__footAuditFrames = [];
  const rows = [], engine = [], previous = new Map(), bones = new Map();
  const sides = ['left', 'right'];
  const axes = ['UpLeg', 'Leg', 'Foot'];
  const quat = (av, side) => {
    if (!bones.has(av)) {
      const names = new Map();
      av.root.traverse(node => { if (node.isBone) names.set(node.name, node); });
      bones.set(av, names);
    }
    const prefix = side === 'left' ? 'Left' : 'Right';
    return axes.map(axis => bones.get(av).get(prefix + axis).quaternion.toArray());
  };
  const angle = (a, b) => {
    const dot = a.reduce((total, n, i) => total + n * b[i], 0);
    const norm = Math.hypot(...a) * Math.hypot(...b);
    return 2 * Math.acos(Math.min(1, Math.abs(dot / norm))) * 180 / Math.PI;
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  audit.warmup(debug);
  for (let index = 0; index < ticks; index++) {
    const snap = audit.step(debug, index);
    engine.push(audit.signature(snap));
    for (const p of snap.players) {
      const avatar = debug.view.avatars.get(p.id);
      if (!avatar?.root.visible) continue;
      if (!avatar.footAuditSample) throw new Error('No canonical athlete audit hook for ' + p.id);
      const pose = avatar.footAuditSample();
      const current = { p, motion: avatar.motionState, phase: snap.phase, feet: {} };
      for (const side of sides) {
        const { ankle, sole, upperLength, lowerLength } = pose[side];
        const { phase = null, weight = 0, reachError = 0, limited = false } = avatar.footAuditResult?.legs?.[side] ?? {};
        const bind = avatar.footAuditBind[side];
        current.feet[side] = {
          ankle, sole, phase, weight, reachError, limited, q: quat(avatar, side),
          raw: avatar.footAuditResult?.state?.legs?.[side]?.sole ?? sole,
          error: Math.max(Math.abs(bind.upperLength - upperLength), Math.abs(bind.lowerLength - lowerLength)),
        };
      }
      const prior = previous.get(p.id);
      previous.set(p.id, current);
      if (!prior || snap.phase !== 'live' || prior.phase !== 'live' || p.y >= 0.02 ||
          Math.hypot(p.x - prior.p.x, p.z - prior.p.z) >= 0.3) continue;
      const feet = sides.map(side => {
        const foot = current.feet[side], prev = prior.feet[side];
        return {
          ankleY: Math.max(foot.ankle[1], prev.ankle[1]),
          ankleD: dist(foot.ankle, prev.ankle),
          soleY: Math.max(foot.sole[1], prev.sole[1]),
          soleD: dist(foot.sole, prev.sole),
          rawSoleY: Math.max(foot.raw[1], prev.raw[1]), rawSoleD: dist(foot.raw, prev.raw),
          phase: foot.phase, previousPhase: prev.phase,
          weight: foot.weight, reachError: foot.reachError, limited: foot.limited,
          angle: Math.max(...foot.q.map((q, i) => angle(q, prev.q[i]))),
          lengthError: foot.error,
        };
      });
      rows.push({ index, id: p.id, speed: Math.hypot(p.vx, p.vz), motion: current.motion, switched: prior.motion !== current.motion, feet });
    }
  }
  renderer.render = draw;
  const metrics = debug.view.metrics();
  const actualBodyVersions = [...new Set([...debug.view.avatars.values()]
    .filter(avatar => avatar.root.visible).map(avatar => avatar.root.userData.characterVersion))];
  return {
    rows, engine,
    ...(recordFK ? { rawFrames: globalThis.__footAuditFrames } : {}),
    view: {
      characterVersion: metrics.characterVersion,
      actualBodyVersions,
      athleteBody: metrics.athleteBody,
      motionSource: metrics.motionSource,
      motionV13: metrics.v241?.motionV13 ?? null,
      arenaSource: metrics.arenaSource,
      bodyV2: metrics.v241?.bodyV2,
      fallbacks: metrics.v4Fallbacks,
    },
  };
}

export function captureGame(example) {
  const debug = window.__session.debug;
  const audit = globalThis.__footAudit;
  const renderer = debug.view.renderer;
  const draw = renderer.render;
  renderer.render = () => {};
  audit.warmup(debug);
  const marker = () => debug.view.avatars.get(example.id).footAuditSample()[example.side][example.marker];
  let snap, prior;
  for (let i = 0; i <= example.index; i++) {
    if (i === example.index) prior = marker();
    snap = audit.step(debug, i);
  }
  const current = marker();
  renderer.render = draw;
  const p = snap.players.find(player => player.id === example.id);
  const view = debug.view;
  const azimuth = p.face + 1.22;
  view.setCameraOverride(
    { x: p.x + Math.sin(azimuth) * 2.7, y: 1.18, z: p.z + Math.cos(azimuth) * 2.7 },
    { x: p.x, y: 0.48, z: p.z }, 35,
  );
  view.snapCamera();
  view.resize(844, 390, 1);
  globalThis.__footAuditPicture = true;
  view.render(snap, snap, 1, 0);
  return {
    image: view.renderer.domElement.toDataURL('image/png'),
    signature: JSON.stringify(audit.signature(snap)),
    speed: Math.hypot(current[0] - prior[0], current[2] - prior[2]) * 60,
    points: [prior, current].map(point => view.project(...point)),
  };
}
