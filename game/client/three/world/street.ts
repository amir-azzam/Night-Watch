import { black, type Builder, Finish as F, iron, Leaf, type Model, noise, type Point, rust, sides, steel } from './model';
import { caseBox, crate, plank } from './kit';
import { bush, ivy, litter, tree } from './nature';
import { sign } from './materials';
import { casement, dim, gooseneck } from './structures';

// Downtown: brick blocks with wet roofs, news stands, lamps and signals.

const stone = 0x8f8a80, fall = [0xb8862e, 0x9a6a28, 0xc79a3a, 0x7a5a2a];

/** A roof unit with a round fan under a grille. */
export function fanUnit(m: Model, x: number, y: number, z: number, w: number, d: number, h: number, c = 0xa3a39c) {
  m.box(0x3d3c3a, w * 0.9, 0.06, d * 0.9, x, y, z, F.Iron);
  m.box(c, w, h, d, x, y + 0.06, z, F.Paint);
  const r = Math.min(w, d) * 0.38, n = Math.max(1, Math.round(w / d));
  for (let k = 0; k < n; k++) {
    const X = x + (k - (n - 1) / 2) * w / n;
    m.post(0x1f2021, r, 0.012, X, y + 0.06 + h, z, F.Plain, 16);
    for (let i = 0; i < 4; i++) m.box(0x77766f, r * 1.7, 0.012, 0.05, X, y + 0.068 + h, z, F.Iron, 0, i * 0.785);
    m.post(steel, r * 0.26, 0.03, X, y + 0.06 + h, z, F.Iron, 10);
  }
  for (let i = 0; i < 6; i++) m.box(0x4d4c49, w * 0.8, 0.014, 0.012, x, y + 0.12 + i * h * 0.13, z + d / 2 + 0.002, F.Plain);
}

/** The spinning cowl of a vent. */
export function turbine(m: Model, x: number, y: number, z: number, r = 0.17) {
  m.box(0x5b5a55, r * 2.4, 0.05, r * 2.4, x, y, z, F.Iron);
  m.post(0x8d8a83, r * 0.72, 0.24, x, y + 0.04, z, F.Rust, 12);
  m.post(0x9b9993, r, 0.13, x, y + 0.27, z, F.Zinc, 16, 1.08);
  m.post(0x9b9993, r * 1.08, 0.12, x, y + 0.4, z, F.Zinc, 16, 0.5);
  for (let i = 0; i < 12; i++) m.box(0x3b3a37, 0.012, 0.15, 0.03, x + Math.cos(i * 0.5236) * r * 1.06, y + 0.29, z + Math.sin(i * 0.5236) * r * 1.06, F.Plain, 0, -i * 0.5236);
}

/** A felted roof inside a stone parapet, still wet, with machines on it. */
export function wetRoof(m: Model, w: number, d: number, h: number, z: number, s: number, c = 0x4b5057) {
  m.box(c, w - 0.2, 0.04, d - 0.2, 0, h - 0.02, z, F.Tar);
  for (const i of sides) {
    m.box(stone, w + 0.06, 0.24, 0.17, 0, h - 0.05, z + i * (d / 2 - 0.06), F.Concrete);
    m.box(stone, 0.17, 0.24, d + 0.06, i * (w / 2 - 0.06), h - 0.05, z, F.Concrete);
  }
  // Water that stands on the felt mirrors the sky.
  for (let i = 0; i < 4; i++) {
    const r = 0.24 + noise(i + s) * 0.34, x = (noise(i * 3 + s) - 0.5) * (w - 1.4), q = z + (noise(i * 5 + s) - 0.5) * (d - 1.2);
    m.hull(0x3a4450, [[h + 0.012, r * 2, r * 1.2, x, q], [h + 0.024, r * 1.9, r * 1.1, x, q]], F.Glass);
  }
  const u = noise(s * 5) > 0.5 ? 1 : -1;
  fanUnit(m, u * w * 0.24, h + 0.02, z - d * 0.16, 0.72, 0.6, 0.44);
  m.box(0x5f766d, 0.52, 0.62, 0.42, -u * w * 0.3, h + 0.02, z - d * 0.2);
  for (let i = 0; i < 4; i++) m.box(0x3f4f49, 0.3, 0.02, 0.01, -u * w * 0.3, h + 0.34 + i * 0.05, z - d * 0.2 + 0.214, F.Plain);
  turbine(m, -u * w * 0.12, h + 0.02, z + d * 0.18);
  // A fat duct that bends down through the roof.
  const duct: Point[] = [[u * w * 0.06, h + 0.02, z - d * 0.05], [u * w * 0.06, h + 0.3, z - d * 0.05], [u * w * 0.1, h + 0.4, z - d * 0.05], [u * w * 0.2, h + 0.42, z - d * 0.12]];
  m.hose(0x9b9a95, duct, 0.13, F.Zinc, 11);
  m.pipe(0x6d655c, [-w * 0.4, h + 0.07, z + d * 0.34], [w * 0.36, h + 0.07, z + d * 0.34], 0.03, F.Rust, 7);
  m.post(0x6d655c, 0.05, 0.42, u * w * 0.38, h, z + d * 0.26, F.Rust, 9);
  m.box(0x55534e, 0.5, 0.12, 0.44, u * w * 0.26, h + 0.02, z + d * 0.2, F.Iron);
  m.at(0, h + 0.03, 0, 0, () => {
    litter(m, w * 0.3, z + d * 0.3, 0.6, 12, s * 9, fall);
    litter(m, -w * 0.34, z - d * 0.1, 0.7, 12, s * 9 + 4, fall);
  });
}

function planks(m: Model, x: number, y: number, z: number, w: number, h: number, s: number) {
  for (let i = 0; i < 3; i++) {
    m.box(dim(plank, 0.8 + noise(i * 3 + s) * 0.4), w * (1.05 + noise(i + s) * 0.12), 0.11, 0.025, x + (noise(i * 5 + s) - 0.5) * 0.06, y + h * (0.12 + i * 0.3), z + 0.045 + i * 0.006, F.Wood, 0, 0, (noise(i * 7 + s) - 0.5) * (i === 1 ? 0.9 : 0.24));
  }
}

function shutter(m: Model, x: number, z: number, w: number, h: number, c: number) {
  const n = Math.round(h / 0.075);
  for (let i = 0; i < n; i++) m.box(i % 5 ? c : dim(c, 0.85), w, h / n * 0.94, 0.045, x, 0.06 + i * h / n, z, F.Paint);
  m.box(0x3c3b38, w + 0.08, 0.16, 0.12, x, h + 0.04, z, F.Iron);
  for (const i of sides) m.box(0x3c3b38, 0.05, h + 0.06, 0.09, x + i * (w / 2 + 0.01), 0.03, z, F.Iron);
}

/** Striped or plain canvas over a shop front, with a scalloped hem and a tear in it. */
function awning(m: Model, x: number, y: number, z: number, w: number, c: number, s: number) {
  m.sheet(c, 30, 8, w, 0.8, (u, v) => {
    const a = (u - 0.5) * w, rib = Math.abs(Math.sin(u * 5 * Math.PI));
    if (v > 0.8) {
      const t = (v - 0.8) / 0.2;
      return [x + a, y - 0.3 - t * (0.1 + 0.05 * Math.abs(Math.sin(u * w * 9))), z + 0.6 + t * 0.012];
    }
    return [x + a, y - v / 0.8 * 0.3 - rib * Math.sin(v / 0.8 * Math.PI) * 0.035, z + v / 0.8 * 0.6];
  }, F.Cloth);
  for (const i of sides) {
    m.beam(iron, [x + i * w * 0.49, y - 0.3, z + 0.58], [x + i * w * 0.49, y - 0.34, z], 0.022, 0.022, F.Iron);
    m.quad(dim(c, 0.8), [x + i * w * 0.5, y - 0.32, z], [x + i * w * 0.5, y - 0.31, z + 0.6], [x + i * w * 0.5, y, z], [x + i * w * 0.5, y, z], F.Cloth);
  }
  for (let i = 0; i < 9; i++) m.at(0, y - 0.13 + 0.016, 0, 0, () => litter(m, x + (noise(i + s) - 0.5) * w * 0.8, z + 0.28, 0.03, 1, i + s * 7, fall));
}

export function bin(m: Model, x: number, z: number, r = 0.15, h = 0.42) {
  m.post(0x50695d, r * 0.88, h, x, 0, z, F.Paint, 14, 1.12);
  for (let i = 0; i < 14; i++) m.beam(0x43594f, [x + Math.cos(i * 0.449) * r * 0.9, 0.03, z + Math.sin(i * 0.449) * r * 0.9], [x + Math.cos(i * 0.449) * r * 1.02, h - 0.02, z + Math.sin(i * 0.449) * r * 1.02], 0.02, 0.012, F.Paint);
  m.post(0x3c4c45, r * 1.06, 0.03, x, h - 0.01, z, F.Iron, 14);
  for (let i = 0; i < 6; i++) m.rock([0x9a958a, 0x6b6a66, 0xb0a894][i % 3], 0.05, 0.04, 0.05, x + (noise(i) - 0.5) * r * 1.3, h + 0.02, z + (noise(i * 3) - 0.5) * r * 1.3, F.Cloth);
}

export function planterBox(m: Model, x: number, z: number, w: number, d: number, h: number, s: number, c = 0x5f766d, tint = 0xb7bd84) {
  m.box(c, w, h, d, x, 0, z, c === stone ? F.Concrete : F.Paint);
  m.box(dim(c, 1.1), w + 0.05, 0.05, d + 0.05, x, h - 0.03, z, c === stone ? F.Concrete : F.Paint);
  m.box(0x3a3028, w - 0.08, 0.02, d - 0.08, x, h + 0.012, z, F.Rock);
  const n = Math.max(1, Math.round(w / 0.45));
  for (let i = 0; i < n; i++) m.at(0, h, 0, 0, () => bush(m, x + ((i + 0.5) / n - 0.5) * (w - 0.2), z, Math.min(0.75, d * 1.5), i + s * 5, tint, i % 2 ? Leaf.Oak : Leaf.Shrub));
}

export const block = (kind: 'flats' | 'shop'): Builder => (m, w, d, s) => {
  const h = kind === 'flats' ? 3.55 : 2.7, front = d / 2 - 0.44, back = -d / 2, deep = front - back, z = (front + back) / 2;
  const brick = [0x7e5b52, 0x725048, 0x876354, 0x775a4d][Math.floor(noise(s * 7) * 4)], pick = (i: number) => noise(i * 3.3 + s * 11);
  m.box(brick, w - 0.04, h, deep, 0, 0, z, F.Brick);
  wetRoof(m, w, deep + 0.04, h, z, s);
  // Bands of stone, corner stones and pipes.
  m.box(stone, w + 0.02, 0.2, deep + 0.03, 0, 0, z, F.Concrete);
  m.box(stone, w + 0.05, 0.12, deep + 0.09, 0, 1.52, z, F.Concrete);
  m.box(stone, w + 0.05, 0.1, deep + 0.09, 0, h - 0.24, z, F.Concrete);
  for (const i of sides) {
    for (let k = 0; k * 0.24 < h - 0.3; k++) m.box(dim(stone, 0.88 + noise(k + i) * 0.2), k % 2 ? 0.2 : 0.3, 0.225, 0.05, i * (w / 2 - (k % 2 ? 0.1 : 0.15)), 0.02 + k * 0.24, front + 0.012, F.Concrete);
    m.pipe(0x5b554d, [i * (w / 2 - 0.38), 0.05, front + 0.05], [i * (w / 2 - 0.38), h - 0.1, front + 0.05], 0.035, F.Rust, 7);
    m.box(0x5b554d, 0.14, 0.13, 0.12, i * (w / 2 - 0.38), h - 0.2, front + 0.05, F.Rust);
  }
  // Upper windows: some boarded, a few lit, most dark.
  const cols = 4, rows = kind === 'flats' ? 2 : 1;
  for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
    const x = (i - (cols - 1) / 2) * (w - 1.1) / (cols - 1), y = 1.86 + r * 0.92, k = pick(i + r * 7);
    casement(m, x, y, front, 0.46, 0.6, k > 0.82 ? 0xd89a4c : 0, 2, 2, 0x4a4b48);
    m.box(stone, 0.64, 0.09, 0.08, x, y + 0.66, front + 0.02, F.Concrete);
    if (k < 0.4) planks(m, x, y, front, 0.5, 0.6, i + r + s);
  }
  for (const i of sides) m.at(i * (w / 2 - 0.02), 0, 0, i * Math.PI / 2, () => {
    for (let r = 0; r < rows + 1; r++) for (const j of [-1, 0, 1]) {
      const y = r ? 1.86 + (r - 1) * 0.92 : 0.55, k = pick(j * 5 + r * 3 + i);
      if (r === 0 && j === 0) shutter(m, i * -z, 0.01, 0.9, 1.1, 0x7d807c);
      else casement(m, i * -z + j * deep * 0.31, y, 0, 0.44, 0.58, k > 0.86 ? 0xd89a4c : 0, 2, 2, 0x4a4b48);
      if (k < 0.3) planks(m, i * -z + j * deep * 0.31, y, 0, 0.48, 0.58, j + r + s);
    }
  });
  // Ground floor: a roller shutter on one side, a boarded or lit shop window on the other, a door between.
  const flip = pick(20) > 0.5 ? 1 : -1, wide = w * 0.31, lit = pick(21) > 0.35;
  shutter(m, -flip * w * 0.265, front + 0.02, wide, 1.18, pick(22) > 0.5 ? 0x8b8d88 : 0x7a6a5c);
  const sx = flip * w * 0.27;
  m.box(0x4a4b48, wide + 0.12, 1.08, 0.06, sx, 0.22, front + 0.01, F.Paint);
  m.box(lit ? 0xe0a252 : 0x222b30, wide, 0.94, 0.03, sx, 0.3, front + 0.04, lit ? F.Blinds : F.Cracked);
  for (let i = 1; i < 3; i++) m.box(0x4a4b48, 0.035, 0.94, 0.03, sx - wide / 2 + i * wide / 3, 0.3, front + 0.055, F.Paint);
  if (lit) { m.light(sx, 0.7, front + 0.3, 0xffae58, 0.85); planks(m, sx + wide * 0.32, 0.36, front + 0.02, wide * 0.36, 0.86, s); }
  else for (let i = 0; i < 4; i++) m.box(dim(plank, 0.8 + pick(30 + i) * 0.35), wide * 0.27, 0.98, 0.02, sx + (i - 1.5) * wide * 0.26, 0.28, front + 0.06, F.Wood, 0, 0, (pick(i + 40) - 0.5) * 0.05);
  m.box(stone, 0.72, 0.09, 0.3, 0, 0, front + 0.16, F.Concrete);
  m.box(0x55402f, 0.56, 1.24, 0.05, 0, 0.09, front + 0.02, F.Planks);
  m.box(0x2a3136, 0.3, 0.34, 0.02, 0, 0.86, front + 0.05, F.Glass);
  planks(m, 0, 0.4, front + 0.01, 0.52, 0.6, s + 3);
  if (kind === 'shop') {
    awning(m, sx, 1.5, front + 0.02, wide + 0.3, [0x3e6456, 0x40605a, 0x6a4038][Math.floor(pick(24) * 3)], s);
    sign(m, pick(25) > 0.5 ? 14 : 15, wide * 0.96, 0.22, sx, 1.53 + 0.02, front + 0.056);
    gooseneck(m, 0, 1.44, front + 0.02, 1.3);
  } else {
    gooseneck(m, 0, 1.42, front + 0.02, 1.4);
    // Iron stairs down the front.
    const fx = -flip * w * 0.18, c = 0x3f4240;
    for (const y of [1.78, 2.7]) {
      m.box(c, 1.3, 0.03, 0.42, fx, y, front + 0.25, F.Iron);
      for (let i = 0; i < 9; i++) m.box(c, 0.016, 0.36, 0.016, fx - 0.64 + i * 0.16, y, front + 0.45, F.Iron);
      m.box(c, 1.32, 0.022, 0.022, fx, y + 0.36, front + 0.45, F.Iron);
      for (const i of sides) m.beam(c, [fx + i * 0.6, y, front + 0.42], [fx + i * 0.6, y - 0.32, front], 0.022, 0.022, F.Iron);
    }
    for (const i of sides) m.beam(c, [fx - 0.5, 1.8, front + 0.34 + i * 0.09], [fx + 0.44, 2.7, front + 0.34 + i * 0.09], 0.02, 0.04, F.Iron);
    for (let i = 0; i < 7; i++) m.box(c, 0.13, 0.012, 0.2, fx - 0.45 + i * 0.14, 1.88 + i * 0.13, front + 0.34, F.Iron);
  }
  ivy(m, flip * (w / 2 - 0.36), h - 0.12, front + 0.04, 0.8, 1.6, s, 0xb9bf86);
  // What stands at the foot of the wall.
  const f = front + 0.24;
  planterBox(m, sx, f, Math.min(1.1, wide), 0.3, 0.3, s);
  bin(m, -flip * w * 0.44, f);
  if (pick(26) > 0.4) { crate(m, 0.32, 0.28, -flip * w * 0.18, 0, f, 0.24, 0x9a7a54); crate(m, 0.24, 0.24, -flip * w * 0.27, 0, f, 0.2, 0xa8865c); }
  else caseBox(m, 0.44, 0.3, -flip * w * 0.22, 0, f, 0.5, 0x6d4a3c);
};

export const kiosk: Builder = (m, w, d, s) => {
  const h = 1.42, front = d / 2 - 0.2, c = s > 0.5 ? 0x4c6b62 : 0x5a6a72, body = front + d / 2, z = (front - d / 2) / 2;
  m.box(c, w * 0.94, h, body, 0, 0, z, F.Boards);
  m.box(stone, w * 0.98, 0.12, body + 0.03, 0, 0, z, F.Concrete);
  m.hull(dim(c, 0.8), [[h, w * 1.1, body + 0.16, 0, z], [h + 0.08, w * 1.1, body + 0.16, 0, z], [h + 0.32, w * 0.5, body * 0.4, 0, z]], F.Zinc);
  m.post(iron, 0.05, 0.16, 0, h + 0.3, z, F.Iron, 8);
  // The hatch: lit shelves, a counter with papers on it, and a flap propped open.
  m.box(0x3b3833, w * 0.74, 0.62, 0.04, 0, 0.62, front, F.Iron);
  m.box(0xe0a050, w * 0.68, 0.54, 0.02, 0, 0.66, front + 0.02, F.Blinds);
  for (const y of [0.82, 1.0]) m.box(0x5a4632, w * 0.68, 0.02, 0.04, 0, y, front + 0.035, F.Wood);
  for (let i = 0; i < 9; i++) m.box([0x9a4a3a, 0xc9c0a4, 0x4a6878, 0xb08a3c][i % 4], 0.1, 0.13, 0.012, (i - 4) * w * 0.074, 0.84 + (i % 2) * 0.18, front + 0.05, F.Paint);
  m.box(plank, w * 0.84, 0.045, 0.2, 0, 0.56, front + 0.1, F.Wood);
  for (let i = 0; i < 4; i++) m.box(0xc4bfae, 0.17, 0.03 + i * 0.012, 0.13, (i - 1.5) * w * 0.2, 0.605, front + 0.1, F.Plain, 0, noise(i + s) * 0.4);
  m.light(0, 0.9, front + 0.3, 0xffae58, 0.8);
  for (let i = 0; i < 6; i++) m.box(i % 2 ? 0xb9b5a4 : dim(c, 0.9), w * 0.16, 0.02, 0.44, (i - 2.5) * w * 0.16, 1.3, front + 0.22, F.Cloth, 0.36);
  for (const i of sides) m.beam(iron, [i * w * 0.42, 0.98, front + 0.02], [i * w * 0.46, 1.22, front + 0.4], 0.016, 0.016, F.Iron);
  for (const i of sides) {
    m.box(0xb8ae94, w * 0.15, 0.3, 0.012, i * w * 0.36, 0.2, front + 0.02, F.Plain, 0, 0, i * 0.04);
    m.at(i * w * 0.47, 0, z, i * Math.PI / 2, () => { m.box(0xa9a088, 0.34, 0.46, 0.012, 0, 0.5, 0.01, F.Plain); m.box(0x7d4438, 0.3, 0.16, 0.014, 0, 0.76, 0.012, F.Paint); });
  }
  bin(m, w * 0.4, front + 0.1, 0.085, 0.3);
  m.at(0, h + 0.09, 0, 0, () => litter(m, w * 0.3, z + body * 0.3, 0.3, 8, s * 7, fall));
};

export const lamp: Builder = (m, w, d, s) => {
  const r = Math.min(w, d) / 2, c = 0x4f4a41, arm = s > 0.5 ? 0 : Math.PI;
  m.post(0x7d776b, r, 0.08, 0, 0, 0, F.Concrete, 14);
  m.post(c, r * 0.72, 0.3, 0, 0.06, 0, F.Paint, 10, 0.62);
  m.post(c, 0.04, 2.3, 0, 0.3, 0, F.Paint, 9, 0.78);
  for (const y of [0.36, 0.62, 2.2, 2.56]) m.post(0x6a6254, 0.056, 0.05, 0, y, 0, F.Paint, 9);
  m.at(0, 0, 0, arm, () => {
    m.hose(c, [[0, 2.55, 0], [0.1, 2.82, 0], [0.34, 2.9, 0], [0.54, 2.8, 0], [0.56, 2.7, 0]], 0.026, F.Paint, 7);
    m.post(c, 0.2, 0.15, 0.56, 2.58, 0, F.Paint, 16, 0.26);
    m.post(0x2d2b27, 0.2, 0.02, 0.56, 2.565, 0, F.Plain, 16);
    m.post(0xffbd66, 0.085, 0.08, 0.56, 2.5, 0, F.Bulb, 10);
    m.light(0.56, 2.52, 0.03, 0xffa945, 1.4);
  });
};

/** A corner post that carries a lamp on one side and hangs a signal over the road on the other. */
export const signal: Builder = (m, w, d, s) => {
  lamp(m, w, d, s);
  const dir = s > 0.5 ? 1 : -1, c = 0x6f6a58;
  m.post(c, 0.05, 0.62, 0, 2.6, 0, F.Paint, 9);
  m.box(0x8a8374, 0.13, 0.22, 0.1, 0, 1.28, 0.08);
  m.pipe(c, [0, 3.14, 0.02], [dir * 1.5, 3.2, 0.42], 0.03, F.Paint, 7);
  m.pipe(c, [0, 2.86, 0.02], [dir * 1.0, 3.17, 0.28], 0.018, F.Paint, 6);
  m.at(dir * 1.42, 0, 0.4, dir * 0.24, () => {
    m.box(0x3b3a34, 0.05, 0.14, 0.05, 0, 3.06, 0);
    m.box(0xb98a2e, 0.24, 0.68, 0.2, 0, 2.4, 0);
    m.box(0x9a7226, 0.3, 0.74, 0.025, 0, 2.37, -0.03);
    for (let i = 0; i < 3; i++) {
      m.pipe(i === 1 ? 0x7a5420 : 0x23221f, [0, 2.51 + i * 0.21, 0.08], [0, 2.51 + i * 0.21, 0.108], 0.074, i === 1 ? F.Glass : F.Plain, 14);
      m.hose(0x8a6824, [[-0.085, 2.51 + i * 0.21, 0.14], [-0.06, 2.575 + i * 0.21, 0.15], [0, 2.6 + i * 0.21, 0.16], [0.06, 2.575 + i * 0.21, 0.15], [0.085, 2.51 + i * 0.21, 0.14]], 0.02, F.Paint, 5);
    }
  });
};

export const barricade: Builder = (m, w, d, s) => {
  for (const i of sides) for (const j of sides) m.beam(0x8d7b62, [i * w * 0.42, 0, j * d * 0.44], [i * w * 0.42, 0.72, j * d * 0.06], 0.055, 0.035);
  for (const [y, z] of [[0.52, 0.12], [0.24, 0.27]]) {
    m.box(0xc9c3b2, w * 0.98, 0.17, 0.03, 0, y, d * z, F.Wood, -0.3);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * w * 0.98 / n, k = w * 0.045;
      m.quad(0xa8502f, [x - k * 1.6, y + 0.008, d * z + 0.027 + 0.02], [x + k * 0.6, y + 0.008, d * z + 0.047], [x + k * 1.6, y + 0.165, d * z - 0.002], [x - k * 0.6, y + 0.165, d * z - 0.002], F.Paint);
    }
  }
  m.box(0x3b3a34, 0.09, 0.09, 0.05, w * 0.36, 0.72, 0, F.Iron);
  m.pipe(0xffa032, [w * 0.36, 0.85, -0.02], [w * 0.36, 0.85, 0.03], 0.05, F.Bulb, 12);
  m.light(w * 0.36, 0.86, 0.08, 0xff9430, 0.32);
};

export const streetTree: Builder = (m, w, d, s) => {
  m.box(stone, w * 0.99, 0.07, d * 0.99, 0, 0, 0, F.Concrete);
  m.box(0x3b3027, w * 0.84, 0.03, d * 0.82, 0, 0.055, 0, F.Rock);
  for (let i = 0; i < 5; i++) for (const j of sides) m.box(0x3f3d39, w * 0.84, 0.012, 0.02, 0, 0.088, j * (0.12 + i * 0.05), F.Iron);
  tree('oak', [0xc8c68e, 0xbcbc84, 0xd8c080][Math.floor(s * 3)], 1.25)(m, w, d, s);
  litter(m, 0, d * 0.3, 0.5, 14, s * 9, fall);
};

export const rubble: Builder = (m, w, d, s) => {
  m.box(0x6b645a, w, 0.05, d, 0, 0, 0, F.Rock);
  for (let i = 0; i < Math.min(26, 6 + w * d * 12); i++) {
    const r = Math.min(w * 0.4, d * 0.4, 0.06 + noise(i * 4 + s) * 0.14), x = (noise(i + s) - 0.5) * (w - 2 * r), z = (noise(i * 2 + s) - 0.5) * (d - 2 * r);
    if (i % 3 === 0) m.box(0x8a5a4c, Math.min(w * 0.6, 0.2), 0.07, 0.09, x * 0.8, 0.05 + noise(i) * 0.14, z * 0.8, F.Brick, noise(i) - 0.5, i, 0.2);
    else m.rock(i % 2 ? 0x8a8378 : 0x766b5f, r, r * 0.8, r, x, 0.06, z);
  }
  if (w > 0.5) m.beam(rust, [-w * 0.3, 0.05, 0], [w * 0.24, 0.42, d * 0.1], 0.03, 0.03, F.Rust);
  m.box(black, 0.01, 0.01, 0.01);
};
