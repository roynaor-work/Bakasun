// SPDX-License-Identifier: CC0-1.0
// Bone-local bounds cheaply reject most skin vertices. For a potentially low
// patch, read the actual morphed and skinned vertices, in both delivered LODs.
export function createSkinClearance(T, actor) {
  const v = new T.Vector3(), delta = new T.Vector3();
  const bind = new T.Matrix4(), linear = new T.Matrix3();
  const meshBounds = actor.meshes.full.filter(mesh => mesh.isSkinnedMesh).map(mesh => {
    const g = mesh.geometry, positions = g.attributes.position;
    const {skinIndex, skinWeight} = g.attributes;
    const boxes = mesh.skeleton.bones.map(() => new T.Box3());
    const masks = new Uint32Array(positions.count);
    const maps = mesh.skeleton.boneInverses.map(inverse => inverse.clone().multiply(mesh.bindMatrix));
    for (let i = 0; i < positions.count; i++) {
      const joints = [skinIndex.getX(i), skinIndex.getY(i), skinIndex.getZ(i), skinIndex.getW(i)];
      const weights = [skinWeight.getX(i), skinWeight.getY(i), skinWeight.getZ(i), skinWeight.getW(i)];
      if (weights[0] === 1 && mesh.skeleton.bones[joints[0]].name.endsWith('Foot')) continue;
      const rest = new T.Vector3().fromBufferAttribute(positions, i);
      for (const [k, joint] of joints.entries()) {
        if (weights[k] === 0) continue;
        masks[i] |= 1 << joint;
        bind.copy(maps[joint]);
        linear.setFromMatrix4(bind);
        const extent = new T.Vector3();
        for (const morph of g.morphAttributes.position) {
          delta.fromBufferAttribute(morph, i).applyMatrix3(linear);
          extent.x += Math.abs(delta.x);
          extent.y += Math.abs(delta.y);
          extent.z += Math.abs(delta.z);
        }
        v.copy(rest).applyMatrix4(bind);
        boxes[joint].expandByPoint(v.clone().sub(extent));
        boxes[joint].expandByPoint(v.add(extent));
      }
    }
    return {mesh, boxes, masks};
  });

  return floor => {
    let lowest = floor;
    for (const {mesh, boxes, masks} of meshBounds) {
      let possible = 0;
      for (const [i, box] of boxes.entries()) {
        if (box.isEmpty()) continue;
        const m = mesh.skeleton.bones[i].matrixWorld.elements;
        const minY = m[13] + m[1]*(m[1] >= 0 ? box.min.x : box.max.x) +
          m[5]*(m[5] >= 0 ? box.min.y : box.max.y) + m[9]*(m[9] >= 0 ? box.min.z : box.max.z);
        if (minY < lowest) possible |= 1 << i;
      }
      if (!possible) continue;
      for (let i = 0; i < masks.length; i++) {
        if (masks[i] & possible) {
          mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
          lowest = Math.min(lowest, v.y);
        }
      }
    }
    return lowest;
  };
}
