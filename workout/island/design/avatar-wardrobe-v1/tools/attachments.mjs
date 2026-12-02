/** Preview-only bone-local decals. Import with the repository's Three.js. */
export function createAttachments(T, root, profile, textures) {
  const objects = [];
  const originalShoes = (profile.shoes.surfaces ?? []).map(name => requireBone(name));

  function requireBone(name) {
    const node = root.getObjectByName(name);
    if (!node) throw new Error('Missing wardrobe anchor: ' + name);
    return node;
  }

  function material(texture) {
    return new T.MeshBasicMaterial({
      map: texture,
      alphaTest: 0.04,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: true,
      toneMapped: false,
    });
  }

  function add(name, geom, texture, center) {
    const part = new T.Mesh(geom, material(texture));
    requireBone(name).add(part);
    part.position.fromArray(center);
    objects.push(part);
    return part;
  }

  function decal(config, texture, size, name = config.bone, mirror = false) {
    const sizeClass = [48, 65, 85].indexOf(size);
    const scale = config.scaleAtGameSize?.[sizeClass] ?? 1;
    const [width, height] = config.size.map(value => value * scale);
    const geo = new T.PlaneGeometry(width, height, 12, 1);
    const {position, uv} = geo.attributes;
    // A shallow curve reduces the gap over the forehead, wrist and shoe.
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i);
      position.setZ(i, -width * (config.curve ?? 0.64) * (u - 0.5) ** 2);
      if (mirror) uv.setX(i, 1 - u);
    }
    const part = add(name, geo, texture, config.center);
    part.rotation.z = (config.roll || 0) * (mirror ? -1 : 1);
    if (config.bones && mirror) part.position.x *= -1;
    return part;
  }

  function clear() {
    for (const object of objects.splice(0)) {
      object.removeFromParent();
      object.geometry.dispose();
      object.material.dispose();
    }
    for (const shoe of originalShoes) shoe.visible = true;
  }

  function wear(item, size) {
    clear();
    if (!item) return;
    const texture = textures.get(item.id);
    if (!texture) throw new Error('Missing wardrobe texture: ' + item.id);
    if (item.slot === 'shoes') {
      for (const [i, name] of profile.shoes.bones.entries()) decal(profile.shoes, texture, size, name, i === 0);
      for (const shoe of originalShoes) shoe.visible = false;
    } else if (item.slot === 'ball') {
      const spec = profile.ball[item.sport];
      const radius = spec.diameter / 2;
      const geometry = new T.SphereGeometry(radius, 32, 20);
      const {position, uv} = geometry.attributes;
      // Project onto both hemispheres so no equirectangular seam bisects the mark.
      for (let i = 0; i < position.count; i++) {
        uv.setXY(i, .5 + .45 * position.getX(i) / radius, .5 + .45 * position.getY(i) / radius);
      }
      // The city GLB's named ball is kept hidden. Use its pose without inheriting visibility.
      const parentName = spec.bone ?? profile.ball.bone;
      const anchor = requireBone(parentName);
      const center = new T.Vector3().fromArray(spec.center);
      if (parentName === 'Ball') {
        anchor.updateMatrix();
        add(root.name, geometry, texture, center.applyMatrix4(anchor.matrix).toArray());
      } else {
        add(parentName, geometry, texture, spec.center);
      }
    } else {
      const config = item.slot === 'head'
        ? (item.kind === 'hat' ? profile.hat ?? profile.head : profile.head)
        : profile[item.kind];
      decal(config, texture, size);
    }
  }

  return {wear, clear};
}
