import { black, Finish as F, iron, Leaf, type Model, noise, type Point, rust, sides, steel, timber } from './model';

// Small parts that the maps are dressed with. Each stands on the local origin and stays inside the
// width and depth it is given, so a prop made of several of them still fits its solid.

export const olive = 0x5f6243, tin = 0x9a9c98, plank = 0x93785a, grey = 0x837a6e;

export function crate(m: Model, w: number, d: number, x: number, y: number, z: number, h = 0.48, c = plank) {
  m.box(c, w * 0.95, h * 0.96, d * 0.95, x, y + h * 0.02, z, F.Wood);
  const t = Math.min(0.07, w * 0.12, h * 0.18);
  for (const i of sides) {
    for (const j of sides) m.box(c, t, h, t, x + i * (w - t) / 2, y, z + j * (d - t) / 2, F.Wood);
    for (const j of [0, 1]) m.box(c, w - t * 2, t, t * 0.6, x, y + j * (h - t), z + i * (d - t * 0.6) / 2, F.Wood);
    m.box(c, t * 0.6, t, d - t * 2, x + i * (w - t * 0.6) / 2, y + h - t, z, F.Wood);
    m.box(c, t, h * 0.02 + 0.012, d, x + i * w * 0.24, y + h * 0.98, z, F.Wood);
  }
  m.beam(c, [x - w * 0.42, y + t, z + d * 0.485], [x + w * 0.42, y + h - t, z + d * 0.485], t * 0.8, t * 0.4);
}

/** A steel ammunition box with ribs, latches and a carrying handle. */
export function caseBox(m: Model, w: number, d: number, x: number, y: number, z: number, h = 0.3, c = olive) {
  m.box(c, w, h * 0.74, d, x, y, z);
  m.box(c, w * 1.01, h * 0.24, d * 1.01, x, y + h * 0.76, z);
  for (const i of sides) {
    m.box(c, 0.035, h * 0.74, d * 1.02, x + i * w * 0.34, y, z);
    m.box(steel, 0.05, h * 0.26, 0.02, x + i * w * 0.2, y + h * 0.6, z + d * 0.51, F.Iron);
    m.pipe(iron, [x + i * w * 0.505, y + h * 0.5, z - d * 0.18], [x + i * w * 0.505, y + h * 0.5, z + d * 0.18], 0.014, F.Plain, 5);
  }
}

export function barrel(m: Model, r: number, h: number, x: number, y: number, z: number, c = 0x805544) {
  m.post(c, r * 0.97, h, x, y, z, F.Paint, 16);
  for (const t of [0, 0.32, 0.66, 0.97]) m.post(c, r, h * 0.035, x, y + h * t, z, F.Rust, 16);
  m.post(0x3c3833, r * 0.88, 0.008, x, y + h * 1.004, z, F.Rust, 14);
  m.post(iron, r * 0.13, 0.03, x + r * 0.5, y + h, z, F.Iron, 7);
}

export function jerrycan(m: Model, x: number, y: number, z: number, c = olive, yaw = 0) {
  m.at(x, y, z, yaw, () => {
    m.hull(c, [[0, 0.21, 0.1], [0.24, 0.21, 0.1], [0.28, 0.14, 0.09]]);
    m.beam(c, [-0.07, 0.05, 0.053], [0.07, 0.22, 0.053], 0.02, 0.008, F.Paint);
    m.beam(c, [0.07, 0.05, 0.053], [-0.07, 0.22, 0.053], 0.02, 0.008, F.Paint);
    m.box(iron, 0.1, 0.02, 0.02, 0.01, 0.3);
    m.post(iron, 0.02, 0.05, -0.07, 0.27);
  });
}

/** Boards laid across bearers. */
export function pallet(m: Model, w: number, d: number, x: number, y: number, z: number, yaw = 0, c = plank) {
  m.at(x, y, z, yaw, () => {
    for (const i of [-1, 0, 1]) m.box(c, w, 0.05, 0.06, 0, 0, i * (d / 2 - 0.03), F.Wood);
    const n = Math.max(3, Math.round(w / 0.16));
    for (let i = 0; i < n; i++) m.box(c, w / n * 0.74, 0.024, d, (i + 0.5) * w / n - w / 2, 0.05, 0, F.Wood);
  });
}

/** Sawn timbers in crossed layers, a little out of line. */
export function timbers(m: Model, w: number, d: number, h: number, x: number, z: number, s: number, c = 0x6f5c4a) {
  const t = 0.15, rows = Math.max(1, Math.round(h / t)), n = Math.max(2, Math.round(d / 0.2));
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    if (j === rows - 1 && noise(i * 3 + s) < 0.3) continue;
    const slip = (noise(i + j * 7 + s) - 0.5) * w * 0.07;
    m.box(c, w * (0.93 + noise(i * 5 + j) * 0.07) - Math.abs(slip) * 2, t * 0.94, d / n * 0.92, x + slip, j * t, z + (i + 0.5) * d / n - d / 2, F.Wood);
  }
  for (const i of sides) m.box(c, 0.08, h + 0.02, 0.05, x + i * w * 0.36, 0, z + d / 2 - 0.02, F.Wood);
}

/**
 * Canvas thrown over a heap. The heap is a list of boxes [x, z, width, depth, height], and the cloth
 * sinks between them and hangs to `foot` above the ground.
 */
export function tarp(m: Model, w: number, d: number, heap: [number, number, number, number, number][], c = 0x5d6044, foot = 0.04, s = 0) {
  const top = (x: number, z: number) => {
    let h = 0;
    for (const [bx, bz, bw, bd, bh] of heap) {
      const out = Math.hypot(Math.max(0, Math.abs(x - bx) - bw / 2), Math.max(0, Math.abs(z - bz) - bd / 2));
      h = Math.max(h, bh - out * out * 7 - out * 1.3);
    }
    return h;
  };
  m.sheet(c, 22, 16, w * 1.5, d * 1.6, (u, v) => {
    const a = (u - 0.5) * 2, b = (v - 0.5) * 2;
    let x = a * w / 2, z = b * d / 2;
    const rim = Math.max(Math.abs(a), Math.abs(b));
    const fold = Math.sin(a * 13 + s * 5 + b * 2) * Math.sin(b * 9 + s) * 0.03 + Math.sin((a + b) * 19 + s) * 0.012;
    let y = Math.max(foot, top(x, z) + fold + 0.03);
    if (rim > 0.9) {
      y = Math.min(y, foot + (1 - rim) * 3 + noise(Math.round(u * 22) + Math.round(v * 16) * 5 + s) * 0.07);
      x *= 0.985;
      z *= 0.985;
    }
    return [x, y, z];
  }, F.Cloth);
}

export function rope(m: Model, a: Point, b: Point, sag: number, r = 0.012, c = 0xa58d66) {
  m.hose(c, [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2], b], r, F.Plain, 4);
}

/** A caged lamp that burns. */
export function lantern(m: Model, x: number, y: number, z: number, size = 0.9) {
  m.post(0x3f372c, 0.075, 0.03, x, y, z, F.Iron, 8);
  m.post(0xffb04a, 0.05, 0.12, x, y + 0.035, z, F.Bulb, 8);
  for (let i = 0; i < 4; i++) m.post(0x4a4034, 0.007, 0.15, x + Math.cos(i * 1.571) * 0.066, y + 0.02, z + Math.sin(i * 1.571) * 0.066, F.Plain, 4);
  m.post(0x3f372c, 0.08, 0.05, x, y + 0.165, z, F.Iron, 8, 0.3);
  m.light(x, y + 0.1, z + 0.02, 0xffa545, size);
}

/** A bench with a vice, tools, a kettle and a lamp. */
export function workbench(m: Model, w: number, d: number, s: number, lit = true) {
  for (const i of sides) for (const j of sides) m.box(plank, 0.08, 0.5, 0.08, i * (w / 2 - 0.07), 0, j * (d / 2 - 0.06), F.Wood);
  for (let i = 0; i < 4; i++) m.box(plank, w, 0.05, d / 4 - 0.01, 0, 0.5, (i - 1.5) * d / 4, F.Wood);
  m.box(plank, w - 0.14, 0.03, d - 0.14, 0, 0.14, 0, F.Wood);
  crate(m, 0.34, d * 0.62, -w * 0.24, 0.17, 0, 0.22);
  caseBox(m, 0.36, d * 0.5, w * 0.12, 0.17, 0, 0.18, 0x6e3a2e);
  const top = 0.555;
  for (let i = 0; i < 5; i++) {
    const x = -w * 0.3 + i * 0.12, a = (noise(i + s) - 0.5) * 0.4;
    m.box(i === 2 ? 0x9c3427 : steel, 0.022, 0.014, 0.24, x, top, d * 0.12, F.Iron, 0, a);
    m.box(i % 2 ? 0x704d30 : steel, 0.055, 0.022, 0.045, x + Math.sin(a) * -0.12, top, d * 0.12 - 0.12, i % 2 ? F.Wood : F.Iron, 0, a);
  }
  m.box(0xb8a78a, 0.2, 0.008, 0.2, w * 0.1, top, d * 0.24, F.Cloth, 0, 0.3);
  m.post(0x6a665d, 0.1, 0.12, w * 0.27, top, 0, F.Iron, 12, 0.72);
  m.post(0x6a665d, 0.03, 0.03, w * 0.27, top + 0.12, 0, F.Iron, 7);
  m.pipe(0x6a665d, [w * 0.27 + 0.08, top + 0.04, 0], [w * 0.27 + 0.16, top + 0.12, 0.02], 0.018, F.Iron, 6);
  m.hose(black, [[w * 0.27 - 0.08, top + 0.1, 0], [w * 0.27, top + 0.24, 0], [w * 0.27 + 0.08, top + 0.1, 0]], 0.01);
  m.box(iron, 0.14, 0.12, 0.09, -w * 0.4, top, d * 0.2, F.Iron);
  m.pipe(steel, [-w * 0.4 - 0.08, top + 0.07, d * 0.2 + 0.06], [-w * 0.4 + 0.08, top + 0.07, d * 0.2 + 0.06], 0.01, F.Iron, 5);
  if (lit) lantern(m, w * 0.42, top, -d * 0.2, 1);
}

export function barrow(m: Model, x: number, z: number, yaw: number) {
  m.at(x, 0, z, yaw, () => {
    m.hull(0x8e4a33, [[0.2, 0.34, 0.24], [0.42, 0.56, 0.42]], F.Paint);
    m.box(0x4b3f36, 0.5, 0.012, 0.36, 0, 0.42, 0, F.Rock);
    for (const i of sides) {
      m.beam(timber, [-0.56, 0.36, i * 0.17], [0.34, 0.16, i * 0.06], 0.035, 0.035);
      m.beam(iron, [-0.16, 0.24, i * 0.15], [-0.2, 0, i * 0.17], 0.025, 0.025, F.Iron);
    }
    m.pipe(black, [0.36, 0.13, -0.03], [0.36, 0.13, 0.03], 0.13, F.Plain, 12);
  });
}

/** Sacks in staggered courses. */
export function sacks(m: Model, l: number, b: number, rows: number, s: number, c = 0xa08a6a) {
  const n = Math.max(2, Math.round(l / 0.42));
  for (let row = 0; row < rows; row++) {
    const count = n - row % 2, wide = l / n, deep = b * (1 - row * 0.09);
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * wide, y = row * 0.145, k = noise(i * 7 + row * 3 + s);
      m.at(x, y, (k - 0.5) * 0.04, (k - 0.5) * 0.12, () => {
        m.sheet(c, 8, 6, wide * 1.4, deep * 1.3, (u, v) => {
          // The sheet wraps over the sack from its back foot to its front foot.
          const a = u * 2 - 1, t = v * Math.PI, end = Math.sqrt(Math.max(0, 1 - Math.abs(a) ** 5));
          return [a * wide * 0.5, 0.012 + Math.sin(t) ** 0.6 * 0.165 * (0.52 + 0.48 * end) * (0.96 + 0.08 * Math.sin(a * 5 + k * 9)), -Math.cos(t) * deep * 0.49 * (0.8 + 0.2 * end)];
        }, F.Cloth);
        m.box(c, 0.018, 0.05, deep * 0.3, wide * 0.485, 0.07, 0, F.Cloth);
      });
    }
  }
}

/** Chain link between posts. The mesh is drawn with thin wires, since a flat picture would shimmer. */
export function mesh(m: Model, w: number, h: number, y: number, step = 0.2, c = 0x7d7b73) {
  const r = 0.006, n = Math.ceil((w + h) / step);
  for (let i = 0; i < n; i++) for (const side of sides) {
    const x0 = -w / 2 + i * step - h, a = Math.max(x0, -w / 2), b = Math.min(x0 + h, w / 2);
    if (b <= a) continue;
    m.pipe(c, [side * a, y + (a - x0), 0], [side * b, y + (b - x0), 0], r, F.Plain, 3, 1, true);
  }
}

/** Coils of barbed wire along x. */
export function coils(m: Model, w: number, y: number, r: number, squash = 1, c = 0x9a968c) {
  const turns = Math.max(3, Math.round(w / (r * 0.72))), steps = turns * 9;
  const p = (k: number): Point => {
    const t = k / steps, a = t * turns * 6.283;
    return [w * (t - 0.5) + Math.sin(a) * r * 0.3, y + Math.cos(a) * r, Math.sin(a) * r * squash];
  };
  for (let i = 0; i < steps; i++) {
    m.pipe(c, p(i), p(i + 1), 0.008, F.Plain, 3, 1, true);
    if (i % 3 === 0) {
      const [x, yy, z] = p(i);
      m.box(c, 0.034, 0.007, 0.007, x, yy, z, F.Plain, 0, i, i * 0.7);
    }
  }
}

/** Rails and sleepers from x0 to x1 along z. The heads of the rails are worn bright. */
export function railway(at: (x: number, z: number) => Model, x0: number, x1: number, z: number, gauge: number, s: number) {
  for (let x = x0; x < x1; x += 3) {
    const m = at(Math.min(x + 0.1, x1), z), l = Math.min(3, x1 - x);
    for (let j = 0.21; j < l; j += 0.42) {
      const k = noise(x * 7 + j * 31 + s);
      m.box(0x6b5644, 0.21, 0.075, gauge + 0.66 + k * 0.08, x + j, -0.025, z + (k - 0.5) * 0.06, F.Wood, 0, (k - 0.5) * 0.05);
      for (const i of sides) m.box(rust, 0.11, 0.022, 0.15, x + j, 0.05, z + i * gauge / 2, F.Rust);
    }
    for (const i of sides) {
      m.box(0x6d4a37, l, 0.045, 0.05, x + l / 2, 0.05, z + i * gauge / 2, F.Rust);
      m.box(0xb4b0a8, l, 0.012, 0.045, x + l / 2, 0.095, z + i * gauge / 2, F.Iron);
    }
  }
}

export function weeds(m: Model, x: number, z: number, w: number, d: number, n: number, s: number, tints: number[], size = 0.42) {
  for (let i = 0; i < n; i++) {
    const X = x + (noise(i * 3.1 + s) - 0.5) * w, Z = z + (noise(i * 7.7 + s) - 0.5) * d, k = noise(i * 1.7 + s), t = size * (0.6 + k * 0.7);
    const cell = k < 0.18 ? Leaf.Weed : k < 0.42 ? Leaf.Grass : Leaf.Turf;
    for (let j = 0; j < 2; j++) {
      m.leaf(cell, X + (j - 0.5) * t * 0.3, -0.012, Z + j * 0.05, t * (cell === Leaf.Weed ? 0.8 : 1.15), t * (cell === Leaf.Grass ? 1.05 : 0.74), (noise(i + j * 9 + s) - 0.5) * 1.8, -t * 0.32, tints[i % tints.length]);
    }
  }
}

const shade = (c: number, k: number) => [16, 8, 0].reduce((v, s) => v | Math.min(255, Math.round((c >> s & 255) * k)) << s, 0);

/**
 * Something that was dropped and lies flat, so it is safe to walk over. `kind` picks what it is.
 * Nothing here stands higher than a boot.
 */
export type Scrap = 'flags' | 'planks' | 'pallet' | 'rails' | 'tools' | 'rope' | 'sheets' | 'pipes' | 'lid' | 'tyre' | 'papers' | 'bricks' | 'chips' | 'canvas' | 'ladder' | 'wheel' | 'coal' | 'sacks' | 'tins' | 'logs';
export function scrap(m: Model, kind: Scrap, x: number, z: number, yaw: number, s: number, c?: number) {
  const k = (i: number) => noise(i * 3.7 + s);
  m.at(x, 0, z, yaw, () => {
    switch (kind) {
      case 'flags':
        for (let i = 0; i < 5; i++) {
          const w = 0.26 + k(i) * 0.24, d = 0.2 + k(i + 9) * 0.18;
          m.at((i % 3 - 1) * 0.42 + k(i + 3) * 0.12, 0, Math.floor(i / 3) * 0.36 - 0.12 + k(i + 5) * 0.1, k(i) * 1.6, () => {
            m.hull(shade(c ?? 0x9a8f80, 0.82 + k(i + 2) * 0.3), [[-0.01, w, d], [0.024, w * 0.97, d * 0.96], [0.034, w * 0.9, d * 0.88, 0.01]], F.Rock);
          });
        }
        break;
      case 'planks':
        for (let i = 0; i < 4; i++) {
          m.box(shade(c ?? plank, 0.75 + k(i) * 0.4), 0.8 + k(i + 2) * 0.8, 0.028, 0.13, (k(i + 4) - 0.5) * 0.4, i === 3 ? 0.03 : 0.003, i * 0.18 - 0.26, F.Wood, 0, (k(i + 6) - 0.5) * 0.6);
        }
        break;
      case 'pallet':
        pallet(m, 0.92, 0.74, 0, 0, 0, 0, shade(c ?? plank, 0.8 + k(1) * 0.3));
        if (k(2) > 0.5) m.box(plank, 0.7, 0.024, 0.12, 0.1, 0.076, 0.1, F.Wood, 0, 0.5);
        break;
      case 'rails':
        for (let i = 0; i < 3; i++) {
          const l = 1.7 + k(i) * 1.1, z0 = i * 0.15 - 0.15, x0 = (k(i + 3) - 0.5) * 0.4;
          m.box(0x6d4a37, l, 0.02, 0.1, x0, 0, z0, F.Rust, 0, (k(i + 5) - 0.5) * 0.06);
          m.box(0x7a5540, l, 0.06, 0.03, x0, 0.02, z0, F.Rust, 0, (k(i + 5) - 0.5) * 0.06);
        }
        for (let i = 0; i < 5; i++) m.box(rust, 0.09, 0.03, 0.05, k(i) - 0.5, 0, 0.34 + k(i + 7) * 0.2, F.Rust, 0, i);
        break;
      case 'tools':
        for (const i of sides) {
          m.box(0x8b6845, 0.036, 0.03, 0.86, i * 0.13, 0.004, 0, F.Wood, 0, i * 0.12);
          if (i > 0) m.hull(steel, [[0.002, 0.2, 0.26, 0.17, 0.54], [0.03, 0.17, 0.24, 0.17, 0.54]], F.Iron);
          else m.box(iron, 0.44, 0.035, 0.04, -0.18, 0.006, 0.42, F.Iron, 0, -0.12);
        }
        m.box(0x8d3427, 0.24, 0.05, 0.05, 0.46, 0, -0.1, F.Paint, 0, 0.9);
        m.box(steel, 0.3, 0.014, 0.035, 0.44, 0, 0.16, F.Iron, 0, -0.4);
        break;
      case 'rope':
        for (let j = 0; j < 3; j++) {
          const r = 0.27 - j * 0.045;
          m.hose(c ?? 0xa58d66, Array.from({ length: 9 }, (_, i): Point => [Math.cos(i * 0.785) * r + k(i + j) * 0.03, 0.022 + j * 0.026, Math.sin(i * 0.785) * r]), 0.021, F.Plain, 5);
        }
        m.hose(c ?? 0xa58d66, [[0.27, 0.02, 0], [0.5, 0.02, 0.16], [0.66, 0.02, 0.04], [0.92, 0.02, 0.2]], 0.021, F.Plain, 5);
        break;
      case 'sheets':
        for (let i = 0; i < 2; i++) {
          const bend = 0.05 + k(i) * 0.06;
          m.at(i * 0.34 - 0.1, i * 0.03, i * 0.2 - 0.1, (k(i + 1) - 0.5) * 1.2, () => {
            m.sheet(c ?? 0x8d8a83, 6, 2, 1.1, 0.7, (u, v) => [(u - 0.5) * 1.1, 0.012 + bend * Math.max(0, u - 0.55) * 2 * (1 - v * 0.6), (v - 0.5) * 0.7], F.Zinc);
          });
        }
        break;
      case 'pipes':
        for (let i = 0; i < 4; i++) {
          const l = 1.2 + k(i) * 0.7, a = (k(i + 4) - 0.5) * 0.14, z0 = i * 0.13 - 0.2;
          m.pipe(i % 2 ? 0x7b6a5a : 0x8a5238, [-l / 2, 0.045, z0 - a], [l / 2, 0.045, z0 + a], 0.045, F.Rust, 8);
        }
        break;
      case 'lid':
        m.box(c ?? plank, 0.66, 0.035, 0.5, 0, 0.003, 0, F.Wood);
        for (const i of sides) m.box(c ?? plank, 0.07, 0.03, 0.5, i * 0.23, 0.036, 0, F.Wood);
        for (let i = 0; i < 6; i++) m.box(steel, 0.07, 0.008, 0.01, 0.4 + k(i) * 0.3, 0.004, (k(i + 5) - 0.5) * 0.5, F.Plain, 0, i * 2);
        break;
      case 'tyre':
        for (let i = 0; i < 16; i++) {
          const a = i * 0.3927;
          m.box(0x2c2a2a, 0.125, 0.12, 0.13, Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24, F.Plain, 0, -a + Math.PI / 2);
          m.box(0x353232, 0.06, 0.03, 0.17, Math.cos(a) * 0.24, 0.1, Math.sin(a) * 0.24, F.Plain, 0, -a);
        }
        break;
      case 'papers':
        for (let i = 0; i < 7; i++) {
          const a = i * 2.4, r = 0.14 + k(i) * 0.5, w = 0.1, d = 0.14, X = Math.cos(a) * r, Z = Math.sin(a) * r, b = k(i + 3) * 3;
          const p = (u: number, v: number, y: number): Point => [X + Math.cos(b) * u * w + Math.sin(b) * v * d, y, Z - Math.sin(b) * u * w + Math.cos(b) * v * d];
          m.quad(shade(c ?? 0x8f897b, 0.7 + k(i + 1) * 0.36), p(-1, 1, 0.008), p(1, 1, 0.012 + k(i) * 0.02), p(1, -1, 0.01), p(-1, -1, 0.006), F.Plain);
          // Columns of print and a dark picture.
          for (const [u0, u1, v0, v1, ink] of [[-0.8, 0.8, -0.86, -0.7, 0x3f3b36], [-0.8, -0.06, -0.55, 0.85, 0x6e695f], [0.06, 0.8, -0.55, 0.1, 0x57534c], [0.06, 0.8, 0.2, 0.85, 0x6e695f]]) {
            m.quad(ink, p(u0, v1, 0.026), p(u1, v1, 0.03), p(u1, v0, 0.026), p(u0, v0, 0.022), F.Plain);
          }
        }
        break;
      case 'bricks':
        for (let i = 0; i < 13; i++) {
          const a = i * 2.4, r = Math.sqrt(k(i)) * 0.62;
          m.box(shade(c ?? 0x94533d, 0.75 + k(i + 2) * 0.45), 0.2 * (0.5 + k(i + 1) * 0.5), 0.062, 0.095, Math.cos(a) * r, 0, Math.sin(a) * r, F.Concrete, 0, k(i + 4) * 6);
        }
        for (let i = 0; i < 12; i++) m.rock(c ?? 0x7d6a5c, 0.03 + k(i) * 0.03, 0.025, 0.03, (k(i + 11) - 0.5) * 1.4, 0.008, (k(i + 13) - 0.5) * 1.3);
        break;
      case 'canvas': {
        // A tarpaulin that blew off its load and settled over something flat.
        const w = 1.5 + k(1) * 0.6, d = 1.1 + k(2) * 0.4;
        m.sheet(shade(c ?? 0x5d6048, 0.85 + k(3) * 0.3), 14, 10, w, d, (u, v) => {
          const a = u * 2 - 1, b = v * 2 - 1, rim = Math.max(Math.abs(a), Math.abs(b));
          const fold = Math.abs(Math.sin(u * 9 + v * 4 + s * 7)) * 0.045 + Math.abs(Math.sin(v * 11 - u * 3 + s)) * 0.035;
          return [a * w / 2 * (1 + 0.06 * Math.sin(v * 9 + s)), rim > 0.98 ? 0.004 : 0.02 + fold * (1.2 - rim) + 0.05 * (1 - rim * rim), b * d / 2 * (1 + 0.07 * Math.sin(u * 7 + s * 3))];
        }, F.Cloth);
        m.box(plank, w * 0.5, 0.03, 0.12, w * 0.4, 0, d * 0.42, F.Wood, 0, 0.5);
        break;
      }
      case 'ladder':
        for (const i of sides) m.box(shade(c ?? plank, 0.9), 2.1, 0.045, 0.05, 0, 0.004, i * 0.19, F.Wood);
        for (let i = 0; i < 7; i++) m.pipe(shade(c ?? plank, 0.8), [i * 0.3 - 0.9, 0.03, -0.18], [i * 0.3 - 0.9, 0.03, 0.18], 0.016, F.Wood, 6);
        break;
      case 'wheel':
        // A wagon wheel laid on its side.
        m.post(0x5e473b, 0.44, 0.07, 0, 0, 0, F.Rust, 26);
        m.post(0x8f8a82, 0.4, 0.03, 0, 0.07, 0, F.Iron, 26, 0.96);
        m.post(0x4d3c33, 0.3, 0.012, 0, 0.094, 0, F.Rust, 22);
        m.post(0x6a5144, 0.11, 0.05, 0, 0.09, 0, F.Rust, 14, 0.8);
        for (let i = 0; i < 6; i++) m.box(0x3a2f2a, 0.09, 0.005, 0.09, Math.cos(i * 1.047) * 0.2, 0.104, Math.sin(i * 1.047) * 0.2, F.Plain, 0, -i * 1.047);
        break;
      case 'coal':
        for (let i = 0; i < 46; i++) {
          const a = i * 2.4, r = Math.sqrt(k(i)) * 0.7, t = 0.035 + k(i + 3) * 0.05;
          m.rock(shade(c ?? 0x34302f, 0.8 + k(i + 5) * 0.7), t * 1.3, t, t * 1.1, Math.cos(a) * r, t * 0.3 + (0.7 - r) * 0.05, Math.sin(a) * r * 0.8);
        }
        break;
      case 'sacks':
        for (let i = 0; i < 3; i++) m.at(i * 0.36 - 0.36, 0, k(i) * 0.3 - 0.15, k(i + 2) * 2, () => {
          m.hull(shade(c ?? 0x9c8764, 0.8 + k(i + 1) * 0.3), [[0, 0.44, 0.24], [0.05, 0.52, 0.32], [0.1, 0.48, 0.28], [0.125, 0.34, 0.18]], F.Cloth);
        });
        for (let i = 0; i < 14; i++) m.rock(0xb3a27c, 0.02, 0.012, 0.02, (k(i + 11) - 0.5) * 1.2, 0.004, 0.2 + k(i + 13) * 0.3, F.Plain);
        break;
      case 'tins':
        for (let i = 0; i < 7; i++) {
          const a = i * 2.4, r = 0.1 + k(i) * 0.4, X = Math.cos(a) * r, Z = Math.sin(a) * r, t = shade([0x8d8a82, 0x7a5a46, 0x5f6f5e][i % 3], 0.8 + k(i + 2) * 0.4);
          if (i % 2) m.post(t, 0.045, 0.1, X, 0, Z, F.Zinc, 10);
          else m.pipe(t, [X, 0.045, Z], [X + Math.cos(a) * 0.1, 0.045, Z + Math.sin(a) * 0.1], 0.045, F.Rust, 10);
        }
        break;
      case 'logs':
        for (let i = 0; i < 3; i++) {
          const l = 0.9 + k(i) * 0.7, t = 0.05 + k(i + 2) * 0.03;
          m.at(0, 0, i * 0.17 - 0.17, (k(i + 5) - 0.5) * 0.5, () => {
            m.pipe(shade(c ?? 0x7b6048, 0.85 + k(i) * 0.3), [-l / 2, t, 0], [l / 2, t, 0], t, F.Bark, 9, 0.85);
            m.pipe(0xa98c68, [l / 2, t, 0], [l / 2 + 0.004, t, 0], t * 0.8, F.Planks, 9);
          });
        }
        break;
      case 'chips':
        for (let i = 0; i < 22; i++) {
          const a = i * 2.4, r = Math.sqrt(k(i)) * 0.6, t = 0.02 + k(i + 3) * 0.045;
          m.rock(shade(c ?? 0x8b8175, 0.8 + k(i + 5) * 0.4), t * 1.3, t * 0.8, t, Math.cos(a) * r, t * 0.2, Math.sin(a) * r);
        }
    }
  });
}
