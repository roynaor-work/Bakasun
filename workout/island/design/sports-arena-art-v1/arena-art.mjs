import * as T from '../../vendor/three.module.js';
import {mergeGeometries} from '../../vendor/BufferGeometryUtils.js';

const ASSET_ROOT = new URL('./textures/', import.meta.url);
const SIDES = [-1, 1];
const TAU = Math.PI * 2;
const clamp01 = n => Math.max(0, Math.min(n, 1));

export function arenaArtEnabled(search = globalThis.location?.search || '') {
  return new URLSearchParams(search).get('arenaArt') === '1';
}

function batch(parent, parts, material, name) {
  const geometry = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  const mesh = new T.Mesh(geometry, material);
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function box(w, h, d, x, y, z) {
  return new T.BoxGeometry(w, h, d).translate(x, y, z);
}

// Build each side in local axes with its front facing +Z.
function stage(hx, hz, sport, textures) {
  const soccer = sport === 'soccer';
  const root = new T.Group();
  root.name = 'arena-art-stands';
  const basic = (color, map = null) => new T.MeshBasicMaterial({color, map});
  const decking = basic(soccer ? 0x263a42 : 0x292837);
  const trim = basic(soccer ? 0x536e73 : 0x594955);
  const fans = basic(0xffffff, textures[`terrace-${sport}`]);
  const boards = basic(0xffffff, textures[`fascia-${sport}`]);
  const lights = basic(0xffffff, textures.lamp);
  const banks = [];
  const margin = soccer ? 1.7 : .6;
  const edgeZ = hz + (soccer ? 3.4 : 4.4);
  const edgeX = hx + (soccer ? 5.1 : 5.5);
  for (const axis of ['z', 'x']) {
    const long = axis === 'z';
    const span = ((long ? hx : hz) - margin) * 2;
    const standDepth = soccer ? 7.3 : 9.1;
    const rise = soccer ? 3.35 : 5.35;
    const deckGap = soccer ? .85 : 1.25;
    const deckHeight = soccer ? .65 : .95;
    const front = long ? edgeZ : edgeX;
    for (const side of SIDES) {
      const bank = new T.Group();
      bank.rotation.y = long ? (side < 0 ? 0 : Math.PI) : -side * Math.PI / 2;
      bank.position.set(long ? 0 : side * front, 0, long ? side * front : 0);
      const shell = [], edges = [], people = [], panels = [], lamps = [];
      const aisle = soccer ? 1.15 : 1.05;
      const blocks = long ? (soccer ? 5 : 3) : 3;
      const width = (span - aisle * (blocks - 1)) / blocks;
      const d = standDepth / 2;
      for (let deck = 0; deck < 2; deck++) {
        const z = deck * (d + deckGap);
        const y = deck * (rise / 2 + deckHeight);
        const h = rise / 2;
        // Thin steps fill aisles and back the crowd. The single sloped image per
        // seating block carries the gaps between silhouettes and the rail shadows.
        for (let row = 0; row < 5; row++) {
          const height = y + .27 + row * h / 5;
          shell.push(box(span + .24, height, d / 5, 0, height / 2, -z - (row + .5) * d / 5));
          for (let i = 1; i < blocks; i++) {
            const x = -span / 2 + i * width + (i - .5) * aisle;
            edges.push(box(aisle * .84, .032, .095, x, height + .016, -z - row * d / 5 - .11));
          }
        }
        for (let i = 0; i < blocks; i++) {
          const x = -span / 2 + width / 2 + i * (width + aisle);
          const g = new T.PlaneGeometry(width, Math.hypot(d, h));
          g.rotateX(-Math.atan2(d, h));
          g.translate(x, y + .46 + h / 2, -z - d / 2);
          // Shift and mirror the atlas by block so repeated silhouettes and empty
          // seats do not line up across adjacent sections.
          const uv = g.attributes.uv;
          const tiles = Math.max(.7, width / (soccer ? 15 : 12));
          for (let v = 0; v < uv.count; v++) {
            uv.setX(v, ((deck + i) % 2 ? 1 - uv.getX(v) : uv.getX(v)) * tiles + .31 * i + .43 * deck);
          }
          people.push(g);
        }
        const trimY = y + .30;
        shell.push(box(span + .24, .46, .24, 0, trimY, .10 - z));
        edges.push(box(span + .24, .064, .29, 0, trimY + .25, .10 - z));
        if (!deck || !soccer) {
          const fascia = new T.PlaneGeometry(span + .18, .35).translate(0, trimY, .23 - z);
          const uv = fascia.attributes.uv;
          for (let v = 0; v < uv.count; v++) uv.setX(v, uv.getX(v) * (span / 12));
          panels.push(fascia);
        }
      }
      const back = -(standDepth + deckGap);
      const cap = rise + deckHeight + (soccer ? 1 : 1.3);
      shell.push(box(span + .26, soccer ? .52 : 1.1, .48, 0, cap - .18, back - .32));
      shell.push(box(span + .26, .26, soccer ? 2.5 : 1.1, 0, cap, back + .15));
      edges.push(box(span + .26, .075, .11, 0, cap - .13, back + .72));
      for (let i = 0; i <= blocks; i++) {
        const x = (i / blocks - .5) * span;
        shell.push(box(.23, cap, .48, x, cap / 2, back - .25));
      }
      if (soccer && long) {
        // Tall housings and luminous faces. No added light or shadow passes.
        for (const x of [-span * .34, span * .34]) {
          const height = cap + 3.6;
          shell.push(box(.23, height, .25, x, height / 2, back - .62));
          shell.push(box(2.9, 1.42, .38, x, height, back - .54));
          lamps.push(new T.PlaneGeometry(2.76, 1.38).translate(x, height, back - .34));
        }
      } else if (!soccer) {
        for (let i = 0; i < blocks; i++) {
          const x = ((i + .5) / blocks - .5) * span;
          shell.push(box(2.5, .22, .76, x, cap, back + 1.20));
          lamps.push(new T.PlaneGeometry(2.32, .67).rotateX(Math.PI / 2.9).translate(x, cap - .12, back + 1.37));
        }
      }
      batch(bank, shell, decking, 'arena-art-terrace-shell');
      batch(bank, edges, trim, 'arena-art-terrace-rails');
      batch(bank, people, fans, 'arena-art-spectators');
      batch(bank, panels, boards, 'arena-art-patterned-boards');
      if (lamps.length) batch(bank, lamps, lights, 'arena-art-lamp-faces');
      root.add(bank);
      if (long) banks.push({side, bank});
    }
  }
  // Chamfered concourse entrances close the ends of the seating blocks.
  const corners = [];
  for (const xSide of SIDES) for (const zSide of SIDES) {
    const corner = new T.Group();
    const ax = xSide * (hx - margin), az = zSide * edgeZ;
    const bx = xSide * edgeX, bz = zSide * (hz - margin);
    const x = (ax + bx) / 2, z = (az + bz) / 2;
    const span = Math.hypot(bx - ax, bz - az) + .40;
    const yaw = Math.atan2(az - bz, bx - ax);
    const toward = x * Math.sin(yaw) + z * Math.cos(yaw) < 0;
    corner.position.set(x, 0, z);
    corner.rotation.y = toward ? yaw : yaw + Math.PI;
    const h = soccer ? 3.45 : 5.35;
    const lobby = Math.min(span * .54, soccer ? 3.2 : 3.55);
    const pier = (span - lobby) / 2;
    const top = soccer ? 2 : 2.65;
    const body = [
      box(span, h - top, 2.27, 0, (h + top) / 2, -1.17),
      box(pier, top, 2.27, -(span + lobby) / 4, top / 2, -1.17),
      box(pier, top, 2.27, (span + lobby) / 4, top / 2, -1.17),
      box(lobby + .02, top, .23, 0, top / 2, -2.25),
    ];
    const details = [
      box(span, .13, 2.62, 0, h + .02, -1.10),
      box(lobby + .21, .07, .19, 0, top - .07, -.02),
      box(.055, top, .11, -lobby / 2 + .041, top / 2, -.02),
      box(.055, top, .11, lobby / 2 - .041, top / 2, -.02)
    ];
    const ribbon = new T.PlaneGeometry(span - .1, .34).translate(0, top + .45, -.025);
    batch(corner, body, decking, 'arena-art-concourse');
    batch(corner, details, trim, 'arena-art-entrance-trim');
    batch(corner, [ribbon], boards, 'arena-art-entrance-pattern');
    root.add(corner);
    corners.push({side: zSide, bank: corner});
  }
  return {
    root,
    setCameraSide(cameraZ) {
      const near = cameraZ < 0 ? -1 : 1;
      for (const {side, bank} of banks) bank.visible = side !== near;
      for (const {side, bank} of corners) bank.visible = side !== near;
    }
  };
}

function makeNet(points, indices, deform, color, opacity) {
  const geometry = new T.BufferGeometry();
  const position = new T.Float32BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += .65;
  const base = position.array.slice();
  const material = new T.LineBasicMaterial({color, transparent: true, opacity, depthWrite: false});
  const mesh = new T.LineSegments(geometry, material);
  let active = false;
  function update(time, pulse) {
    if (!pulse && !active) return;
    if (pulse) {
      for (let i = 0; i < base.length; i += 3) deform(position.array, base, i, time, pulse);
    } else {
      position.array.set(base);
    }
    active = pulse > 0;
    position.needsUpdate = true;
  }
  return {mesh, update};
}

export function createGoalNet(pitch, side, tier) {
  const {length, goalWidth: width, goalHeight: h, goalDepth: depth} = pitch;
  const hx = length / 2;
  const p = [], segments = [];
  const grid = (cols, rows, point) => {
    const start = p.length / 3;
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= cols; x++) {
        p.push(...point(x / cols, y / rows));
        const index = start + y * (cols + 1) + x;
        if (x) segments.push(index - 1, index);
        if (y) segments.push(index - cols - 1, index);
      }
    }
  };
  const cols = tier === 'high' ? 22 : 16;
  const rows = tier === 'high' ? 9 : 7;
  const sideCols = tier === 'high' ? 7 : 5;
  const at = (u, v, w) => {
    const slack = Math.sin(Math.PI * u) * Math.sin(Math.PI * v) * Math.sin(Math.PI * w);
    return [side * (hx + depth * u), h * v - .08 * slack, (w - .5) * width];
  };
  grid(cols, rows, (w, v) => {
    const point = at(1, v, w);
    point[0] += side * .11 * Math.sin(Math.PI * v) * Math.sin(Math.PI * w);
    return point;
  });
  grid(cols, sideCols, (w, u) => {
    const point = at(u, 1, w);
    point[1] -= .09 * Math.sin(Math.PI * u) * Math.sin(Math.PI * w);
    return point;
  });
  for (const w of [0, 1]) grid(sideCols, rows, (u, v) => at(u, v, w));

  const net = makeNet(p, segments, (out, base, i, time, pulse) => {
    const y = base[i + 1], z = base[i + 2];
    const inset = clamp01((Math.abs(base[i]) - hx) / depth);
    const edge = Math.max(0, 1 - Math.abs(z * 2 / width)) * Math.sin(Math.PI * y / h);
    const wave = Math.sin(time * 22 - y * 1.5 + z * 1.4);
    out[i] = base[i] + side * pulse * inset * edge * (.30 + .17 * wave);
  }, 0xdfede3, .59);
  net.mesh.name = `arena-art-goal-net-${side}`;
  return net;
}

export function createBasketNet(court, side, tier) {
  const {rimX, rimY, rimR} = court;
  const strings = tier === 'high' ? 16 : 12;
  const knots = 7, depth = .43, p = [], segments = [];
  for (let row = 0; row < knots; row++) {
    const t = row / (knots - 1);
    const r = rimR * (.97 - .44 * Math.sin(t * Math.PI * .5));
    for (let col = 0; col < strings; col++) {
      const angle = TAU * (col + (row % 2) * .5) / strings;
      p.push(r * Math.cos(angle), -t * depth, r * Math.sin(angle));
      const i = row * strings + col;
      if (row < knots - 1) {
        const neighbor = (col + (row % 2 ? 1 : strings - 1)) % strings;
        segments.push(i, i + strings, i, (row + 1) * strings + neighbor);
      } else {
        segments.push(i, row * strings + (col + 1) % strings);
      }
    }
  }
  const net = makeNet(p, segments, (out, base, i, time, pulse) => {
    const d = -base[i + 1] / depth;
    const wave = Math.sin(time * 21 - d * 2.1);
    const swing = d * pulse * wave;
    out[i] = base[i] * (1 + .20 * swing) + .115 * swing;
    out[i + 1] = base[i + 1] * (1 - .24 * swing);
    out[i + 2] = base[i + 2] * (1 + .20 * swing) + .047 * swing;
  }, 0xfff3d7, .83);
  net.mesh.position.set(side * rimX, rimY - .012, 0);
  net.mesh.name = `arena-art-basket-net-${side}`;
  return net;
}

export function createArenaFloor(sport, dimensions, textures) {
  const soccer = sport === 'soccer';
  const [w, h] = soccer ? [dimensions.length, dimensions.width] : [dimensions.hx * 2, dimensions.hz * 2];
  const material = soccer
    ? new T.MeshStandardMaterial({map: textures.turf, roughness: .97, metalness: 0})
    : new T.MeshStandardMaterial({map: textures.maple, roughnessMap: textures['maple-rough'],
      roughness: .88, metalness: 0, envMapIntensity: .46});
  if (soccer) {
    material.onBeforeCompile = shader => {
      shader.uniforms.arenaFibers = {value: textures['grass-fibers']};
      shader.uniforms.arenaFiberRepeat = {value: new T.Vector2(w / 2.8, h / 2.8)};
      shader.fragmentShader = 'uniform sampler2D arenaFibers; uniform vec2 arenaFiberRepeat;\n' +
        shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          float arenaGrain = texture2D(arenaFibers, vMapUv * arenaFiberRepeat).r - .5;
          diffuseColor.rgb *= 1. + arenaGrain * .44;`);
    };
    material.customProgramCacheKey = () => 'arena-art-turf-fibers-v1';
  }
  const floor = new T.Mesh(new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2), material);
  floor.name = 'arena-art-floor';
  floor.receiveShadow = true;
  return floor;
}

export async function loadArenaArt({sport, tier, dimensions, baseURL = ASSET_ROOT, signal}) {
  if (!['soccer', 'hoops'].includes(sport) || !['mid', 'high'].includes(tier)) {
    throw new RangeError('Arena art requires soccer or hoops and mid or high');
  }
  const names = [`terrace-${sport}`, `fascia-${sport}`, 'lamp',
    ...(sport === 'soccer' ? ['turf', 'grass-fibers'] : ['maple', 'maple-rough'])];
  const loader = new T.TextureLoader();
  const loaded = await Promise.allSettled(names.map(name => loader.loadAsync(new URL(`${tier}/${name}.webp`, baseURL))));
  const textures = {};
  loaded.forEach((result, index) => {
    if (result.status === 'fulfilled') textures[names[index]] = result.value;
  });
  const failed = loaded.find(result => result.status === 'rejected');
  if (failed || signal?.aborted) {
    Object.values(textures).forEach(texture => texture.dispose());
    if (signal?.aborted) signal.throwIfAborted();
    throw new Error('Arena texture load failed', {cause: failed.reason});
  }
  const soccer = sport === 'soccer';
  for (const [name, texture] of Object.entries(textures)) {
    texture.colorSpace = ['maple-rough', 'grass-fibers'].includes(name) ? T.NoColorSpace : T.SRGBColorSpace;
    texture.anisotropy = tier === 'high' ? 4 : 2;
    if (/^(maple|terrace|fascia)/.test(name)) texture.wrapS = T.RepeatWrapping;
    if (name === 'grass-fibers') texture.wrapS = texture.wrapT = T.RepeatWrapping;
    if (name.startsWith('maple')) {
      texture.wrapT = T.RepeatWrapping;
      texture.repeat.set(dimensions.hx * 2 / 7.6, dimensions.hz * 2 / 1.85);
    }
  }
  const hx = soccer ? dimensions.length / 2 : dimensions.hx;
  const hz = soccer ? dimensions.width / 2 : dimensions.hz;
  const stands = stage(hx, hz, sport, textures);
  const root = new T.Group();
  root.name = `arena-art-${sport}-${tier}`;
  const floor = createArenaFloor(sport, dimensions, textures);
  const nets = SIDES.map(side => soccer ? createGoalNet(dimensions, side, tier) : createBasketNet(dimensions, side, tier));
  root.add(stands.root, floor, ...nets.map(net => net.mesh));
  let disposed = false;
  return {
    root, floor, stands: stands.root, nets, textures,
    update({cameraZ, seconds, negative = 0, positive = 0, reducedMotion = false}) {
      stands.setCameraSide(cameraZ);
      nets[0].update(seconds, reducedMotion ? 0 : clamp01(negative));
      nets[1].update(seconds, reducedMotion ? 0 : clamp01(positive));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      const materials = new Set();
      root.traverse(node => {
        node.geometry?.dispose();
        if (node.material) materials.add(node.material);
      });
      materials.forEach(material => material.dispose());
      Object.values(textures).forEach(texture => texture.dispose());
    }
  };
}
