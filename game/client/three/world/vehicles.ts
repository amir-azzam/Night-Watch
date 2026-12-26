import { along, black, type Builder, Finish as F, iron, type Model, noise, type Point, rust, sides, steel } from './model';
import { sign } from './materials';
import { litter } from './nature';
import { dim } from './structures';

const white = 0xc9c6bb, green = 0x2f7a5c, teal = 0x3d7572, rubber = 0x292625;

/** One slice of a car body: where it is, how wide, and the heights of its sill, belt and top. */
type Slice = [x: number, width: number, sill: number, belt: number, top: number, topWidth: number];

/** A smooth body drawn through slices from tail to nose. */
function shell(m: Model, c: number, slices: Slice[], f = F.Paint, steps = 20) {
  const last = slices.length - 1, x0 = slices[0][0], x1 = slices[last][0];
  const at = (x: number): number[] => {
    let i = 1;
    while (i < last && x > slices[i][0]) i++;
    const a = slices[i - 1], b = slices[i], t = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0] || 1))), k = t * t * (3 - 2 * t);
    return a.map((v, j) => v + (b[j] - v) * k);
  };
  m.sheet(c, steps, 14, 1.4, x1 - x0, (u, v) => {
    const x = x0 + u * (x1 - x0), [, w, sill, belt, top, tw] = at(x), side = v < 0.5 ? -1 : 1, t = Math.abs(v - 0.5) * 2;
    // From the middle of the roof (t = 0) down to the sill (t = 1).
    const y = t < 0.3 ? top - 0.006 * t : t < 0.45 ? top + (belt - top) * ((t - 0.3) / 0.15) ** 1.5 : t < 0.72 ? belt + (sill + (belt - sill) * 0.55 - belt) * (t - 0.45) / 0.27 : sill + (belt - sill) * 0.55 * (1 - (t - 0.72) / 0.28);
    const half = t < 0.3 ? tw / 2 * (t / 0.3) : t < 0.45 ? tw / 2 + (w * 0.485 - tw / 2) * (t - 0.3) / 0.15 : t < 0.72 ? w * (0.485 + 0.015 * (t - 0.45) / 0.27) : w * (0.5 - 0.03 * (t - 0.72) / 0.28);
    return [x, y, side * half];
  }, f);
}

function wheels(m: Model, xs: number[], b: number, r: number, wide = 0.13, hub = 0x8c8a84) {
  for (const x of xs) for (const s of sides) {
    const z = s * (b / 2 - wide / 2 - 0.012);
    m.pipe(0x161616, [x, r + 0.02, z - s * wide * 0.7], [x, r + 0.02, z + s * wide * 0.42], r * 1.2, F.Plain, 16);
    m.pipe(rubber, [x, r, z - wide / 2], [x, r, z + s * wide / 2], r, F.Plain, 18);
    m.pipe(hub, [x, r, z], [x, r, z + s * (wide / 2 + 0.004)], r * 0.62, F.Iron, 14);
    m.pipe(iron, [x, r, z], [x, r, z + s * (wide / 2 + 0.012)], r * 0.22, F.Iron, 8);
    for (let i = 0; i < 5; i++) m.pipe(black, [x + Math.cos(i * 1.257) * r * 0.42, r + Math.sin(i * 1.257) * r * 0.42, z], [x + Math.cos(i * 1.257) * r * 0.42, r + Math.sin(i * 1.257) * r * 0.42, z + s * (wide / 2 + 0.007)], r * 0.09, F.Plain, 6);
  }
}

function face(m: Model, x: number, b: number, y: number, dir: number, lit: number) {
  m.box(0x4d4b48, 0.05, 0.085, b * 0.95, x - dir * 0.02, y - 0.16, 0, F.Plain);
  for (const s of sides) {
    m.pipe(lit, [x - dir * 0.06, y, s * b * 0.35], [x - dir * 0.012, y, s * b * 0.35], 0.055, F.Glass, 10);
    m.box(dir > 0 ? 0xa86a2c : 0x7a2b22, 0.02, 0.05, b * 0.1, x - dir * 0.012, y - 0.03, s * b * 0.45, F.Paint);
  }
}

const paints = [0x7f8b92, 0x9b968a, 0x5c7472, 0x8c5a43, 0x5a6878, 0x747a6c];

/** A family car, dented and left. Some stand with the bonnet sprung open. */
export const car: Builder = along((m, l, b, s) => {
  const c = paints[Math.floor(s * 6)], e = l / 2 - 0.02, w = b * 0.97, wreck = noise(s * 17) > 0.5;
  wheels(m, [-l * 0.31, l * 0.315], b, 0.175, 0.13);
  m.box(0x232120, l * 0.9, 0.12, b * 0.8, 0, 0.14, 0, F.Plain);
  shell(m, c, [
    [-e, w * 0.82, 0.24, 0.4, 0.46, w * 0.66], [-e + 0.1, w * 0.95, 0.18, 0.47, 0.54, w * 0.78], [-l * 0.22, w, 0.16, 0.5, 0.56, w * 0.84],
    [l * 0.12, w, 0.16, 0.5, 0.56, w * 0.84], [l * 0.3, w * 0.99, 0.17, 0.47, 0.54, w * 0.74], [e - 0.08, w * 0.93, 0.2, 0.42, 0.47, w * 0.7], [e, w * 0.8, 0.25, 0.36, 0.4, w * 0.6],
  ], F.Paint, 26);
  // The cabin: a dark glass body, a painted roof on it, and pillars.
  const g0 = -l * 0.35, g1 = l * 0.21;
  shell(m, 0x28333a, [[g0, w * 0.8, 0.46, 0.5, 0.52, w * 0.7], [g0 + l * 0.13, w * 0.86, 0.46, 0.58, 0.845, w * 0.6], [g1 - l * 0.17, w * 0.86, 0.46, 0.58, 0.85, w * 0.6], [g1, w * 0.84, 0.46, 0.5, 0.53, w * 0.74]], F.Cracked, 14);
  shell(m, dim(c, 1.04), [[g0 + l * 0.11, w * 0.62, 0.83, 0.845, 0.86, w * 0.5], [g0 + l * 0.17, w * 0.69, 0.82, 0.855, 0.885, w * 0.56], [g1 - l * 0.2, w * 0.69, 0.82, 0.855, 0.885, w * 0.56], [g1 - l * 0.145, w * 0.63, 0.82, 0.84, 0.855, w * 0.5]], F.Paint, 8);
  for (const i of sides) {
    const z = i * w * 0.435, t = i * w * 0.32;
    m.beam(c, [g1 - 0.02, 0.53, z], [g1 - l * 0.16, 0.86, t], 0.035, 0.03, F.Paint);
    m.beam(c, [g0 + 0.03, 0.53, z], [g0 + l * 0.12, 0.86, t], 0.06, 0.03, F.Paint);
    m.beam(c, [-l * 0.05, 0.53, z * 1.01], [-l * 0.06, 0.86, t], 0.045, 0.03, F.Paint);
    m.box(0x26211f, 0.012, 0.28, 0.008, -l * 0.05, 0.23, i * w * 0.497, F.Plain);
    m.box(0x26211f, 0.012, 0.28, 0.008, l * 0.17, 0.23, i * w * 0.495, F.Plain);
    m.box(steel, 0.07, 0.016, 0.014, -l * 0.02, 0.45, i * w * 0.496, F.Iron);
    m.box(c, 0.05, 0.05, 0.09, l * 0.15, 0.56, i * w * 0.5);
  }
  face(m, e, b, 0.37, 1, 0xbcbcae);
  face(m, -e, b, 0.4, -1, 0x7a2b22);
  m.box(0x211f1e, 0.02, 0.07, b * 0.42, e - 0.005, 0.33, 0, F.Plain);
  if (wreck) {
    m.at(l * 0.2, 0.56, 0, 0, () => {
      m.box(dim(c, 0.92), l * 0.27, 0.018, w * 0.78, l * 0.12, 0.06, 0, F.Paint, 0.02, 0.03, 0.4);
    });
    m.box(0x3a3634, l * 0.2, 0.1, w * 0.62, l * 0.31, 0.46, 0, F.Iron);
    m.pipe(rust, [l * 0.27, 0.56, 0], [l * 0.34, 0.56, 0.02], 0.045, F.Rust, 8);
  }
  if (s < 0.4) litter(m, -l * 0.05, 0, 0.001, 1, s, [0x8a6a34]);
  for (let i = 0; i < 6; i++) {
    const x = (noise(i + s * 7) - 0.5) * l * 0.36 - l * 0.08, z = (noise(i * 3 + s) - 0.5) * w * 0.5;
    m.at(0, 0.875, 0, 0, () => litter(m, x, z, 0.04, 1, i, [0xa07a3a, 0x86602e]));
  }
});

/** A city bus. Panes are gone from most of its windows. */
export const bus: Builder = along((m, l, b, s) => {
  const e = l / 2 - 0.015, w = b * 0.98, wrecked = s < 0.75;
  wheels(m, [-l * 0.3, l * 0.31], b, 0.24, 0.16, 0x9a978e);
  m.box(0x232120, l * 0.94, 0.16, b * 0.82, 0, 0.14, 0, F.Plain);
  shell(m, white, [[-e, w * 0.9, 0.2, 1.36, 1.42, w * 0.72], [-e + 0.07, w, 0.18, 1.42, 1.5, w * 0.8], [0, w, 0.18, 1.42, 1.5, w * 0.8], [e - 0.1, w, 0.18, 1.42, 1.5, w * 0.8], [e, w * 0.92, 0.2, 1.34, 1.42, w * 0.7]], F.Paint, 24);
  for (const j of sides) {
    const z = j * w * 0.497;
    m.box(teal, l * 0.975, 0.13, 0.016, 0, 0.53, z);
    m.box(teal, l * 0.975, 0.03, 0.016, 0, 0.45, z);
    m.box(0x1c2125, l * 0.95, 0.5, 0.012, -l * 0.005, 0.76, z, F.Glass);
    const n = Math.round(l / 0.48);
    for (let i = 0; i <= n; i++) m.box(white, 0.045, 0.52, 0.03, -l * 0.48 + i * l * 0.95 / n, 0.75, z);
    for (const y of [0.74, 1.25]) m.box(0x55534d, l * 0.95, 0.025, 0.026, -l * 0.005, y, z, F.Iron);
    for (let i = 0; i < n; i++) {
      const x = -l * 0.48 + (i + 0.5) * l * 0.95 / n, k = noise(i * 3 + s * 9 + j);
      if (wrecked && k > 0.45) for (let t = 0; t < 5; t++) {
        // Shards left along the frame.
        const X = x + (noise(t + k) - 0.5) * 0.36, up = t % 2 === 0, y = up ? 1.25 : 0.765, h = (0.08 + noise(t * 3 + k) * 0.14) * (up ? -1 : 1);
        m.quad(0x8fa0a4, [X - 0.06, y, z + j * 0.012], [X + 0.06, y, z + j * 0.012], [X + 0.02, y + h, z + j * 0.012], [X + 0.02, y + h, z + j * 0.012], F.Plain);
      } else if (k < 0.2) m.box(0xd8a052, l * 0.95 / n - 0.07, 0.44, 0.008, x, 0.79, z + j * 0.004, F.Blinds);
    }
    for (const x of [l * 0.4, -l * 0.08]) {
      if (j < 0) continue;
      m.box(0x17191a, 0.4, 1.02, 0.014, x, 0.24, z + 0.006, F.Plain);
      m.box(0x55534d, 0.02, 1.0, 0.024, x, 0.25, z + 0.008, F.Iron);
      for (const i of sides) m.box(0x55534d, 0.025, 1.04, 0.03, x + i * 0.2, 0.24, z, F.Iron);
    }
    m.box(0xa86a2c, 0.05, 0.035, 0.02, e - 0.1, 1.38, z * 0.98);
    m.beam(black, [e - 0.02, 1.22, z], [e + 0.0, 1.05, z + j * 0.012], 0.03, 0.02, F.Plain);
  }
  // Nose: a wide cracked screen, wipers, the route number, lamps and a bumper.
  m.box(0x2b373c, 0.02, 0.5, w * 0.84, e - 0.004, 0.72, 0, F.Cracked);
  m.box(white, 0.03, 0.52, 0.03, e - 0.002, 0.71, 0);
  for (const i of sides) m.beam(black, [e + 0.008, 0.74, i * 0.06], [e + 0.008, 1.02, i * 0.3], 0.012, 0.01, F.Plain);
  m.box(0x17191a, 0.02, 0.17, w * 0.72, e - 0.012, 1.24, 0, F.Plain);
  m.at(e + 0.0, 0, 0, Math.PI / 2, () => sign(m, 2, 0.3, 0.14, 0, 1.255, 0.002));
  m.box(teal, 0.018, 0.13, w * 0.9, e - 0.004, 0.53, 0);
  for (const i of sides) for (const k of [0, 1]) m.pipe(0xc9c6b6, [e - 0.04, 0.42, i * (w * 0.36 - k * 0.12)], [e + 0.004, 0.42, i * (w * 0.36 - k * 0.12)], 0.048, F.Glass, 10);
  m.box(0x3c3a37, 0.06, 0.12, w, e - 0.018, 0.2, 0, F.Plain);
  m.box(0x1c2125, 0.02, 0.36, w * 0.7, -e + 0.004, 0.86, 0, F.Glass);
  for (const i of sides) m.box(0x7a2b22, 0.02, 0.12, 0.09, -e + 0.004, 0.5, i * w * 0.4);
  // Roof units and hatches, with leaves blown against them.
  for (let i = -1; i <= 1; i++) {
    const x = i * l * 0.29 + 0.1;
    m.hull(0xb3b1a8, [[1.48, 0.62, b * 0.52, x], [1.565, 0.58, b * 0.48, x]]);
    m.box(0x3b3a37, 0.42, 0.012, b * 0.34, x, 1.565, 0, F.Plain);
    for (let j = 0; j < 6; j++) m.box(0x77746b, 0.4, 0.014, 0.025, x, 1.57, (j - 2.5) * b * 0.055, F.Iron);
    m.at(0, 1.495, 0, 0, () => litter(m, x + 0.3, 0.1, 0.3, 7, i + s * 5, [0x9a7436, 0x7d5a2c, 0x6d6a34]));
  }
  for (const y of [-0.46, 0.46]) m.box(0x9a978e, l * 0.94, 0.014, 0.018, 0, 1.485, y * w * 0.72, F.Iron);
  sign(m, 7, 0.6, 0.12, l * 0.17, 1.28, w * 0.5 + 0.006);
});

export function cross(m: Model, size: number, x: number, y: number, z: number, color = green, lit = false) {
  for (const i of [0, 1]) m.box(color, i ? size : size * 0.34, 0.014, i ? size * 0.34 : size, x, y + i * 0.004, z, lit ? F.Bulb : F.Paint);
}

/** A panel van, or with `medical` an ambulance with a box body. */
export const van = (medical: boolean): Builder => along((m, l, b, s) => {
  const c = medical ? white : [0x8d8874, 0x7a8078, 0x9a8f7c][Math.floor(s * 3)], e = l / 2 - 0.015, w = b * 0.98, cab = l * 0.12;
  wheels(m, [-l * 0.29, l * 0.31], b, 0.2, 0.15);
  m.box(0x232120, l * 0.92, 0.14, b * 0.8, 0, 0.14, 0, F.Plain);
  // Bonnet and cab.
  shell(m, c, [[cab - 0.1, w * 0.98, 0.2, 0.6, 0.66, w * 0.86], [l * 0.3, w * 0.98, 0.2, 0.58, 0.65, w * 0.82], [e - 0.08, w * 0.95, 0.22, 0.52, 0.58, w * 0.76], [e, w * 0.86, 0.26, 0.44, 0.5, w * 0.66]], F.Paint, 14);
  shell(m, 0x28333a, [[cab - 0.06, w * 0.93, 0.56, 0.66, 1.1, w * 0.74], [l * 0.18, w * 0.93, 0.56, 0.66, 1.1, w * 0.74], [l * 0.33, w * 0.9, 0.56, 0.6, 0.63, w * 0.82]], F.Cracked, 8);
  shell(m, c, [[cab - 0.08, w * 0.78, 1.05, 1.08, 1.13, w * 0.64], [l * 0.175, w * 0.78, 1.05, 1.08, 1.13, w * 0.64], [l * 0.215, w * 0.74, 1.03, 1.05, 1.08, w * 0.6]], F.Paint, 6);
  for (const i of sides) {
    m.beam(c, [l * 0.325, 0.62, i * w * 0.44], [l * 0.2, 1.08, i * w * 0.37], 0.045, 0.035, F.Paint);
    m.box(0x26211f, 0.012, 0.4, 0.008, l * 0.16, 0.24, i * w * 0.493, F.Plain);
    m.box(steel, 0.07, 0.016, 0.014, l * 0.18, 0.5, i * w * 0.492, F.Iron);
    m.box(0x2b2927, 0.05, 0.13, 0.05, l * 0.25, 0.68, i * w * 0.5, F.Plain);
  }
  // The body behind the cab.
  const x0 = -e, x1 = cab, x = (x0 + x1) / 2, long = x1 - x0, h = medical ? 1.36 : 1.3;
  shell(m, c, [[x0, w * 0.98, 0.24, h - 0.08, h - 0.02, w * 0.88], [x0 + 0.05, w, 0.22, h - 0.05, h, w * 0.92], [x1 - 0.06, w, 0.22, h - 0.05, h, w * 0.92], [x1, w * 0.96, 0.24, h - 0.1, h - 0.04, w * 0.86]], F.Paint, 14);
  for (const f of sides) m.hull(dim(c, 0.94), [[0.24, 0.012, w * 0.94, f > 0 ? x1 : x0], [h - 0.07, 0.012, w * 0.92, f > 0 ? x1 : x0]]);
  for (const i of sides) {
    const z = i * w * 0.499;
    if (medical) {
      m.box(green, long * 0.98, 0.12, 0.012, x, 0.5, z);
      m.box(0xb0683a, long * 0.98, 0.03, 0.012, x, 0.65, z);
      m.box(0x28333a, 0.42, 0.24, 0.012, x + long * 0.16, 0.9, z, F.Glass);
      m.box(0x9a978c, 0.44, 0.015, 0.02, x + long * 0.16, 0.88, z, F.Iron);
      m.box(green, 0.09, 0.26, 0.013, x - long * 0.24, 0.84, z);
      m.box(green, 0.26, 0.09, 0.014, x - long * 0.24, 0.925, z);
    } else {
      m.box(dim(c, 0.8), long * 0.98, 0.09, 0.012, x, 0.42, z);
      m.box(0x26211f, 0.012, 0.86, 0.008, x + long * 0.1, 0.3, z, F.Plain);
      m.box(0x55534d, long * 0.5, 0.02, 0.014, x - long * 0.1, 0.8, z, F.Iron);
    }
    m.box(0x7a2b22, 0.014, 0.16, 0.08, x0 - 0.002, 0.5, i * w * 0.42);
  }
  if (medical) {
    cross(m, 0.5, x - 0.05, h + 0.004, 0);
    m.box(0xb9b6ab, 0.36, 0.06, 0.4, x0 + 0.34, h - 0.005, 0, F.Zinc);
    m.box(0x3b3a37, 0.28, 0.01, 0.32, x0 + 0.34, h + 0.055, 0, F.Plain);
    // Beacons on the lip over the cab.
    m.box(0xb0aea4, 0.16, 0.05, w * 0.8, x1 - 0.06, h - 0.01, 0);
    for (const i of [-1, 0, 1]) m.box(i ? 0x9c3a2a : 0xd8d3c0, 0.12, 0.05, w * 0.16, x1 - 0.05, h + 0.035, i * w * 0.27, F.Glass);
    m.light(x1 + 0.1, h - 0.02, 0, 0xffc47a, 0.3);
  } else {
    m.box(0xa39f93, 0.5, 0.05, w * 0.4, x + 0.1, h, 0, F.Zinc);
    for (const i of sides) m.pipe(steel, [x0 + 0.1, h + 0.05, i * w * 0.36], [x1 - 0.1, h + 0.05, i * w * 0.36], 0.013, F.Iron, 5);
    m.at(0, h + 0.006, 0, 0, () => litter(m, x - 0.2, 0, 0.4, 8, s * 9, [0x9a7436, 0x7d5a2c]));
  }
  face(m, e, b, 0.44, 1, 0xcac7b4);
  m.box(0x211f1e, 0.02, 0.12, b * 0.46, e - 0.004, 0.36, 0, F.Plain);
  for (let i = -1; i <= 1; i++) m.box(steel, 0.024, 0.012, b * 0.45, e, 0.42 + i * 0.035, 0, F.Iron);
});

/** A refrigerated trailer standing on its legs. Doors at one end, the cooling unit at the other. */
export const trailer: Builder = along((m, l, b, s) => {
  const h = 1.42, low = 0.4, c = 0xb9bab5, half = l * 0.485;
  m.box(0x35332f, l * 0.94, 0.1, b * 0.7, 0, 0.3, 0, F.Iron);
  for (const x of [-l * 0.36, -l * 0.25]) for (const i of sides) {
    m.pipe(rubber, [x, 0.2, i * b * 0.32], [x, 0.2, i * b * 0.46], 0.2, F.Plain, 16);
    m.pipe(0x8c8a84, [x, 0.2, i * b * 0.4], [x, 0.2, i * b * 0.465], 0.11, F.Iron, 12);
  }
  for (const i of sides) {
    m.box(0x55534d, 0.08, 0.34, 0.08, l * 0.3, 0, i * b * 0.3, F.Iron);
    m.box(0x55534d, 0.2, 0.03, 0.18, l * 0.3, 0, i * b * 0.3, F.Iron);
    m.box(0x35332f, l * 0.36, 0.12, 0.03, l * 0.0, 0.24, i * b * 0.44, F.Iron);
  }
  // Panels, corner posts and a roof with shallow bows.
  m.box(c, half * 2 - 0.02, h - low, b * 0.95, 0, low, 0, F.Paint);
  m.sheet(0xa6abad, 24, 6, half * 2, b * 0.96, (u, v) => {
    const a = (v - 0.5) * 2;
    return [(u - 0.5) * half * 2, h + 0.045 * (1 - a * a) + (Math.round(u * 24) % 4 === 0 ? 0.01 : 0), a * b * 0.478];
  }, F.Paint);
  for (const i of sides) {
    for (const j of sides) m.box(0x8b8c88, 0.055, h - low + 0.02, 0.055, i * (half - 0.02), low, j * b * 0.462, F.Iron);
    for (const y of [low - 0.01, h - 0.045]) {
      m.box(0x8b8c88, half * 2, 0.055, 0.03, 0, y, i * b * 0.478, F.Iron);
      m.box(0x8b8c88, 0.03, 0.055, b * 0.94, i * half, y, 0, F.Iron);
    }
    for (let k = 1; k < 12; k++) m.box(dim(c, 0.86), 0.014, h - low - 0.1, 0.01, -half + k * half / 6, low + 0.05, i * b * 0.477);
    for (let k = 0; k < 7; k++) m.box(k % 2 ? 0xb8b4a8 : 0x9a3b2c, half * 0.22, 0.035, 0.012, -half + (k + 0.5) * half * 2 / 7, low + 0.07, i * b * 0.482);
    // Steel doors with hinges and bars.
    m.box(0x8d989c, 0.02, h - low - 0.14, b * 0.42, half + 0.004, low + 0.06, i * b * 0.225, F.Zinc);
    for (const y of [0.55, 0.9, 1.22]) m.box(0x4b4945, 0.03, 0.045, 0.12, half + 0.014, y, i * b * 0.41, F.Iron);
    m.box(0x4b4945, 0.026, h - low - 0.16, 0.022, half + 0.022, low + 0.07, i * 0.07, F.Iron);
    m.box(0x9a3b2c, 0.02, 0.06, 0.09, half + 0.006, low - 0.03, i * b * 0.4);
    m.box(0x9a3b2c, 0.02, 0.05, 0.08, -half - 0.004, low + 0.03, i * b * 0.4);
  }
  m.box(0xa7a9a5, 0.16, 0.52, b * 0.66, -half - 0.05, h - 0.56, 0, F.Paint);
  for (let k = 0; k < 6; k++) m.box(0x3c3b38, 0.02, 0.03, b * 0.5, -half - 0.128, h - 0.48 + k * 0.06, 0, F.Plain);
  m.box(0xc9ccc8, 0.34, 0.09, b * 0.5, -half + 0.34, h + 0.03, 0, F.Zinc);
  m.post(0x3c3b38, 0.11, 0.02, -half + 0.34, h + 0.12, 0, F.Plain, 14);
  m.box(0x3aa06c, 0.02, 0.03, 0.05, -half - 0.13, h - 0.12, b * 0.2, F.Bulb);
  sign(m, 8, 0.86, 0.17, -l * 0.02, 0.98, b * 0.481);
  m.at(0, h + 0.05, 0, 0, () => litter(m, l * 0.1, 0, 0.6, 7, s * 11, [0x7d6a34, 0x6b5a30]));
});
