import test from 'node:test';
import assert from 'node:assert/strict';
import { simplifyGeometry } from './qem.mjs';

function grid(n = 12) {
  const positions = [], indices = [];
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) positions.push(x / n, y / n, 0);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = y * (n + 1) + x, b = a + 1, d = a + n + 1, c = d + 1;
    indices.push(a, b, c, a, c, d);
  }
  return { positions, indices };
}
function sphere(n = 24, rings = 12) {
  const positions = [0, 1, 0], indices = [];
  for (let j = 1; j < rings; j++) for (let i = 0; i < n; i++) {
    const a = Math.PI * j / rings, b = Math.PI * 2 * i / n;
    positions.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b));
  }
  const id = (j, i) => 1 + (j - 1) * n + (i + n) % n;
  for (let i = 0; i < n; i++) indices.push(0, id(1, i + 1), id(1, i));
  for (let j = 1; j < rings - 1; j++) for (let i = 0; i < n; i++) indices.push(id(j, i), id(j, i + 1), id(j + 1, i), id(j, i + 1), id(j + 1, i + 1), id(j + 1, i));
  const bottom = positions.length / 3; positions.push(0, -1, 0);
  for (let i = 0; i < n; i++) indices.push(bottom, id(rings - 1, i), id(rings - 1, i + 1));
  return { positions, indices, normals: positions.slice() };
}
function inspect(mesh) {
  assert.equal(mesh.indices.length % 3, 0);
  for (const attr of [mesh.positions, mesh.normals, mesh.uvs, mesh.colors]) if (attr) assert.ok(attr.every(Number.isFinite));
  assert.equal(mesh.normals.length, mesh.positions.length);
  const edges = new Map(), triples = new Set();
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const ids = mesh.indices.slice(i, i + 3);
    assert.equal(new Set(ids).size, 3);
    for (const id of ids) assert.ok(Number.isInteger(id) && id >= 0 && id < mesh.positions.length / 3);
    const key = ids.slice().sort((a, b) => a - b).join(':');
    assert.ok(!triples.has(key), 'no duplicate triangle'); triples.add(key);
    const p = ids.map(id => mesh.positions.slice(id * 3, id * 3 + 3));
    const a = p[1].map((x, d) => x - p[0][d]), b = p[2].map((x, d) => x - p[0][d]);
    assert.ok(Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) > 1e-12);
    for (let d = 0; d < 3; d++) { const edge = [ids[d], ids[(d + 1) % 3]].sort((a, b) => a - b).join(':'); edges.set(edge, (edges.get(edge) || 0) + 1); }
  }
  assert.ok([...edges.values()].every(x => x <= 2), 'edge manifold');
  return edges;
}

test('curved closed mesh reaches 25%, preserves manifold and finite attributes deterministically', () => {
  const source = sphere();
  const a = simplifyGeometry(source, { ratio: .25, minTriangles: 24 });
  const b = simplifyGeometry(source, { ratio: .25, minTriangles: 24 });
  assert.deepEqual(a, b);
  assert.ok(a.stats.collapseCount > 100);
  assert.ok(a.stats.afterTriangles <= a.stats.beforeTriangles * .26);
  assert.ok([...inspect(a).values()].every(x => x === 2));
  // Simplification stays close to the source unit sphere without inversion.
  for (let i = 0; i < a.positions.length; i += 3) assert.ok(Math.hypot(...a.positions.slice(i, i + 3)) > .94);
});

test('boundary ring stays at original positions while the planar interior collapses', () => {
  const n = 12, source = grid(n), out = simplifyGeometry(source, { ratio: .24, minTriangles: 24 });
  inspect(out);
  const coords = new Set(Array.from({ length: out.positions.length / 3 }, (_, i) => out.positions.slice(i * 3, i * 3 + 3).map(x => x.toFixed(8)).join(',')));
  for (let i = 0; i <= n; i++) for (const p of [[i / n, 0, 0], [i / n, 1, 0], [0, i / n, 0], [1, i / n, 0]]) assert.ok(coords.has(p.map(x => x.toFixed(8)).join(',')));
  assert.ok(out.stats.afterTriangles < source.indices.length / 6);
});

test('UV seams, RGB discontinuities and hard normal splits are not welded together', () => {
  const positions = [0,0,0, 1,0,0, 1,1,0, 0,0,0, 1,1,0, 0,1,0];
  const normals = [0,0,1, 0,0,1, 0,0,1, 0,1,0, 0,1,0, 0,1,0];
  const uvs = [0,0, 1,0, 1,1, .2,0, .8,1, 0,1];
  const colors = [1,0,0, 1,0,0, 1,0,0, 0,0,1, 0,0,1, 0,0,1];
  const out = simplifyGeometry({ positions, normals, uvs, colors }, { ratio: 0, minTriangles: 0 });
  assert.equal(out.stats.weldedVertices, 6);
  assert.equal(out.stats.afterTriangles, 2);
  assert.deepEqual(out.uvs, uvs); assert.deepEqual(out.colors, colors); assert.deepEqual(out.normals, normals);
});

test('RGB and UV attributes survive interpolation on a reducible mesh', () => {
  const source = grid(10);
  source.uvs = []; source.colors = [];
  for (let i = 0; i < source.positions.length; i += 3) {
    const x = source.positions[i], y = source.positions[i + 1];
    source.uvs.push(x, y); source.colors.push(x, y, .5);
  }
  const out = simplifyGeometry(source, { ratio: .4, minTriangles: 24 });
  inspect(out);
  for (let i = 0; i < out.positions.length / 3; i++) {
    assert.ok(Math.abs(out.uvs[i * 2] - out.positions[i * 3]) < 1e-12);
    assert.ok(Math.abs(out.colors[i * 3 + 1] - out.positions[i * 3 + 1]) < 1e-12);
    assert.equal(out.colors[i * 3 + 2], .5);
  }
});

test('zero allowed quadric error prevents curved collapses and degenerate source faces are removed', () => {
  const out = simplifyGeometry(sphere(), { ratio: .1, maxError: 0 });
  assert.equal(out.stats.collapseCount, 0);
  const degenerate = simplifyGeometry({ positions: [0,0,0, 1,0,0, 0,1,0], indices: [0,1,2, 0,0,1] }, { ratio: 1 });
  assert.equal(degenerate.stats.removedDegenerates, 1);
  assert.equal(degenerate.stats.afterTriangles, 1);
  inspect(degenerate);
});

test('rejects malformed data and accepts empty geometry', () => {
  assert.throws(() => simplifyGeometry({ positions: [0, 0] }), TypeError);
  assert.throws(() => simplifyGeometry({ positions: [0, 0, NaN] }), TypeError);
  assert.throws(() => simplifyGeometry({ positions: [0, 0, 0], indices: [0, 1, 2] }), RangeError);
  assert.throws(() => simplifyGeometry(grid(), { ratio: -1 }), RangeError);
  const empty = simplifyGeometry({ positions: [], indices: [] });
  assert.equal(empty.stats.afterTriangles, 0);
});

test('tetrahedron contraction cannot produce two duplicate opposing triangles', () => {
  const out = simplifyGeometry({ positions: [1,1,1, -1,-1,1, -1,1,-1, 1,-1,-1], indices: [0,2,1, 0,1,3, 0,3,2, 1,2,3] }, { ratio: 0, minTriangles: 0, normalFlipCos: -1 });
  assert.equal(out.stats.afterTriangles, 4);
  inspect(out);
});

test('explicit faceted scenery mode welds split normals and regenerates a reducible smooth surface', () => {
  const source = sphere(12, 6), split = { positions: [], normals: [], colors: [] };
  for (let i = 0; i < source.indices.length; i++) {
    const id = source.indices[i];
    split.positions.push(...source.positions.slice(id * 3, id * 3 + 3));
    split.normals.push(i % 3 === 0 ? 1 : 0, i % 3 === 1 ? 1 : 0, i % 3 === 2 ? 1 : 0);
    split.colors.push(i % 3 / 3, .5, .5);
  }
  const out = simplifyGeometry(split, { ratio: .4, minTriangles: 12, ignoreNormalsForWeld: true, ignoreColorsForWeld: true, weldTolerance: 1e-6 });
  assert.ok(out.stats.afterTriangles < out.stats.beforeTriangles / 2);
  assert.ok([...inspect(out).values()].every(x => x === 2));
  for (let i = 0; i < out.normals.length; i += 3) assert.ok(Math.abs(Math.hypot(...out.normals.slice(i, i + 3)) - 1) < 1e-12);
});

test('feature keys prevent joint/weight group mixing and sourceIndices preserve exact metadata', () => {
  const source = sphere(16, 8);
  source.featureKeys = Array.from({ length: source.positions.length / 3 }, (_, i) => `joint-${i}`);
  const locked = simplifyGeometry(source, { ratio: .25, minTriangles: 12 });
  assert.equal(locked.stats.collapseCount, 0);
  assert.equal(locked.stats.afterTriangles, locked.stats.initialTriangles);
  source.featureKeys.fill('same-joints-and-weights');
  const out = simplifyGeometry(source, { ratio: .4, minTriangles: 12 });
  assert.ok(out.stats.collapseCount > 0);
  assert.equal(out.sourceIndices.length, out.positions.length / 3);
  for (const i of out.sourceIndices) assert.equal(source.featureKeys[i], 'same-joints-and-weights');
  inspect(out);
});

test('explicit untextured scenery mode crosses redundant UV splits while returning interpolated UVs', () => {
  const source = sphere(12, 6), split = { positions: [], normals: [], uvs: [] };
  for (let i = 0; i < source.indices.length; i++) {
    const id = source.indices[i];
    split.positions.push(...source.positions.slice(id * 3, id * 3 + 3));
    split.normals.push(...source.normals.slice(id * 3, id * 3 + 3));
    split.uvs.push(i % 3 === 1 ? 1 : 0, i % 3 === 2 ? 1 : 0);
  }
  const out = simplifyGeometry(split, { ratio: .4, minTriangles: 12, ignoreUvsForWeld: true });
  assert.ok(out.stats.afterTriangles < out.stats.beforeTriangles / 2);
  assert.ok([...inspect(out).values()].every(x => x === 2));
  assert.equal(out.uvs.length, out.positions.length / 3 * 2);
  assert.ok(out.uvs.every(x => x >= 0 && x <= 1));
});
