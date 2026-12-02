/** Opt-in scene adapter. Owns only its proxy meshes, depth target and composite material. */
export function readabilityEnabled(search = globalThis.location?.search || '') {
  return new URLSearchParams(search).get('readable') === '1';
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const strokeWidths = height => ({
  inner: clamp(.80 + height * .004, .85, 1.45),
  outer: clamp(1.05 + height * .004, 1.10, 1.70),
});

const vertexSource = `
uniform vec4 rect;
uniform vec2 bufferSize;
void main() {
  gl_Position = vec4((rect.xy + uv * rect.zw) / bufferSize * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragmentSource = `
uniform sampler2D actorDepth;
uniform vec2 bufferSize, stroke;
uniform float alternate, mode;
float at(vec2 p) {
  return texture2D(actorDepth, p / bufferSize).r;
}
vec2 ring(vec2 p, float r) {
  vec2 h = vec2(r, 0.0);
  vec2 v = h.yx;
  vec2 q = vec2(r * .70710678);
  vec2 d = vec2(q.x, -q.y);
  vec4 a = vec4(at(p+h), at(p-h), at(p+v), at(p-v));
  vec4 b = vec4(at(p+q), at(p-q), at(p+d), at(p-d));
  vec4 mn = min(a,b);
  vec4 mx = max(a,b);
  return vec2(min(min(mn.x,mn.y),min(mn.z,mn.w)), max(max(mx.x,mx.y),max(mx.z,mx.w)));
}
void main() {
  vec2 p = gl_FragCoord.xy;
  float own = at(p);
  bool inside = own < 1.0;
  if ((mode == 1.0 && !inside) || (mode == 2.0 && inside)) discard;
  float radius = mode == 2.0 ? 3.0 * stroke.y : inside ? stroke.x : stroke.y;
  vec2 n = ring(p, radius);
  if (inside ? n.y < 1.0 : n.x >= 1.0) discard;
  // The outside stroke uses the closest adjacent actor depth. Opaque scene
  // geometry in front of that depth still wins in the original framebuffer.
  gl_FragDepth = inside ? max(0.0, own - .000002) : n.x;
  float white = inside ? 1.0-alternate : alternate;
  float alpha = 1.0;
  if (mode == 1.0) { white = 1.0; alpha = .72; }
  if (mode == 2.0) { white = alternate; alpha = .45; }
  gl_FragColor = vec4(mix(vec3(.0018,.0024,.0040), vec3(1.0), white), alpha);
  #include <colorspace_fragment>
  #include <premultiplied_alpha_fragment>
}`;

function opaque(mesh) {
  return mesh.isMesh && !mesh.isInstancedMesh && !mesh.userData.readableOutline &&
    mesh.geometry?.attributes.position && [mesh.material].flat().some(m => m?.visible && m.depthWrite && !m.transparent);
}

export function createCharacterReadability({three: T, renderer, lightOutside = false}) {
  const proxyScene = new T.Scene();
  const compositeScene = new T.Scene();
  const compositeCamera = new T.Camera();
  const proxyMaterial = new T.MeshBasicMaterial({colorWrite: false, fog: false, toneMapped: false});
  const size = new T.Vector2();
  const logicalSize = new T.Vector2();
  const viewport = new T.Vector4();
  const rect = new T.Vector4();
  const clip = new T.Vector3();
  const viewProjection = new T.Matrix4();
  const boundsProjection = new T.Matrix4();
  const proxies = new WeakMap();
  const uniforms = {
    actorDepth: {value: null}, bufferSize: {value: size}, rect: {value: rect},
    stroke: {value: new T.Vector2()}, alternate: {value: Number(lightOutside)}, mode: {value: 0},
  };
  const compositeMaterial = new T.ShaderMaterial({
    uniforms, vertexShader: vertexSource, fragmentShader: fragmentSource,
    transparent: true, depthTest: true, depthWrite: false, toneMapped: false,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), compositeMaterial);
  quad.frustumCulled = false;
  compositeScene.add(quad);
  let target;
  let disposed = false;

  function stage(camera, focus) {
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    focus.traverseVisible(source => {
      if (!opaque(source)) return;
      let proxy = proxies.get(source);
      if (!proxy) {
        proxy = source.isSkinnedMesh ? new T.SkinnedMesh(source.geometry, proxyMaterial) : new T.Mesh(source.geometry, proxyMaterial);
        proxy.matrixAutoUpdate = false;
        proxy.frustumCulled = false;
        proxies.set(source, proxy);
      }
      proxy.geometry = source.geometry;
      proxy.matrix.copy(source.matrixWorld);
      proxy.matrixWorldNeedsUpdate = true;
      proxy.morphTargetInfluences = source.morphTargetInfluences;
      if (source.isSkinnedMesh) {
        proxy.skeleton = source.skeleton;
        proxy.bindMode = source.bindMode;
        proxy.bindMatrix.copy(source.bindMatrix);
        proxy.bindMatrixInverse.copy(source.bindMatrixInverse);
      }
      proxy.layers.mask = source.layers.mask;
      if (!proxy.layers.test(camera.layers)) return;
      proxyScene.add(proxy);
      // The rest-space bounds are padded for animated limbs. The original
      // bones and morphs are used by the depth draw itself.
      const geometry = source.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const {min, max} = geometry.boundingBox;
      boundsProjection.multiplyMatrices(viewProjection, source.matrixWorld);
      for (let corner = 0; corner < 8; corner++) {
        clip.set(corner & 1 ? min.x : max.x, corner & 2 ? min.y : max.y, corner & 4 ? min.z : max.z);
        clip.applyMatrix4(boundsProjection);
        if (!Number.isFinite(clip.x + clip.y)) continue;
        minX = Math.min(minX, clip.x);
        minY = Math.min(minY, clip.y);
        maxX = Math.max(maxX, clip.x);
        maxY = Math.max(maxY, clip.y);
      }
    });
    if (!Number.isFinite(minX + minY + maxX + maxY)) return false;
    const cssHeight = Math.min(2, maxY - minY) * logicalSize.y * .5;
    const {inner, outer} = strokeWidths(cssHeight);
    const dpr = size.y / logicalSize.y;
    uniforms.stroke.value.set(inner * dpr, outer * dpr);
    const padding = Math.ceil((Math.min(60, cssHeight * .3) + 14) * dpr);
    const left = clamp(Math.floor((minX + 1) * size.x * .5) - padding, 0, size.x);
    const bottom = clamp(Math.floor((minY + 1) * size.y * .5) - padding, 0, size.y);
    const right = clamp(Math.ceil((maxX + 1) * size.x * .5) + padding, 0, size.x);
    const top = clamp(Math.ceil((maxY + 1) * size.y * .5) + padding, 0, size.y);
    rect.set(left, bottom, right - left, top - bottom);
    return rect.z > 0 && rect.w > 0;
  }

  function render(scene, camera, focus, mode = 'outline', backdropOnly = false) {
    renderer.render(scene, camera);
    if (disposed || !focus || (!focus.visible && !backdropOnly) || !renderer.capabilities.isWebGL2 ||
        renderer.getRenderTarget() !== null || renderer.getScissorTest() || !Object.hasOwn(overlayModes, mode)) return;
    renderer.getViewport(viewport);
    renderer.getSize(logicalSize);
    if (viewport.x || viewport.y || viewport.z !== logicalSize.x || viewport.w !== logicalSize.y) return;
    renderer.getDrawingBufferSize(size);
    if (!size.x || !size.y) return;
    const autoClear = renderer.autoClear;
    const autoReset = renderer.info.autoReset;
    const shadowEnabled = renderer.shadowMap.enabled;
    try {
      const visible = focus.visible;
      let staged;
      try {
        if (backdropOnly) focus.visible = true;
        staged = stage(camera, focus);
      } finally { focus.visible = visible; }
      if (!staged) return;
      if (!target) {
        target = new T.WebGLRenderTarget(size.x, size.y, {depthBuffer: true, stencilBuffer: false});
        target.depthTexture = new T.DepthTexture(size.x, size.y, T.UnsignedIntType);
        uniforms.actorDepth.value = target.depthTexture;
      } else if (target.width !== size.x || target.height !== size.y) {
        target.setSize(size.x, size.y);
      }
      // Clear a margin around the painted quad so neighboring depth taps
      // never reuse the previous frame's mask when the actor moves.
      const margin = Math.ceil(uniforms.stroke.value.y * 3) + 2;
      const sx = Math.max(0, rect.x - margin), sy = Math.max(0, rect.y - margin);
      target.scissor.set(sx, sy, Math.min(size.x, rect.x + rect.z + margin) - sx,
        Math.min(size.y, rect.y + rect.w + margin) - sy);
      target.scissorTest = true;
      renderer.autoClear = false;
      renderer.info.autoReset = false;
      renderer.shadowMap.enabled = false;
      renderer.setRenderTarget(target);
      renderer.clearDepth();
      renderer.render(proxyScene, camera);
      renderer.setRenderTarget(null);
      uniforms.mode.value = overlayModes[mode];
      renderer.render(compositeScene, compositeCamera);
    } finally {
      proxyScene.clear();
      if (renderer.getRenderTarget() !== null) renderer.setRenderTarget(null);
      renderer.autoClear = autoClear;
      renderer.info.autoReset = autoReset;
      renderer.shadowMap.enabled = shadowEnabled;
    }
  }

  return {
    render,
    dispose() {
      if (disposed) return;
      disposed = true;
      target?.dispose();
      quad.geometry.dispose();
      compositeMaterial.dispose();
      proxyMaterial.dispose();
    },
  };
}

const overlayModes = Object.freeze({outline: 0, rim: 1, vignette: 2});
