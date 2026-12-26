import { barn, hay, house, mill, railFence, riverbed, scarecrow, silo, tractor, wagon, well } from '../country';
import { edges, footings, meadow, scraps } from '../dressing';
import { Finish as F, iron, Leaf, type Model, noise, sides } from '../model';
import { boulder, bush, litter, rough, tree, tuft } from '../nature';
import { dim } from '../structures';
import type { Grounds, Site } from '../site';

const sage = [0xa4bdb4, 0x97b0a8, 0xb6c0a8, 0x8fa8a0], embers = [0x8a4a30, 0x9a5c36, 0x6e4434, 0xa8743f];
const RIVER = [31.9, 35.8];

type Spot = [x: number, z: number];
/** Cart tracks: along the sim's dirt, but as narrow and crooked as the ones in the painting. */
const tracks: Spot[][] = [
  [[20.4, -6], [20.4, 0], [21.2, 6], [20.2, 13], [20.9, 19], [21, 23.8], [20.6, 28], [21.3, 34], [20.2, 41], [21, 54]],
  [[-6, 24.6], [4, 24.4], [10, 25.4], [16, 24.6], [21, 23.9], [27, 24.3], [32, 23.8], [36, 23.8], [42, 24.4], [54, 23.4]],
  [[8.5, 25.1], [6.7, 28.6], [6.9, 33], [5.9, 38], [7.2, 43], [6.4, 54]],
  [[21, 10], [25, 8.6], [32, 8.4], [36, 8.4], [42, 7.9], [54, 8.8]],
  [[20.6, 38.8], [26, 40.4], [32, 39.9], [36, 39.9], [42, 40.3], [54, 39.5]],
];
const fields = [[0.9, 1.6, 11, 15.2], [10.4, 31.6, 16.9, 14.2], [38.6, 11.5, 8.5, 22.1]];
/** Low-frequency organic jitter (0.6-1.0 m) for feathering plowed field borders against pasture. */
const fieldJitter = (x: number, z: number) =>
  Math.sin(x * 0.52 + z * 0.39) * 0.42 + Math.cos(z * 0.68 - x * 0.44) * 0.34 + (rough(x * 0.45 + 1.3, z * 0.45 + 2.7) - 0.5) * 0.6;
/** Signed distance to the nearest plowed field; negative inside, positive in pasture. */
const fieldDist = (x: number, z: number) => {
  let best = 99;
  for (const [a, b, w, d] of fields) {
    const dx = Math.max(a - x, 0, x - (a + w));
    const dz = Math.max(b - z, 0, z - (b + d));
    const out = Math.hypot(dx, dz);
    const inside = Math.min(x - a, a + w - x, z - b, b + d - z);
    best = Math.min(best, out > 0 ? out : -inside);
  }
  return best + fieldJitter(x, z);
};
const inField = (x: number, z: number) => fieldDist(x, z) < 0;
const nearField = (x: number, z: number) => fieldDist(x, z) < 1.35;
const offTrack = (x: number, z: number) => {
  let near = 9;
  for (const line of tracks) for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    near = Math.min(near, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return near;
};
const inRiver = (x: number) => x > RIVER[0] - 0.1 && x < RIVER[1] + 0.1;

/** The deck lies level with the banks. Its rails stand over the water, where nobody can walk. */
function bridge(m: Model, z0: number, z1: number, x0: number, x1: number) {
  const c = 0x8c857b, n = Math.round((x1 - x0) / 0.21), mid = (z0 + z1) / 2;
  for (let i = 0; i < n; i++) {
    const k = noise(i * 3 + z0);
    m.box(dim(c, 0.78 + k * 0.4), (x1 - x0) / n - 0.018, 0.05, z1 - z0 - 0.06 + k * 0.12, x0 + (i + 0.5) * (x1 - x0) / n, 0.012 + noise(i) * 0.012, mid + (k - 0.5) * 0.06, F.Planks, 0, (k - 0.5) * 0.02);
  }
  for (const [z, out] of [[z0, -1], [z1, 1]]) {
    m.pipe(dim(c, 0.8), [x0, 0.05, z + out * 0.06], [x1, 0.05, z + out * 0.06], 0.075, F.Bark, 8);
    for (let i = 0; i <= 4; i++) {
      const x = RIVER[0] + 0.1 + i * (RIVER[1] - RIVER[0] - 0.2) / 4;
      m.pipe(c, [x, -0.05, z + out * 0.15], [x + (noise(i + z) - 0.5) * 0.06, 0.62, z + out * 0.17], 0.045, F.Bark, 7, 0.85);
      m.post(0xb9b4a8, 0.05, 0.03, x + (noise(i + z) - 0.5) * 0.06, 0.62, z + out * 0.17, F.Planks, 7);
    }
    for (const y of [0.28, 0.52]) m.pipe(dim(c, 0.95), [RIVER[0] + 0.04, y + noise(z + y) * 0.06, z + out * 0.16], [RIVER[1] - 0.04, y + noise(z * 3 + y) * 0.06, z + out * 0.16], 0.028, F.Bark, 6);
  }
}

function dress(g: Grounds) {
  const { at, clear } = g;
  edges(g, 0.4, (m, edge, i, x, z) => {
    const water = (edge === 0 || edge === 2) && inRiver(x), road = offTrack(x, z) < 1.3;
    if (!water && !road) {
      for (const j of [-0.75, 0.75]) m.at(j, 0, 0, 0, () => {
        m.pipe(0x857f76, [0, 0, 0], [0.03, 0.74, 0], 0.05, F.Bark, 7, 0.85);
        for (const y of [0.26, 0.54]) m.pipe(0x8d8880, [-0.02, y, 0.05], [1.52, y + (noise(i + y) - 0.5) * 0.14, 0.05], 0.03, F.Bark, 6, 0.8);
      });
    }
    if (edge !== 2) for (let k = 0; k < 5; k++) {
      const X = (noise(i * 3 + k + edge * 7) - 0.5) * 3, Z = -1.3 - k * 1.05 - noise(i + k * 5) * 0.8;
      if (edge === 0 && (inRiver(x + X) || offTrack(x + X, z + Z) < 1.4)) continue;
      m.at(X, 0, Z, i + k, () => tree(k === 4 && i % 3 === 0 ? 'snag' : 'pine', [0xa8bcb4, 0x98aca6, 0xb4c0b0][k % 3], 0.8 + noise(k + i) * 0.35)(m, 0.42, 0.42, noise(i * 9 + k + edge)));
    }
    for (let k = 0; k < 12; k++) {
      const X = (noise(i * 5 + k * 3 + edge) - 0.5) * 3, Z = -0.3 - noise(i * 7 + k) * 2.6;
      if ((edge === 0 || edge === 2) && inRiver(x + X)) { boulder(m, X, Z, 0.2 + noise(k + i) * 0.4, i + k, 0x7d8486); continue; }
      if (k < 2) boulder(m, X, Z - 0.3, 0.3 + noise(k + i * 3) * (edge === 2 ? 0.25 : 0.6), i + k * 5, 0x7f8788);
      else if (k < 6) bush(m, X, Z, 0.7 + noise(k + i) * 0.4, i * 3 + k, k % 2 ? 0xffb48a : 0xd8a884, k % 2 ? Leaf.Oak : Leaf.Shrub);
      else tuft(m, X, Z, 0.8, i * 11 + k, sage[k % 4], k % 3 ? Leaf.Turf : Leaf.Grass);
    }
    if (edge === 2) for (let k = 0; k < 5; k++) if (!inRiver(x)) tuft(m, k * 0.6 - 1.2, 0.2, 0.75, i * 3 + k, sage[k % 4]);
  });
  for (const [z0, z1] of [[6.9, 9.5], [22.5, 25.1], [38.6, 41.2]]) bridge(at(33.8, (z0 + z1) / 2), z0, z1, RIVER[0] - 0.5, RIVER[1] + 0.5);

  // Stubble on the ridges of the ploughed fields, jittered organically so rows never read as a rigid grid.
  for (const [x0, z0, w, d] of fields) for (let z = z0 + 0.35; z < z0 + d; z += 0.7) for (let x = x0 + 0.2; x < x0 + w; x += 0.36) {
    const k = noise(x * 7.1 + z * 3.3);
    const clump = rough(x * 0.38 + 4.1, z * 0.38 + 1.9);
    if (k < 0.36 + clump * 0.22) continue;
    const jx = (noise(x * 13.7 + z * 5.9) - 0.5) * 0.5;
    const jz = (noise(x * 4.3 + z * 11.1) - 0.5) * 0.5;
    const X = x + jx;
    const Z = z + Math.sin(x * 0.7) * 0.1 + jz;
    if (fieldDist(X, Z) > -0.2 || !clear(X, Z, 0.1)) continue;
    for (const j of [0, 1]) at(X, Z).leaf(
      j === 1 && k > 0.76 ? Leaf.Stubble : Leaf.Grass,
      X + (j - 0.5) * 0.08, -0.01, Z + (noise(x + j * 9 + z) - 0.5) * 0.08,
      0.16 + k * 0.11, 0.2 + k * 0.24, (k - 0.7) * 2.4 + j * 1.4, -0.1 + j * 0.16,
      k > 0.8 ? 0xe0cfa2 : k > 0.6 ? 0xc0b08a : 0xa99a78,
    );
  }
  // Scatter dirt clods and ragged weed/grass tufts along the feathered field borders.
  const borderTints = [0x9eb0a2, 0xb2ab8a, 0x8f9d8c, 0xa89b7a];
  for (const [x0, z0, w, d] of fields) {
    const edgesOf: [number, number, number, number, number][] = [
      [x0, z0, 1, 0, w], [x0, z0 + d, 1, 0, w], [x0, z0, 0, 1, d], [x0 + w, z0, 0, 1, d],
    ];
    for (const [sx, sz, ux, uz, len] of edgesOf) {
      for (let t = 0.2; t < len; t += 0.42) {
        const bx = sx + ux * t, bz = sz + uz * t;
        const j = fieldJitter(bx, bz);
        const nx = uz, nz = -ux;
        const px = bx + nx * (-j * 0.55 + (noise(t * 7.3 + sx) - 0.5) * 0.95);
        const pz = bz + nz * (-j * 0.55 + (noise(t * 5.1 + sz) - 0.5) * 0.95);
        if (!clear(px, pz, 0.12) || inRiver(px) || offTrack(px, pz) < 0.85) continue;
        const m = at(px, pz), s = noise(px * 9.3 + pz * 4.7);
        if (s < 0.42) {
          boulder(m, px, pz, 0.035 + s * 0.09, px * 3 + pz, 0x675b4d);
        }
        tuft(m, px + (s - 0.5) * 0.2, pz + (noise(px + pz * 3) - 0.5) * 0.2, 0.22 + s * 0.28, px * 5 + pz, borderTints[Math.floor(s * 4) % 4], s > 0.55 ? Leaf.Weed : s > 0.25 ? Leaf.Turf : Leaf.Grass);
      }
    }
  }
  footings(g, { tints: sage, size: 0.55 }, embers, 1.3, /rocks|hay/);
  meadow(g, 19000, { tints: sage, size: 0.31, tall: Leaf.Grass }, (x, z) => {
    if (inRiver(x)) return 0;
    const fd = fieldDist(x, z);
    if (fd <= -0.2) return 0;
    const edgeFade = fd < 1.1 ? (fd + 0.2) / 1.3 : 1;
    const off = offTrack(x, z);
    const base = off < 0.95 && off > 0.2 ? 0 : off < 0.2 ? 0.4 : 0.8;
    return base * edgeFade;
  }, 1);
  // Boulders with rust-red brush round them, where nothing else stands.
  for (let i = 0; i < 64; i++) {
    const x = 1 + noise(i * 7.31) * 46, z = 1 + noise(i * 4.97) * 46;
    if (!clear(x, z, 0.7) || inRiver(x) || inField(x, z) || offTrack(x, z) < 1.5) continue;
    const m = at(x, z);
    for (let k = 0; k < 4; k++) boulder(m, x + (noise(i + k) - 0.5) * 0.9, z + (noise(i * 3 + k) - 0.5) * 0.6, 0.05 + noise(k + i) * 0.09, i + k, 0x858c8c);
    for (let k = 0; k < 3; k++) bush(m, x + (noise(i * 5 + k) - 0.5) * 0.9, z + (noise(i * 7 + k) - 0.5) * 0.6, 0.42 + noise(i + k * 3) * 0.24, i + k, [0xffb486, 0xf2a478, 0xd8b088][k], k === 2 ? Leaf.Shrub : Leaf.Oak);
    litter(m, x, z, 0.8, 9, i, embers);
  }
  // Single rust-red shrubs through the meadow.
  for (let i = 0; i < 150; i++) {
    const x = 0.5 + noise(i * 3.77 + 5) * 47, z = 0.5 + noise(i * 9.13 + 2) * 47;
    if (!clear(x, z, 0.4) || inRiver(x) || inField(x, z) || offTrack(x, z) < 1.1) continue;
    for (let k = 0; k < 2; k++) bush(at(x, z), x + k * 0.22, z + (noise(i + k) - 0.5) * 0.3, 0.26 + noise(i * 3 + k) * 0.2, i * 5 + k, [0xffb486, 0xe8b488, 0xf2a478][(i + k) % 3], k ? Leaf.Shrub : Leaf.Oak);
  }
  scraps(g, ['logs', 'chips', 'planks', 'flags', 'lid', 'chips', 'rope', 'sacks', 'ladder', 'tools', 'tins'], 120, (x, z) => !inRiver(x) && !nearField(x, z) && offTrack(x, z) > 1);
  // A plough left at the end of its last furrow.
  const m = at(8.6, 17.6);
  m.beam(iron, [8, 0.05, 17.5], [9.3, 0.13, 17.7], 0.05, 0.05, F.Rust);
  for (const i of sides) m.box(iron, 0.3, 0.02, 0.12, 8.6 + i * 0.3, 0.01, 17.62, F.Rust, 0, 0.6);
}

export const farm: Site = {
  soils: { grass: 0, field: 1, dirt: 0, river: 3 },
  base: 0,
  reach: [3.2, 3.4, 4, 4.4],
  gain: [[1.5, 1.42, 1.32], [1.75, 1.6, 1.5], [1.5, 1.36, 1.22], 1],
  ragged: 0.95,
  furrows: 0.7,
  damp: 0,
  sky: 0x7f8d97,
  river: true,
  skip: /^(tracks|bank)$/,
  paint(p) {
    // Feather the rectangular plowed-field borders against the pasture with organic 0.6-1.0 m jitter.
    for (const [x0, z0, w, d] of fields) {
      const border: [number, number, number, number, number, number, number][] = [
        [x0, z0, 1, 0, 0, -1, w], [x0, z0 + d, 1, 0, 0, 1, w], [x0, z0, 0, 1, -1, 0, d], [x0 + w, z0, 0, 1, 1, 0, d],
      ];
      for (const [sx, sz, ux, uz, nx, nz, len] of border) {
        for (let t = 0; t <= len; t += 0.45) {
          const bx = sx + ux * t, bz = sz + uz * t;
          const j = fieldJitter(bx, bz);
          const r = 0.48 + Math.abs(j) * 0.55;
          if (j < 0) p.patch(1, bx + nx * Math.abs(j) * 0.55, bz + nz * Math.abs(j) * 0.55, r, r * 0.88);
          else p.patch(0, bx - nx * j * 0.55, bz - nz * j * 0.55, r, r * 0.88);
          if (noise(bx * 3.1 + bz * 5.7) > 0.48) p.patch(2, bx + nx * (noise(t * 9) - 0.5) * 0.9, bz + nz * (noise(t * 7) - 0.5) * 0.9, 0.32 + noise(t) * 0.35, 0.25 + noise(t * 3) * 0.3);
          if (noise(bx * 6.3 + bz * 2.1) > 0.45) p.litter(bx - nx * j * 0.3, bz - nz * j * 0.3, 0.45 + noise(t * 4) * 0.4);
        }
      }
    }
    for (let i = 0; i < 90; i++) {
      const px = noise(i * 9.1) * 48, pz = noise(i * 4.3) * 48;
      if (fields.some(([x0, z0, w, d]) => px > x0 - 0.5 && px < x0 + w + 0.5 && pz > z0 - 0.5 && pz < z0 + d + 0.5)) continue;
      p.patch(2, px, pz, 0.3 + noise(i) * 0.5, 0.2 + noise(i * 3) * 0.3);
    }
    p.area(3, RIVER[0] + 0.1, -8, RIVER[1] - RIVER[0] - 0.2, 64);
    for (const line of tracks) {
      p.lane(2, line, 2);
      p.lane(0, line, 0.3);
      p.ruts(line, 1.05, 0.55);
    }
    for (const [x, z, a, b] of [[21.4, 22, 0.6, 0.3], [20.3, 14, 0.3, 0.6], [12, 25.6, 0.7, 0.26], [27.4, 24, 0.7, 0.3], [6.6, 35, 0.3, 0.7], [41, 24.6, 0.7, 0.26], [43, 8.2, 0.7, 0.26], [26, 40.6, 0.7, 0.26], [21, 33, 0.3, 0.6]]) p.puddle(x, z, a, b);
    p.area(3, RIVER[0] + 0.1, -8, RIVER[1] - RIVER[0] - 0.2, 64);
  },
  builder(name, prop) {
    switch (name) {
      case 'barn': return barn;
      case 'house': return house;
      case 'silo': return silo;
      case 'hay': return hay;
      case 'tractor': return tractor;
      case 'fence': return railFence;
      case 'well': return well;
      case 'mill': return mill;
      case 'scarecrow': return scarecrow;
      case 'cart': return wagon;
      case 'rocks': return riverbed;
      case 'pine': return tree('pine', [0xa4b8b0, 0x96aaa2, 0xb0beb0][prop.x % 3], 0.95);
      case 'snag': return tree('snag', 0xffffff, 1.15);
      case 'oak': return tree('oak', [0xffc79a, 0xf0cc94, 0xe8b48c][prop.x % 3], 0.9);
    }
  },
  dress,
};
