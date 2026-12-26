import { type Builder, Finish as F, Leaf, type Model, noise, sides } from './model';

/** One card that leans away from the camera, so it shows its face from above. */
const card = (m: Model, cell: Leaf, x: number, y: number, z: number, w: number, h: number, s: number, tint: number, casts = false) =>
  m.leaf(cell, x, y, z, w, h, (noise(s) - 0.5) * 1.7, -h * (0.24 + noise(s + 3) * 0.4), tint, casts);

/** A clump of low plants. It has no body: heroes walk through it. */
export function tuft(m: Model, x: number, z: number, size: number, s: number, tint = 0xffffff, cell = Leaf.Turf) {
  const wide = cell === Leaf.Turf ? 1.25 : 1;
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + s * 9, r = size * 0.22;
    // Two thin sprays of long grass stand over a low mat.
    const blade = cell === Leaf.Turf && i > 0 ? Leaf.Grass : cell;
    card(m, blade, x + Math.cos(a) * r, -0.015, z + Math.sin(a) * r * 0.7, size * wide * (0.8 + noise(s + i) * 0.45), size * (0.62 + noise(s * 3 + i) * 0.36), s * 17 + i, tint);
  }
}

export function bush(m: Model, x: number, z: number, size: number, s: number, tint = 0xffffff, cell = Leaf.Shrub) {
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785 + s * 6, r = size * (i % 2 ? 0.32 : 0.16);
    card(m, cell, x + Math.cos(a) * r, i % 2 ? -0.02 : size * 0.12, z + Math.sin(a) * r, size * (0.9 + noise(s + i) * 0.3), size * (0.72 + noise(s * 5 + i) * 0.3), s * 11 + i, tint, true);
  }
}

export function boulder(m: Model, x: number, z: number, size: number, s: number, tint = 0x8b9090, finish = F.Boulder) {
  m.rock(tint, size, size * (0.56 + noise(s) * 0.24), size * (0.72 + noise(s + 1) * 0.22), x, size * 0.2, z, finish);
}

/** A mound of loose stones, flat enough to walk over. */
export function mound(m: Model, x: number, z: number, w: number, d: number, h: number, tint: number, s: number, finish = F.Rock) {
  m.at(x, 0, z, s * 6, () => {
    m.sheet(tint, 10, 8, w * 2, d * 2, (u, v) => {
      const a = u * 2 - 1, b = v * 2 - 1, r = Math.hypot(a, b);
      return [a * w, Math.max(-0.02, h * (1 - r * r) * (0.75 + 0.5 * noise(Math.round(u * 10) + Math.round(v * 8) * 13 + s))) - 0.01, b * d];
    }, finish);
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, r = Math.sqrt(noise(i + s)) * 1.12, t = 0.035 + noise(i * 3 + s) * 0.06;
      m.rock(tint, t * 1.3, t, t * 1.1, Math.cos(a) * r * w, Math.max(0, h * (1 - r * r)) * 0.9, Math.sin(a) * r * d, finish);
    }
  });
}

const lattice = (x: number, z: number) => {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const at = (p: number, q: number) => noise(p * 7.13 + q * 31.7);
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
};
/** Rolling height from 0 to 1 with smaller bumps on it. */
export const rough = (x: number, z: number) => lattice(x * 0.5, z * 0.5) * 0.55 + lattice(x * 1.3 + 9, z * 1.3) * 0.3 + lattice(x * 3.1, z * 3.1 + 5) * 0.15;

/** A rock face over the rectangle x0..x1, z0..z1. `height` takes a point and gives its height. */
export function cliff(m: Model, x0: number, x1: number, z0: number, z1: number, step: number, tint: number, height: (x: number, z: number) => number, finish = F.Rock) {
  const nu = Math.max(2, Math.round((x1 - x0) / step)), nv = Math.max(2, Math.round((z1 - z0) / step));
  m.sheet(tint, nu, nv, x1 - x0, z1 - z0, (u, v) => {
    const x = x0 + u * (x1 - x0), z = z0 + v * (z1 - z0);
    return [x, height(x, z), z];
  }, finish);
}

/** Leaves and twigs blown into a corner. */
export function litter(m: Model, x: number, z: number, r: number, n: number, s: number, tones: number[], big = 1) {
  for (let i = 0; i < n; i++) {
    const a = noise(i * 3.7 + s) * 6.283, t = Math.sqrt(noise(i * 5.3 + s)) * r, w = (0.032 + noise(i + s) * 0.03) * big;
    const X = x + Math.cos(a) * t, Z = z + Math.sin(a) * t, b = noise(i * 9 + s) * 6.283, dx = Math.cos(b) * w, dz = Math.sin(b) * w;
    m.quad(tones[i % tones.length], [X - dx, 0.014, Z - dz], [X + dz * 0.6, 0.026, Z - dx * 0.6], [X + dx, 0.014, Z + dz], [X - dz * 0.6, 0.03, Z + dx * 0.6], F.Plain);
  }
}

/** Ivy hanging down a wall that faces the camera. */
export function ivy(m: Model, x: number, y: number, z: number, w: number, h: number, s: number, tint = 0xffffff) {
  const n = Math.max(1, Math.round(w / 0.8));
  for (let i = 0; i < n; i++) {
    const X = x + (i + 0.5) / n * w - w / 2, tall = h * (0.7 + noise(i + s) * 0.45);
    m.leaf(Leaf.Ivy, X, y - tall, z + 0.05 + i * 0.012, w / n * 1.35, tall, (noise(s + i * 3) - 0.5) * 0.2, 0.05, tint, true);
  }
}

export type Wood = 'oak' | 'pine' | 'snag' | 'mast';

export const tree = (kind: Wood, tint = 0xffffff, grow = 1): Builder => (m, w, d, s) => {
  const needle = kind === 'pine', h = (needle ? 3.5 : kind === 'mast' ? 6.5 : 2.6) * grow + s * 0.9;
  const r = Math.min(0.24 * grow, w * 0.44, d * 0.45);
  const bark = kind === 'mast' ? 0x8a5f45 : kind === 'snag' ? 0x877f78 : 0x6b5a4a;
  const lean = (s - 0.5) * 0.24, top = kind === 'mast' ? 0.62 : 0.32;
  m.pipe(bark, [0, 0, 0], [lean * 0.5, h * 0.5, 0], r, F.Bark, 11, 0.5 + top / 2);
  m.pipe(bark, [lean * 0.5, h * 0.5, 0], [lean, h, 0], r * (0.5 + top / 2), F.Bark, 9, needle ? 0.1 : top);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + s * 4;
    m.pipe(bark, [0, r * 1.5, 0], [Math.sin(a) * w * 0.46, 0.02, Math.cos(a) * d * 0.46], r * 0.52, F.Bark, 6, 0.4);
  }
  if (needle) {
    // Tiers of drooping boughs, wide at the foot, so the crown reads as a spire.
    const tiers = 10;
    for (let j = 0; j < tiers; j++) {
      const t = j / (tiers - 1), reach = (1.22 - t * 1.06) * (0.9 + noise(j + s) * 0.24) * grow, n = Math.round(9 - t * 5), y = h * (0.12 + t * 0.8);
      for (let i = 0; i < n; i++) {
        const a = (i + j * 0.5) / n * 6.283 + s * 3, size = reach * 1.12 + 0.16;
        m.leaf(Leaf.Pine, Math.sin(a) * reach * 0.42 + lean * t, y - size * 0.46, Math.cos(a) * reach * 0.42, size * 0.98, size * 0.86, -a, -size * 0.46, tint, true);
      }
    }
    m.leaf(Leaf.Pine, lean, h * 0.9, 0, 0.42, 0.62, 0.3, 0, tint, true);
    return;
  }
  if (kind === 'mast') {
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, t = i / 16, y = h * (0.56 + t * 0.4), size = 1.7 - t * 0.7;
      m.pipe(bark, [lean * 0.8, y, 0], [Math.sin(a) * size * 0.6, y + 0.12, Math.cos(a) * size * 0.6], r * 0.24, F.Bark, 5, 0.3);
      m.leaf(Leaf.Pine, Math.sin(a) * size * 0.5, y - size * 0.3, Math.cos(a) * size * 0.5, size, size * 0.8, -a, -size * 0.6, tint, true);
    }
    return;
  }
  const boughs = kind === 'snag' ? 9 : 13;
  for (let i = 0; i < boughs; i++) {
    const a = i * 2.39 + s * 5, t = i / boughs, y = h * (0.36 + t * 0.56), out = (1.05 - t * 0.5) * grow;
    const mid: [number, number, number] = [Math.sin(a) * out * 0.55 + lean * t, y + 0.3, Math.cos(a) * out * 0.55];
    const tip: [number, number, number] = [Math.sin(a + 0.3) * out, y + 0.62 + noise(i + s) * 0.3, Math.cos(a + 0.3) * out];
    m.pipe(bark, [lean * t, y - 0.1, 0], mid, r * 0.46, F.Bark, 6, 0.62);
    m.pipe(bark, mid, tip, r * 0.28, F.Bark, 5, 0.35);
    for (const j of sides) {
      const twig: [number, number, number] = [tip[0] + Math.sin(a + j) * 0.34, tip[1] + 0.2 + noise(i * 3 + j) * 0.2, tip[2] + Math.cos(a + j) * 0.34];
      m.pipe(bark, j > 0 ? tip : mid, twig, r * 0.16, F.Bark, 4, 0.3);
      if (kind === 'snag') {
        m.pipe(bark, twig, [twig[0] + Math.sin(a - j) * 0.24, twig[1] + 0.2, twig[2] + Math.cos(a - j) * 0.2], r * 0.07, F.Bark, 4, 0.2);
        m.pipe(bark, [(twig[0] + tip[0]) / 2, (twig[1] + tip[1]) / 2, (twig[2] + tip[2]) / 2], [twig[0] + Math.sin(a + 2 * j) * 0.2, twig[1] + 0.05, twig[2] + Math.cos(a + 2 * j) * 0.2], r * 0.07, F.Bark, 4, 0.2);
      } else {
        for (let k = 0; k < 2; k++) {
          const size = (1.02 + noise(i + k * 7) * 0.4) * grow;
          m.leaf(k ? Leaf.Shrub : Leaf.Oak, twig[0], twig[1] - size * 0.42, twig[2], size * 1.1, size * 0.86, Math.sin(a * 0.9 + j * 1.6 + k * 2.4) * 0.75, -size * 0.62, tint, true);
        }
      }
    }
  }
};
