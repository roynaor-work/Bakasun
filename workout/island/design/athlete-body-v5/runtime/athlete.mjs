/** CC0-1.0. Original athlete family v5, built for the unchanged canonical 18-bone rig.
 * Offline: all assets resolve relative to this module. No codecs, textures or remote requests.
 * T is the caller's existing three.js namespace; cloneRig is SkeletonUtils.clone or its equivalent.
 */
import {athleteRig} from '../../../minigames/athlete-body.mjs';
import {paintRegions, v22Palette} from '../../../minigames/athlete-body-v22.mjs';

export const V5_BASE = new URL('./', import.meta.url).href;
export const V5_BODIES = Object.freeze({
  soccer: Object.freeze({height: 1.80, width: 1, depth: 1, file: 'soccer'}),
  goalkeeper: Object.freeze({height: 1.90, width: 1, depth: 1, file: 'goalkeeper'}),
  guard: Object.freeze({height: 1.84, width: 1, depth: 1, file: 'guard', slim: 0.75}),
  wing: Object.freeze({height: 1.98, width: 1, depth: 1, file: 'wing'}),
  center: Object.freeze({height: 2.12, width: 1, depth: 1, file: 'center', broad: 0.75}),
});
export const V5_HAIR = Object.freeze(['buzz', 'crop', 'side-part', 'quiff', 'curls', 'afro', 'swept-back', 'bun']);
export const V5_SKIN = Object.freeze(['#f2c6a0', '#d9a17b', '#bd8058', '#9a6041', '#70422d', '#44291f']);
export const V5_REGION = Object.freeze({skin: 0, shirt: 1, shorts: 2, trim: 3, shoeUpper: 4, shoeSole: 5, eyes: 6, hair: 7, sock: 8, iris: 9, mouth: 10, pupil: 11, light: 12, laces: 13});
export const V5_BONES = Object.freeze(['Root', 'Hips', 'Spine', 'Chest', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']);
export const V5_MAP = Object.freeze(Object.fromEntries(V5_BONES.map(n => [n, n])));
export const V5_HAND_SEG = 100;
const DIGITS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];

/** Encoded number regions match v3: front/back * 21 + single/tens/ones * 7 + segment + 1. */
export function v5NumberSegments(number) {
  if (!Number.isInteger(number) || number < 0 || number > 99) return [];
  const result = [];
  const put = (slot, n) => {
    for (const ch of DIGITS[n]) for (const face of [0, 1]) result.push(face * 21 + slot * 7 + 'abcdefg'.indexOf(ch) + 1);
  };
  if (number < 10) put(0, number);
  else { put(1, Math.floor(number / 10)); put(2, number % 10); }
  return result;
}

const caches = new Map();
export function resetAthleteV5() { caches.clear(); }
const firstMesh = scene => { let mesh; scene.traverse(o => { if (!mesh && o.isMesh) mesh = o; }); return mesh; };
const attribute = (g, name) => g.attributes[name] || g.attributes[name.toUpperCase()];

/** Load only local GLBs. Returned body records keep the v22/v3 integration shape. */
export async function loadAthleteV5(load, {T, bodies = ['soccer'], hair = V5_HAIR, base = V5_BASE} = {}) {
  // A soccer load includes its goalkeeper, so gloves choose authored glove geometry.
  bodies = [...new Set([...bodies, ...(bodies.includes('soccer') ? ['goalkeeper'] : [])])];
  const rootURL = new URL(base, import.meta.url).href.replace(/\/?$/, '/');
  if (!caches.has(rootURL)) caches.set(rootURL, {bodies: new Map(), hair: null, material: null});
  const cache = caches.get(rootURL);
  const wantBody = id => {
    if (!V5_BODIES[id]) throw Error('Athlete v5: unknown body ' + id);
    if (!cache.bodies.has(id)) {
      const pending = (async () => {
        const scene = (await load(rootURL + V5_BODIES[id].file + '.glb')).scene;
        scene.updateMatrixWorld(true);
        const bones = {}, meshes = [];
        scene.traverse(o => { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh) meshes.push(o); });
        for (const name of V5_BONES) if (!bones[name]) throw Error('Athlete v5: missing bone ' + id + '/' + name);
        if (Object.keys(bones).length !== V5_BONES.length) throw Error('Athlete v5: expected exactly 18 bones in ' + id);
        for (const mesh of meshes) if (!attribute(mesh.geometry, '_region') || !attribute(mesh.geometry, '_seg')) throw Error('Athlete v5: missing colour/number regions in ' + mesh.name);
        const full = meshes.find(o => !/LOD/i.test(o.name));
        if (!full) throw Error('Athlete v5: no full skinned mesh in ' + id);
        let floor = 0, height = V5_BODIES[id].height;
        if (T) {
          const bounds = new T.Box3().setFromObject(full);
          if (Number.isFinite(bounds.max.y - bounds.min.y) && bounds.max.y > bounds.min.y) { floor = bounds.min.y; height = bounds.max.y - bounds.min.y; }
        }
        return {scene, height, floor, bones, rig: athleteRig(scene), info: V5_BODIES[id], id, v5: true, v3: true};
      })();
      pending.catch(() => cache.bodies.delete(id));
      cache.bodies.set(id, pending);
    }
    return cache.bodies.get(id);
  };
  if (hair.length && !cache.hair) {
    cache.hair = load(rootURL + 'hair.glb').then(data => data.scene);
    cache.hair.catch(() => { cache.hair = null; });
  }
  const [bodyRecords, hairScene] = await Promise.all([Promise.all(bodies.map(wantBody)), hair.length ? cache.hair : null]);
  const result = {bodies: Object.fromEntries(bodies.map((id, i) => [id, bodyRecords[i]])), hair: {}, material: null, v5: true, v3: true};
  for (const id of hair) {
    if (!V5_HAIR.includes(id)) throw Error('Athlete v5: unknown hairstyle ' + id);
    const node = hairScene?.getObjectByName(id) || hairScene?.getObjectByName('hair-' + id);
    if (!node) throw Error('Athlete v5: missing hairstyle ' + id);
    result.hair[id] = node;
    const low = hairScene.getObjectByName(id + '-lod') || hairScene.getObjectByName('hair-' + id + '-lod');
    if (low) result.hair[id + '-lod'] = low;
  }
  if (T && !cache.material) cache.material = new T.MeshStandardMaterial({name: 'athlete_v5_shared', vertexColors: true, roughness: 0.86, metalness: 0});
  result.material = cache.material;
  return result;
}

function ownColors(T, mesh) {
  const src = mesh.geometry, geometry = new T.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) geometry.setAttribute(name, name === 'color' ? attr.clone() : attr);
  if (src.index) {
    geometry.setIndex(src.index.clone());
    mesh.userData.v5BaseIndex = src.index.array.slice();
  }
  for (const [name, list] of Object.entries(src.morphAttributes || {})) geometry.morphAttributes[name] = list;
  geometry.morphTargetsRelative = src.morphTargetsRelative;
  for (const group of src.groups) geometry.addGroup(group.start, group.count, group.materialIndex);
  // Morphs can widen the silhouette; recompute conservative bounds when the caller needs them.
  geometry.boundingBox = null; geometry.boundingSphere = null;
  if (!geometry.attributes.color) geometry.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(src.attributes.position.count * 3).fill(1), 3));
  const reg = attribute(src, '_region'), regions = new Uint8Array(src.attributes.position.count);
  if (reg) for (let i = 0; i < regions.length; i++) regions[i] = reg.getX(i);
  mesh.userData.v22Regions = regions;
  mesh.userData.v22Base = geometry.attributes.color.array.slice();
  mesh.geometry = geometry;
  return geometry;
}

const boundedMorph = value => Math.max(0, Math.min(1, Number(value) || 0));
const styleFor = id => id === 'soccer' || id === 'goalkeeper' ? 'soccer' : 'basketball';

/** Instantiate an independent colour/morph player; skeleton transforms and animation bindings are unchanged. */
export function createAthleteV5Instance(T, source, opts = {}) {
  const {cloneRig, appearance = {}, kit = {}, height = null, track = x => x} = opts;
  const requestedId = opts.bodyId || 'soccer';
  const bodyId = requestedId === 'soccer' && opts.gloves && source.bodies.goalkeeper ? 'goalkeeper' : requestedId;
  const body = source.bodies[bodyId];
  if (!body) throw Error('Athlete v5: body not loaded ' + bodyId);
  if (typeof cloneRig !== 'function') throw Error('Athlete v5: pass SkeletonUtils.clone as cloneRig');
  const root = cloneRig(body.scene), bones = {}, meshes = [], geometries = new Set();
  const playerHeight = Number.isFinite(height) && height > 1 ? height : body.info.height;
  const scale = playerHeight / body.height;
  root.name = 'athlete-v5'; root.scale.setScalar(scale); root.position.y = -body.floor * scale;
  Object.assign(root.userData, {athleteBody: true, athleteBodyV5: true, bodyId, kitStyle: opts.style || styleFor(bodyId)});
  root.traverse(o => { if (o.isBone) bones[o.name] = o; if (o.isMesh) meshes.push(o); });
  const material = source.material || new T.MeshStandardMaterial({name: 'athlete_v5_shared', vertexColors: true, roughness: 0.86});
  const ownMaterial = !source.material;
  for (const mesh of meshes) {
    geometries.add(track(ownColors(T, mesh)));
    mesh.userData.lod = /LOD/i.test(mesh.name) ? 1 : 0;
    mesh.material = material; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
    if (mesh.morphTargetInfluences) mesh.morphTargetInfluences.fill(0);
  }
  const current = {skin: appearance.skin, hair: appearance.hair || '#241b18', kit, style: opts.style || styleFor(bodyId)};
  const morphs = {slim: opts.slim ?? body.info.slim ?? 0, broad: opts.broad ?? body.info.broad ?? 0, athletic: opts.athletic ?? 0};
  let lod = 0, hairStyle = null, hairNodes = [], disposed = false;
  const palette = () => {
    const k = current.kit || {}, skin = Number.isInteger(current.skin) ? V5_SKIN[Math.abs(current.skin) % V5_SKIN.length] : current.skin || V5_SKIN[2];
    return v22Palette(T, {
      0: skin, 1: k.primary || '#197b85', 2: k.shorts || '#16373e', 3: k.secondary || k.shortsTrim || '#f2e9c9',
      4: k.boots || '#283b46', 5: '#ebebdf', 7: current.hair, 8: k.socks || '#e8e5d6',
    });
  };
  const paint = (next = {}) => {
    Object.assign(current, next);
    const colors = palette();
    for (const mesh of meshes) {
      const attr = mesh.geometry.attributes.color;
      paintRegions(attr.array, mesh.userData.v22Regions, mesh.userData.v22Base, colors, mesh.userData.v22Hair ? V5_REGION.hair : null, attr.itemSize);
      attr.needsUpdate = true;
    }
  };
  const setMorphs = (next = {}) => {
    for (const key of Object.keys(morphs)) if (key in next) morphs[key] = boundedMorph(next[key]);
    // Slim and broad are opposing endpoints, not two additive width edits.
    if (morphs.slim + morphs.broad > 1) { const total = morphs.slim + morphs.broad; morphs.slim /= total; morphs.broad /= total; }
    for (const mesh of meshes) if (!mesh.userData.v22Hair) {
      for (const [key, value] of Object.entries(morphs)) {
        const index = mesh.morphTargetDictionary?.[key];
        if (index !== undefined) mesh.morphTargetInfluences[index] = value;
      }
    }
    return {...morphs};
  };
  const setLod = (level = 0) => {
    lod = Math.max(0, Math.min(1, Math.floor(level) || 0));
    for (const mesh of meshes) mesh.visible = (mesh.userData.lod || 0) === lod;
    return lod;
  };
  const setHair = (style) => {
    const requested = source.hair[style] ? style : null;
    if (hairStyle === requested) return;
    for (const node of hairNodes) {
      node.traverse(mesh => {
        if (!mesh.isMesh) return;
        const index = meshes.indexOf(mesh); if (index >= 0) meshes.splice(index, 1);
        geometries.delete(mesh.geometry); mesh.geometry.dispose();
      });
      node.removeFromParent();
    }
    hairNodes = []; hairStyle = requested;
    if (requested) for (const level of [0, 1]) {
      const node = (source.hair[requested + (level ? '-lod' : '')] || source.hair[requested]).clone(true);
      node.name = 'hair-' + requested + (level ? '-lod' : ''); node.scale.set(body.info.width, 1, body.info.depth);
      node.traverse(mesh => {
        if (!mesh.isMesh) return;
        geometries.add(track(ownColors(T, mesh))); mesh.material = material;
        Object.assign(mesh.userData, {v22Hair: true, v5Hair: true, lod: level});
        mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; meshes.push(mesh);
      });
      bones.Head.add(node); hairNodes.push(node);
    }
    setLod(lod); paint();
  };
  const palms = {};
  for (const [side, key] of [['Left', 'l'], ['Right', 'r']]) {
    const anchor = new T.Object3D(); anchor.name = side + 'Palm';
    anchor.position.set(side === 'Left' ? -0.008 : 0.008, -0.107, 0.003);
    bones[side + 'Hand'].add(anchor); palms[key] = anchor; palms[key + 'Wrist'] = bones[side + 'Hand'];
  }
  const inst = {
    root, meshes: {full: meshes, get low() { return meshes.filter(m => m.userData.lod === 1); }}, materials: {body: material}, bones, palms, paint,
    setMorphs, setLod, setHair, get lod() { return lod; }, lodCount: 2, scale, height: playerHeight, style: current.style, bodyId,
    get hairStyle() { return hairStyle; }, get morphs() { return {...morphs}; },
    setAppearance(next = {}) {
      const {hairStyle: newHair, slim, broad, athletic, number, gloves, ...colors} = next;
      paint(colors);
      if ('hairStyle' in next) setHair(newHair);
      setMorphs(Object.fromEntries(Object.entries({slim, broad, athletic}).filter(([, v]) => v !== undefined)));
      if ('number' in next) inst.v5.setNumber(number);
      if ('gloves' in next) inst.v5.setGloves(gloves);
    },
    dispose() {
      if (disposed) return; disposed = true; inst.v5?.dispose();
      for (const geometry of geometries) geometry.dispose();
      const skeletons = new Set(); root.traverse(o => { if (o.skeleton) skeletons.add(o.skeleton); });
      for (const skeleton of skeletons) skeleton.dispose?.();
      if (ownMaterial) material.dispose(); root.removeFromParent();
    },
  };
  setMorphs(morphs); setHair(appearance.hairStyle || 'crop'); setLod(0); paint();
  inst.v5 = decorateAthleteV5(inst, {number: opts.number ?? null, gloves: opts.gloves ?? bodyId === 'goalkeeper'});
  inst.v3 = inst.v5; // Preserve the appearance controller shape used by the older asset tools.
  return inst;
}

/** Number and glove colours update the player's own colour copy, for both authored LODs. */
export function decorateAthleteV5(inst, {number = null, gloves = false} = {}) {
  const targets = inst.meshes.full.filter(m => !m.userData.v22Hair).map(mesh => ({mesh, seg: attribute(mesh.geometry, '_seg') || attribute(mesh.geometry, '_segment'), baseIndex: mesh.userData.v5BaseIndex}));
  if (targets.some(t => !t.seg)) throw Error('Athlete v5: number/glove segments missing');
  let shown, wearing = null;
  const apply = () => {
    const on = new Set(v5NumberSegments(shown));
    for (const {mesh, seg, baseIndex} of targets) {
      const regions = mesh.userData.v22Regions;
      for (let i = 0; i < seg.count; i++) {
        const id = seg.getX(i);
        if (id >= 1 && id <= 42) regions[i] = on.has(id) ? V5_REGION.trim : V5_REGION.shirt;
        else if (id === V5_HAND_SEG) regions[i] = wearing ? V5_REGION.trim : V5_REGION.skin;
      }
      // Inactive centre/tens/ones geometry must not occlude the selected slots.
      // Degenerate its triangles in this player's own index buffer instead of
      // painting overlapping polygons with the shirt colour.
      const triangles = mesh.geometry.index;
      if (triangles && baseIndex) {
        const indices = triangles.array;
        for (let t = 0; t < baseIndex.length; t += 3) {
          const id = seg.getX(baseIndex[t]);
          const hidden = id >= 1 && id <= 42 && !on.has(id);
          indices[t] = baseIndex[t];
          indices[t + 1] = hidden ? baseIndex[t] : baseIndex[t + 1];
          indices[t + 2] = hidden ? baseIndex[t] : baseIndex[t + 2];
        }
        triangles.needsUpdate = true;
      }
      const index = mesh.morphTargetDictionary?.gloves;
      if (index !== undefined) mesh.morphTargetInfluences[index] = Number(wearing);
    }
    inst.paint();
  };
  const controller = {
    setNumber(n) { const next = Number.isInteger(n) && n >= 0 && n <= 99 ? n : null; if (shown === next) return; shown = next; apply(); },
    setGloves(value) { const next = Boolean(value); if (wearing === next) return; wearing = next; apply(); },
    get number() { return shown ?? null; }, get gloves() { return Boolean(wearing); }, dispose() { targets.length = 0; },
  };
  controller.setGloves(gloves); controller.setNumber(number);
  return controller;
}

export function v5Triangles(inst, level = inst.lod) {
  return inst.meshes.full.reduce((n, mesh) => n + ((mesh.userData.lod || 0) === level ? (mesh.geometry.index?.count || mesh.geometry.attributes.position.count) / 3 : 0), 0);
}
