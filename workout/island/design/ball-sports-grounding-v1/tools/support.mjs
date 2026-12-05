// Pick a bounded set of actual skinned shoe vertices in the bind pose. Keep
// the extremal candidate in each horizontal bin at the toe and heel.
export function soleSampler(T, root, ankles) {
  const meshes = [];
  root.updateWorldMatrix(true, false);
  root.updateMatrixWorld(true);
  root.traverse(mesh => {
    if (mesh.isSkinnedMesh && mesh.visible && mesh.geometry.attributes.skinIndex) meshes.push(mesh);
  });
  const point = new T.Vector3();
  const get = ['getX', 'getY', 'getZ', 'getW'];
  const selections = ankles.map(ankle => {
    const toWorld = new T.Vector3().setFromMatrixPosition(ankle.matrixWorld);
    const inverse = root.getWorldQuaternion(new T.Quaternion()).invert();
    const candidates = [];
    // kid-full uses a separate rigid shoe shell under each ankle. Its
    // skinned sock/leg ends above the actual sole.
    const shells = ankle.children.filter(node => node.isMesh && /^ShoeSurface/.test(node.name));
    for (const mesh of shells) {
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
        mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).sub(toWorld).applyQuaternion(inverse);
        candidates.push({mesh, i, x: point.x, y: point.y, z: point.z});
      }
    }
    for (const mesh of shells.length ? [] : meshes) {
      const {skinIndex, skinWeight} = mesh.geometry.attributes;
      const footJoints = mesh.skeleton.bones.flatMap((bone, i) =>
        bone === ankle || bone.parent === ankle && /toe/i.test(bone.name) ? [i] : []);
      if (!footJoints.length) continue;
      for (let i = 0; i < skinIndex.count; i++) {
        const weight = get.reduce((sum, component) =>
          sum + (footJoints.includes(skinIndex[component](i)) ? skinWeight[component](i) : 0), 0);
        if (weight < .60) continue;
        mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).sub(toWorld).applyQuaternion(inverse);
        candidates.push({mesh, i, x: point.x, y: point.y, z: point.z});
      }
    }
    if (!candidates.length) return [];
    const min = key => candidates.reduce((v, p) => Math.min(v,p[key]), Infinity);
    const max = key => candidates.reduce((v, p) => Math.max(v,p[key]), -Infinity);
    const x0 = min('x'), z0 = min('z'), dx = max('x')-x0 || 1, dz = max('z')-z0 || 1;
    const bins = new Map();
    for (const candidate of candidates) {
      const x = Math.min(2, Math.floor((candidate.x-x0)/dx*3));
      const z = Math.min(5, Math.floor((candidate.z-z0)/dz*6));
      const key = x + 3*z;
      if (!bins.has(key) || candidate.y < bins.get(key).y) bins.set(key, candidate);
    }
    return [...bins.values()];
  });
  if (selections.some(side => side.length < 3)) return null;
  return () => {
    // SkinnedMesh updates its attached bind inverse in updateMatrixWorld, not
    // updateWorldMatrix. This matters when the renderer is skipped in a sweep.
    root.updateWorldMatrix(true, false);
    root.updateMatrixWorld(true);
    return selections.map(side => side.reduce((lowest, {mesh, i}) =>
      Math.min(lowest, mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).y), Infinity));
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));

/** Pose offset in metres, applied to a visual child after its authored pose.
 * The caller starts every frame from the uncorrected pose and supplies the
 * intended air/ground state. Signed offset never changes gameplay coordinates.
 */
export function createGroundLift({floor, maxLift = .14, maxDrop = .14, clearance = .012,
  responseRate = 16, maxSpeed = 2.4, preventDeepPenetration = true, pelvisStep = Infinity}) {
  let offset = 0;
  let previousPelvis;
  return {
    reset() { offset = 0; previousPelvis = undefined; },
    solve(lowestSole, dt, grounded, rawPelvis) {
      if (!Number.isFinite(lowestSole)) return 0;
      if (!(dt > 0)) return offset;
      const gap = lowestSole - floor;
      const goal = grounded
        ? clamp(clearance-gap,-maxDrop,maxLift)
        : 0;
      const response = 1-Math.exp(-responseRate*dt);
      offset += clamp((goal-offset)*response,-maxSpeed*dt,maxSpeed*dt);
      // A strong inward step can happen between video samples. Allow a
      // bounded upward correction so the supported shoe clears the court.
      if (preventDeepPenetration && grounded && gap+offset < -.015) {
        offset=Math.max(offset,Math.min(maxLift,-.015-gap));
      }
      if (grounded && Number.isFinite(rawPelvis) && Number.isFinite(previousPelvis)) {
        const step=pelvisStep*dt*60;
        offset=clamp(clamp(offset,previousPelvis-rawPelvis-step,previousPelvis-rawPelvis+step),-maxDrop,maxLift);
      }
      previousPelvis=grounded && Number.isFinite(rawPelvis) ? rawPelvis+offset : undefined;
      return offset;
    },
  };
}
