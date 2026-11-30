// SPDX-License-Identifier: CC0-1.0
import * as T from '../../vendor/three.module.js';
import {GLTFLoader} from '../../vendor/GLTFLoader.js';
import {clone} from '../../vendor/SkeletonUtils.js';
import {loadMotionCatalog} from '../athlete-body-v2/runtime/motion.mjs';
import {createAthleteV5Instance, loadAthleteV5, V5_BODIES} from './runtime/athlete.mjs';
import {createContactMotion} from './runtime/contact-motion.mjs';

const $ = id => document.getElementById(id);
const capture = new URLSearchParams(location.search).has('capture');
if (capture) document.body.classList.add('capture');
const renderer = new T.WebGLRenderer({canvas: $('stage'), antialias: true, preserveDrawingBuffer: capture});
renderer.setPixelRatio(1);
renderer.outputColorSpace = T.SRGBColorSpace;
const scene = new T.Scene(), cameras = [0, 1].map(() => new T.OrthographicCamera(-1, 1, 1, -1, .1, 50));
const turf = {floor: 0x568671, stripe: 0x4e7d69, line: 0xbfcb9a, kit: '#2972bd', trim: '#ffcf63'};
const court = {floor: 0xb48b63, stripe: 0xad835c, line: 0xecc999, kit: '#1a6a8f', trim: '#f1ce8b'};
const directions = [[0, .12, 1], [.72, .18, 1], [1, .10, 0], [0, .12, -1]];
const loader = new GLTFLoader(), load = url => loader.loadAsync(url);

scene.fog = new T.FogExp2(0x2c3d43, .045);
scene.background = new T.Color(0x2c3d43);
scene.add(new T.HemisphereLight(0xfff2db, 0x686f82, 2.0));
const key = new T.DirectionalLight(0xffecd5, 2.25), rim = new T.DirectionalLight(0xc2e3fc, 1.55);
key.position.set(4, 7, 5); rim.position.set(-4, 4, -4);
scene.add(key, rim);
const floor = new T.Mesh(new T.PlaneGeometry(100, 100).rotateX(-Math.PI / 2),
  new T.MeshStandardMaterial({roughness: 1}));
scene.add(floor);
const stripeMaterial = new T.MeshStandardMaterial({roughness: 1});
for (let i = -12; i <= 12; i += 2) {
  const stripe = new T.Mesh(new T.PlaneGeometry(1.5, 60).rotateX(-Math.PI / 2), stripeMaterial);
  stripe.position.set(i * 1.5, .00004, 0);
  scene.add(stripe);
}
const lines = new T.LineSegments(new T.BufferGeometry().setFromPoints([
  [-22, .0001, -.58], [22, .0001, -.58], [-22, .0001, .95], [22, .0001, .95],
].map(p => new T.Vector3(...p))), new T.LineBasicMaterial({transparent: true, opacity: .52}));
scene.add(lines);

const shadow = new T.Mesh(new T.PlaneGeometry(1.80, 1.54).rotateX(-Math.PI / 2),
  new T.ShaderMaterial({
    uniforms: {strength: {value: .35}}, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 uv0;uniform float strength;void main(){float r=length((uv0-.5)*2.);gl_FragColor=vec4(.09,.12,.13,strength*(1.-smoothstep(.03,1.,r)));}',
  }));
scene.add(shadow);
const vector = new T.Vector3();
let role, source, v4, before, clips, players, motion, mixer, action, clip, time = 0, playing = false;
let last = 0;
const soccer = id => id === 'soccer' || id === 'goalkeeper';
const family = (id, name) => soccer(id) ? name.startsWith('soccer-') :
  name.startsWith('hoops-v11/') || name.startsWith('hoops-tall-v12/' + id + '/');

function selectClip(id) {
  if (!clips.has(id) || !family(role, id)) throw Error('Unknown clip ' + id);
  clip = clips.get(id);
  $('clip').value = id;
  mixer.stopAllAction();
  action = mixer.clipAction(clip);
  action.setLoop(T.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  $('time').max = clip.duration;
  time = 0;
  return clip;
}

function selectRole(id) {
  if (!V5_BODIES[id]) throw Error('Unknown role ' + id);
  if (players) { mixer.stopAllAction(); players.forEach(player => player.dispose()); }
  role = id;
  $('role').value = role;
  const palette = soccer(role) ? turf : court;
  floor.material.color.setHex(palette.floor);
  stripeMaterial.color.setHex(palette.stripe);
  lines.material.color.setHex(palette.line);
  const opts = {bodyId: role, height: V5_BODIES[role].height, cloneRig: clone,
    style: soccer(role) ? 'soccer' : 'basketball',
    appearance: {skin: '#be805a', hair: '#292020', hairStyle: role === 'goalkeeper' ? 'quiff' : 'crop'},
    kit: {primary: palette.kit, secondary: palette.trim, shorts: '#182e44', socks: palette.kit, boots: '#273443'},
    number: 23};
  players = [v4.createAthleteV4Instance(T, before, opts), createAthleteV5Instance(T, source, opts)];
  players.forEach(player => { scene.add(player.root); player.setLod(Number($('lod').value)); });
  mixer = new T.AnimationMixer(players[0].root);
  motion = createContactMotion(T, players[1]);
  $('clip').replaceChildren(...[...clips.keys()].filter(name => family(role, name)).map(name => new Option(name, name)));
  selectClip(soccer(role) ? (role === 'goalkeeper' ? 'soccer-v12/v9/goalkeeper_getup' : 'soccer-v12/v9/run') :
    'hoops-tall-v12/' + role + '/idle_ready');
}

function frameCamera(camera, {width, height, span, angle, center}) {
  camera.left = -span * width / height / 2;
  camera.right = -camera.left;
  camera.top = span / 2;
  camera.bottom = -camera.top;
  camera.position.copy(center).addScaledVector(new T.Vector3(...directions[angle]).normalize(), 8);
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}

function projected(player, camera, width, height, scale) {
  const bounds = {left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity};
  player.root.traverse(o => {
    if (!o.isMesh || !o.visible || (scale === 'legs' && !o.isSkinnedMesh)) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (scale === 'legs' && p.getY(i) > .54) continue;
      if (o.isSkinnedMesh) o.getVertexPosition(i, vector);
      else vector.fromBufferAttribute(p, i);
      vector.applyMatrix4(o.matrixWorld).project(camera);
      const x = (vector.x + 1) * width / 2, y = (1 - vector.y) * height / 2;
      bounds.left = Math.min(bounds.left, x); bounds.top = Math.min(bounds.top, y);
      bounds.right = Math.max(bounds.right, x); bounds.bottom = Math.max(bounds.bottom, y);
    }
  });
  return {...bounds, height: bounds.bottom - bounds.top};
}

function poseAt(seconds) {
  time = Math.max(0, Math.min(clip.duration, seconds));
  action.time = time;
  mixer.update(0);
  players[0].root.updateMatrixWorld(true);
  motion.pose(clip, time);
}

function layout(scale) {
  const canvas = renderer.domElement, bodyHeight = V5_BODIES[role].height;
  const width = Math.floor(canvas.clientWidth / 2) * 2, height = canvas.clientHeight;
  const size = width / 2;
  const center = new T.Vector3(0, bodyHeight * .51, 0);
  let span = Math.max(bodyHeight * 1.32, bodyHeight * .65 * height / size);
  if (scale === 'legs') { center.y = bodyHeight * .245; span = bodyHeight * .58; }
  if (scale === 'palm') span = .38;
  return {canvas, width, height, size, center, span};
}

function fitSequence(times, angle, scale) {
  const {center, span, size, height} = layout(scale);
  const camera = cameras[0];
  frameCamera(camera, {width: size, height, span, angle, center});
  const bounds = {left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity};
  for (const t of times) {
    poseAt(t);
    players.forEach(player => {
      const b = projected(player, camera, size, height, scale);
      bounds.left = Math.min(bounds.left, b.left); bounds.right = Math.max(bounds.right, b.right);
      bounds.top = Math.min(bounds.top, b.top); bounds.bottom = Math.max(bounds.bottom, b.bottom);
    });
  }
  const margin = 10;
  const x = (bounds.left + bounds.right) / 2;
  const y = (bounds.top + bounds.bottom) / 2;
  const needsFrame = bounds.left < margin || bounds.right > size - margin ||
    bounds.top < margin || bounds.bottom > height - margin;
  if (!needsFrame) return {center: center.toArray(), span};
  const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  center.addScaledVector(right, (x - size / 2) * span / height);
  center.addScaledVector(up, (height / 2 - y) * span / height);
  const fit = Math.max((bounds.right - bounds.left) / (size - margin * 2),
    (bounds.bottom - bounds.top) / (height - margin * 2), 1);
  return {center: center.toArray(), span: span * fit};
}

function handCenter(player, hand, target) {
  return target.set(-.006, -.087, .005).applyMatrix4(player.bones[hand].matrixWorld);
}

function render(seconds = time, options = {}) {
  if (!clip) return;
  poseAt(seconds);
  const angle = Number(options.angle ?? $('angle').value), scale = options.scale ?? $('scale').value;
  const {canvas, width, height, size, center, span: defaultSpan} = layout(scale);
  let span = defaultSpan;
  if (options.camera) {
    center.fromArray(options.camera.center);
    span = options.camera.span;
  }
  const hand = options.hand || 'LeftHand';
  if (scale === 'palm') handCenter(players[0], hand, center);
  frameCamera(cameras[0], {width: size, height, span, angle, center});
  if (Number(scale) > 0) {
    // Set the lens from the baseline's actual projected silhouette. The same
    // camera is then used for v5, including any differences caused by posing.
    const nominal = projected(players[0], cameras[0], size, height).height;
    span *= nominal / Number(scale);
  }
  if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
  renderer.setScissorTest(true);
  const boxes = [];
  for (const [i, player] of players.entries()) {
    players.forEach((entry, n) => { entry.root.visible = i === n; });
    const target = center.clone();
    if (scale === 'palm') handCenter(player, hand, target);
    const camera = cameras[i];
    frameCamera(camera, {width: size, height, span, angle, center: target});
    const p = player.bones.Hips.getWorldPosition(vector);
    shadow.position.set(p.x, .00015, p.z);
    shadow.material.uniforms.strength.value = scale === 'palm' ? 0 : .42;
    renderer.setViewport(i*size, 0, size, height);
    renderer.setScissor(i*size, 0, size, height);
    renderer.render(scene, camera);
    if (options.measure) boxes.push(projected(player, camera, size, height, scale));
  }
  renderer.setScissorTest(false);
  $('time').value = time;
  $('seconds').textContent = time.toFixed(3) + 's';
  return {role, clip: clip.name, angle, time, width, height, scale, boxes, camera: {center: center.toArray(), span}};
}

try {
  v4 = await import('../athlete-body-v4/runtime/athlete.mjs');
  const bodies = Object.keys(V5_BODIES);
  [source, before, clips] = await Promise.all([loadAthleteV5(load, {T, bodies}),
    v4.loadAthleteV4(load, {T, bodies}), loadMotionCatalog(T)]);
  selectRole('soccer');
  render();
  $('status').textContent = 'הצבה על משטח אופקי · רצפה בגובה אפס';
  window.athleteReview = {selectRole, selectClip, fitSequence, render, get clip() { return clip; },
    setLod(level) { $('lod').value = level; players.forEach(player => player.setLod(level)); }};
} catch (error) {
  $('status').textContent = 'טעינת התצוגה נכשלה. יש להפעיל את שרת ההשוואה המקומי.';
  window.athleteReviewError = error.stack;
  throw error;
}

function togglePlay() {
  playing = !playing;
  $('play').textContent = playing ? 'עצירה' : 'ניגון';
  if (playing) { if (time >= clip.duration) time = 0; last = 0; requestAnimationFrame(tick); }
}
function tick(now) {
  if (!playing) return;
  const next = time + (last ? Math.min(.05, (now - last) / 1000) : 0);
  last = now;
  if (next >= clip.duration && !clip.userData?.loop) {
    render(clip.duration);
    togglePlay();
    return;
  }
  render(next % clip.duration);
  requestAnimationFrame(tick);
}
$('controls').addEventListener('submit', event => event.preventDefault());
$('role').addEventListener('change', () => { selectRole($('role').value); render(); });
$('clip').addEventListener('change', () => { selectClip($('clip').value); render(); });
for (const id of ['angle', 'scale']) $(id).addEventListener('change', () => render());
$('lod').addEventListener('change', () => { window.athleteReview.setLod(Number($('lod').value)); render(); });
$('time').addEventListener('input', () => { if (playing) togglePlay(); render(Number($('time').value)); });
$('play').addEventListener('click', togglePlay);
addEventListener('resize', () => render());
