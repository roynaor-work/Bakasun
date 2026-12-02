// Review only. Drive the shipped model and view, then render the same scene and
// camera repeatedly while swapping just the arena meshes.
import * as T from '../../../vendor/three.module.js';
import {arenaArtEnabled, loadArenaArt} from '../arena-art.mjs';

const query = new URLSearchParams(location.search);
const sport = query.get('sport');
const canvas = document.querySelector('canvas');
const config = (await (await fetch('../../../data/config.json')).json()).minigames;
const load = name => import(`../../../minigames/${name}.mjs`);
const hoop = sport === 'hoops';
let view, camera, engine, dimensions, fixture;
if (hoop) {
  const [{createHoopsView}, {createHoopsEngine}, {initialHoops, matchTeams}, {createCourt}] =
    await Promise.all(['hoops-view', 'hoops-engine', 'hoops-franchise', 'hoops-court'].map(load));
  const cfg = config.streetSlam;
  const {teams} = matchTeams(cfg, initialHoops(cfg));
  dimensions = createCourt(cfg.court);
  engine = createHoopsEngine({config: cfg, seed: 4242, teams, autopilot: true, profile: 'quick'});
  view = await createHoopsView(canvas, cfg, {
    court: dimensions, teams, quality: 2, assetBase: new URL('../../../', import.meta.url)
  });
  view.resize(innerWidth, innerHeight, 1);
  camera = view.camera;
  fixture = view.arenaArtFixture;
} else {
  const [{createSoccerView}, {createSoccer}, {applySoccerFull}, {expandSoccerConfig},
    {applySoccerPitchV23, applySoccerControlV23}, {applySoccerV249View}, {applySoccerV250View},
    {applyReadablePlayersSoccer}] =
    await Promise.all(['soccer-view', 'soccer', 'soccer-full', 'soccer-squad', 'soccer-v23', 'soccer-r249',
      'soccer-r250', 'readable-players'].map(load));
  const defaults = applyReadablePlayersSoccer(applySoccerV250View(applySoccerV249View(
    applySoccerControlV23(applySoccerPitchV23(expandSoccerConfig(applySoccerFull(config.soccer)))))));
  const cfg = {...defaults, opponent: (defaults.opponents.teams || defaults.opponents)[0],
    v8: {...defaults.v8, stadium: false}, view: {...defaults.view, designScene: false}};
  dimensions = cfg.pitch;
  engine = createSoccer({config: cfg, seed: 4242, team: cfg.team});
  view = createSoccerView({canvas, config: cfg});
  fixture = view.arenaArtFixture;
  const renderer = view.renderer, render = renderer.render;
  renderer.render = function(scene, currentCamera) {
    if (scene === view.scene) camera = currentCamera;
    return render.call(this, scene, currentCamera);
  };
  await view.ready;
  if (view.metrics().v24.pitch.status !== 'ready') throw Error('The no-WASM pitch kit failed to load');
  // This fixture mirrors the normal v8 path's avoidance of overlapping pitches.
  fixture.planarFallback.visible = false;
}
const {renderer, scene} = view;
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight, false);
const visible = new Map();
const staged = {};
if (arenaArtEnabled()) {
  for (const tier of ['mid', 'high']) {
    const art = await loadArenaArt({sport, tier, dimensions});
    art.floor.position.y = hoop ? 0 : .002;
    art.root.visible = false;
    scene.add(art.root);
    staged[tier] = art;
  }
}
const pixel = new Uint8Array(4);
const gl = renderer.getContext();
const safeGet = extension => extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
const gpu = {renderer: safeGet(gl.getExtension('WEBGL_debug_renderer_info')),
  antialias: gl.getContextAttributes().antialias, buffer: [canvas.width, canvas.height]};
const snapshots = hoop ? () => engine.snapshot() : () => engine.getState();
const people = hoop ? () => [...view.avatars.values()].map(a => a.root) : () => view.characters.map(a => a.pivot);
const ids = new Map();
function hashPose(snapshot) {
  const state = [snapshot.ball.x, snapshot.ball.y, snapshot.ball.z];
  for (const p of snapshot.players) state.push(p.id, p.x, p.y, p.z, p.face, p.fx, p.fz);
  for (const root of people()) root.traverse(node => {
    if (!ids.has(node)) ids.set(node, ids.size);
    state.push(ids.get(node), node.visible);
    if (node.isMesh) state.push(node.geometry.uuid, ...[node.material].flat().map(m => m.uuid));
    if (node.isBone || node === root) state.push(...node.position.toArray(), ...node.quaternion.toArray(), ...node.scale.toArray());
  });
  let h = 2166136261;
  for (const c of JSON.stringify(state)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16);
}
let tick = 0, level = 'before', snapshot, frame = 0, pose = null;
const names = ['broadcast', 'sideline', 'near-end', 'wide', 'net-impulse', 'reverse'];
function setVariant(next) {
  if (next !== 'before' && !staged[next]) throw Error('Unknown arena variant');
  const enabled = next !== 'before';
  for (const [mesh, wasVisible] of visible) mesh.visible = enabled ? false : wasVisible;
  if (!hoop && fixture.kit.lines.use) {
    for (const line of fixture.gameLines) line.visible = enabled;
  }
  for (const art of Object.values(staged)) art.root.visible = false;
  if (enabled) staged[next].root.visible = true;
  level = next;
}

function draw() {
  if (level !== 'before') {
    // Same replay time and animation input as for capture. Only draw the pulse
    // in the labelled net study, whose event is a fixture rather than a score.
    staged[level].update({cameraZ: camera.position.z, seconds: frame === 4 ? .13 : 0,
      [hoop ? 'negative' : 'positive']: frame === 4 ? .86 : 0});
  }
  renderer.render(scene, camera);
}

function placeCamera(index) {
  const hx = hoop ? dimensions.hx : dimensions.length / 2;
  const hz = hoop ? dimensions.hz : dimensions.width / 2;
  const x = hoop ? -dimensions.rimX : hx;
  const y = hoop ? dimensions.rimY : dimensions.goalHeight * .55;
  const plans = hoop ? [
    null, [[7, 4.7, 9], [-1.6, .8, -2], 43],
    [[-8.2, 4.05, 7.1], [x, 2.25, 0], 42],
    [[10, 11, 16], [-2, 1, -2.2], 46],
    [[x + 2.2, y - .55, 1.5], [x - .18, y - .13, 0], 45],
    [[-8.4, 5.1, -9.4], [-.5, 1, 3], 44]
  ] : [
    null, [[hx * .12, 6, hz * .65], [hx * .05, .8, -hz * .64], 43],
    [[hx - 8, 3.9, 6.4], [hx + .5, y, -1.2], 42],
    [[hx * .47, 19, hz + 4], [0, .25, -hz * .29], 49],
    [[x - 3.3, y + .30, 2.1], [x + .7, y, 0], 47],
    [[-hx * .52, 6.5, -hz * .5], [-hx * .17, .8, hz * .49], 50]
  ];
  const plan = plans[index];
  if (plan) {
    camera.position.set(...plan[0]);
    camera.lookAt(...plan[1]);
    camera.fov = plan[2];
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
}

function prepare(index) {
  setVariant('before');
  frame = index;
  const until = 120 + index * 120;
  while (tick < until) {
    if (hoop) engine.step();
    else engine.update(1 / 60, {move: {x: .55, z: .2}});
    tick++;
  }
  snapshot = snapshots();
  if (hoop) {
    view.snapCamera();
    view.render(snapshot, snapshot, 1, 1 / 60);
  } else {
    fixture.planarFallback.visible = false;
    view.render(snapshot, 1 / 60);
  }
  placeCamera(index);
  visible.clear();
  for (const mesh of fixture.covered()) visible.set(mesh, mesh.visible);
  if (!hoop) {
    fixture.setSide(camera.position.z < 0 ? -1 : 1);
    // Refresh baseline visibility for the newly selected camera side.
    for (const mesh of fixture.covered()) visible.set(mesh, mesh.visible);
  }
  pose = hashPose(snapshot);
  return {name: names[index], tick, pose, camera: {
    position: camera.position.toArray(), orientation: camera.quaternion.toArray(), fov: camera.fov
  }};
}

function complete() {
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL readPixels failed');
}

function sample(count) {
  const samples = [];
  for (let i = 0; i < count; i++) {
    const start = performance.now();
    draw();
    complete();
    samples.push(performance.now() - start);
  }
  const {calls, triangles, lines} = renderer.info.render;
  const check = hashPose(snapshot);
  if (check !== pose) throw Error('Player pose or mesh assignments changed');
  return {samples, calls, triangles, lines, pose: check, buffer: [canvas.width, canvas.height]};
}

function capture() {
  draw();
  complete();
  return canvas.toDataURL('image/png').split(',')[1];
}

function animationCheck() {
  const art = staged.mid;
  const net = art.nets[1], copy = net.mesh.geometry.attributes.position.array.slice();
  const delta = options => {
    art.update({cameraZ: 0, seconds: .12, ...options});
    const now = net.mesh.geometry.attributes.position.array;
    return Math.max(...now.map((v, i) => Math.abs(v - copy[i])));
  };
  return {wrongEnd: delta({negative: 1}), moving: delta({positive: 1}),
    reducedMotion: delta({positive: 1, reducedMotion: true}), restored: delta({})};
}

window.probe = {prepare, setVariant, draw, sample, capture, animationCheck, gpu,
  report: () => hoop ? view.metrics() : view.report(),
  dispose() {Object.values(staged).forEach(art => art.dispose()); view.dispose();}};
