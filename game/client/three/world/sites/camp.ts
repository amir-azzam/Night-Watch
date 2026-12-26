import { Finish as F, Leaf, type Model, noise, sides } from '../model';
import { ammo, barrierBlock, boom, chainFence, fence, fuel, gateArch, gatePost, genset, jeep, jersey, lampMast, radio, sandbags, tent, tower, wire } from '../army';
import { boulder, bush, litter, rough, tree, tuft } from '../nature';
import { coils, sacks, scrap } from '../kit';
import { containers } from '../structures';
import { edges, footings, meadow, scraps } from '../dressing';
import type { Grounds, Site } from '../site';

const gold = [0xcdbf9a, 0xbfae84, 0xa7a27c, 0xd6c8a2], leaves = [0x9a6a36, 0x7d5a34, 0xb08a4a, 0x6b5136];

/** The middle of the lane that winds through the camp from the gate. */
const lane = (z: number) => 23.7 + 1.18 * Math.sin(z * 0.46) - 0.31 * Math.cos(z * 0.94);
const offRoad = (x: number, z: number) => Math.min(Math.abs(x - lane(z)) - 1.4, Math.abs(z - 23.9 - 0.5 * Math.sin(x * 0.4)) - 1.3);

function log(m: Model, x: number, z: number, yaw: number, l: number, r: number) {
  m.at(x, 0, z, yaw, () => {
    m.pipe(0x7b6048, [-l / 2, r * 0.8, 0], [l / 2, r * 0.8, 0], r, F.Bark, 9, 0.8);
    m.pipe(0xb0906a, [l / 2 - 0.01, r * 0.8, 0], [l / 2 + 0.005, r * 0.8, 0], r * 0.76, F.Planks, 9);
  });
}

function dress(g: Grounds) {
  const { at } = g;
  edges(g, 0.35, (m, edge, i, x, z) => {
    const gate = edge === 0 && (i === 8 || i === 9), along = edge === 0 ? i - 8.5 : 9;
    if (!gate) {
      if (edge === 2) m.at(0, 0, 0, 0, () => chainFence(m, 3, 0.8, false));
      else {
        m.at(0, 0, 0, 0, () => chainFence(m, 3, 1.35));
        if (noise(i * 5 + edge) > 0.45) m.at(noise(i) - 0.5, 0, -0.42, 0, () => jersey(m, 1.7, 0.46, 0.58, noise(i * 3 + edge)));
      }
    }
    // Tall pines, with boulders and brush between their feet.
    if (edge !== 2) for (let k = 0; k < 3; k++) {
      const X = (noise(i * 3 + k + edge * 7) - 0.5) * 3, Z = -1.5 - k * 1.7 - noise(i + k * 5) * 1.1;
      if (Math.abs(along) < 1.8 && Math.abs(x + X - lane(-4)) < 2.2) continue;
      m.at(X, 0, Z, i + k, () => tree('mast', 0xc3c08a, 1)(m, 0.7, 0.7, noise(i * 9 + k + edge)));
      if (k < 2) boulder(m, X + 1, Z + 0.6, 0.3 + noise(i * 7 + k) * 0.5, i + k * 3, 0x8d8a7c, F.Boulder);
    }
    for (let k = 0; k < 9; k++) {
      const X = (noise(i * 5 + k * 3) - 0.5) * 3, Z = -0.5 - noise(i * 7 + k) * 3.4;
      if (Math.abs(along) < 1.8 && Math.abs(x + X - lane(-3)) < 1.9) continue;
      if (k < 3) bush(m, X, Z - 0.4, 0.8 + noise(k + i) * 0.4, i * 3 + k, k % 2 ? 0xc99a52 : 0xa3a06a, k === 1 ? Leaf.Oak : Leaf.Shrub);
      else tuft(m, X, Z, 0.7, i * 11 + k, gold[k % 4]);
    }
    litter(m, 0, -1.4, 1.6, 16, i * 5 + edge, leaves);
    if (edge === 2) for (let k = 0; k < 4; k++) tuft(m, k * 0.8 - 1.2, 0.3, 0.7, i * 3 + k, gold[k]);
  });

  const m = at(23.7, -0.6);
  m.at(23.7, 0, -0.75, 0, () => {
    gateArch(m, 6.4, 2.55);
    m.at(2.55, 0, 0.35, 0, () => boom(m));
    for (const i of sides) {
      m.at(i * 2.95, 0, 0.42, i * 0.2, () => jersey(m, 1.3, 0.46, 0.58, 0.1));
      m.at(i * 2.45, 0, -0.75, i * 1.3, () => jersey(m, 1.2, 0.46, 0.58, 0.9));
      // Low sandbag skirts and wire coils tucked along the gate barrier shoulders (outside walkable z > 0.1).
      m.at(i * 3.6, 0, 0.3, i * 0.18, () => sacks(m, 1.15, 0.42, 2, i * 17 + 4, 0xa28c68));
      m.at(i * 4.7, 0, 0.2, i * 0.08, () => coils(m, 1.6, 0.16, 0.15, 0.9, 0x8f887d));
    }
  });
  m.at(17.9, 0, -1.5, 0, () => tower(m, 1.9, 2.5, 0.8));
  m.at(29.6, 0, -1.2, 0, () => ammo(m, 1.1, 0.7, 0.5));
  // Low non-colliding gate yard clutter (strictly <= 0.20 m tall inside walkable bounds).
  for (const [gx, gz, yaw, kind] of [
    [19.2, 1.6, 0.35, 'planks'], [20.6, 4.4, -0.5, 'chips'], [27.9, 2.1, 1.1, 'sacks'],
    [28.8, 5.2, 0.25, 'pallet'], [18.4, 6.4, 0.8, 'rope'], [26.8, 7.6, -0.35, 'chips'],
    [21.4, 8.2, 0.6, 'tins'], [16.9, 3.8, -0.2, 'logs'], [29.4, 3.6, 0.7, 'tins'],
  ] as [number, number, number, 'planks' | 'chips' | 'sacks' | 'pallet' | 'rope' | 'tins' | 'logs'][]) {
    if (g.clear(gx, gz, 0.55)) scrap(at(gx, gz), kind, gx, gz, yaw, gx * 3.1 + gz);
  }
  for (const [sx, sz, yaw] of [[18.6, 0.65, 0.12], [28.4, 0.75, -0.18], [16.6, 1.9, 0.4]]) {
    if (g.clear(sx, sz, 0.45)) at(sx, sz).at(sx, 0, sz, yaw, () => sacks(at(sx, sz), 0.95, 0.34, 1, sx * 7 + sz, 0x9c8764));
  }
  for (const [wx, wz, yaw] of [[16.4, 0.55, 0.1], [30.2, 0.6, -0.08], [17.8, 5.1, 0.55]]) {
    if (g.clear(wx, wz, 0.4)) at(wx, wz).at(wx, 0, wz, yaw, () => coils(at(wx, wz), 1.05, 0.085, 0.085, 0.85, 0x8b8478));
  }
  for (let i = 0; i < 24; i++) {
    const gx = 16.5 + noise(i * 6.7 + 1) * 14.5, gz = 0.6 + noise(i * 4.3 + 2) * 8.6;
    if (!g.clear(gx, gz, 0.2)) continue;
    if (i % 2 === 0) boulder(at(gx, gz), gx, gz, 0.04 + noise(i * 3) * 0.06, i * 5, 0x8b8476);
    else tuft(at(gx, gz), gx, gz, 0.28 + noise(i * 5) * 0.24, i * 7, gold[i % 4], i % 3 ? Leaf.Turf : Leaf.Weed);
  }

  footings(g, { tints: gold, size: 0.5 }, leaves, 1.3);
  meadow(g, 5200, { tints: gold, size: 0.56, tall: Leaf.Grass }, (x, z) => {
    const away = offRoad(x, z);
    return away < 0 ? 0.14 : 0.3 + Math.min(0.17, away * 0.07);
  }, 1);
  scraps(g, ['planks', 'tins', 'canvas', 'rope', 'chips', 'sacks', 'pallet', 'logs', 'lid', 'tools', 'chips', 'ladder', 'papers', 'flags', 'tyre', 'tins'], 260, (x, z) => offRoad(x, z) > 0.2);
  for (let i = 0; i < 90; i++) {
    const x = noise(i * 7.3) * 47, z = noise(i * 4.9) * 47;
    if (!g.clear(x, z, 0.8) || offRoad(x, z) < 0.4) continue;
    if (i % 4 === 0) log(at(x, z), x, z, i * 1.7, 1.1 + noise(i) * 0.8, 0.06);
    else for (let j = 0; j < 5; j++) boulder(at(x, z), x + noise(i + j) * 0.7, z + noise(i * 3 + j) * 0.6, 0.05 + noise(j + i) * 0.08, i + j, 0x8d8878);
  }
  for (let i = 0; i < 70; i++) {
    const x = 1 + noise(i * 4.41) * 46, z = 1 + noise(i * 8.17 + 3) * 46;
    if (!g.clear(x, z, 0.3) || offRoad(x, z) < 0.9) continue;
    for (let k = 0; k < 2; k++) bush(at(x, z), x + k * 0.24, z + (noise(i + k) - 0.5) * 0.3, 0.32 + noise(i * 3 + k) * 0.2, i * 5 + k, [0xf6d462, 0xe0c870, 0xf4c85c][(i + k) % 3], k ? Leaf.Shrub : Leaf.Oak);
  }
  // Cables from the generators to the tents, sunk in the dirt.
  for (const [x0, z0, x1, z1] of [[13.4, 19.9, 9.6, 15.4], [13.4, 19.9, 15, 15.4], [26.4, 29.8, 31, 31.4], [19.8, 17.9, 14, 19.2]]) {
    at(x0, z0).hose(0x2b2825, [[x0, 0.02, z0], [x0 + (x1 - x0) * 0.3, 0.02, z0 + (z1 - z0) * 0.1 + 0.4], [x0 + (x1 - x0) * 0.7, 0.02, z0 + (z1 - z0) * 0.7 - 0.3], [x1, 0.02, z1]], 0.022, F.Plain, 5);
  }
}

export const camp: Site = {
  soils: { grass: 1, mud: 1, gravel: 1 },
  base: 1,
  reach: [3.2, 4.4, 5, 4.2],
  ragged: 0.8,
  damp: 0,
  sky: 0x7d7f8b,
  gain: [1.02, 1.12, 1.14, 1.55],
  ease: [0.36, 0.56, 0.5, 0.4],
  skip: /^(tracks|landing_pad)$/,
  paint(p) {
    // Grass drifts over bare earth. The same noise decides where the tufts stand.
    for (let i = 0; i < 520; i++) {
      const x = noise(i * 3.17) * 60 - 6, z = noise(i * 6.71) * 60 - 6;
      if (rough(x * 0.7 + 3, z * 0.7) < 0.43 && offRoad(x, z) > 0.7) p.patch(0, x, z, 0.5 + noise(i) * 0.8, 0.4 + noise(i * 5) * 0.5);
    }
    for (let i = 0; i < 60; i++) p.patch(2, noise(i * 9.1) * 48, noise(i * 4.3) * 48, 0.5 + noise(i) * 0.9, 0.35 + noise(i * 3) * 0.5);
    // Gravel patches and extra branching tire ruts in the gate yard so the entrance feels lived-in.
    for (const [gx, gz, rx, rz] of [[19.5, 2.4, 1.8, 1.1], [27.8, 2.8, 1.9, 1.2], [20.4, 6.6, 1.6, 1.0], [27.2, 6.2, 1.7, 1.1], [23.6, 1.2, 2.2, 1.0]]) {
      p.patch(2, gx, gz, rx, rz);
      p.litter(gx, gz, Math.max(rx, rz) * 0.7);
    }
    const path = Array.from({ length: 30 }, (_, i): [number, number] => [lane(i * 2 - 5), i * 2 - 5]);
    p.lane(3, path, 2.5);
    p.ruts(path, 0.95, 1);
    p.ruts(path.map(([x, z]) => [x + 0.35 + Math.sin(z) * 0.2, z]), 1, 0.7);
    p.ruts([[23.5, -1], [22.4, 2.2], [20.6, 5.2], [19.5, 8.6]], 0.92, 0.65);
    p.ruts([[24.1, -0.5], [25.8, 2.6], [27.6, 5.4], [28.4, 8.8]], 0.92, 0.6);
    const cross = Array.from({ length: 28 }, (_, i): [number, number] => [i * 2 - 4, 23.9 + 0.5 * Math.sin((i * 2 - 4) * 0.4)]);
    p.lane(3, cross, 2.1);
    p.ruts(cross, 0.95, 0.9);
    p.ruts([[lane(9), 9], [19, 12], [14, 12.6], [8, 12.4]], 0.9, 0.7);
    p.ruts([[lane(9), 9], [28.6, 12.2], [34, 12.6], [41, 12.3]], 0.9, 0.7);
    p.ruts([[lane(40), 40], [28.6, 41.3], [34, 41.2], [41, 41.4]], 0.9, 0.7);
    p.ruts([[lane(40), 40], [19, 41.2], [14, 41.4], [8, 41.2]], 0.9, 0.7);
    for (let i = 0; i < 26; i++) {
      const z = i * 1.9 - 1.6 + noise(i) * 1.2, side = i % 2 ? 0.48 : -0.45;
      p.puddle(lane(z) + side, z, 0.3 + noise(i * 3) * 0.22, 0.5 + noise(i * 7) * 0.5, 0.2);
    }
    for (let i = 0; i < 16; i++) p.puddle(noise(i * 5.3) * 46 + 1, 23.9 + (i % 2 ? 0.5 : -0.5), 0.7 + noise(i) * 0.4, 0.28 + noise(i * 3) * 0.14, 0);
    for (let i = 0; i < 18; i++) p.puddle(noise(i * 11.3) * 46 + 1, noise(i * 7.7) * 46 + 1, 0.5 + noise(i) * 0.4, 0.28 + noise(i * 3) * 0.2, i);
  },
  builder(name) {
    switch (name) {
      case 'gate': return gatePost;
      case 'fence': return fence;
      case 'wire': return wire;
      case 'jeep': return jeep();
      case 'truck': return jeep(true);
      case 'tower': return tower;
      case 'command': return tent(false, 0xaba27a, 1);
      case 'barracks': return tent(false, 0xbcae84);
      case 'infirmary': return tent(true, 0xc6b88e);
      case 'fuel': return fuel;
      case 'ammo': return ammo;
      case 'floodlight': return lampMast;
      case 'sandbags': return sandbags;
      case 'radio': return radio;
      case 'generator': return genset;
      case 'container': return containers(false);
      case 'jersey_barrier_h': return barrierBlock;
    }
  },
  dress,
};
