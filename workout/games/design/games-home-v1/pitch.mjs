// Football presentation for the games library only. No input, physics or match data is written.
const clamp = (x,a,b) => Math.min(b, Math.max(a,x));

/** Stabilise the active pair without zooming out to chase a distant team-mate.
 * Preserve the broadcast side and original screen-to-grass projection. */
export function createPitchCamera(pitch) {
  const focus = {x:0, z:0};
  let direction = 0, distance = 0, portrait = null;
  return function frame(camera, state, dt, original, angle) {
    const {ball:b, players, controlled, attackDir:dir} = state;
    const p = players[controlled], owner = players[b.owner];
    const narrow = camera.aspect < 1;
    const halfX = pitch.length / 2;
    const goalDistance = halfX - Math.abs(b.x);
    const possession = owner?.team ?? b.lastTeam ?? 0;
    const towards = possession === 0 ? dir : -dir;
    const gap = Math.hypot(p.x-b.x, p.z-b.z);
    const pair = .42 * clamp(2-gap/(narrow?7:14),0,1);
    const goal = clamp((15-goalDistance)/10,0,1);
    const velocity = clamp((b.vx||0)*.1,-1.4,1.4);
    const ahead = towards * (narrow?1:2.6);
    const x = clamp(b.x + (p.x-b.x)*pair + velocity + ahead, -halfX+1, halfX-1);
    const z = b.z + (p.z-b.z)*pair + clamp((b.vz||0)*.1,-1,1);
    const snap = dir!==direction || narrow!==portrait;
    const alpha = snap?1:1-Math.exp(-Math.min(.1,dt)*7);
    focus.x += (x-focus.x)*alpha;
    focus.z += (z-focus.z)*alpha;
    direction=dir; portrait=narrow;
    // The original camera already handles the extra space for fast balls and set pieces.
    const base = original.distance * (narrow?.81:.79);
    const target = Math.min(original.distance, Math.max(narrow?22:14,base));
    distance += (target-distance)*(snap?1:alpha*.5);
    const d = Math.min(distance,original.distance);
    const tilt = Math.sin(angle), run = Math.cos(angle);
    const horizon = .78;
    const tangent = Math.tan(camera.fov*Math.PI/360);
    // A clamped centre keeps the dribbler and ball clear of both sidelines, even
    // when the previous camera is still easing after possession changes.
    const zMargin = Math.max(1,d*tangent*.56/(tilt+run*tangent*.56));
    focus.z = clamp(focus.z,b.z-zMargin,b.z+zMargin);
    const depth = d-(b.z-focus.z)*dir*run-(b.y-horizon)*tilt;
    const xMargin = Math.max(.7,depth*tangent*camera.aspect*.68);
    if (goal && Math.abs(b.z)<pitch.penaltyWidth*.5) {
      const post = Math.sign(b.x)*halfX;
      focus.x += (post-focus.x)*goal*.18*alpha;
    }
    focus.x = clamp(focus.x,b.x-xMargin,b.x+xMargin);
    if (Math.abs(p.x-b.x) < 1.8*xMargin) focus.x = clamp(focus.x,p.x-xMargin,p.x+xMargin);
    camera.position.set(focus.x,horizon+d*tilt,focus.z+dir*d*run);
    camera.lookAt(focus.x,horizon,focus.z);
    camera.updateMatrixWorld();
    return focus;
  };
}

// Preserve the atlas, grain, pitch dimensions and raised white markings. Cross-cut
// bands and shallow shade at the stands are evaluated in pitch metres, never screen space.
function finishTurf(mesh, pitch, track) {
  if (!mesh) return;
  const grass = track(mesh.material.clone());
  grass.name = 'games-home-grass';
  grass.customProgramCacheKey = () => 'games-home-grass-1';
  grass.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 pitchMetres;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npitchMetres=position;');
    shader.fragmentShader = 'varying vec3 pitchMetres;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      vec2 turfEdge=abs(pitchMetres.xz)*vec2(${(2/pitch.length).toFixed(6)},${(2/pitch.width).toFixed(6)});
      float bands=smoothstep(.22,.28,abs(fract(turfEdge.y*3.5)-.5));
      float daylight=1.0-.22*smoothstep(.62,1.02,max(turfEdge.x,turfEdge.y));
      vec3 mow=vec3(.61,1.12,1.62)*daylight*(.94+.12*bands);
      diffuseColor.rgb*=mix(mow,vec3(1.0),step(.009,pitchMetres.y));`);
  };
  mesh.material=grass;
}

export function createPitchPresentation({config,kit,track,arrow,ballRoot}) {
  const frame = createPitchCamera(config.pitch);
  const radius = config.physics.ballRadius;
  const initialScale = ballRoot.scale.x;
  const ball = kit?.ball.getObjectByName('soccer-v24-ball-mesh');
  if (ball) {
    // The ball shares its material with the pitch kit. Clone before lifting the white panels.
    ball.material = track(ball.material.clone());
    ball.material.color.multiplyScalar(1.55);
    ball.material.roughness = .52;
  }
  finishTurf(kit?.root.getObjectByName('soccer-v24-turf'),config.pitch,track);
  arrow.material.toneMapped = false;
  arrow.material.color.set('#ffda23');
  arrow.scale.multiplyScalar(1.12);
  let rig;
  function update(camera,height,qualityKit,held,markers) {
    if (qualityKit && qualityKit.rig!==rig) {
      rig = qualityKit.rig;
      // Reuse the existing sun and sky fill. The rest of the stadium is backlit.
      const sky=rig.children.find(o=>o.isHemisphereLight);
      const fill=rig.children.find(o=>o.isDirectionalLight && o!==qualityKit.key);
      if (sky) { sky.intensity=1.55; sky.groundColor.set('#859887'); }
      if (fill) { fill.position.set(9,8,17); fill.intensity=1.45; }
      qualityKit.blobs.material.opacity=.77;
    }
    const e=camera.matrixWorldInverse.elements, p=ballRoot.position;
    const depth=-(e[2]*p.x+e[6]*p.y+e[10]*p.z+e[14]);
    const scale=clamp(13*depth/(height*camera.projectionMatrix.elements[5]*radius),initialScale,2.45);
    // Keep the geometry attached to the grass instead of sinking an enlarged ball through it.
    const shown=held||!markers ? initialScale : scale;
    ballRoot.scale.setScalar(shown);
    if (!held && markers) p.y=Math.max(p.y,radius*shown);
  }
  return {frame,update};
}
