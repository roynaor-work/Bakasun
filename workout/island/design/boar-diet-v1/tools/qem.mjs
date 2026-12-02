/**
 * Original, dependency-free quadric-error edge collapse for static triangle meshes.
 * Plane quadrics are area weighted in a unit-diagonal coordinate system. Each
 * candidate minimizes the summed quadric along its edge, so vertex attributes
 * have an unambiguous interpolation parameter. A lazy min heap and local face
 * adjacency keep updates local. No library simplifier, WASM, IO, or network.
 *
 * Split normals, UV seams and RGB discontinuities survive the initial weld.
 * Boundary vertices stay fixed when preserveBoundary=true (the default).
 * Explicit ignoreNormalsForWeld/ignoreColorsForWeld/ignoreUvsForWeld options permit deliberate
 * smoothing of untextured faceted scenery; ignoreNormalsForWeld also regenerates
 * normals unless recomputeNormals=false. weldTolerance is relative to diagonal.
 * featureKeys optionally constrain welds and collapses to identical semantic
 * groups (for example exact joint/weight tuples). sourceIndices identifies a
 * surviving original vertex for copying such unchanged per-vertex metadata.
 * Unsupported skinning/morph/group semantics must be filtered by the caller.
 */

class MinHeap {
  items = [];
  less(a, b) { return a.error < b.error || (a.error === b.error && (a.a < b.a || (a.a === b.a && a.b < b.b))); }
  push(value) {
    const a = this.items; let i = a.length; a.push(value);
    while (i) { const p = (i - 1) >> 1; if (!this.less(value, a[p])) break; a[i] = a[p]; i = p; }
    a[i] = value;
  }
  pop() {
    const a = this.items, top = a[0], last = a.pop();
    if (a.length) {
      let i = 0;
      while (i * 2 + 1 < a.length) {
        let c = i * 2 + 1; if (c + 1 < a.length && this.less(a[c + 1], a[c])) c++;
        if (!this.less(a[c], last)) break; a[i] = a[c]; i = c;
      }
      a[i] = last;
    }
    return top;
  }
  get size() { return this.items.length; }
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const length = a => Math.hypot(...a);
const unit = a => { const l = length(a); return l > 0 ? a.map(x => x / l) : [0, 1, 0]; };
const evaluate = (q, p) => q[0] * p[0] ** 2 + 2 * q[1] * p[0] * p[1] + 2 * q[2] * p[0] * p[2] + 2 * q[3] * p[0] + q[4] * p[1] ** 2 + 2 * q[5] * p[1] * p[2] + 2 * q[6] * p[1] + q[7] * p[2] ** 2 + 2 * q[8] * p[2] + q[9];
const edgeKey = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;

/**
 * @param {{positions:ArrayLike<number>,indices?:ArrayLike<number>|null,normals?:ArrayLike<number>,uvs?:ArrayLike<number>,colors?:ArrayLike<number>,featureKeys?:string[]}} input
 * @param {{ratio?:number,minTriangles?:number,maxError?:number,preserveBoundary?:boolean,normalFlipCos?:number,weldTolerance?:number,ignoreNormalsForWeld?:boolean,ignoreColorsForWeld?:boolean,ignoreUvsForWeld?:boolean,recomputeNormals?:boolean}} options
 * @returns {{positions:number[],indices:number[],normals:number[],uvs:number[]|null,colors:number[]|null,sourceIndices:number[],stats:object}}
 */
export function simplifyGeometry(input, options = {}) {
  const { positions, indices = null, normals = null, uvs = null, colors = null, featureKeys = null } = input;
  if (!positions || positions.length % 3) throw new TypeError('positions must contain XYZ triples');
  const count = positions.length / 3;
  if (featureKeys && (featureKeys.length !== count || featureKeys.some(x => typeof x !== 'string'))) throw new TypeError('featureKeys must be one string per vertex');
  for (const [name, attr, size] of [['normals', normals, 3], ['uvs', uvs, 2], ['colors', colors, 3]]) {
    if (attr && attr.length !== count * size) throw new TypeError(`${name} has an invalid length`);
  }
  for (const attr of [positions, normals, uvs, colors]) if (attr) for (const x of attr) if (!Number.isFinite(x)) throw new TypeError('non-finite vertex attribute');
  const srcIndex = indices ?? Array.from({ length: count }, (_, i) => i);
  if (srcIndex.length % 3) throw new TypeError('indices must contain triangle triples');
  for (const x of srcIndex) if (!Number.isInteger(x) || x < 0 || x >= count) throw new RangeError('index outside vertex range');
  const ratio = options.ratio ?? .2, minTriangles = options.minTriangles ?? 24;
  const maxError = options.maxError ?? Infinity, preserveBoundary = options.preserveBoundary ?? true;
  const normalFlipCos = options.normalFlipCos ?? .2;
  const weldTolerance = options.weldTolerance ?? 1e-7;
  const recomputeNormals = options.recomputeNormals ?? !!options.ignoreNormalsForWeld;
  if (!Number.isFinite(weldTolerance) || weldTolerance <= 0 || !Number.isFinite(normalFlipCos) || !Number.isFinite(ratio) || ratio < 0 || ratio > 1 || !Number.isInteger(minTriangles) || minTriangles < 0 || !(maxError >= 0) || normalFlipCos < -1 || normalFlipCos > 1) throw new RangeError('invalid simplification option');
  const stats = { inputVertices: count, beforeTriangles: srcIndex.length / 3, weldedVertices: 0, initialTriangles: 0, afterTriangles: 0, outputVertices: 0, targetTriangles: 0, collapseCount: 0, rejectedTopology: 0, rejectedFlip: 0, rejectedBoundary: 0, rejectedFeature: 0, removedDegenerates: 0, maxAcceptedError: 0, reachedTarget: false };
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) { const d = i % 3; low[d] = Math.min(low[d], positions[i]); high[d] = Math.max(high[d], positions[i]); }
  const diagonal = count ? length(sub(high, low)) || 1 : 1;
  const center = count ? low.map((x, i) => (x + high[i]) / 2) : [0, 0, 0];
  const vertices = [], remap = [], weld = new Map();
  for (let i = 0; i < count; i++) {
    const p = [0, 1, 2].map(d => (positions[i * 3 + d] - center[d]) / diagonal);
    const n = normals ? [normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]] : null;
    const uv = uvs ? [uvs[i * 2], uvs[i * 2 + 1]] : null;
    const c = colors ? [colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]] : null;
    // Position tolerance is 1e-7 of the mesh diagonal; normals remain split at
    // angular/material discontinuities, including non-indexed flat shading.
    const key = [...p.map(x => Math.round(x / weldTolerance)), ...(!options.ignoreNormalsForWeld && n || []).map(x => Math.round(x * 1e5)), ...(!options.ignoreUvsForWeld && uv || []).map(x => Math.round(x * 1e7)), ...(!options.ignoreColorsForWeld && c || []).map(x => Math.round(x * 1e7))].join(',') + (featureKeys ? '|' + JSON.stringify(featureKeys[i]) : '');
    let id = weld.get(key);
    if (id === undefined) {
      id = vertices.length; weld.set(key, id);
      vertices.push({ p, n, uv, c, feature: featureKeys?.[i], sourceIndex: i, q: new Float64Array(10), faces: new Set(), active: true, version: 0, boundary: false });
    }
    remap[i] = id;
  }
  stats.weldedVertices = vertices.length;
  const faces = [], edges = new Map();
  for (let i = 0; i < srcIndex.length; i += 3) {
    const ids = [remap[srcIndex[i]], remap[srcIndex[i + 1]], remap[srcIndex[i + 2]]];
    const [a, b, c] = ids.map(id => vertices[id].p), raw = cross(sub(b, a), sub(c, a)), twiceArea = length(raw);
    if (new Set(ids).size < 3 || twiceArea < 1e-14) { stats.removedDegenerates++; continue; }
    const n = raw.map(x => x / twiceArea), plane = [...n, -dot(n, a)], weight = twiceArea / 2;
    const q = [plane[0] ** 2, plane[0] * plane[1], plane[0] * plane[2], plane[0] * plane[3], plane[1] ** 2, plane[1] * plane[2], plane[1] * plane[3], plane[2] ** 2, plane[2] * plane[3], plane[3] ** 2].map(x => x * weight);
    const fid = faces.length; faces.push({ ids, active: true });
    for (const id of ids) { const v = vertices[id]; v.faces.add(fid); for (let j = 0; j < 10; j++) v.q[j] += q[j]; }
    for (let j = 0; j < 3; j++) { const key = edgeKey(ids[j], ids[(j + 1) % 3]); const edge = edges.get(key); if (edge) edge.count++; else edges.set(key, { a: Math.min(ids[j], ids[(j + 1) % 3]), b: Math.max(ids[j], ids[(j + 1) % 3]), count: 1 }); }
  }
  for (const e of edges.values()) if (e.count !== 2) { vertices[e.a].boundary = true; vertices[e.b].boundary = true; }
  let remaining = faces.length;
  stats.initialTriangles = remaining;
  const target = Math.min(remaining, Math.max(minTriangles, Math.floor(remaining * ratio)));
  stats.targetTriangles = target;
  const heap = new MinHeap(), pending = new Map();
  function candidate(a, b) {
    if (a > b) [a, b] = [b, a];
    const va = vertices[a], vb = vertices[b]; if (!va.active || !vb.active) return;
    if (featureKeys && va.feature !== vb.feature) { stats.rejectedFeature++; return; }
    if (preserveBoundary && va.boundary && vb.boundary) { stats.rejectedBoundary++; return; }
    const key = edgeKey(a, b), stamp = `${va.version}:${vb.version}`;
    if (pending.get(key) === stamp) return;
    pending.set(key, stamp);
    const q = va.q.map((x, i) => x + vb.q[i]), delta = sub(vb.p, va.p);
    const qd = [q[0] * delta[0] + q[1] * delta[1] + q[2] * delta[2], q[1] * delta[0] + q[4] * delta[1] + q[5] * delta[2], q[2] * delta[0] + q[5] * delta[1] + q[7] * delta[2]];
    const quadratic = dot(delta, qd);
    const linear = 2 * (dot(va.p, qd) + q[3] * delta[0] + q[6] * delta[1] + q[8] * delta[2]);
    let t = quadratic > 1e-20 ? Math.max(0, Math.min(1, -linear / (2 * quadratic))) : .5;
    if (preserveBoundary && va.boundary) t = 0;
    if (preserveBoundary && vb.boundary) t = 1;
    let p = lerp(va.p, vb.p, t), error = Math.max(0, evaluate(q, p));
    // Numerical cancellation can make an endpoint marginally cheaper.
    if (!(preserveBoundary && vb.boundary)) { const e = Math.max(0, evaluate(q, va.p)); if (e < error) { t = 0; p = va.p.slice(); error = e; } }
    if (!(preserveBoundary && va.boundary)) { const e = Math.max(0, evaluate(q, vb.p)); if (e < error) { t = 1; p = vb.p.slice(); error = e; } }
    heap.push({ a, b, av: va.version, bv: vb.version, p, t, error, key, stamp });
  }
  const neighbors = id => {
    const set = new Set(); for (const fid of vertices[id].faces) for (const x of faces[fid].ids) if (x !== id) set.add(x); return set;
  };
  for (const e of edges.values()) candidate(e.a, e.b);
  while (remaining > target && heap.size) {
    const e = heap.pop(), va = vertices[e.a], vb = vertices[e.b];
    if (!va.active || !vb.active || va.version !== e.av || vb.version !== e.bv) continue;
    if (pending.get(e.key) === e.stamp) pending.delete(e.key);
    if (e.error > maxError) break;
    const shared = [...va.faces].filter(fid => vb.faces.has(fid));
    // Link condition: contracting a manifold edge may only merge the common
    // neighbors that are the opposite vertices of its one or two incident faces.
    const na = neighbors(e.a), nb = neighbors(e.b), opposite = new Set();
    for (const fid of shared) for (const id of faces[fid].ids) if (id !== e.a && id !== e.b) opposite.add(id);
    const common = [...na].filter(id => nb.has(id));
    if (!shared.length || shared.length > 2 || common.length !== opposite.size || common.some(id => !opposite.has(id)) || remaining - shared.length < target) { stats.rejectedTopology++; continue; }
    const affected = new Set([...va.faces, ...vb.faces]);
    let valid = true;
    const resultingFaces = new Set();
    for (const fid of affected) {
      const f = faces[fid]; if (shared.includes(fid)) continue;
      const faceKey = f.ids.map(id => id === e.b ? e.a : id).sort((a, b) => a - b).join(':');
      if (resultingFaces.has(faceKey)) { valid = false; break; }
      resultingFaces.add(faceKey);
      const old = f.ids.map(id => vertices[id].p), next = f.ids.map(id => id === e.a || id === e.b ? e.p : vertices[id].p);
      const oldN = cross(sub(old[1], old[0]), sub(old[2], old[0])), nextN = cross(sub(next[1], next[0]), sub(next[2], next[0]));
      const oldL = length(oldN), nextL = length(nextN);
      if (nextL < 1e-14 || nextL < oldL * 1e-5 || dot(oldN, nextN) < oldL * nextL * normalFlipCos) { valid = false; break; }
    }
    if (!valid) { stats.rejectedFlip++; continue; }
    const changed = new Set([e.a, ...na, ...nb]);
    for (const fid of affected) {
      const f = faces[fid]; for (const id of f.ids) vertices[id].faces.delete(fid);
      if (shared.includes(fid)) { f.active = false; remaining--; continue; }
      f.ids = f.ids.map(id => id === e.b ? e.a : id);
      for (const id of f.ids) vertices[id].faces.add(fid);
    }
    va.p = e.p;
    if (va.n) va.n = unit(lerp(va.n, vb.n, e.t));
    if (va.uv) va.uv = lerp(va.uv, vb.uv, e.t);
    if (va.c) va.c = lerp(va.c, vb.c, e.t);
    for (let j = 0; j < 10; j++) va.q[j] += vb.q[j];
    va.boundary ||= vb.boundary; vb.active = false; vb.faces.clear(); vb.version++;
    for (const id of changed) vertices[id].version++;
    stats.collapseCount++; stats.maxAcceptedError = Math.max(stats.maxAcceptedError, e.error);
    const localEdges = new Set();
    for (const id of changed) if (vertices[id].active) for (const n of neighbors(id)) localEdges.add(edgeKey(id, n));
    for (const key of localEdges) { const [a, b] = key.split(':').map(Number); candidate(a, b); }
  }
  const out = { positions: [], indices: [], normals: [], uvs: uvs ? [] : null, colors: colors ? [] : null, sourceIndices: [], stats };
  const compact = new Map();
  for (const f of faces) if (f.active) for (const id of f.ids) {
    if (!compact.has(id)) {
      const v = vertices[id]; compact.set(id, compact.size);
      out.sourceIndices.push(v.sourceIndex);
      out.positions.push(...v.p.map((x, d) => x * diagonal + center[d]));
      out.normals.push(...(v.n || [0, 0, 0]));
      if (out.uvs) out.uvs.push(...v.uv);
      if (out.colors) out.colors.push(...v.c);
    }
    out.indices.push(compact.get(id));
  }
  if (!normals || recomputeNormals) {
    out.normals.fill(0);
    for (let i = 0; i < out.indices.length; i += 3) {
      const ids = out.indices.slice(i, i + 3), p = ids.map(id => out.positions.slice(id * 3, id * 3 + 3));
      const n = cross(sub(p[1], p[0]), sub(p[2], p[0]));
      for (const id of ids) for (let d = 0; d < 3; d++) out.normals[id * 3 + d] += n[d];
    }
    for (let i = 0; i < out.normals.length; i += 3) { const n = unit(out.normals.slice(i, i + 3)); for (let d = 0; d < 3; d++) out.normals[i + d] = n[d]; }
  }
  stats.afterTriangles = out.indices.length / 3; stats.outputVertices = out.positions.length / 3;
  stats.reachedTarget = stats.afterTriangles <= target;
  return out;
}
