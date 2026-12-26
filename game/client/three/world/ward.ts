import { along, black, type Builder, Finish as F, iron, Leaf, type Model, noise, type Point, rust, sides, steel } from './model';
import { bush, ivy } from './nature';
import { sign } from './materials';
import { casement, dim, gooseneck } from './structures';
import { fanUnit, wetRoof } from './street';

// The hospital: stained pale concrete with a green band, glass, steel and plastic.

const wall = 0xb3afa4, band = 0x4d6a5c, pale = 0x9fcdb0, cold = 0xa9e8c4;

function strips(m: Model, w: number, h: number, z: number, n: number) {
  for (let i = 1; i < n; i++) m.box(0x8b877d, 0.022, h, 0.02, -w / 2 + i * w / n, 0, z + 0.004, F.Concrete);
  m.box(band, w + 0.01, 0.42, 0.03, 0, 0, z + 0.002, F.Paint);
  m.box(0x8b877d, w + 0.02, 0.035, 0.045, 0, 0.42, z, F.Concrete);
}

/** A wire trolley full of linen. */
export function linenCart(m: Model, x: number, z: number, yaw: number, s: number) {
  m.at(x, 0, z, yaw, () => {
    const w = 0.44, d = 0.32, h = 0.6;
    for (const i of sides) for (const j of sides) {
      m.post(steel, 0.012, h, i * w / 2, 0.08, j * d / 2, F.Iron, 5);
      m.pipe(black, [i * w * 0.42, 0.04, j * d / 2 - 0.015], [i * w * 0.42, 0.04, j * d / 2 + 0.015], 0.04, F.Plain, 9);
    }
    for (const y of [0.1, 0.36, h + 0.07]) {
      for (const j of sides) m.pipe(steel, [-w / 2, y, j * d / 2], [w / 2, y, j * d / 2], 0.008, F.Iron, 4);
      for (const i of sides) m.pipe(steel, [i * w / 2, y, -d / 2], [i * w / 2, y, d / 2], 0.008, F.Iron, 4);
    }
    for (let i = 1; i < 6; i++) m.post(steel, 0.005, h, -w / 2 + i * w / 6, 0.09, d / 2, F.Iron, 4);
    m.box(steel, w, 0.012, d, 0, 0.095, 0, F.Iron);
    for (let i = 0; i < 5; i++) m.rock(i % 2 ? 0xc9c5b8 : 0xb5b1a4, 0.14, 0.09, 0.12, (noise(i + s) - 0.5) * 0.2, 0.2 + i * 0.08, (noise(i * 3 + s) - 0.5) * 0.1, F.Cloth);
  });
}

export const wing = (kind: 'main' | 'ward' | 'clinic' | 'laundry'): Builder => (m, w, d, s) => {
  const h = { main: 3.35, ward: 2.95, clinic: 2.25, laundry: 2.2 }[kind], gap = kind === 'main' ? 0.06 : 0.5, front = d / 2 - gap, deep = front + d / 2, z = (front - d / 2) / 2;
  const floors = h > 2.6 ? 2 : 1, cols = Math.round(w / 1.05), pick = (i: number) => noise(i * 3.7 + s * 13);
  m.box(wall, w - 0.02, h, deep, 0, 0, z, F.Concrete);
  strips(m, w, h, front, cols);
  for (const i of sides) m.at(i * (w / 2 - 0.01), 0, z, i * Math.PI / 2, () => {
    strips(m, deep, h, 0, 4);
    for (let f = 0; f < floors; f++) for (const j of [-1, 0, 1]) casement(m, j * deep * 0.3, 0.66 + f * 1.24, 0, 0.62, 0.56, pick(j + f * 3 + i) > 0.6 ? pale : 0, 2, 2, 0x59625c);
  });
  wetRoof(m, w, deep, h, z, s, 0x494e55);
  fanUnit(m, w * 0.02, h + 0.02, z - deep * 0.2, 1.3, 0.62, 0.42);
  m.pipe(0x8d8a83, [-w * 0.42, h + 0.12, z - deep * 0.32], [-w * 0.1, h + 0.12, z - deep * 0.32], 0.05, F.Zinc, 8);
  for (let f = 0; f < floors; f++) for (let i = 0; i < cols; i++) {
    const x = (i - (cols - 1) / 2) * w / cols;
    if (kind === 'main' && Math.abs(x) < 3.5) continue;
    if (kind !== 'main' && f === 0 && Math.abs(x) < 0.75) continue;
    if (kind === 'laundry' && x > w * 0.2) continue;
    const lit = pick(i + f * 11) > 0.55;
    casement(m, x, 0.64 + f * 1.24, front, 0.64, 0.6, lit ? pale : 0, 2, 2, 0x59625c);
    for (let k = 0; k < 2; k++) m.box(0x6b665b, 0.02, 0.3 + pick(i + k) * 0.5, 0.004, x - 0.3 + k * 0.6, 0.1 + f * 1.24, front + 0.012, F.Plain);
  }
  for (const i of sides) m.pipe(0x7b7a72, [i * (w / 2 - 0.12), 0.04, front + 0.05], [i * (w / 2 - 0.12), h - 0.05, front + 0.05], 0.036, F.Paint, 7);
  if (kind === 'main') return entrance(m, front, h);
  // A green double door under a lamp, up one step.
  m.box(0x8b877d, 1.5, 0.08, gap * 0.8, 0, 0, front + gap * 0.4, F.Concrete);
  m.box(0x5b625c, 1.1, 1.4, 0.05, 0, 0.08, front, F.Paint);
  for (const i of sides) {
    m.box(0x3f7059, 0.5, 1.32, 0.05, i * 0.256, 0.09, front + 0.02, F.Paint);
    m.box(cold, 0.1, 0.34, 0.012, i * 0.13, 0.86, front + 0.048, F.Blinds);
    m.box(steel, 0.02, 0.2, 0.03, i * 0.05, 0.62, front + 0.055, F.Iron);
  }
  m.box(0x47554d, 1.5, 0.06, 0.5, 0, 1.6, front + 0.22, F.Paint, 0.12);
  m.box(0xeffce8, 0.62, 0.035, 0.07, 0, 1.55, front + 0.24, F.Bulb);
  m.light(0, 1.5, front + 0.32, 0xd8ffdc, 1.35);
  sign(m, kind === 'laundry' ? 6 : 5, 1.1, 0.2, 0, 1.74, front + 0.02);
  gooseneck(m, -w * 0.3, 1.36, front, 1, 0xffd9a0);
  if (kind === 'laundry') {
    // The chute that drops linen into the carts.
    const x = w * 0.33;
    m.box(0x9da3a5, 0.62, 0.5, 0.4, x, 1.24, front + 0.14, F.Zinc);
    m.hull(0x9da3a5, [[0.66, 0.6, 0.34, x, front + 0.24], [1.26, 0.62, 0.42, x, front + 0.16]], F.Zinc);
    m.box(0x1c1e1f, 0.5, 0.02, 0.26, x, 0.655, front + 0.25, F.Plain);
    linenCart(m, x, front + 0.27, 0, s);
    linenCart(m, x - 0.62, front + 0.26, 0.05, s + 3);
    linenCart(m, -w * 0.36, front + 0.26, 0, s + 5);
  } else {
    linenCart(m, w * 0.4, front + 0.26, 0, s);
    for (let i = 0; i < 4; i++) bush(m, -w * 0.44 + i * w * 0.075, front + 0.22, 0.55, i + s * 3, 0x9aa47e, i % 2 ? Leaf.Oak : Leaf.Shrub);
    if (kind === 'ward') for (let i = 0; i < 3; i++) bush(m, w * 0.18 + i * w * 0.07, front + 0.22, 0.55, i + s * 7, 0x8d9a76);
    ivy(m, -w * 0.42, h - 0.2, front + 0.03, 0.9, 1.5, s, 0x9ca57a);
  }
};

/** The lobby behind glass, the name over it and the lit cross. */
function entrance(m: Model, z: number, h: number) {
  m.box(0x39423f, 6.7, 1.86, 0.08, 0, 0.02, z - 0.01, F.Paint);
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.735;
    m.box(Math.abs(i) === 1 || i === 0 ? 0xfff2d6 : 0xd6e6cf, 0.69, 1.62, 0.02, x, 0.1, z + 0.035, F.Lobby);
    m.box(0x6f7a75, 0.035, 1.72, 0.05, x + 0.3675, 0.05, z + 0.05, F.Paint);
    m.box(0x6f7a75, 0.72, 0.04, 0.045, x, 1.3, z + 0.05, F.Paint);
    if (Math.abs(i) < 2) for (const j of sides) m.pipe(steel, [x + j * 0.05, 0.6, z + 0.07], [x + j * 0.05, 1.0, z + 0.07], 0.012, F.Iron, 5);
  }
  m.box(0x6f7a75, 0.035, 1.72, 0.05, -4.5 * 0.735, 0.05, z + 0.05, F.Paint);
  for (let i = -2; i <= 2; i++) m.light(i * 1.4, 0.5, z + 0.4, 0xffe6bd, 0.45);
  m.box(dim(wall, 1.06), 6.9, 1.02, 0.2, 0, h - 0.72, z - 0.04, F.Concrete);
  m.box(0x8b877d, 7.0, 0.09, 0.28, 0, h + 0.28, z - 0.04, F.Concrete);
  sign(m, 0, 4.0, 0.62, 0.62, h - 0.52, z + 0.066);
  for (const i of [0, 1]) m.box(0x3fe07c, i ? 0.66 : 0.23, i ? 0.23 : 0.66, 0.06, -2.15, h - (i ? 0.33 : 0.545), z + 0.09, F.Bulb);
  m.light(-2.15, h - 0.2, z + 0.3, 0x4be088, 1.35);
}

/** The glass roof over the ambulance bay. It is drawn apart from the building, so it can be cut away alone. */
export function canopy(m: Model, w: number, deep: number, z: number, y: number) {
  const c = 0x2f4d47, n = 8, drop = 0.2;
  for (let i = 0; i <= n; i++) m.beam(c, [-w / 2 + i * w / n, y + 0.36, z], [-w / 2 + i * w / n, y + 0.36 - drop, z + deep], 0.05, 0.08, F.Paint);
  for (let k = 0; k <= 3; k++) m.box(c, w + 0.05, 0.06, 0.05, 0, y + 0.33 - drop * k / 3, z + k * deep / 3, F.Paint);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const x = -w / 2 + (i + 0.5) * w / n, z0 = z + k * deep / 3, y0 = y + 0.375 - drop * k / 3, half = w / n / 2 - 0.02;
    m.quad(0x8fa9a6, [x - half, y0 - drop / 3, z0 + deep / 3], [x + half, y0 - drop / 3, z0 + deep / 3], [x + half, y0, z0], [x - half, y0, z0], F.Cracked);
  }
  m.box(c, w + 0.12, 0.2, 0.09, 0, y, z + deep, F.Paint);
  for (const i of sides) m.box(c, 0.09, 0.2, deep, i * (w / 2 + 0.02), y + 0.05, z + deep / 2, F.Paint);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * w * 0.21;
    m.box(0xefe0be, 0.66, 0.035, 0.09, x, y - 0.03, z + deep * 0.72, F.Bulb);
    m.light(x, y - 0.06, z + deep * 0.76, 0xffe9c4, 0.55);
    // The tubes seen through the glass.
    m.box(0x8d8468, 0.6, 0.008, 0.07, x, y + 0.385 - drop * 0.5, z + deep * 0.5, F.Bulb, drop / deep);
  }
  for (const i of sides) m.beam(c, [i * w * 0.48, y - 0.8, z + 0.02], [i * w * 0.48, y + 0.1, z + deep * 0.7], 0.06, 0.06, F.Paint);
}

/** A water-filled plastic barrier. */
export const orange: Builder = along((m, w, d, s) => {
  const h = 0.56, n = w > 1.2 ? 2 : 1, l = w / n;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * l, c = [0xc4632e, 0xb5592c][(i + Math.floor(s * 5)) % 2];
    m.hull(c, [[0, l * 0.97, d], [0.1, l * 0.97, d], [0.2, l * 0.95, d * 0.62], [h - 0.05, l * 0.95, d * 0.5], [h, l * 0.9, d * 0.4]], F.Paint);
    for (const j of sides) {
      m.box(0x3a2a22, l * 0.16, 0.07, d * 1.002, x + j * l * 0.25, 0, 0, F.Plain);
      m.box(dim(c, 0.72), l * 0.3, 0.17, 0.012, x + j * l * 0.2, 0.26, d * 0.285, F.Paint, -0.1);
      m.post(0x3a2a22, 0.022, 0.03, x + j * l * 0.32, h - 0.01, 0, F.Plain, 7);
    }
    m.box(0xd9d3c0, l * 0.8, 0.05, 0.01, x, 0.455, d * 0.262, F.Paint, -0.08);
  }
});

/** Bulk oxygen on a plinth, with frost at the foot of the tank and a ladder. */
export const oxygen: Builder = (m, w, d, s) => {
  const r = Math.min(w, d) * 0.36, base = 0.34;
  m.box(0x8b877d, w, 0.12, d, 0, 0, 0, F.Concrete);
  for (let i = 0; i < 4; i++) m.box(0x9a978e, 0.1, base, 0.1, Math.cos(i * 1.571 + 0.785) * r * 0.8, 0.1, Math.sin(i * 1.571 + 0.785) * r * 0.8, F.Iron);
  m.post(0xc2c3bd, r * 0.7, 0.18, 0, base - 0.02, 0, F.Paint, 24, 1 / 0.7);
  m.post(0xc2c3bd, r, 1.75, 0, base + 0.15, 0, F.Paint, 28);
  m.post(0xc2c3bd, r, 0.16, 0, base + 1.9, 0, F.Paint, 28, 0.8);
  m.post(0xb6b7b1, r * 0.8, 0.1, 0, base + 2.06, 0, F.Paint, 24, 0.4);
  for (const y of [0.42, 1.2, 1.9]) m.post(0x9a9b95, r * 1.012, 0.035, 0, base + y, 0, F.Iron, 28);
  m.post(0x4c7a64, r * 1.008, 0.2, 0, base + 0.86, 0, F.Paint, 28);
  m.post(iron, 0.07, 0.14, 0, base + 2.14, 0, F.Iron, 9);
  for (const i of sides) m.pipe(steel, [r * 0.62 + i * 0.1, 0.1, r * 0.82], [r * 0.62 + i * 0.1, base + 2.1, r * 0.82], 0.012, F.Iron, 5);
  for (let i = 0; i < 12; i++) m.box(steel, 0.2, 0.012, 0.018, r * 0.62, 0.24 + i * 0.18, r * 0.82, F.Iron);
  m.box(0x9da3a5, 0.4, 0.56, 0.24, -w * 0.28, 0.12, d * 0.34);
  m.hose(0xc9d4d4, [[-w * 0.28, 0.5, d * 0.3], [-w * 0.2, 0.74, d * 0.2], [-r * 0.3, 0.42, r * 0.5]], 0.03, F.Paint, 7);
  for (let i = 0; i < 5; i++) m.box(0xd3dcdc, 0.012, 0.46, 0.2, w * 0.2 + i * 0.05, 0.12, d * 0.36, F.Zinc);
  for (const i of sides) for (const j of sides) m.post(0xb98f2e, 0.035, 0.6, i * w * 0.46, 0.1, j * d * 0.46, F.Paint, 8);
  for (const i of sides) m.pipe(0xb98f2e, [i * w * 0.46, 0.62, -d * 0.46], [i * w * 0.46, 0.62, d * 0.46], 0.018, F.Paint, 6);
  m.box(0x3f7059, 0.4, 0.13, 0.012, r * -0.1, base + 1.4, r * 0.995, F.Paint);
};

/**
 * The ring the waste tank sat in: a bolted iron collar on a round kerb, with the four arms that held
 * the tank, torn pipes on both sides and jelly still on the lip.
 */
export const cradle: Builder = (m, w, d, s) => {
  const r = Math.min(w, d) * 0.41, c = 0x6a4a3c, n = 40;
  m.post(0x837e74, r + 0.18, 0.07, 0, 0, 0, F.Concrete, 40);
  m.post(0x3b4146, r - 0.16, 0.012, 0, 0.066, 0, F.Glass, 32);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, arc = Math.PI * 2 * r / n * 1.05;
    m.at(Math.cos(a) * r, 0, Math.sin(a) * r, -a + Math.PI / 2, () => {
      m.box(c, arc, 0.26, 0.05, 0, 0.07, 0.07, F.Rust);
      m.box(c, arc, 0.26, 0.05, 0, 0.07, -0.07, F.Rust);
      m.box(dim(c, 1.16), arc, 0.045, 0.25, 0, 0.31, 0, F.Rust);
      if (i % 2 === 0) {
        m.post(0x8b8378, 0.022, 0.09, 0, 0.35, 0.07, F.Iron, 6);
        m.box(dim(c, 0.8), 0.035, 0.25, 0.1, 0, 0.07, 0.13, F.Rust);
      }
      if (i % 10 === 5) {
        // An arm that curves up and out, with a pad where the tank rested.
        const arm: Point[] = [[0, 0.34, 0.06], [0, 0.52, 0.1], [0, 0.74, 0.02], [0, 0.96, -0.12]];
        for (const j of sides) for (let k = 0; k < 3; k++) m.beam(c, [j * 0.075, arm[k][1], arm[k][2]], [j * 0.055, arm[k + 1][1], arm[k + 1][2]], 0.03, 0.17 - k * 0.03, F.Rust);
        m.box(dim(c, 1.1), 0.24, 0.05, 0.2, 0, 0.95, -0.13, F.Rust, 0.4);
        m.box(dim(c, 0.9), 0.3, 0.12, 0.26, 0, 0.32, 0.06, F.Rust);
      }
    });
  }
  // Pipes that were torn off on both sides.
  const bore = 0.13;
  for (const i of sides) {
    const x0 = i * (r + 0.06), x1 = i * (w / 2 - 0.02), z = i * d * 0.2;
    m.pipe(0x7d8588, [x0, 0.24, z], [x1, 0.24, z], bore, F.Zinc, 16);
    m.pipe(0x141414, [x1, 0.24, z], [x1 + i * 0.004, 0.24, z], bore * 0.82, F.Plain, 14);
    for (const t of [0.15, 0.85]) m.pipe(rust, [x0 + (x1 - x0) * t - 0.018, 0.24, z], [x0 + (x1 - x0) * t + 0.018, 0.24, z], bore * 1.32, F.Rust, 16);
    m.hose(0x7d8588, [[x0 + i * 0.1, 0.2, -z * 1.6], [x0 + i * 0.12, 0.5, -z * 1.9], [x0 - i * 0.02, 0.72, -z * 2.1]], 0.09, F.Rust, 12);
    m.post(rust, 0.13, 0.035, x0 - i * 0.02, 0.72, -z * 2.1, F.Rust, 14);
    m.hose(0x2b2825, [[x0, 0.1, z * 0.3], [x0 + i * 0.1, 0.05, z * -0.3], [x1 - i * 0.05, 0.03, z * -0.8]], 0.022, F.Plain, 6);
  }
  for (let i = 0; i < 12; i++) m.rock(i % 3 ? 0x9a3a22 : 0xd0602c, 0.05 + noise(i) * 0.06, 0.035, 0.06, (noise(i * 3) - 0.5) * 0.7, 0.33 - (i % 4) * 0.09, r + 0.06 + (i % 4) * 0.035, i % 3 ? F.Glass : F.Bulb);
  m.light(0, 0.35, r + 0.16, 0xff7a3a, 0.7);
  m.smoke(0, 0.2, 0, 0xa8705a, 1.3);
  m.smoke(0.1, 0.3, r + 0.12, 0xc08060, 0.7);
};
