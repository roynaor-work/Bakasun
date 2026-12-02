import * as three from '../../../vendor/three.module.js';
import * as boarThree from '../../../minigames/boar-island/vendor/three.module.js';
import {createRenderQuality} from '../render-quality.mjs';

const realNow = globalThis.__rqTime || performance.now.bind(performance);
const modes = [null, 'low', 'mid', 'high'];
const order = [null, 'low', 'mid', 'high', 'high', 'mid', 'low', null];
const luminance = Array.from({length: 256}, (_, n) => {
  const c = n / 255;
  return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
});
const light = (data, i) => .2126 * luminance[data[i]] + .7152 * luminance[data[i + 1]] + .0722 * luminance[data[i + 2]];

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return {mean: values.reduce((s, n) => s + n, 0) / values.length, p10: sorted[Math.max(0, Math.ceil(.1 * values.length) - 1)],
    min: sorted[0], p95: sorted[Math.max(0, Math.ceil(.95 * values.length) - 1)]};
}
function pixels(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d', {willReadFrequently: true})];
}
function imageAt(renderer, layer, width, height) {
  const [canvas, p] = pixels(width, height);
  p.fillStyle = '#12182a';
  p.fillRect(0, 0, width, height);
  if (layer) p.drawImage(layer, 0, 0, width, height);
  p.drawImage(renderer.domElement, 0, 0, width, height);
  return {canvas, data: p.getImageData(0, 0, width, height).data};
}
function coverage(renderer, scene, camera, focus, T, width, height) {
  const saved = {override: scene.overrideMaterial, background: scene.background, shadows: renderer.shadowMap.enabled,
    fog: scene.fog, clear: renderer.autoClear};
  const visible = [];
  const subject = new Set();
  const excludedMaterial = mat => !mat || (Array.isArray(mat) ? mat.every(excludedMaterial) : mat.transparent || !mat.depthWrite);
  focus.traverseVisible(o => { if (o.isMesh && !excludedMaterial(o.material) && !o.userData.readableOutline) subject.add(o); });
  scene.traverseVisible(o => {
    if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && !subject.has(o)) visible.push(o);
  });
  const maskMaterial = new T.MeshBasicMaterial({color: 0xffffff, fog: false, toneMapped: false, side: T.DoubleSide});
  try {
    for (const mesh of visible) mesh.visible = false;
    scene.overrideMaterial = maskMaterial;
    scene.background = new T.Color(0);
    scene.fog = null;
    renderer.shadowMap.enabled = false;
    renderer.autoClear = true;
    renderer.render(scene, camera);
    const [, p] = pixels(width, height);
    p.drawImage(renderer.domElement, 0, 0, width, height);
    const rgba = p.getImageData(0, 0, width, height).data;
    const mask = new Float32Array(width * height);
    for (let i = 0; i < mask.length; i++) mask[i] = rgba[i * 4] / 255;
    return mask;
  } finally {
    for (const mesh of visible) mesh.visible = true;
    scene.overrideMaterial = saved.override;
    scene.background = saved.background;
    scene.fog = saved.fog;
    renderer.shadowMap.enabled = saved.shadows;
    renderer.autoClear = saved.clear;
    maskMaterial.dispose();
  }
}
function summarize(cover, reference, actual, background, width, height) {
  const core = [], edge = [];
  let sum = 0, count = 0;
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x, refs = [i, i - 1, i + 1, i - width, i + width].map(j => reference[j]);
    if (Math.min(...refs) < .99 && Math.max(...refs) > .01) {
      sum += (cover[i] - reference[i]) ** 2;
      count++;
      let min = 1, max = 0;
      const lum = light(background, i * 4);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const local = light(actual, (i + dy * width + dx) * 4);
        min = Math.min(min, local);
        max = Math.max(max, local);
      }
      edge.push(Math.max((max + .05) / (lum + .05), (lum + .05) / (min + .05)));
    }
    if (Math.min(...refs) >= .99) {
      const a = light(actual, i * 4), b = light(background, i * 4);
      core.push((Math.max(a, b) + .05) / (Math.min(a, b) + .05));
    }
  }
  const result = values => values.length ? {...stats(values), atLeast3: values.filter(n => n >= 3).length / values.length, samples: values.length} : null;
  return {edgeRMSE: count ? Math.sqrt(sum / count) : null, core: result(core), edge: result(edge)};
}

export function capture({renderer, scene, camera, focus, layer, id}, {timing = true, visual = true, drawsPerBlock = 2} = {}) {
  if (!focus?.visible) throw Error('No visible focus');
  const T = id === 'boarDefense' ? boarThree : three;
  const gl = renderer.getContext(), color = new Uint8Array(4);
  if (gl.isContextLost()) throw Error('Context lost');
  const size = renderer.getSize(new T.Vector2());
  const width = Math.round(size.x), height = Math.round(size.y), dpr = renderer.getPixelRatio();
  if (width < 4 || height < 4) throw Error('Empty view');
  const lights = scene.children.filter(o => o.isDirectionalLight && o.intensity > 0);
  const sun = lights.find(o => o.castShadow) || lights[0];
  const fill = scene.children.find(o => o.isHemisphereLight);
  const adapter = createRenderQuality({three: T, renderer, scene, game: id, sun, fill});
  const levels = Object.fromEntries(modes.map(name => [name || 'before', {samples: []}]));
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, color);
  function draw() { adapter.render(camera); sync(); }
  const gpu = gl.getExtension('WEBGL_debug_renderer_info');
  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld();
  const metadata = {
    device: gpu && gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL), samples: gl.getParameter(gl.SAMPLES),
    width, height, dpr, shadow: renderer.shadowMap.enabled ? sun?.shadow?.mapSize.x : null,
    camera: [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements], focus: [...focus.matrixWorld.elements],
    key: sun?.intensity, fill: fill?.intensity,
  };
  if (!metadata.device?.includes('SwiftShader')) throw Error(`Unexpected renderer: ${metadata.device}`);
  try {
    if (timing) for (const mode of order) {
      adapter.setLevel(mode);
      const result = levels[mode || 'before'];
      result.outlines = adapter.update(focus);
      draw();
      for (let i = 0; i < drawsPerBlock; i++) {
        const t = realNow();
        draw();
        result.samples.push(+(realNow() - t).toFixed(3));
      }
      result.buffer = [renderer.domElement.width, renderer.domElement.height];
      result.calls = renderer.info.render.calls;
      result.triangles = renderer.info.render.triangles;
    }
    if (timing && Object.values(levels).some(result => !result.samples.some(ms => ms > 0))) throw Error('Clock did not advance');
    if (!visual) return {metadata, levels};
    adapter.setLevel(null);
    adapter.update(null);
    renderer.setPixelRatio(3);
    renderer.setSize(width, height, false);
    const ref = coverage(renderer, scene, camera, focus, T, width * 3, height * 3);
    const reference = new Float32Array(width * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
        reference[y * width + x] += ref[(y * 3 + dy) * width * 3 + x * 3 + dx] / 9;
      }
    }
    for (const mode of modes) {
      adapter.setLevel(mode);
      const result = levels[mode || 'before'];
      result.outlines = adapter.update(focus);
      draw();
      const actual = imageAt(renderer, layer, width, height);
      if (mode === null || mode === 'mid') result.png = actual.canvas.toDataURL().split(',')[1];
      focus.visible = false;
      let background;
      try {
        draw();
        background = imageAt(renderer, layer, width, height).data;
      } finally { focus.visible = true; }
      const cover = coverage(renderer, scene, camera, focus, T, width, height);
      result.metrics = summarize(cover, reference, actual.data, background, width, height);
    }
    return {metadata, levels};
  } finally {
    adapter.dispose();
    draw();
  }
}
