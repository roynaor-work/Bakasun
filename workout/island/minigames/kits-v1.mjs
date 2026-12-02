/** Accessible kits v1 (Codex, design/kits-v1; wired 02/12/2026). Eight soccer and eight basketball pairs, one light (`a`) and one dark (`b`)
 * outfit per pair, each a 256x256 atlas (front, back, shorts, socks; the number is baked in). Every pair keeps a 3:1 luminance ratio between
 * the two shirts in normal vision and in protanopia / deuteranopia / tritanopia (design/kits-v1/REPORT.md). The atlas needs the pack's own body
 * (athlete-body-v4 with TEXCOORD_0 on the clothes); that body is the v3 family (canonical 18-bone rig, `_REGION`, `_SEG`), so it loads through
 * loadAthleteV3 with its own cache and the v3 hair caps. Runtime copies: assets/kits-v1 (models + textures only).
 *
 * Off unless `?kitsV1=1`. Off = no import side effect, no request, nothing changed. `?kitsV1Pair=1..8` picks the pair (default 1).
 * Home / team 0 wears the light outfit, the opponent the dark one; keepers keep their own vertex-colour kit. */
import {loadAthleteV3} from './athlete-body-v3.mjs?v=island-v2-20261107-35';

export const KITS_V1_BASE = '../assets/kits-v1/';
/** The pairs of design/kits-v1/catalog.json: [name, [base, pattern, cut, number] light, [base, pattern, cut, number] dark]. */
export const KITS_V1 = Object.freeze({
  soccer: Object.freeze({model: 'soccer', pairs: [
    ['דיונה ולילה', ['#fff0c9', '#b9a781', 'sash', 7], ['#171d3f', '#444c72', 'yoke', 4]],
    ['כפור וסלע', ['#e5f6fa', '#a1bbc5', 'rail', 5], ['#2e1a23', '#694353', 'bar', 9]],
    ['חיטה וברוש', ['#fff1a9', '#c5ad63', 'split', 8], ['#0b282b', '#375659', 'wings', 3]],
    ['ענן ועפר', ['#f2ebfa', '#b4aabc', 'hoops', 2], ['#302317', '#625038', 'rail', 6]],
    ['קצף וחצות', ['#e2f5dd', '#a1b99e', 'wings', 4], ['#171c36', '#495174', 'split', 8]],
    ['מלח וחרס', ['#fff4ee', '#c0a9a5', 'yoke', 9], ['#371a23', '#67404b', 'sash', 37]],
    ['ערפל ועמוק', ['#e8f2ff', '#a8b6ce', 'bar', 6], ['#082c3a', '#375464', 'gate', 7]],
    ['צדף וצל', ['#fff2df', '#bcab93', 'gate', 26], ['#272131', '#544760', 'hoops', 2]],
  ]}),
  hoops: Object.freeze({model: 'wing', pairs: [
    ['שמש ובזלת', ['#fff2bb', '#c4ad70', 'bar', 7], ['#201935', '#55436b', 'rail', 4]],
    ['טל ומפרץ', ['#e4f7ef', '#a0b9b1', 'split', 6], ['#132a3b', '#3c566a', 'yoke', 8]],
    ['אבן ואוכמנית', ['#f7eaff', '#b6a6c4', 'sash', 24], ['#30172b', '#654361', 'hoops', 9]],
    ['גיר וארז', ['#f9f5df', '#b6af93', 'gate', 4], ['#142c23', '#3e574c', 'bar', 7]],
    ['נוצה וגחלת', ['#fff1e2', '#c2aa90', 'rail', 8], ['#381e1a', '#634741', 'split', 6]],
    ['קרח ודיו', ['#e8f5ff', '#a0b8c9', 'yoke', 3], ['#151d41', '#465073', 'wings', 5]],
    ['ניצן ושורש', ['#f4f5d5', '#b4b88c', 'hoops', 9], ['#30221d', '#654b3b', 'gate', 51]],
    ['פנינה ומצולה', ['#ffedf0', '#c4a8b1', 'wings', 2], ['#092932', '#355563', 'sash', 3]],
  ]}),
});

const params = search => new URLSearchParams(search || '');
/** `?kitsV1=1` only. */
export function kitsV1Enabled(search = globalThis.location?.search || '') { return params(search).get('kitsV1') === '1'; }
/** Pair index 0..7 from `?kitsV1Pair=1..8` (anything else: the first pair). */
export function kitsV1PairIndex(search = globalThis.location?.search || '') {
  const n = Number(params(search).get('kitsV1Pair'));
  return Number.isInteger(n) && n >= 1 && n <= 8 ? n - 1 : 0;
}
/** Team 0 = light (`a`), any other team = dark (`b`). */
export const kitsV1Side = team => (team === 0 ? 'a' : 'b');
/** The outfit of a team: {sport, pair, side, name, base, pattern, cut, number, texture (path under KITS_V1_BASE)}. */
export function kitsV1Outfit(sport, team, search = globalThis.location?.search || '') {
  const set = KITS_V1[sport];
  if (!set) throw Error('Kits v1: unknown sport ' + sport);
  const pair = kitsV1PairIndex(search), side = kitsV1Side(team), [name, light, dark] = set.pairs[pair], [base, pattern, cut, number] = side === 'a' ? light : dark;
  return {sport, pair, side, name, base, pattern, cut, number, texture: `textures/${sport}-${String(pair + 1).padStart(2, '0')}-${side}.png`};
}
/** Team colours for the game's existing colour switch (rings, crowd, shoes): [shirt, pattern]. */
export const kitsV1Colors = (sport, team, search) => { const o = kitsV1Outfit(sport, team, search); return [o.base, o.pattern]; };

// ---- body -------------------------------------------------------------------------------------------------------------------------------
const store = {files: new Map(), hair: new Map(), material: null};
const V3_HAIR_BASE = '../assets/athlete-body-v3/hair/';
/** The kits-v1 bodies in the loadAthleteV3 shape plus `kitsV1: true`. `load(url)` is the game's GLTFLoader call. The pack holds two meshes per file
 * (AthleteFull, AthleteLOD): only AthleteFull is kept. The v3 role ids map to the pack's files: soccer -> soccer.glb, guard / wing / center -> wing.glb. */
export async function loadKitsV1Bodies(load, {T, bodies = ['soccer'], base = new URL(KITS_V1_BASE, import.meta.url).href} = {}) {
  const hairBase = new URL(V3_HAIR_BASE, import.meta.url).href;
  const remap = url => {
    if (url.startsWith(base + 'hair/')) return hairBase + url.slice((base + 'hair/').length);
    if (url === base + 'models/hoops.glb') return base + 'models/wing.glb';
    return url;
  };
  const wrapped = async url => {
    const gltf = await load(remap(url));
    for (const name of ['AthleteLOD']) { const node = gltf.scene.getObjectByName(name); node?.removeFromParent(); }
    return gltf;
  };
  const out = await loadAthleteV3(wrapped, {T, bodies, base, store});
  out.kitsV1 = true;
  return out;
}

// ---- dressing ---------------------------------------------------------------------------------------------------------------------------
/** The clothes mesh of an instance: the full-detail meshes that carry the atlas coordinates (the skin / shoes mesh has none; hair caps are left alone). */
export const kitsV1TextileMeshes = inst => inst.meshes.full.filter(m => m.geometry?.attributes?.uv && !m.userData.v22Hair && (m.userData.lod ?? 0) === 0);

/** One textured material per outfit for a match. `track` owns what is made (disposed with the match). The material is handed out only after the
 * atlas has loaded, so a player never shows an empty (black) map: until then the clothes keep their vertex colours. */
export function createKitsV1Wardrobe(T, {track = x => x, base = new URL(KITS_V1_BASE, import.meta.url).href, onError = () => {}} = {}) {
  const outfits = new Map(), loader = new T.TextureLoader();
  let disposed = false;
  const want = outfit => {
    if (outfits.has(outfit.texture)) return outfits.get(outfit.texture);
    const entry = {material: null, waiting: [], error: null};
    outfits.set(outfit.texture, entry);
    loader.load(base + outfit.texture, texture => {
      if (disposed) { texture.dispose(); return; }
      texture.flipY = false; texture.colorSpace = T.SRGBColorSpace; texture.anisotropy = 4; texture.needsUpdate = true;
      track(texture);
      entry.material = track(new T.MeshStandardMaterial({name: 'kits_v1_textile', map: texture, roughness: 0.86, metalness: 0}));
      for (const fn of entry.waiting.splice(0)) fn(entry.material);
    }, undefined, error => { entry.error = String(error?.message || error || 'texture'); entry.waiting.length = 0; onError(outfit, error); });
    return entry;
  };
  return {
    /** Dresses one instance; returns {outfit, meshes, ready()} (ready: the atlas is on). */
    dress(inst, outfit) {
      const meshes = kitsV1TextileMeshes(inst), entry = want(outfit);
      const put = material => { if (!disposed) for (const m of meshes) m.material = material; };
      if (entry.material) put(entry.material); else if (!entry.error) entry.waiting.push(put);
      return {outfit, meshes, ready: () => Boolean(entry.material) && meshes.every(m => m.material === entry.material)};
    },
    get outfits() { return [...outfits.keys()]; },
    dispose() { disposed = true; outfits.clear(); },
  };
}
