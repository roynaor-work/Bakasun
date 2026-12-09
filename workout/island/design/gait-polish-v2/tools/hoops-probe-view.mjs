import * as T from '../../../vendor/three.module.js?v=island-v2-20261107-38';
import { createAvatar, loadPlayerAssets } from '../../../minigames/hoops-players.mjs?v=island-v2-20261107-42';
import { hoopsNumbersTexture } from '../../../minigames/hoops-athlete.mjs?v=island-v2-20261107-42';
import { createCourt } from '../../../minigames/hoops-court.mjs?v=island-v2-20261107-42';
import { passFlightSpeed } from '../../../minigames/hoops-v8-motion.mjs?v=island-v2-20261107-42';
import { FEET, hoopsV250Flags } from '../../../minigames/hoops-v250.mjs?v=island-v2-20261107-42';
import { STOP, stopClipsMode } from '../../../minigames/hoops-stop-clips.mjs?v=island-v2-20261107-42';
import { motionBlendEnabled } from '../../../minigames/motion-blend-runtime.mjs?v=island-v2-20261107-42';
import { gaitEnabled } from '../../../minigames/gait-v2.mjs?v=island-v2-20261107-42';

/** QA scene for the stock athlete, motion machine and engine. The shipped arena needs Draco WASM. */
export async function createProbeView(config, teams, params) {
  const quality = 2, fallbacks = [];
  const base = new URL('../../../', import.meta.url);
  const assets = await loadPlayerAssets(config.assets, base, () => {}, {
    params, quality, onFallback: (where, cause) => fallbacks.push([where, String(cause)]),
  });
  assets.engineAnim = config.anim;
  if (hoopsV250Flags(params).feet) {
    assets.feet250 = ['1', '3'].includes(stopClipsMode(params))
      ? { ...FEET, heading: { ...FEET.heading, slideMax: STOP.slide.to } } : FEET;
  }
  if (params.get('hoopsFootContact') === '1') assets.footContact = true;
  if (motionBlendEnabled(params)) assets.motionBlend = true;
  if (gaitEnabled(params)) assets.gaitV2 = true;
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(1);
  document.body.append(renderer.domElement);
  const scene = new T.Scene();
  scene.background = new T.Color('#243342');
  scene.add(new T.HemisphereLight('#ffffff', '#b8855e', 2.2));
  const light = new T.DirectionalLight('#fff1de', 2);
  light.position.set(1, 5, 4);
  scene.add(light);
  const camera = new T.PerspectiveCamera(43, innerWidth / innerHeight, .04, 120);
  camera.position.set(0, 3, 6);
  camera.lookAt(0, 1, 0);
  const court = createCourt(config.court);
  const floor = new T.Mesh(new T.PlaneGeometry(35, 21), new T.MeshStandardMaterial({ color: '#ae825a' }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = .008;
  scene.add(floor);
  const grid = new T.GridHelper(30, 30, '#d4c9b8', '#bd986e');
  grid.position.y = .009;
  scene.add(grid);
  const ball = new T.Mesh(new T.SphereGeometry(court.ballR, 24, 12), new T.MeshStandardMaterial({ color: '#bc632c' }));
  scene.add(ball);
  const avatars = new Map(), cards = new Map();
  for (const team of teams) {
    for (const card of team.players) cards.set(card.id, { card, look: team.look, cell: cards.size });
  }
  const numbers = assets.athlete ? hoopsNumbersTexture([...cards.values()].map(entry => entry.card)) : null;
  const ensure = id => {
    if (avatars.has(id)) return avatars.get(id);
    const { card, look, cell } = cards.get(id);
    const avatar = createAvatar(assets, card, look, { numbers, cell, baseHeights: config.assets.baseHeights });
    avatar.root.visible = false;
    scene.add(avatar.root);
    avatars.set(id, avatar);
    return avatar;
  };
  for (const t of teams) for (const id of t.lineup || t.players.slice(0, 5).map(p => p.id)) ensure(id);
  const palm = new T.Vector3();

  return {
    renderer, avatars, stage: 'uncompressed athlete and stock motion on the QA court', fallbacks,
    motionPack: assets.motionV13 ?? assets.motionSource,
    resetAvatars() {
      for (const avatar of avatars.values()) {
        avatar.root.removeFromParent();
        avatar.dispose();
      }
      avatars.clear();
    },
    setCameraOverride(pos, look, fov) {
      camera.position.set(pos.x, pos.y, pos.z);
      camera.lookAt(look.x, look.y, look.z);
      camera.fov = fov;
      camera.updateProjectionMatrix();
    },
    effects(events, s) {
      for (const event of events) {
        if (event.playerId && event.type !== 'control') {
          if (cards.has(event.playerId)) ensure(event.playerId).event(event);
        }
        if (event.type === 'final') {
          const winner = event.won ? 0 : 1;
          for (const p of s.players) if (p.team === winner) ensure(p.id).event('result_success');
        }
      }
    },
    render(_previous, s, _alpha, dt, solo = null) {
      const seen = new Set(), handler = s.players.find(p => p.hasBall);
      for (const p of s.players) {
        const avatar = ensure(p.id);
        if (!avatar.root.visible) {
          avatar.footContact?.reset();
          avatar.motionBlend?.reset();
          avatar.gaitV2?.reset();
          avatar.gaitV3?.reset();
        }
        seen.add(p.id);
        avatar.root.visible = true;
        avatar.root.position.set(p.x, p.y * .85, p.z);
        avatar.root.rotation.y = p.face;
        const defending = s.possession !== p.team && s.ball.state === 'held';
        const handlerDistance = handler ? Math.hypot(handler.x - p.x, handler.z - p.z) : Infinity;
        const catching = s.ball.state === 'pass' && s.ball.passTo === p.id;
        const target = p.passTo ? s.players.find(other => other.id === p.passTo) : null;
        const rimX = (s.dir?.[p.team] || 1) * court.rimX;
        const live = s.phase === 'live';
        avatar.pose(p, {
          defending, dribbling: live && p.dribbling !== false, airU: p.air ? Math.min(1, p.y / .7) : 0,
          contest: handler?.team !== p.team && handler?.act === 'shoot' && handlerDistance < 1.8 ? 1 : 0,
          catching, passKind: p.passKind || s.ball.passKind, screen: p.role === 'screen',
          layupSide: p.z < 0 ? 'left' : 'right', ball: s.ball, steal: config.steal,
          dribble: p.hasBall ? avatar.dribbleCtx : null, passDist: target ? Math.hypot(target.x - p.x, target.z - p.z) : undefined,
          eta: catching ? Math.hypot(s.ball.x - p.x, s.ball.z - p.z) / passFlightSpeed(s.ball.passKind, config.pass?.speed) : undefined,
          passWindup: config.pass?.windup, stealReach: config.steal?.reachAt,
          footLive: live, motionLive: live, gaitLive: live,
          engineAnim: config.anim, rimDist: Math.hypot(rimX - p.x, p.z),
          nearHandler: Boolean(handler && handler.team !== p.team && handlerDistance < 3.5),
        }, dt);
      }
      for (const [id, av] of avatars) if (!seen.has(id)) av.root.visible = false;
      const authoredBall = handler && avatars.get(handler.id)?.dribbleBallWorld?.(palm);
      if (authoredBall) ball.position.copy(authoredBall);
      else ball.position.set(s.ball.x, s.ball.y, s.ball.z);
      if (solo == null) {
        renderer.render(scene, camera);
        return;
      }
      // Close-up evidence only: keep every player running and posed, then remove occluders for this draw.
      const hidden = [];
      for (const [id, av] of avatars) {
        if (id === solo || !av.root.visible) continue;
        av.root.visible = false;
        hidden.push(av.root);
      }
      try {
        renderer.render(scene, camera);
      } finally {
        for (const root of hidden) root.visible = true;
      }
    },
  };
}

