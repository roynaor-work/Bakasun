// Original analytical contact patch. Only surfaces with a known ground plane
// are included in this comparison.
const contact = {
  hoops: [.018, .8, .62], soccer: [.019, .75, .6], tennis: [.102, .78, .52],
};

export function withContact({T, scene, focus, id}, draw) {
  const profile = contact[id];
  if (!profile) return false;
  const [ground, width, depth] = profile;
  const position = focus.getWorldPosition(new T.Vector3());
  const geometry = new T.PlaneGeometry(width, depth);
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: `varying vec2 patchUV;
      void main(){patchUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `varying vec2 patchUV;
      void main(){float r=length(patchUV*2.0-1.0);
        gl_FragColor=vec4(.013,.016,.021,.69*(1.0-smoothstep(.70,.98,r)));}`,
  });
  const patch = new T.Mesh(geometry, material);
  patch.rotation.x = -Math.PI / 2;
  patch.position.set(position.x, ground, position.z);
  scene.add(patch);
  try { draw(); } finally {
    patch.removeFromParent();
    geometry.dispose();
    material.dispose();
  }
  return true;
}

// Pair 01 of kits-v1, reduced to its existing regional material system.
// Soccer's bright grass takes the night shirt. The dark court takes the sun shirt.
const shirts = {soccer: 0x171d3f, hoops: 0xfff2bb};

export function withKit({T, focus, id}, draw) {
  if (!(id in shirts)) return false;
  const color = new T.Color(shirts[id]);
  const saved = new Map();
  focus.traverseVisible(mesh => {
    const geometry = mesh.geometry;
    const source = geometry?.getAttribute('color');
    const regions = mesh.userData.v22Regions;
    if (!source || !regions || regions.length !== source.count || saved.has(geometry)) return;
    const painted = source.clone();
    for (let i = 0; i < regions.length; i++) {
      if (regions[i] === 1 || regions[i] === 2) painted.setXYZ(i, color.r, color.g, color.b);
    }
    saved.set(geometry, source);
    geometry.setAttribute('color', painted);
  });
  if (!saved.size) return false;
  try { draw(); } finally {
    for (const [geometry, source] of saved) geometry.setAttribute('color', source);
  }
  return true;
}
