import { along, black, type Builder, Finish as F, iron, Leaf, type Model, noise, sides, steel, timber } from '../model';
import { barrel, barrow, caseBox, crate, jerrycan, lantern, mesh, pallet, plank, railway, rope, type Scrap, scrap, tarp, timbers, weeds, workbench } from '../kit';
import { boulder, bush, cliff, ivy, litter, mound, rough, tree, tuft } from '../nature';
import { boxcar, shunter, tankCar } from '../rail';
import { bus } from '../vehicles';
import { containers, dim, engineShed, fuelTank, goodsShed, reel, signalTower } from '../structures';
import type { Grounds, Site } from '../site';

const yellow = 0xc79432, rail = 0xc98f2a, straw = [0xd9d0b0, 0xcbb98f, 0xa9ae88, 0xb9a783], fall = [0xb8742c, 0x9a5a26, 0xc79238, 0x7d5a30];
const PIT = { x: 13.5, z: 35, r: 3.3 };

/** Heaps of goods. Each stack in the yard gets another load, so none is a plain pile of boards. */
const loads: Builder[] = [
  // Under canvas, with the sleepers it came with.
  (m, w, d, s) => {
    m.at(-w * 0.2, 0, 0, 0, () => tarp(m, w * 0.6, d, [[-0.2, -0.05, 0.7, 0.6, 0.86], [0.34, 0.1, 0.4, 0.5, 0.6], [0.1, -0.2, 0.9, 0.3, 0.74]], 0x5b6046, 0.05, s));
    m.box(plank, w * 0.56, 0.1, d * 0.86, -w * 0.2, 0, 0, F.Wood);
    rope(m, [-w * 0.44, 0.1, d * 0.4], [w * 0.05, 0.12, d * 0.42], -0.5);
    m.at(w * 0.31, 0, 0, 0, () => timbers(m, w * 0.36, d * 0.6, 0.46, 0, -d * 0.18, s));
    barrel(m, 0.16, 0.48, w * 0.21, 0, d * 0.31, 0x86452f);
    crate(m, 0.36, 0.34, w * 0.39, 0, d * 0.32, 0.3);
  },
  // Sleepers, a barrow of ballast and a drum.
  (m, w, d, s) => {
    timbers(m, w * 0.62, d * 0.8, 0.6, -w * 0.18, -d * 0.08, s);
    barrow(m, w * 0.3, d * 0.1, 1.2);
    barrel(m, 0.15, 0.44, w * 0.21, 0, -d * 0.32, 0x6d706a);
    crate(m, 0.42, 0.36, w * 0.4, 0, -d * 0.3, 0.32);
    m.box(steel, 0.9, 0.022, 0.16, -w * 0.18, 0.62, 0, F.Iron, 0, 0.3);
  },
  // Somebody's bench, with boxes round it.
  (m, w, d, s) => {
    m.at(-w * 0.14, 0, d * 0.18, 0, () => workbench(m, 1.3, 0.56, s));
    crate(m, 0.54, 0.5, w * 0.36, 0, -d * 0.2, 0.46, 0x86694c);
    crate(m, 0.44, 0.4, w * 0.36, 0.47, -d * 0.22, 0.34);
    crate(m, 0.4, 0.34, w * 0.2, 0, -d * 0.28, 0.32, 0x7d4f3a);
    caseBox(m, 0.42, 0.26, w * 0.38, 0, d * 0.3, 0.24);
    m.at(-w * 0.12, 0, -d * 0.3, 0, () => timbers(m, w * 0.5, d * 0.32, 0.4, 0, 0, s));
    barrel(m, 0.15, 0.44, -w * 0.43, 0, -d * 0.1, 0x86452f);
  },
  // Crates on pallets.
  (m, w, d, s) => {
    pallet(m, w * 0.46, d * 0.9, -w * 0.25, 0, 0);
    pallet(m, w * 0.44, d * 0.9, w * 0.25, 0, 0);
    crate(m, 0.62, 0.62, -w * 0.33, 0.08, -d * 0.1, 0.54);
    crate(m, 0.42, 0.46, -w * 0.1, 0.08, -d * 0.14, 0.42, 0x7d4f3a);
    crate(m, 0.5, 0.44, -w * 0.3, 0.63, -d * 0.12, 0.36);
    caseBox(m, 0.46, 0.28, -w * 0.14, 0.08, d * 0.27, 0.22);
    m.at(w * 0.25, 0.07, 0, 0, () => tarp(m, w * 0.42, d * 0.88, [[-0.1, -0.1, 0.4, 0.5, 0.62], [0.24, 0.12, 0.26, 0.34, 0.42]], 0x6b5f49, 0, s));
    jerrycan(m, -w * 0.4, 0.08, d * 0.3, 0x7f3427, 0.4);
  },
  // Sleepers beside spools of wire and a lamp.
  (m, w, d, s) => {
    timbers(m, w * 0.6, d * 0.46, 0.75, -w * 0.18, -d * 0.24, s);
    timbers(m, w * 0.56, d * 0.36, 0.3, -w * 0.19, d * 0.27, s + 3, 0x7a6650);
    crate(m, 0.48, 0.46, w * 0.34, 0, -d * 0.18, 0.42);
    lantern(m, w * 0.34, 0.43, -d * 0.16, 1);
    barrel(m, 0.17, 0.5, w * 0.26, 0, d * 0.27, 0x57707a);
    m.post(0x3b3835, 0.13, 0.16, w * 0.42, 0, d * 0.3, F.Plain, 12);
  },
];

const craneLeg: Builder = (m, w, d) => {
  m.box(0x8b8378, w, 0.34, d, 0, 0, 0, F.Concrete);
  const r = w * 0.3, h = 3.75;
  for (const i of sides) for (const j of sides) m.box(yellow, 0.09, h, 0.09, i * r, 0.32, j * r);
  for (let k = 0; k < 6; k++) {
    const y = 0.4 + k * 0.6;
    for (const i of sides) {
      m.beam(yellow, [-r * (k % 2 ? 1 : -1), y, i * r], [r * (k % 2 ? 1 : -1), y + 0.58, i * r], 0.035, 0.03, F.Paint);
      m.beam(yellow, [i * r, y, -r * (k % 2 ? 1 : -1)], [i * r, y + 0.58, r * (k % 2 ? 1 : -1)], 0.035, 0.03, F.Paint);
    }
  }
  for (let k = 0; k < 4; k++) m.box(k % 2 ? 0xd9d2bf : 0x2b2a28, w * 0.98, 0.085, 0.02, 0, 0.0 + k * 0.085, d / 2 - 0.008);
};

const waterTower: Builder = (m, w, d) => {
  const r = w * 0.4, base = 1.55;
  for (const i of sides) for (const j of sides) {
    m.box(0x86796a, 0.26, 0.14, 0.26, i * r, 0, j * r, F.Concrete);
    m.box(timber, 0.14, base, 0.14, i * r, 0.1, j * r, F.Wood);
  }
  for (const i of sides) for (const j of sides) {
    m.beam(timber, [-r * i, 0.2, j * r], [r * i, base - 0.1, j * r], 0.07, 0.05);
    m.beam(timber, [j * r, 0.2, -r * i], [j * r, base - 0.1, r * i], 0.07, 0.05);
  }
  for (let k = 0; k < 7; k++) m.box(plank, w * 0.98, 0.07, d / 7 - 0.02, 0, base, (k - 3) * d / 7, F.Wood);
  m.post(0x8a705a, w * 0.46, 1.25, 0, base + 0.07, 0, F.Planks, 22, 0.95);
  for (const y of [0.12, 0.42, 0.78, 1.12]) m.post(0x55453b, w * (0.468 - y * 0.017), 0.035, 0, base + 0.07 + y, 0, F.Rust, 22);
  m.post(0x80766a, w * 0.52, 0.46, 0, base + 1.32, 0, F.Roof, 22, 0.08);
  m.post(iron, 0.05, 0.2, 0, base + 1.74, 0);
  m.pipe(0x6c4a39, [w * 0.18, base + 0.2, w * 0.42], [w * 0.18, base - 0.1, w * 0.49], 0.07, F.Rust, 9);
  m.pipe(0x6c4a39, [w * 0.18, base - 0.1, w * 0.49], [w * 0.18, 0.62, w * 0.49], 0.055, F.Rust, 9);
  for (const i of sides) m.pipe(steel, [-w * 0.2 + i * 0.1, 0, w * 0.47], [-w * 0.2 + i * 0.1, base + 1.3, w * 0.47], 0.013, F.Iron, 4);
  for (let k = 0; k < 13; k++) m.box(steel, 0.2, 0.014, 0.02, -w * 0.2, 0.18 + k * 0.2, w * 0.47, F.Iron);
};

const mast: Builder = (m, w, d) => {
  m.box(0x8b8378, w, 0.24, d, 0, 0, 0, F.Concrete);
  m.post(0x5c574f, 0.075, 0.5, 0, 0.2, 0, F.Paint, 10, 0.75);
  m.post(0x5c574f, 0.052, 2.9, 0, 0.6, 0, F.Paint, 9, 0.8);
  m.box(0x6d6a60, 0.16, 0.24, 0.11, 0, 0.72, 0.08);
  m.hose(black, [[0, 0.72, 0.1], [0.03, 0.4, 0.13], [0.09, 0.2, 0.12]], 0.013);
  m.box(iron, 0.94, 0.05, 0.05, 0, 3.4, 0, F.Iron);
  for (const i of sides) {
    m.box(0x3a3a38, 0.32, 0.22, 0.13, i * 0.29, 3.18, 0.07, F.Iron, 0.5);
    m.box(0xffc988, 0.27, 0.17, 0.02, i * 0.29, 3.18, 0.145, F.Bulb, 0.5);
    m.beam(iron, [0, 3.1, 0], [i * 0.3, 3.4, 0], 0.025, 0.025, F.Iron);
  }
  m.light(0, 3.2, 0.25, 0xffc27a, 1.6);
};

/** The blocked tunnel. Its mouth is turned toward the camera, or only its edge would show. */
const portal: Builder = (m, w, d, s) => {
  const turn = -0.56, r = 1.2, spring = 0.95, rock = 0x877c70;
  m.at(-w * 0.03, 0, d * 0.17, turn, () => {
    // Local z looks out of the tunnel.
    m.box(0x120d0c, r * 2.1, 2.5, 0.1, 0, 0, -1.5, F.Plain);
    for (const i of sides) m.box(0x3a322d, 0.12, spring + 0.5, 1.5, i * r, 0, -0.75, F.Masonry);
    for (let i = 0; i < 15; i++) {
      const a = (i + 0.5) * Math.PI / 15, wide = Math.PI * r / 15;
      m.box(0x241d1a, 0.1, wide * 1.1, 1.5, Math.cos(a) * r, spring + Math.sin(a) * r - wide / 2, -0.75, F.Masonry, 0, 0, a);
      const stones = i % 2 ? 0x9c9184 : 0x8a7f72, out = r + 0.2;
      m.box(dim(stones, 0.92 + noise(i) * 0.2), 0.4, Math.PI * out / 15 * 0.97, 0.5, Math.cos(a) * out, spring + Math.sin(a) * out - Math.PI * out / 30, 0.02, F.Rock, 0, 0, a);
      const far = r + 0.55;
      m.box(dim(0x857a6d, 0.86 + noise(i + 9) * 0.22), 0.3, Math.PI * far / 15 * 0.95, 0.4, Math.cos(a) * far, spring + Math.sin(a) * far - Math.PI * far / 30, -0.06, F.Rock, 0, 0, a);
    }
    m.box(0xb0a392, 0.42, 0.62, 0.6, 0, spring + r - 0.02, 0.04, F.Rock);
    for (const i of sides) for (let j = 0; j < 4; j++) {
      m.box(dim(0x968b7e, 0.9 + noise(i * 3 + j) * 0.2), 0.48 + (j % 2) * 0.12, spring / 4 * 0.96, 0.54, i * (r + 0.24), j * spring / 4, 0.02, F.Rock);
      // Wing walls step down on both sides.
      m.box(dim(0x857a6d, 0.88 + noise(i + j * 5) * 0.2), 0.62, 0.36, 0.44, i * (r + 0.78), j * 0.38, -0.1, F.Rock);
    }
    // The fall: big blocks in front, small ones above, and the red glow behind them all.
    m.rock(0xe04a34, 0.62, 0.5, 0.2, 0.42, 1.28, -1.02, F.Bulb);
    m.rock(0xb43224, 0.5, 0.42, 0.2, -0.4, 0.92, -1.1, F.Bulb);
    for (let i = 0; i < 30; i++) {
      const row = i / 30, x = (noise(i * 3 + 5) - 0.5) * 2.1, y = noise(i + 11) * (1.25 - Math.abs(x) * 0.25) * (1 - row * 0.4), size = 0.2 + noise(i * 7) * 0.26;
      m.rock(dim(rock, 0.72 + noise(i * 5) * 0.4), size, size * 0.86, size, x, y * 0.86, -0.72 + (1 - y) * 0.42 + noise(i) * 0.12);
    }
    for (let i = 0; i < 9; i++) m.rock(0xc8412f, 0.05, 0.1, 0.05, (noise(i + 60) - 0.5) * 1.7, 0.3 + noise(i + 70) * 1.1, -0.42 - noise(i) * 0.2, F.Bulb);
    m.light(0.1, 1.05, -0.3, 0xff4a35, 2.1);
    ivy(m, -r * 0.72, spring + r + 0.6, 0.3, 1.2, 1.5, s, 0xcfd0a0);
    ivy(m, r * 0.98, spring + r + 0.42, 0.3, 1.1, 1.7, s + 5, 0xd8c890);
  });
  // The hill it runs into rises behind the arch, and loose blocks lie on both sides of the mouth.
  const face = (x: number, z: number) => (z - d * 0.17) * Math.cos(turn) + (x + w * 0.03) * Math.sin(turn);
  cliff(m, -w / 2 + 0.02, w / 2 - 0.02, -d / 2 + 0.02, d * 0.42, 0.22, rock, (x, z) => {
    const back = -face(x, z) - 0.3, across = Math.abs((x + w * 0.03) * Math.cos(turn) - (z - d * 0.17) * Math.sin(turn));
    const rise = Math.min(1, Math.max(0, back) * 1.5) * (1.5 + (x / w + 0.5) * 1.6 + rough(x + 40, z) * 1.1);
    const tunnel = across < r + 0.24 && back < 1.35 ? 0 : 1;
    return tunnel * rise * (0.86 + 0.14 * Math.min(1, (d / 2 + z) * 1.4)) - 0.05;
  });
  for (let i = 0; i < 34; i++) {
    const x = (noise(i * 3.3 + 1) - 0.5) * w, z = (noise(i * 7.1 + 2) - 0.5) * d, f = face(x, z);
    if (f < -0.25 || Math.abs((x + w * 0.03) * Math.cos(turn) - (z - d * 0.17) * Math.sin(turn)) < r * 0.9 && f < 1.1) continue;
    const size = 0.2 + noise(i * 5) * 0.34 * (x > 0 ? 1.4 : 0.9);
    m.rock(dim(rock, 0.8 + noise(i * 9) * 0.3), size, size * 0.8, size * 0.9, Math.max(-w / 2 + size, Math.min(w / 2 - size, x)), size * 0.3, Math.max(-d / 2 + size, Math.min(d / 2 - size, z)));
  }
  for (let i = 0; i < 16; i++) {
    const x = (noise(i * 5 + 8) - 0.1) * w * 0.5, z = (noise(i * 3 + 4) - 0.5) * d * 0.84;
    if (face(x, z) > -0.2) continue;
    m.at(0, 1.4 + noise(i * 3) * 0.7, 0, 0, () => bush(m, x, z, 0.8, i + 3, 0xa9a066));
    m.leaf(Leaf.Oak, x, 1.5 + noise(i) * 0.9, z, 1.3, 1, noise(i) - 0.5, -0.5, 0xd4b26a, true);
  }
};

/**
 * The turntable is the boss arena, so nothing of it may rise above the ground. The pit is deep, and
 * the bridge, its railing and the booth all stand inside it under an open steel grid.
 */
export function turntable(m: Model) {
  const r = PIT.r, floor = -1.5, n = 48;
  m.sheet(0xa3978a, 16, 16, r * 2, r * 2, (u, v) => [(u - 0.5) * r * 2.05, floor, (v - 0.5) * r * 2.05], F.Tar);
  // Rain that never drained.
  for (const [x, z, a, b] of [[-1.3, -1.5, 0.8, 0.5], [1.5, 1.2, 0.9, 0.5], [0.4, -2.2, 0.6, 0.3], [-1.9, 1.3, 0.5, 0.6], [2.2, -0.9, 0.4, 0.5]]) {
    const at = (t: number): [number, number, number] => [x + Math.cos(t) * a * (0.8 + noise(t * 3 + x) * 0.4), floor + 0.012, z + Math.sin(t) * b * (0.8 + noise(t * 5 + z) * 0.4)];
    for (let i = 0; i < 12; i++) m.quad(0x6d6a70, [x, floor + 0.012, z], at((i + 1) * 0.5236), at(i * 0.5236), at(i * 0.5236), F.Glass);
  }
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, arc = Math.PI * 2 * r / n;
    m.at(0, 0, 0, a, () => {
      m.box(dim(0xa89a89, 0.9 + noise(i) * 0.16), arc * 1.03, 1.52, 0.16, 0, floor, r - 0.02, F.Concrete);
      m.box(dim(0xb8ab99, 0.92 + noise(i * 3) * 0.14), arc * 0.985, 0.05, 0.36, 0, -0.018, r + 0.11, F.Tar);
      // The lip is painted in warning colours, and the walk round it is laid with boards.
      m.box(i % 2 ? 0xb8862a : 0x3a3733, arc * 1.0, 0.052, 0.1, 0, -0.018, r - 0.02, F.Plain);
      m.box(dim(0x8a745c, 0.8 + noise(i * 7) * 0.4), arc * 1.06, 0.03, 0.5, 0, 0, r + 0.56, F.Planks);
      if (i % 4 === 1) m.box(0x5f554b, 0.05, 0.038, 0.62, 0, 0.008, r + 0.56, F.Rust);
      m.box(0x6b4a3a, arc * 1.02, 0.05, 0.05, 0, floor + 0.05, r - 0.62, F.Rust);
      // A ledge runs round the wall, with a yellow rail whose top is level with the ground.
      m.box(0x6f675d, arc * 1.02, 0.035, 0.34, 0, -0.62, r - 0.28, F.Iron);
      m.box(rail, arc * 1.02, 0.036, 0.036, 0, -0.045, r - 0.44, F.Plain);
      m.box(rail, arc * 1.02, 0.026, 0.026, 0, -0.32, r - 0.44, F.Plain);
      if (i % 2 === 0) m.box(rail, 0.032, 0.6, 0.032, 0, -0.62, r - 0.44, F.Plain);
      if (i % 4 === 0) m.beam(0x5c4c42, [0, -0.63, r - 0.14], [0, -0.95, r - 0.04], 0.04, 0.04, F.Rust);
      if (i % 6 === 0) {
        m.box(0x8a4433, 0.1, 0.07, r * 0.8, 0, floor, r * 0.46, F.Paint);
        for (let k = 0; k < 5; k++) m.post(0x59402f, 0.018, 0.02, 0.03, floor + 0.07, r * (0.14 + k * 0.16), F.Rust, 5);
      }
      if (i % 8 === 3) for (let k = 0; k < 5; k++) m.box(steel, 0.2, 0.016, 0.025, 0, -1.4 + k * 0.17, r - 0.12, F.Iron);
    });
  }
  m.post(0x8a4433, 0.62, 0.07, 0, floor, 0, F.Paint, 20);
  m.post(iron, 0.32, 0.62, 0, floor, 0, F.Iron, 16);
  m.at(0, 0, 0, 0.44, () => {
    const deck = -0.66, half = r * 0.9;
    for (const i of sides) {
      m.box(0x5a6a70, half * 2, 0.36, 0.09, 0, deck - 0.36, i * 0.58, F.Paint);
      for (let k = -7; k <= 7; k++) m.box(0x4d5b61, 0.035, 0.36, 0.12, k * half / 7.4, deck - 0.36, i * 0.59, F.Iron);
      m.box(0x6b4a3a, half * 2, 0.04, 0.16, 0, deck - 0.03, i * 0.58, F.Rust);
      m.box(steel, half * 2, 0.05, 0.045, 0, deck + 0.05, i * 0.3, F.Iron);
      m.box(rail, half * 2, 0.042, 0.042, 0, -0.05, i * 0.72, F.Plain);
      m.box(rail, half * 2, 0.03, 0.03, 0, -0.32, i * 0.72, F.Plain);
      for (let k = -8; k <= 8; k++) m.box(rail, 0.036, 0.62, 0.036, k * half / 8, deck, i * 0.72, F.Plain);
      m.box(0x8f8371, half * 2, 0.025, 0.2, 0, deck + 0.02, i * 0.62, F.Iron);
    }
    for (let k = -15; k <= 15; k++) m.box(0x7a654f, 0.13, 0.07, 1.08, k * half / 15.6, deck - 0.02, 0, F.Wood);
    // The control booth, with lit windows and a flat rusty roof just under the grid.
    m.at(-half * 0.56, deck + 0.04, -0.02, 0, () => {
      m.box(0x64767c, 0.66, 0.26, 0.62, 0, 0, 0, F.Paint);
      m.box(0xd99a52, 0.61, 0.24, 0.57, 0, 0.25, 0, F.Blinds);
      for (const i of sides) for (const j of [-1, 0, 1]) {
        m.box(0x55666c, 0.045, 0.26, 0.045, j * 0.3, 0.24, i * 0.29);
        m.box(0x55666c, 0.045, 0.26, 0.045, i * 0.31, 0.24, j * 0.27);
      }
      m.box(0x86654f, 0.78, 0.045, 0.74, 0, 0.5, 0, F.Roof);
      m.post(iron, 0.05, 0.04, 0.18, 0.54, 0.1, F.Iron, 7);
      m.light(0, 0.36, 0.36, 0xffa94e, 0.6);
    });
    m.box(0x5a5048, 0.4, 0.3, 0.5, half * 0.84, deck + 0.04, 0, F.Iron);
    m.pipe(iron, [half * 0.84, deck + 0.24, -0.3], [half * 0.84, deck + 0.24, 0.3], 0.1, F.Iron, 12);
  });
  for (let i = 0; i < 7; i++) weeds(m, Math.cos(i * 0.9) * r * 0.86, Math.sin(i * 0.9) * r * 0.86, 0.01, 0.01, 0, i, straw);
  // The grid people walk on: thin bars, dark enough to carry feet and open enough to see through.
  const step = 0.47, bars = Math.floor(r / step);
  for (let i = -bars; i <= bars; i++) {
    const t = i * step, long = 2 * Math.sqrt(r * r - t * t) - 0.04;
    m.box(0x4a443d, 0.012, 0.014, long, t, -0.02, 0, F.Plain);
    m.box(0x4a443d, long, 0.014, 0.012, 0, -0.022, t, F.Plain);
  }
}

/** Fifty hard hats laid in rows for the crew that did not come out. */
function hats(m: Model, x: number, z: number) {
  for (let j = 0; j < 5; j++) for (let i = 0; i < 10; i++) {
    const X = x + (i - 4.5) * 0.3 + noise(i + j * 9) * 0.03, Z = z + (j - 2) * 0.24 + noise(i * 3 + j) * 0.03, c = noise(i * 7 + j) > 0.85 ? 0xc4bfae : 0xd29b23;
    m.post(c, 0.105, 0.014, X, 0.004, Z, F.Plain, 12, 0.94);
    m.post(c, 0.083, 0.055, X, 0.016, Z, F.Plain, 12, 0.74);
    m.post(c, 0.061, 0.022, X, 0.071, Z, F.Plain, 12, 0.3);
    m.box(dim(c, 0.82), 0.016, 0.012, 0.12, X, 0.086, Z, F.Plain);
  }
  for (let i = 0; i < 5; i++) {
    m.post(0xd8ccb0, 0.025, 0.05 + noise(i) * 0.04, x - 1.72 + i * 0.07, 0, z - 0.35 + noise(i * 3) * 0.3, F.Plain, 7);
    m.light(x - 1.72 + i * 0.07, 0.12, z - 0.35 + noise(i * 3) * 0.3, 0xffa84c, 0.16);
  }
}

const hill = (x: number, z: number) => {
  const run = Math.max(0, x - 48.1), mass = rough(x * 0.9, z * 0.9);
  return Math.min(1, run * (0.9 + mass)) * (0.9 + mass * 2.3) + run * 0.24 + (Math.round(mass * 7) / 7 - mass) * 0.9 - 0.06;
};

function perimeter({ map, at }: Grounds) {
  // A chain link fence on every side, just past the edge that stops people.
  const post = 0x716b60;
  for (let edge = 0; edge < 4; edge++) for (let i = 0; i < 16; i++) {
    const a = edge * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), p = i * 3 - 22.5;
    const x = 24 + c * p - s * 24.22, z = 24 - s * p - c * 24.22, m = at(x, z);
    if (edge !== 3) m.at(x, 0, z, a, () => {
      const h = edge === 2 ? 0.8 : 1.35;
      for (const j of sides) m.post(post, 0.035, h + 0.06, j * 1.48, 0, 0, F.Rust, 6);
      m.pipe(post, [-1.5, h, 0], [1.5, h, 0], 0.02, F.Rust, 5);
      m.pipe(post, [-1.5, 0.08, 0], [1.5, 0.08, 0], 0.014, F.Rust, 4);
      m.at(0, 0, 0, 0, () => mesh(m, 2.96, h - 0.08, 0.08, 0.19));
      weeds(m, 0, -0.35, 3, 0.8, 12, i + edge * 40, straw, 0.6);
      weeds(m, 0, 0.2, 3, 0.2, 4, i + edge * 47, straw, 0.4);
      if (noise(i * 3 + edge) > 0.35) bush(m, noise(i + edge) * 2 - 1, -0.9, 1.1, i + edge * 9, i % 2 ? 0xe0a648 : 0xb8a45c, i % 3 ? Leaf.Oak : Leaf.Shrub);
      litter(m, 0, 0.7, 1.4, 14, i * 3 + edge * 50, fall);
    });
    if (edge === 0) {
      if (i % 2 === 0) m.at(x + 1.1, 0, -1.7, 0, () => (i % 6 === 4 ? tankCar : boxcar)(m, 4.2, 1.3, noise(i * 7 + 2)));
      if (noise(i * 11) > 0.3) m.at(x + noise(i) * 2, 0, -3.8 - noise(i * 3) * 2, i, () => tree('oak', i % 3 ? 0xe6a94a : 0xcdb866, 1.15)(m, 0.5, 0.5, noise(i * 5)));
    } else if (edge === 1) {
      if (i % 2) m.at(-1.9 - noise(i) * 1.8, 0, z + noise(i * 3), i, () => tree('oak', i % 4 === 1 ? 0xe8a23e : 0xd2b45e, 1.1)(m, 0.5, 0.5, noise(i * 9)));
    } else if (edge === 3) {
      if (noise(i * 7) > 0.35) m.at(50.4 + noise(i * 3) * 2, 2.5, z + noise(i), i, () => tree('oak', i % 3 ? 0xe6b45e : 0xb5ac62, 0.95)(m, 0.5, 0.5, noise(i * 4)));
      for (let k = 0; k < 3; k++) {
        const X = 48.5 + noise(i * 5 + k) * 1.6, Z = z - 1.2 + k * 0.9;
        m.at(0, hill(X, Z) - 0.12, 0, 0, () => bush(m, X, Z, 0.9 + noise(k + i) * 0.4, i + k, k % 2 ? 0xc8b064 : 0x9aa06a));
        const size = 0.24 + noise(i * 11 + k) * 0.4;
        m.rock(dim(0x877c70, 0.8 + noise(i + k) * 0.3), size, size * 0.8, size, 48.3 + size * 0.6, size * 0.25, Z + noise(k * 3 + i));
      }
    }
  }
  // The hill that the tunnel runs into fills the whole east side.
  for (let z = -4; z < 52; z += 8) cliff(at(49, z + 4), 48.06, 55, z, z + 8, 0.32, 0x776d63, hill);
  // A siding behind the north fence.
  railway(at, -3, 51, -1.7, 0.68, 5);
  for (const line of map.tracks ?? []) for (const [x0, z0, x1] of line.lines) {
    railway(at, x0 / 100 - (x0 ? 0 : 3), x1 > 4400 && z0 < 2000 ? 48.4 : x1 / 100, z0 / 100, line.gauge / 100, z0);
  }
}

function dress(g: Grounds) {
  const { map, at, clear } = g;
  perimeter(g);
  at(PIT.x, PIT.z).at(PIT.x, 0, PIT.z, 0, () => turntable(at(PIT.x, PIT.z)));
  hats(at(42.6, 28.3), 42.6, 28.3);
  // Boards across the running line, let in between the rails.
  for (const p of map.decals) {
    if (!p.image.includes('board_crossing')) continue;
    const x = p.x / 100, z = p.y / 100, m = at(x, z);
    for (const [from, to] of [[-1.05, -0.4], [-0.27, 0.27], [0.4, 1.05]]) for (let i = 0; i < 9; i++) {
      m.box(dim(0x8c7258, 0.85 + noise(i * 3 + from) * 0.3), 0.215, 0.045, to - from, x + (i - 4) * 0.23, 0.035, z + (from + to) / 2, F.Wood, 0, (noise(i + to) - 0.5) * 0.03);
    }
  }
  for (const p of map.decals) if (p.image.includes('cinder_heap')) mound(at(p.x / 100, p.y / 100), p.x / 100, p.y / 100, 0.95, 0.66, 0.13, 0x3f3b39, p.x);
  // Chalk marks from the last shift: the table's axis and the way it turns.
  const mark = at(20.4, 36.9);
  for (let i = 0; i < 40; i++) if (noise(i * 3) > 0.16) {
    const a = i / 40 * 6.283;
    mark.box(0xb9b2a6, 0.022, 0.004, 0.1, 20.4 + Math.cos(a) * 0.72, 0.004, 36.9 + Math.sin(a) * 0.72, F.Plain, 0, -a);
  }
  for (const [x, z, l, a] of [[20.4, 36.9, 1.7, 0.4], [20.4, 36.9, 1.6, 1.95], [21.65, 36.5, 0.9, 0.35], [22.02, 36.42, 0.2, 1.1], [21.98, 36.3, 0.2, -0.4]]) mark.box(0xb9b2a6, l, 0.004, 0.02, x, 0.004, z, F.Plain, 0, a);

  // Plants gather where wheels and feet do not go: along rails, slab joints and the foot of things.
  for (const line of map.tracks ?? []) for (const [x0, z0, x1] of line.lines) for (let x = x0 / 100; x < x1 / 100; x += 0.62) {
    const k = noise(x * 3 + z0), z = z0 / 100 + (k > 0.5 ? 1 : -1) * (0.78 + noise(x * 7) * 0.5);
    if (k < 0.24 || k > 0.8) tuft(at(x, z), x + k, z, 0.38 + noise(x * 5) * 0.36, x + z0, straw[Math.floor(noise(x) * 4)], noise(x * 9) > 0.8 ? Leaf.Weed : Leaf.Turf);
  }
  for (const p of map.props) {
    if (!p.collide) continue;
    const [cx, cz, w, d] = p.collide.map((v) => v / 100), n = Math.round((w + d) * 2.4);
    for (let i = 0; i < n; i++) {
      const k = noise(i * 3 + p.x), side = Math.floor(noise(i * 7 + p.y) * 4);
      const x = side < 2 ? cx + k * w : cx + (side === 2 ? -0.07 : w + 0.07), z = side < 2 ? cz + (side ? d + 0.05 : -0.05) : cz + k * d;
      if (noise(i + p.x) > 0.4) tuft(at(x, z), x, z, 0.34 + noise(i * 5) * 0.34, i + p.x, straw[i % 4], i % 6 === 0 ? Leaf.Weed : Leaf.Turf);
    }
    litter(at(cx, cz), cx + w / 2, cz + d + 0.2, Math.max(0.7, w * 0.55), Math.round(6 + w * 3), p.x + p.y, fall);
  }
  for (let i = 0; i < 460; i++) {
    const x = noise(i * 8.751) * 48, z = noise(i * 2.393) * 48;
    if (!clear(x, z, 0.2) || Math.hypot(x - PIT.x, z - PIT.z) < PIT.r + 0.3 || (Math.abs(x - 42.6) < 2 && Math.abs(z - 28.3) < 1)) continue;
    const m = at(x, z), k = noise(i * 24), slab = z > 27 && z < 46 && x > 5 && x < 46;
    // On the concrete they root in the joints.
    const X = slab && i % 2 ? Math.round(x / 3) * 3 : x, Z = slab && i % 2 === 0 ? Math.round(z / 3) * 3 : z;
    for (let j = 0; j < (slab ? 2 : 4); j++) tuft(m, X + (noise(i + j) - 0.5) * (slab ? 0.3 : 1), Z + (noise(i * 3 + j) - 0.5) * (slab ? 0.3 : 0.8), 0.42 + k * 0.4, i + j * 5, straw[(i + j) % 4], (i + j) % 7 === 0 ? Leaf.Weed : Leaf.Turf);
    if (i % 3 === 0) litter(m, X, Z, 0.9, 12, i, fall);
    if (i % 5 === 0 && !slab) for (let j = 0; j < 4; j++) boulder(m, x + noise(i + j) * 0.7, z + noise(i * 3 + j) * 0.6, 0.05 + noise(j + i) * 0.07, i + j, 0x8a7d6e, F.Rock);
  }
  // What a yard leaves lying about, mostly along the edges of the ways through it.
  // Autumn brush: at the corners of what stands in the yard, and in the ballast nobody walks.
  const gold = [0xffda5e, 0xffcc50, 0xf0d474];
  const brush = (x: number, z: number, size: number, i: number) => {
    if (!clear(x, z, 0.02) || Math.hypot(x - PIT.x, z - PIT.z) < PIT.r + 0.7) return;
    for (let k = 0; k < 3; k++) bush(at(x, z), x + (noise(i + k * 5) - 0.5) * 0.6, z + (noise(i * 3 + k) - 0.5) * 0.4, size * (0.7 + noise(i * 7 + k) * 0.5), i + k * 13, gold[(i + k) % 3], k === 1 ? Leaf.Shrub : Leaf.Oak);
    litter(at(x, z), x, z, 0.8, 8, i, fall);
  };
  map.props.forEach((p, i) => {
    if (!p.collide || noise(i * 5.3) < 0.42) return;
    const [x, z, w, d] = p.collide.map((v) => v / 100), side = noise(i * 9.1) > 0.5;
    brush(side ? x - 0.22 : x + w + 0.22, z + d * (0.15 + noise(i) * 0.5), 0.5, i);
  });
  for (let i = 0; i < 46; i++) brush(1 + noise(i * 6.13) * 46, 1 + noise(i * 2.71 + 4) * (i % 3 ? 26 : 46), 0.42, i + 90);
  const kinds: Scrap[] = ['wheel', 'planks', 'coal', 'rails', 'tools', 'canvas', 'bricks', 'pallet', 'chips', 'pipes', 'ladder', 'rope', 'lid', 'sacks', 'flags', 'coal', 'sheets', 'wheel', 'papers', 'tins', 'planks', 'tyre'];
  const taken: [number, number][] = [];
  let n = 0;
  for (let i = 0; i < 380; i++) {
    const x = 1 + noise(i * 5.17 + 3) * 46, z = 1 + noise(i * 3.71 + 8) * 46;
    if (!clear(x, z, 0.75) || taken.some(([a, b]) => Math.hypot(a - x, b - z) < 1.7) || Math.hypot(x - PIT.x, z - PIT.z) < PIT.r + 1 || Math.abs(x - 42.6) < 2.6 && Math.abs(z - 28.3) < 1.4) continue;
    taken.push([x, z]);
    scrap(at(x, z), kinds[n++ % kinds.length], x, z, noise(i) * 6.28, i);
  }
  // Rails out of the engine shed, through the slab, to a pair of worn stop blocks.
  for (const [x, z0, z1] of [[34.95, 37.75, 46.6], [23, 11.2, 14.6]]) at(x, (z0 + z1) / 2).at(x, 0, z1, Math.PI / 2, () => railway(() => at(x, (z0 + z1) / 2), 0, z1 - z0, 0, 0.68, x));
  // Boards laid end to end where the crew walked.
  for (const [x0, z0, x1, z1] of [[24, 21.4, 24.2, 27.8], [31, 25.4, 32, 30.6], [16.6, 26, 15.2, 31]]) for (let i = 0; i < 12; i++) {
    const t = (i + 0.5) / 12, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, k = noise(i * 7 + x0);
    if (k > 0.14 && Math.abs(z - 24) > 1 && Math.abs(z - 29.8) > 0.9) at(x, z).box(dim(0x8c7258, 0.75 + k * 0.4), 0.8, 0.03, 0.2, x + (k - 0.5) * 0.12, 0, z, F.Wood, 0, (k - 0.5) * 0.24);
  }
  const hose = at(30, 31.4);
  hose.hose(0x33312f, [[31.9, 0.03, 32], [31, 0.03, 32.5], [29.6, 0.03, 31.9], [28.7, 0.03, 31], [28, 0.03, 30.6]], 0.03, F.Plain, 6);
  at(23, 41).hose(0x3a3734, [[21.7, 0.02, 40.8], [22.6, 0.02, 41.4], [23.8, 0.02, 41.2], [24.6, 0.02, 41.9], [25.4, 0.02, 42]], 0.024, F.Plain, 5);
  // The gantry over the container row, with its trolley and hook.
  g.over({ x0: 3680, x1: 4270, y0: 3930, y1: 4470 }, 330, 39.75, 42, (m) => {
    for (const x of [37, 42.5]) {
      m.box(yellow, 0.3, 0.3, 5.4, x, 4.02, 42);
      for (let k = 0; k < 12; k++) m.box(dim(yellow, 0.8), 0.32, 0.26, 0.03, x, 4.04, 39.5 + k * 0.45);
    }
    for (const z of [41.7, 42.3]) m.box(yellow, 5.8, 0.34, 0.16, 39.75, 4.3, z);
    m.box(0x5d5a52, 0.7, 0.34, 0.8, 39.2, 4.62, 42, F.Iron);
    m.box(0x8c3b2b, 0.4, 0.22, 0.4, 39.2, 4.96, 42);
  });
}

export const railyard: Site = {
  soils: { track_ballast: 1, cinder_dirt: 1, oil_concrete: 2 },
  base: 1,
  reach: [3.4, 4.6, 5.6, 4.2],
  ragged: 0.34,
  ease: [0.36, 0.58, 0.72, 0.46],
  gain: [1, 1.02, [1.14, 1.05, 0.98], 1],
  cracks: [0, 0.2, 0.62, 0.1],
  slabs: 3,
  damp: 0,
  sky: 0x8d7d86,
  skip: /^(board_crossing|hard_hats|cinder_heap)$/,
  paint(p, map) {
    for (const line of map.tracks ?? []) for (const [x0, z0, x1] of line.lines) p.lane(0, [[x0 / 100 - 4, z0 / 100], [Math.min(49, x1 / 100 + 0.6), z0 / 100]], 1.75);
    p.lane(0, [[-4, -1.7], [52, -1.7]], 1.8);
    for (const [x, z, r] of [[6, 21, 1.6], [16.4, 22, 1.9], [27, 20.4, 1.7], [34, 19, 2.1], [44, 21, 1.5], [8, 26.4, 1.8], [30, 26, 1.4], [38, 26.6, 1.6], [20, 5.4, 2.2], [38, 5, 2], [3, 14, 1.8], [44, 14, 2]]) p.patch(3, x, z, r, r * 0.62);
    p.ruts([[-2, 21.6], [6, 21], [14, 21.8], [22, 21], [31, 22], [37, 21.2], [43, 22.4]], 0.95, 0.75);
    p.ruts([[22, 21], [21.4, 25], [20.8, 29], [22, 34], [20.6, 40], [23.4, 46]], 0.95, 0.5);
    p.ruts([[31, 22], [32.4, 26], [31, 29.6], [31.2, 36], [33, 39.8]], 0.95, 0.5);
    for (const [x, z, a, b, t] of [[19.4, 38.9, 1.15, 0.6, 0.3], [23.1, 37.3, 0.8, 0.4, 1], [17.4, 31.4, 0.7, 0.4, 0.2], [30.2, 38.6, 1.2, 0.6, 0.1], [36.4, 37.9, 0.9, 0.5, 0.4], [10.2, 40.9, 1, 0.5, 0.2], [26.6, 22.1, 0.85, 0.36, 0.1], [12.6, 21.4, 0.9, 0.35, 0], [39.2, 23, 0.8, 0.4, 0.3], [34.4, 28.6, 0.8, 0.4, 0], [43.4, 41, 1, 0.6, 0.5], [6.6, 34.4, 0.7, 0.5, 0], [14.2, 36.9, 1.2, 0.7, 0.2]]) p.puddle(x, z, a, b, t);
    for (const prop of map.props) if (prop.collide) p.litter((prop.collide[0] + prop.collide[2] / 2) / 100, (prop.collide[1] + prop.collide[3]) / 100, Math.max(0.8, prop.collide[2] / 130), 0.7);
  },
  builder(name, prop) {
    switch (name) {
      case 'boxcar': return boxcar;
      case 'tank_car': return tankCar;
      case 'locomotive': return shunter;
      case 'engine_shed': return engineShed;
      case 'goods_shed': return goodsShed;
      case 'signal_tower': return signalTower;
      case 'container_stack': return containers(true);
      case 'fuel_tank': return fuelTank;
      case 'cable_reel': return reel;
      case 'sleeper_stack': return along(loads[[2120, 3700, 2930, 420, 2050].indexOf(prop.x)] ?? loads[0]);
      case 'bus_nine': return bus;
      case 'crane_leg': return craneLeg;
      case 'water_tower': return waterTower;
      case 'light_mast': return mast;
      case 'tunnel_portal': return portal;
    }
  },
  dress,
};
