import { Finish as F, Leaf, noise, rust } from '../model';
import { chainFence, genset, sandbags, tent } from '../army';
import { bush, litter, tree, tuft } from '../nature';
import { bus, car, trailer, van } from '../vehicles';
import { lamp, planterBox } from '../street';
import { canopy, cradle, orange, oxygen, wing } from '../ward';
import { edges, footings, grate, kerbs, meadow, scraps } from '../dressing';
import type { Plot } from '../ground';
import type { Grounds, Site } from '../site';

const leaves = [0x8a6a2c, 0x6e5526, 0x9a7a34, 0x5c4a26], green = [0xa8a684, 0x98a080, 0xb0a884, 0x8e9478];

/** Lawns inside kerbs, in metres. */
const lawns: Plot[] = [[-8, -8, 64, 11.4, 0.3], [2.4, 9.6, 11.6, 9.4, 1.6], [2, 25.6, 15, 1.6, 0.7], [-8, -8, 9.4, 66, 0.3], [14.3, 13.9, 5.9, 1.9, 0.9], [27.4, 13.7, 5.9, 2, 0.9]];
const onLawn = (x: number, z: number) => lawns.some(([a, b, w, d]) => x > a && x < a + w && z > b && z < b + d);

function dress(g: Grounds) {
  const { at, clear } = g;
  kerbs(g, lawns, 0x78756f, (x, z, yaw, i) => {
    const m = at(x, z), k = noise(i * 3.1);
    if (k > 0.4) litter(m, x, z, 0.32, k > 0.8 ? 8 : 4, i * 3, leaves);
    if (k < 0.3 && clear(x, z, 0.1)) tuft(m, x - Math.sin(yaw) * 0.2, z - Math.cos(yaw) * 0.2, 0.3, i, green[i % 4]);
    if (i % 37 === 9) grate(m, x + Math.sin(yaw) * 0.2, z + Math.cos(yaw) * 0.2, yaw, 0.62, 0.34);
  });
  for (const [x, z] of [[22.6, 24.4], [28.6, 26.2], [34, 27], [39.8, 31.4], [31.6, 35.2], [23.3, 34.6], [17.4, 20.4], [12.6, 37.6]]) grate(at(x, z), x, z, noise(x) > 0.5 ? 0 : 0.05, 0.7, 0.4);

  // The glass roof hangs from the wall over the ambulance bay, clear of the ground.
  g.over({ x0: 1990, y0: 845, x1: 2810, y1: 1040 }, 170, 24, 8.6, (m) => m.at(24, 0, 8.42, 0, () => canopy(m, 7.6, 1.95, 0, 1.92)));

  edges(g, 0.4, (m, edge, i) => {
    litter(m, 0, -0.4, 1.4, 12, i * 7 + edge, leaves);
    if (edge === 3) {
      // The works yard ends at a stained wall with pipes on it.
      m.box(0xaaa69b, 3.02, 2.3, 0.3, 0, 0, -0.5, F.Concrete);
      m.box(0x4d6a5c, 3.02, 0.42, 0.32, 0, 0, -0.5, F.Paint);
      m.box(0x8b877d, 3.06, 0.12, 0.42, 0, 2.28, -0.5, F.Concrete);
      m.pipe(0x7d8588, [-1.5, 1.5, -0.24], [1.5, 1.5, -0.24], 0.1, F.Zinc, 10);
      m.pipe(rust, [-1.5, 1.2, -0.27], [1.5, 1.2, -0.27], 0.05, F.Rust, 8);
      for (const x of [-0.75, 0.75]) { m.pipe(rust, [x - 0.02, 1.5, -0.24], [x + 0.02, 1.5, -0.24], 0.13, F.Rust, 12); m.box(0x55534e, 0.05, 0.5, 0.2, x + 0.3, 1.1, -0.26, F.Iron); }
      if (i % 4 === 1) { m.pipe(0x7d8588, [0.2, 0.05, -0.24], [0.2, 1.5, -0.24], 0.08, F.Zinc, 10); m.box(0x5f766d, 0.5, 0.7, 0.16, -0.7, 0.4, -0.25); }
      if (i % 4 === 3) { m.box(0xeffce8, 0.36, 0.04, 0.06, 0, 1.96, -0.26, F.Bulb); m.light(0, 1.9, -0.1, 0xd8ffdc, 1.2); }
      for (let k = 0; k < 2; k++) m.at(k * 1.6 - 0.8, 0, -3 - k, i, () => tree('oak', 0x9aa070, 1.2)(m, 0.8, 0.8, noise(i + k)));
      return;
    }
    if (edge === 2) {
      m.box(0x9a978d, 3.02, 0.4, 0.26, 0, 0, -0.1, F.Concrete);
      m.box(0x8b877d, 3.04, 0.07, 0.34, 0, 0.39, -0.1, F.Concrete);
      for (let k = 0; k < 4; k++) bush(m, k * 0.8 - 1.2, -0.7, 0.6, i * 5 + k, k % 2 ? 0x8d9a66 : 0x74805a, k % 3 ? Leaf.Shrub : Leaf.Oak);
      return;
    }
    chainFence(m, 3, 1.3, false);
    for (let k = 0; k < 3; k++) {
      const x = (noise(i * 3 + k + edge) - 0.5) * 3, z = -1.1 - k * 1.5;
      if (k < 2) bush(m, x, z + 0.4, 0.8 + noise(i + k) * 0.4, i * 3 + k, k ? 0x7d8a5e : 0x98985e, k ? Leaf.Oak : Leaf.Shrub);
      m.at(x, 0, z - 0.5, i + k, () => tree('oak', [0x9aa070, 0xb0a060, 0x7f8e62][k], 1.25)(m, 0.8, 0.8, noise(i * 9 + k + edge)));
    }
  });

  footings(g, { tints: green, size: 0.36 }, leaves, 0.5, /trailer|lamp|car|ambulance|bus/);
  meadow(g, 5200, { tints: green, size: 0.4 }, (x, z) => (onLawn(x, z) ? 0.62 : 0), 1);
  for (let i = 0; i < 420; i++) {
    const x = noise(i * 7.7) * 47 + 0.5, z = noise(i * 3.3) * 47 + 0.5;
    if (!clear(x, z, 0.15)) continue;
    if (i % 3) litter(at(x, z), x, z, 0.5 + noise(i) * 0.4, 4 + i % 5, i, leaves);
    else if (!onLawn(x, z)) tuft(at(x, z), x, z, 0.16 + noise(i) * 0.15, i, green[i % 4], i % 4 ? Leaf.Turf : Leaf.Weed);
  }
  scraps(g, ['papers', 'canvas', 'chips', 'tins', 'sheets', 'pipes', 'papers', 'pallet', 'sacks', 'rope', 'chips', 'tools', 'papers', 'lid'], 120);

  // Hoses and cables of the works yard, hugging the ground with natural sag and weathered rubber grime.
  const lines: { pts: [number, number, number][]; r: number; c: number; f: F }[] = [
    {
      pts: [[37.8, 0.028, 21.1], [38.7, 0.018, 21.8], [39.3, 0.022, 22.9], [38.9, 0.016, 24.4], [39.9, 0.024, 25.8], [41.3, 0.017, 26.2], [42.2, 0.02, 24.1], [42.7, 0.028, 21.9]],
      r: 0.023, c: 0x363432, f: F.Tar,
    },
    {
      pts: [[34.6, 0.028, 20.5], [33.5, 0.017, 20.1], [32.4, 0.022, 20.4], [31.5, 0.016, 21.7], [30.1, 0.02, 22.6], [28.9, 0.018, 23.3]],
      r: 0.022, c: 0x3b3834, f: F.Concrete,
    },
    {
      pts: [[40.5, 0.024, 13.0], [40.9, 0.017, 14.0], [41.7, 0.02, 14.8], [42.6, 0.018, 15.4]],
      r: 0.021, c: 0x333534, f: F.Tar,
    },
    {
      pts: [[34.3, 0.024, 13.0], [33.9, 0.016, 14.6], [33.8, 0.022, 16.3], [34.6, 0.016, 17.9], [35.4, 0.025, 19.3]],
      r: 0.024, c: 0x383633, f: F.Concrete,
    },
    {
      pts: [[10.4, 0.022, 15.6], [9.5, 0.017, 17.2], [10.4, 0.02, 18.6], [12.1, 0.016, 19.2], [14.1, 0.022, 18.0]],
      r: 0.021, c: 0x353432, f: F.Tar,
    },
  ];
  for (const h of lines) {
    const start = h.pts[0];
    const mHose = at(start[0], start[2]);
    mHose.hose(h.c, h.pts, h.r, h.f, 7);
    const mid = h.pts[Math.floor(h.pts.length / 2)];
    mHose.post(0x6c5948, h.r * 1.45, 0.06, mid[0], mid[1] - 0.01, mid[2], F.Rust, 8);
  }
  // Duckboards from the tents to the road.
  for (const [x, z, n] of [[7, 14.2, 3], [11.8, 14.2, 3], [7, 18.2, 2], [11.8, 18.2, 2]]) for (let i = 0; i < n; i++) at(x, z).box(0x7f7a6a, 0.76, 0.03, 0.4, x + (noise(i + x) - 0.5) * 0.05, 0, z + i * 0.44 - 0.4, F.Boards, 0, (noise(i + z) - 0.5) * 0.08);
  // Weathered broken apron curbing around the waste tank cradle, sunk flush into the wet asphalt.
  const pad = at(36.2, 20.6);
  for (let i = 0; i < 28; i++) {
    const k = noise(i * 4.7 + 3.1);
    if (k < 0.54) continue;
    const a = i / 28 * Math.PI * 2 + (k - 0.5) * 0.08;
    const rad = 2.28 + (noise(i * 9.3) - 0.5) * 0.28;
    pad.box(i % 3 ? 0x474643 : 0x3e3e3c, 0.3 + k * 0.14, 0.012 + k * 0.012, 0.11 + k * 0.04, 36.2 + Math.cos(a) * rad, 0, 20.6 + Math.sin(a) * rad, F.Concrete, 0, Math.PI / 2 - a + (k - 0.5) * 0.25);
  }
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 1.75 + noise(i) * 1.5, x = 36.2 + Math.cos(a) * r, z = 20.6 + Math.sin(a) * r;
    if (clear(x, z, 0.05)) pad.pipe(i % 3 ? 0x5d5148 : rust, [x, 0.04, z], [x + noise(i * 3) * 0.12, 0.04, z + 0.1], 0.024, F.Rust, 6);
  }
  for (const [x, z, yaw, l] of [[33.2, 21.9, 0.5, 1.2], [38.6, 18.9, -0.4, 1.5], [33.5, 18.6, 1.2, 0.9], [39.2, 21.3, 0.2, 0.8]]) at(x, z).at(x, 0, z, yaw, () => {
    const p = at(x, z);
    p.pipe(0x7d8588, [-l / 2, 0.07, 0], [l / 2, 0.07, 0], 0.075, F.Zinc, 12);
    p.pipe(0x111111, [l / 2, 0.07, 0], [l / 2 + 0.004, 0.07, 0], 0.06, F.Plain, 10);
    for (const t of [-0.42, 0.1]) p.pipe(rust, [l * t - 0.02, 0.07, 0], [l * t + 0.02, 0.07, 0], 0.1, F.Rust, 12);
  });
  // Yellow bay lines, worn through by tyres.
  const line = (x0: number, z0: number, x1: number, z1: number) => {
    const long = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(long / 0.36), yaw = -Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      if (noise(x * 3.1 + z * 7.3) > 0.2 && clear(x, z, 0.02)) at(x, z).box(0x8f7636, long / n * (0.7 + noise(i) * 0.3), 0.006, 0.07, x, 0, z, F.Paint, 0, yaw);
    }
  };
  for (const z of [36.95, 39.45, 42.35, 45.2]) { line(33.8, z, 38.4, z); line(39.4, z, 43.9, z); }
  for (const x of [33.8, 39.1, 44.2]) line(x, 36.9, x, 45.2);
  for (let i = 0; i < 9; i++) line(28.9 + i * 0.6, 34.6, 29.5 + i * 0.6, 35.8);
  line(28.6, 34.6, 34.6, 34.6); line(28.6, 35.8, 34.6, 35.8);
  for (let i = 0; i < 6; i++) line(41.6 + i * 0.5, 19.6, 42 + i * 0.5, 20.6);
  const m = at(29, 37);
  for (const [x, z, yaw] of [[31.9, 36.9, 0.5]]) if (clear(x, z, 0.4)) m.at(x, 0.12, z, yaw, () => m.at(0, 0, 0, 0, () => linenSpill(m)));
  function linenSpill(model: typeof m) {
    for (let i = 0; i < 7; i++) model.rock(i % 2 ? 0xb9b5a8 : 0x9c988c, 0.2, 0.05, 0.16, noise(i) - 0.5, -0.1, noise(i * 3) * 0.6 - 0.3, F.Cloth);
  }
}

export const hospital: Site = {
  soils: { wet_asphalt: 0, pale_paving: 3, stained_concrete: 1 },
  base: 0,
  reach: [4, 5, 3.4, 4],
  laid: [0, 0, 0, 1],
  gain: [[0.84, 0.85, 0.86], [0.66, 0.67, 0.68], [1.1, 1.1, 1], 0.95],
  cracks: [1, 1, 0, 0.3],
  ragged: 0.22,
  ease: [0.62, 0.55, 0.34, 0.5],
  damp: 1,
  sky: 0x626d7a,
  skip: /^puddle$/,
  paint(p, map) {
    for (const plot of lawns) p.slab(2, plot);
    // Weathered stained-concrete pad under the waste cradle, broken up so it blends into wet asphalt.
    p.patch(1, 36.2, 20.6, 2.25, 2.15);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, k = noise(i * 5.3 + 1.7);
      p.patch(i % 3 === 0 ? 0 : 1, 36.2 + Math.cos(a) * (1.85 + k * 0.6), 20.6 + Math.sin(a) * (1.85 + k * 0.6), 0.55 + k * 0.45, 0.45 + k * 0.4);
    }
    p.puddle(35.3, 22.4, 1.15, 0.75, 0.3);
    p.puddle(37.9, 19.3, 0.95, 0.65, -0.4);
    p.litter(36.2, 20.6, 2.9, 2.7);
    for (const d of map.decals) if (/puddle/.test(d.image)) p.puddle(d.x / 100, d.y / 100, 1.5, 0.85, d.x);
    for (const [x, z, a, b] of [[18.4, 17.6, 1.6, 0.7], [23.6, 19.6, 1.3, 0.6], [28.8, 18.4, 1.4, 0.6], [22.8, 14.4, 1.5, 0.5], [15.6, 21.6, 1, 0.5], [30.4, 24.6, 1.2, 0.7], [39.6, 24.4, 1.4, 0.8], [36, 31, 1.2, 0.6], [42.4, 33.8, 1.2, 0.6],
      [33, 42.3, 1.2, 0.36], [33.4, 24.2, 1.5, 0.7], [37.8, 27, 1.6, 0.6], [40.8, 21.4, 1.2, 0.7], [31.6, 21.2, 0.9, 0.6], [38.8, 39.4, 1.3, 0.4], [24.4, 30, 0.9, 1.2], [22, 38.6, 1.2, 0.6], [6, 32.4, 1.4, 0.6], [12.8, 32.6, 1.3, 0.6], [9, 21.2, 1.3, 0.5], [10, 42.6, 1.4, 0.6]]) p.puddle(x, z, a, b);
    for (let i = 0; i < 70; i++) p.litter(noise(i * 5.1) * 48, noise(i * 8.3) * 48, 0.5 + noise(i) * 0.8);
  },
  builder(name) {
    switch (name) {
      case 'main_block': return wing('main');
      case 'ward_wing': return wing('ward');
      case 'clinic': return wing('clinic');
      case 'laundry': return wing('laundry');
      case 'ambulance': return van(true);
      case 'triage_tent': return tent(true, 0xd2d0c6);
      case 'oxygen_tank': return oxygen;
      case 'waste_cradle': return cradle;
      case 'planter': return (m, w, d, s) => { planterBox(m, 0, 0, w, d, 0.42, s, 0x8f8a80, 0x8e9a68); for (let i = 0; i < 4; i++) m.at(0, 0.42, 0, 0, () => bush(m, (noise(i + s) - 0.5) * w * 0.4, (noise(i * 3 + s) - 0.5) * d * 0.4, 0.8, i + s * 9, i % 2 ? 0x8e9a68 : 0xa0a064, i % 2 ? Leaf.Oak : Leaf.Shrub)); };
      case 'generator': return genset;
      case 'sandbags': return sandbags;
      case 'jersey_barrier_h': return orange;
      case 'car': return car;
      case 'bus_nine': return bus;
      case 'morgue_trailer': return trailer;
      case 'lamp_post': return lamp;
    }
  },
  dress,
};
