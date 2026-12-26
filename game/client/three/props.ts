// One 3D blocker per prop image. Each is built to the exact size of the prop's collision box:
// w along x and d along z, centred on the origin, so what you see is what stops you.
import type * as THREE from 'three';
import { ball, box, cone, cylinder, prism, rod } from './shapes';

export interface Built {
  solid: THREE.BufferGeometry[];
  glow?: THREE.BufferGeometry[];
  /** How high it reaches. Tall ones fade when your hero is behind them. */
  height: number;
}

export type Build = (w: number, d: number, seed: number) => Built;

export const pick = <T>(list: T[], seed: number) => list[Math.floor(seed * 997) % list.length];

/** A repeatable 0..1 number, so a prop looks the same every time. */
export const noise = (n: number) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;

/** A flat kerb the exact size of the blocker, under anything that does not fill its own box. */
export const plinth = (w: number, d: number, hex: number, h = 0.1) => box(hex, w, h, d);

/** Lays a shape built along x onto whichever side of the box is longer. */
export function along(w: number, d: number, build: (length: number, width: number) => Built): Built {
  if (w >= d) return build(w, d);
  const built = build(d, w);
  for (const g of [...built.solid, ...(built.glow ?? [])]) g.rotateY(Math.PI / 2);
  return built;
}

const car = (colors: number[]): Build => (w, d, seed) => along(w, d, (l, b) => {
  const body = pick(colors, seed);
  const solid = [plinth(l, b, 0x1c1d20, 0.06), box(body, l, 0.42, b * 0.92, 0, 0.18), box(body, l * 0.52, 0.34, b * 0.82, -l * 0.06, 0.6)];
  solid.push(box(0x1a222b, l * 0.54, 0.2, b * 0.84, -l * 0.06, 0.66));
  for (const x of [-l * 0.33, l * 0.33]) for (const z of [-b / 2 + 0.09, b / 2 - 0.09]) {
    solid.push(cylinder(0x101113, 0.2, 0.2, 0.18, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(x, 0.2, z + 0.09));
  }
  // Rust, and a lifted hood on some.
  solid.push(box(0x6b4128, l * 0.18, 0.03, b * 0.5, l * 0.3 * (seed < 0.5 ? 1 : -1), 0.6));
  if (seed > 0.6) solid.push(box(body, l * 0.22, 0.05, b * 0.8, 0, 0).rotateZ(0.5).translate(l * 0.36, 0.72, 0));
  return { solid, height: 0.95 };
});

const bus: Build = (w, d) => along(w, d, (l, b) => {
  const solid = [plinth(l, b, 0x1c1d20, 0.06), box(0xc9c6b8, l, 0.95, b * 0.94, 0, 0.22), box(0x2f6d74, l * 1.0, 0.18, b * 0.96, 0, 0.42)];
  solid.push(box(0x1b2630, l * 0.9, 0.34, b * 0.96, 0, 0.72), box(0xb4b1a4, l * 0.96, 0.1, b * 0.8, 0, 1.17));
  for (let i = 0; i < 6; i++) solid.push(box(0xc9c6b8, 0.07, 0.36, b * 0.97, -l * 0.45 + (l * 0.9 * i) / 5, 0.72));
  solid.push(box(0x8a8d90, l * 0.22, 0.14, b * 0.45, -l * 0.18, 1.27), box(0x8a8d90, l * 0.16, 0.12, b * 0.4, l * 0.22, 1.27));
  for (const x of [-l * 0.34, l * 0.32]) for (const z of [-b / 2 + 0.1, b / 2 - 0.1]) {
    solid.push(cylinder(0x101113, 0.28, 0.28, 0.2, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(x, 0.28, z + 0.1));
  }
  return { solid, height: 1.45 };
});

const truck: Build = (w, d) => along(w, d, (l, b) => {
  const solid = [plinth(l, b, 0x1c1d18, 0.06), box(0x4b5236, l, 0.25, b * 0.9, 0, 0.25)];
  solid.push(box(0x56603d, l * 0.28, 0.65, b * 0.92, l * 0.36, 0.45), box(0x1b2630, l * 0.02, 0.28, b * 0.8, l * 0.49, 0.72));
  solid.push(box(0x6e6a47, l * 0.64, 0.5, b * 0.96, -l * 0.17, 0.45));
  solid.push(cylinder(0x7a7450, b * 0.46, b * 0.46, l * 0.62, 0, 0, 0, 10).rotateZ(Math.PI / 2).translate(-l * 0.17 + l * 0.31, 0.95, 0).scale(1, 0.85, 1));
  for (const x of [-l * 0.36, -l * 0.08, l * 0.34]) for (const z of [-b / 2 + 0.1, b / 2 - 0.1]) {
    solid.push(cylinder(0x101113, 0.26, 0.26, 0.2, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(x, 0.26, z + 0.1));
  }
  return { solid, height: 1.4 };
});

const jeep: Build = (w, d) => along(w, d, (l, b) => {
  const solid = [plinth(l, b, 0x1c1d18, 0.06), box(0x55603a, l, 0.45, b * 0.86, 0, 0.25), box(0x55603a, l * 0.42, 0.4, b * 0.82, -l * 0.12, 0.7)];
  solid.push(box(0x1b2630, l * 0.44, 0.22, b * 0.84, -l * 0.12, 0.78), cylinder(0x3a4128, 0.18, 0.18, 0.14, -l * 0.12, 1.1, 0));
  for (const x of [-l * 0.33, l * 0.33]) for (const z of [-b / 2 + 0.1, b / 2 - 0.1]) {
    solid.push(cylinder(0x101113, 0.27, 0.27, 0.2, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(x, 0.27, z + 0.1));
  }
  return { solid, height: 1.25 };
});

const sandbags: Build = (w, d) => along(w, d, (l, b) => {
  const solid: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 3; row++) {
    const count = Math.max(2, Math.round(l / 0.45) - (row % 2));
    const step = l / Math.max(2, Math.round(l / 0.45));
    for (let i = 0; i < count; i++) {
      solid.push(box(row % 2 ? 0xa5895a : 0x94794d, step * 0.94, 0.19, b * (row === 2 ? 0.8 : 1), -l / 2 + step * (i + 0.5 + (row % 2) * 0.5), row * 0.2));
    }
  }
  return { solid, height: 0.6 };
});

const barrier: Build = (w, d) => along(w, d, (l, b) => ({
  solid: [box(0x9c9d99, l, 0.16, b), box(0xb3b4af, l * 0.98, 0.36, b * 0.55, 0, 0.16), box(0xc8503c, l * 0.2, 0.06, b * 0.57, -l * 0.3, 0.42), box(0xc8503c, l * 0.2, 0.06, b * 0.57, l * 0.3, 0.42)],
  height: 0.55,
}));

const barricade: Build = (w, d) => along(w, d, (l, b) => {
  const solid = [plinth(l, b, 0x26272a, 0.05)];
  for (const x of [-l / 2 + 0.07, l / 2 - 0.07]) solid.push(box(0x3a3d42, 0.1, 0.7, b, x));
  const stripes = 7;
  for (let i = 0; i < stripes; i++) solid.push(box(i % 2 ? 0x1c1d20 : 0xe7b130, l / stripes, 0.22, 0.1, -l / 2 + (l / stripes) * (i + 0.5), 0.42));
  return { solid, glow: [ball(0xffb347, 0.07, -l / 2 + 0.07, 0.76, 0)], height: 0.8 };
});

const lamp: Build = (w, d) => ({
  solid: [box(0x2a2d31, w, 0.16, d), cylinder(0x34383e, 0.045, 0.07, 2.5, 0, 0.16, 0), box(0x34383e, 0.34, 0.06, 0.08, 0.14, 2.6, 0)],
  glow: [box(0xffce7a, 0.2, 0.16, 0.2, 0.3, 2.42, 0)],
  height: 2.7,
});

const floodlight: Build = (w, d) => ({
  solid: [
    box(0x3b3e34, w, 0.14, d), cylinder(0x54584c, 0.05, 0.06, 1.6, 0, 0.14, 0), box(0x2b2e28, w * 0.9, 0.24, 0.14, 0, 1.68, 0),
    rod(0x54584c, [-w / 2, 0.14, -d / 2], [0, 0.9, 0], 0.03), rod(0x54584c, [w / 2, 0.14, d / 2], [0, 0.9, 0], 0.03),
  ],
  glow: [box(0xfff1c4, w * 0.36, 0.18, 0.03, -w * 0.22, 1.71, 0.08), box(0xfff1c4, w * 0.36, 0.18, 0.03, w * 0.22, 1.71, 0.08)],
  height: 1.95,
});

const streetTree: Build = (w, d, seed) => {
  const solid = [box(0x77787a, w, 0.2, d), box(0x3b2b1f, w * 0.86, 0.02, d * 0.86, 0, 0.2), cylinder(0x4b3524, 0.08, 0.12, 1.2, 0, 0.2, 0)];
  const leaf = pick([0x4f7a37, 0x5d8a3c, 0x466f34], seed);
  const r = Math.max(w, d) * 0.55;
  solid.push(ball(leaf, r, 0, 1.75, 0, 1), ball(leaf, r * 0.7, r * 0.55, 1.55, r * 0.2), ball(leaf, r * 0.65, -r * 0.5, 1.62, -r * 0.25), ball(leaf, r * 0.6, 0, 2.2, 0));
  return { solid, height: 2.4 };
};

/** Trunks block only as wide as the trunk, so the crown is kept high and small. */
const pine: Build = (w, d, seed) => {
  const dead = 0x8a4a2c;
  const leaf = seed < 0.5 ? dead : 0x2f4a32;
  const r = Math.max(w, d) * 1.6;
  return {
    solid: [box(0x3d2b1c, w, 0.5, d), cylinder(0x3d2b1c, w * 0.25, w * 0.4, 1.1, 0, 0.4, 0), cone(leaf, r, 0.9, 0, 1.0, 0, 7), cone(leaf, r * 0.75, 0.8, 0, 1.5, 0, 7), cone(leaf, r * 0.5, 0.7, 0, 2.0, 0, 7)],
    height: 2.7,
  };
};

const snag: Build = (w, d, seed) => {
  const bark = 0x8a7356;
  const solid = [box(0x6e5a42, w, 0.35, d), cylinder(bark, w * 0.2, w * 0.45, 1.5, 0, 0.3, 0, 6)];
  for (let i = 0; i < 4; i++) {
    const a = seed * 6 + i * 1.7, h = 0.8 + i * 0.28;
    solid.push(rod(bark, [0, h, 0], [Math.cos(a) * 0.55, h + 0.45, Math.sin(a) * 0.3], 0.035));
  }
  return { solid, height: 2.1 };
};

const oak: Build = (w, d, seed) => {
  const bark = 0x5a4633;
  const solid = [box(bark, w, 0.4, d), cylinder(bark, w * 0.32, w * 0.55, 1.4, 0, 0.3, 0, 7)];
  for (let i = 0; i < 6; i++) {
    const a = seed * 6 + i * 1.05, h = 1.1 + (i % 3) * 0.2;
    solid.push(rod(bark, [0, h, 0], [Math.cos(a) * 0.8, h + 0.55, Math.sin(a) * 0.5], 0.04));
  }
  return { solid, height: 2.3 };
};

const kiosk: Build = (w, d, seed) => ({
  solid: [
    box(pick([0x3f4a55, 0x55463c], seed), w, 0.9, d), box(0x1b222a, w * 0.82, 0.34, d * 1.01, 0, 0.42), box(0x6a6f76, w * 0.92, 0.07, d * 0.9, 0, 0.9),
    box(0x2d3238, w, 0.14, d, 0, 0.97), box(0xa0453a, w, 0.05, d * 0.3, 0, 0.78, d * 0.35),
  ],
  height: 1.15,
});

/** A city block: brick walls, a shopfront on the south side, clutter on the roof. */
const building = (tall: number, awning: number | null): Build => (w, d, seed) => {
  const brick = pick([0x8a4f3c, 0x96604a, 0x7a4a3e], seed);
  const solid = [box(brick, w, tall, d), box(0xb7a98f, w, 0.16, d, 0, tall), box(0x3a3d42, w - 0.3, 0.02, d - 0.3, 0, tall + 0.16)];
  const glow: THREE.BufferGeometry[] = [];
  const columns = Math.max(2, Math.round(w / 0.9));
  for (let row = 0; row < Math.floor(tall / 0.8); row++) {
    for (let i = 0; i < columns; i++) {
      const x = -w / 2 + (w / columns) * (i + 0.5);
      const lit = noise(seed * 100 + row * 7 + i * 13) > 0.86;
      (lit ? glow : solid).push(box(lit ? 0xd9a95c : 0x202a35, (w / columns) * 0.45, 0.38, 0.03, x, 0.35 + row * 0.8, d / 2 - 0.01));
    }
  }
  if (awning !== null) {
    const stripes = Math.round(w / 0.3);
    for (let i = 0; i < stripes; i++) {
      solid.push(box(i % 2 ? awning : 0xd8d2c2, w / stripes, 0.06, 0.4, -w / 2 + (w / stripes) * (i + 0.5), 0.82, d / 2 - 0.21));
    }
  }
  solid.push(box(0x8d9298, w * 0.22, 0.26, d * 0.18, -w * 0.22, tall + 0.16, -d * 0.18), cylinder(0x5a5048, 0.25, 0.25, 0.5, w * 0.24, tall + 0.16, -d * 0.2, 10));
  solid.push(box(0x6d737a, w * 0.14, 0.14, d * 0.14, w * 0.15, tall + 0.16, d * 0.18), cylinder(0x70757c, 0.07, 0.07, 0.5, -w * 0.1, tall + 0.16, d * 0.22));
  return { solid, glow, height: tall + 0.6 };
};

const container = (colors: number[]): Build => (w, d, seed) => along(w, d, (l, b) => {
  const paint = pick(colors, seed);
  const solid = [box(paint, l, 1.15, b)];
  const ribs = Math.round(l / 0.22);
  for (let i = 0; i < ribs; i += 2) solid.push(box(paint, l / ribs, 1.05, b + 0.001, -l / 2 + (l / ribs) * (i + 0.5), 0.05));
  solid.push(box(0x2a2c30, l, 0.06, b * 1.0, 0, 1.15), box(0x2a2c30, 0.05, 1.0, 0.04, l / 2 - 0.02, 0.08, b * 0.2), box(0x2a2c30, 0.05, 1.0, 0.04, l / 2 - 0.02, 0.08, -b * 0.2));
  return { solid, height: 1.25 };
});

const fence: Build = (w, d) => along(w, d, (l, b) => {
  const solid = [plinth(l, b, 0x3a342a, 0.06)];
  for (let i = 0; i <= 4; i++) solid.push(box(0x8b8f93, 0.07, 1.1, 0.07, -l / 2 + 0.035 + ((l - 0.07) * i) / 4));
  for (const y of [0.3, 0.6, 0.9, 1.08]) solid.push(box(0x9aa0a4, l, 0.035, 0.035, 0, y));
  for (let i = 0; i < 8; i++) solid.push(rod(0x70757a, [-l / 2 + (l * i) / 8, 0.1, 0], [-l / 2 + (l * (i + 1)) / 8, 1.0, 0], 0.012, 3));
  // Posts on both faces fill the depth that blocks you.
  for (const z of [-b / 2 + 0.05, b / 2 - 0.05]) for (const x of [-l / 2 + 0.05, l / 2 - 0.05]) solid.push(box(0x6a6e72, 0.09, 0.4, 0.09, x, 0, z));
  return { solid, height: 1.15 };
});

const farmFence: Build = (w, d) => along(w, d, (l, b) => {
  const solid = [plinth(l, b, 0x3a3020, 0.05)];
  for (let i = 0; i <= 3; i++) for (const z of [-b / 2 + 0.08, b / 2 - 0.08]) solid.push(box(0x7d5c38, 0.13, 0.75, 0.13, -l / 2 + 0.07 + ((l - 0.14) * i) / 3, 0, z));
  for (const y of [0.28, 0.55]) for (const z of [-b / 2 + 0.08, b / 2 - 0.08]) solid.push(box(0x8f6b41, l, 0.09, 0.07, 0, y, z));
  return { solid, height: 0.8 };
});

const gate: Build = (w, d) => along(w, d, (l, b) => {
  const solid = [plinth(l, b, 0x33332e, 0.07)];
  for (const x of [-l / 2 + 0.09, l / 2 - 0.09]) solid.push(box(0xd9a92b, 0.18, 1.35, b, x), box(0x1c1d20, 0.19, 0.2, b * 1.01, x, 0.6));
  for (const y of [0.15, 0.95]) solid.push(box(0x8b8f93, l, 0.1, 0.1, 0, y));
  for (let i = 0; i < 9; i++) solid.push(box(0x767b80, 0.04, 0.8, 0.04, -l / 2 + (l * (i + 0.5)) / 9, 0.15));
  solid.push(rod(0x9aa0a4, [-l / 2, 0.2, 0], [0, 0.95, 0], 0.03), rod(0x9aa0a4, [l / 2, 0.2, 0], [0, 0.95, 0], 0.03));
  return { solid, height: 1.4 };
});

const wire: Build = (w, d) => along(w, d, (l, b) => {
  const solid = [plinth(l, b, 0x3a342a, 0.04)];
  const turns = Math.round(l / 0.16);
  for (let i = 0; i < turns; i++) {
    const x = -l / 2 + (l * (i + 0.5)) / turns, r = b / 2 - 0.01;
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2, n = ((k + 1) / 7) * Math.PI * 2;
      solid.push(rod(0xa4a9ae, [x + (k / 7) * 0.12, r + Math.sin(a) * r, Math.cos(a) * r], [x + ((k + 1) / 7) * 0.12, r + Math.sin(n) * r, Math.cos(n) * r], 0.014, 3));
    }
  }
  return { solid, height: b };
});

const tower: Build = (w, d) => {
  const solid = [plinth(w, d, 0x3a3226, 0.08)];
  for (const x of [-w / 2 + 0.07, w / 2 - 0.07]) for (const z of [-d / 2 + 0.07, d / 2 - 0.07]) {
    solid.push(rod(0x6b5236, [x, 0, z], [x * 0.7, 2.2, z * 0.5], 0.07));
  }
  solid.push(rod(0x5b4630, [-w / 2 + 0.07, 0.2, d / 2 - 0.07], [w * 0.35, 1.5, d * 0.3], 0.03), rod(0x5b4630, [w / 2 - 0.07, 0.2, d / 2 - 0.07], [-w * 0.35, 1.5, d * 0.3], 0.03));
  solid.push(box(0x6b5236, w * 0.95, 0.1, d * 0.62, 0, 2.2), box(0x59603f, w * 0.82, 0.55, d * 0.52, 0, 2.3), box(0x18222b, w * 0.84, 0.2, d * 0.54, 0, 2.55));
  solid.push(prism(0x7a6a55, w * 1.0, 0.38, d * 0.7, 0, 2.85, 0));
  return { solid, glow: [ball(0xfff1c4, 0.09, w * 0.38, 2.45, d * 0.28)], height: 3.25 };
};

const fuel: Build = (w, d) => {
  const r = Math.min(w, d) * 0.3;
  const solid = [plinth(w, d, 0x2c2a22, 0.05)];
  for (const [x, z, c] of [[-w / 2 + r, -d / 2 + r, 0x9c3b2e], [w / 2 - r, -d / 2 + r, 0x5a6138], [-w / 2 + r, d / 2 - r, 0x5a6138], [w / 2 - r, d / 2 - r, 0x9c3b2e]]) {
    solid.push(cylinder(c, r, r, 0.6, x, 0, z, 10), cylinder(0x2a2c30, r * 1.03, r * 1.03, 0.05, x, 0.18, z, 10), cylinder(0x2a2c30, r * 1.03, r * 1.03, 0.05, x, 0.42, z, 10));
  }
  return { solid, height: 0.65 };
};

const crates: Build = (w, d) => ({
  solid: [
    box(0x5c6340, w * 0.56, 0.34, d, -w * 0.22), box(0x6d744b, w * 0.42, 0.3, d * 0.9, w * 0.29), box(0x7b8256, w * 0.5, 0.26, d * 0.7, -w * 0.18, 0.34),
    box(0xc8b25a, w * 0.57, 0.06, d * 1.01, -w * 0.22, 0.14),
  ],
  height: 0.62,
});

const tent = (canvas: number, cross: boolean): Build => (w, d) => {
  const solid = [box(canvas, w, 0.75, d), prism(canvas, w, 0.85, d, 0, 0.75, 0), box(0x2a2a22, w * 0.18, 0.62, 0.04, 0, 0, d / 2)];
  for (const x of [-w * 0.32, w * 0.32]) solid.push(box(0x1c2630, w * 0.12, 0.24, 0.04, x, 0.36, d / 2));
  solid.push(rod(0x4a4636, [-w / 2, 1.62, 0], [w / 2, 1.62, 0], 0.03));
  if (cross) {
    solid.push(box(0x2f8f6b, 0.72, 0.03, 0.22, 0, 0, 0).rotateX(Math.atan2(0.85, d / 2)).translate(0, 1.21, d * 0.235));
    solid.push(box(0x2f8f6b, 0.22, 0.03, 0.66, 0, 0, 0).rotateX(Math.atan2(0.85, d / 2)).translate(0, 1.211, d * 0.235));
  }
  return { solid, glow: canvas === 0x66693f ? [ball(0xffc46b, 0.08, w * 0.14, 0.75, d / 2 + 0.05)] : [], height: 1.7 };
};

const radio: Build = (w, d) => ({
  solid: [box(0x4e5538, w, 0.5, d), box(0x2a2e22, w * 0.7, 0.24, d * 1.01, 0, 0.18), cylinder(0x8b9096, 0.02, 0.03, 1.5, -w * 0.3, 0.5, -d * 0.2), cylinder(0x8b9096, 0.02, 0.03, 1.1, w * 0.3, 0.5, -d * 0.2), cylinder(0xc9ccd0, 0.26, 0.05, 0.14, w * 0.05, 0.62, d * 0.1, 12)],
  glow: [ball(0xff5a4a, 0.04, -w * 0.3, 2.02, -d * 0.2), ball(0x66ff99, 0.035, w * 0.25, 0.34, d * 0.51)],
  height: 1.9,
});

const generator: Build = (w, d) => ({
  solid: [
    box(0x2a2c30, w, 0.14, d), box(0xd09a2a, w * 0.92, 0.5, d * 0.8, 0, 0.14), box(0x2a2c30, w * 0.5, 0.22, d * 0.82, -w * 0.1, 0.26),
    cylinder(0x55595f, 0.08, 0.08, 0.36, w * 0.28, 0.64, -d * 0.2),
  ],
  glow: [ball(0xfff1c4, 0.05, w * 0.4, 0.54, d * 0.41)],
  height: 0.95,
});

const hay: Build = (w, d) => {
  const r = Math.min(d / 2, w / 4);
  const solid = [plinth(w, d, 0x5a4a22, 0.05)];
  const bale = (x: number, y: number) => {
    solid.push(cylinder(0xd2a53e, r, r, d, 0, 0, 0, 12).rotateX(Math.PI / 2).translate(x, y, d / 2));
    solid.push(cylinder(0x9c7a28, r * 0.55, r * 0.55, d + 0.02, 0, 0, 0, 12).rotateX(Math.PI / 2).translate(x, y, d / 2 + 0.01));
  };
  for (const x of [-w / 2 + r, -w / 2 + 3 * r > w / 2 - r ? 0 : -w / 2 + 3 * r, w / 2 - r]) bale(x, r);
  bale(-w / 2 + 2 * r, r * 2.6);
  return { solid, height: r * 3.6 };
};

/** The river. Its box is the water you cannot cross, so the water gets a rocky rim. */
const water: Build = (w, d, seed) => {
  const solid = [box(0x1d3f49, w, 0.04, d)];
  const rock = (x: number, z: number, i: number) => solid.push(ball(noise(i) < 0.5 ? 0x8c8d86 : 0x74756e, 0.13 + noise(i * 3) * 0.14, x, 0.1, z));
  const along = Math.ceil(d / 0.34);
  for (let i = 0; i < along; i++) {
    const z = -d / 2 + 0.17 + ((d - 0.34) * i) / Math.max(1, along - 1);
    rock(-w / 2 + 0.16, z, i + seed * 50);
    rock(w / 2 - 0.16, z, i + seed * 90);
  }
  const across = Math.ceil(w / 0.36);
  for (let i = 1; i < across; i++) {
    const x = -w / 2 + (w * i) / across;
    rock(x, -d / 2 + 0.16, i + 7);
    rock(x, d / 2 - 0.16, i + 29);
  }
  const glow: THREE.BufferGeometry[] = [];
  for (let i = 0; i < d * 2; i++) glow.push(box(0x4d7c86, 0.3 + noise(i) * 0.4, 0.005, 0.03, (noise(i * 5) - 0.5) * (w - 1.2), 0.045, (noise(i * 11) - 0.5) * (d - 0.4)));
  return { solid, glow, height: 0.3 };
};

const barn: Build = (w, d) => ({
  solid: [
    box(0x9a3a2c, w, 1.45, d), prism(0x7b8087, w * 1.0, 0.95, d, 0, 1.45, 0), box(0xd9d2c4, w * 0.34, 0.95, 0.04, 0, 0, d / 2),
    rod(0x9a3a2c, [-w * 0.16, 0.05, d / 2 + 0.04], [w * 0.16, 0.9, d / 2 + 0.04], 0.03), rod(0x9a3a2c, [w * 0.16, 0.05, d / 2 + 0.04], [-w * 0.16, 0.9, d / 2 + 0.04], 0.03),
    box(0xd9d2c4, w * 0.12, 0.26, 0.04, -w * 0.34, 0.6, d / 2), box(0xd9d2c4, w * 0.12, 0.26, 0.04, w * 0.34, 0.6, d / 2),
  ],
  height: 2.45,
});

const house: Build = (w, d) => ({
  solid: [
    box(0x4d6677, w, 1.3, d * 0.86, 0, 0, -d * 0.07), prism(0x5b5f66, w, 0.9, d * 0.86, 0, 1.3, -d * 0.07), box(0x7b5a3a, w, 0.14, d * 0.14, 0, 0, d * 0.43),
    box(0x8b6b52, w, 0.06, d * 0.2, 0, 0.9, d * 0.4), box(0x3a2a1e, w * 0.1, 0.7, 0.03, 0, 0.1, d * 0.362),
    box(0x8a3f30, 0.24, 0.8, 0.24, -w * 0.3, 1.5, -d * 0.12), box(0xc9cdd2, w * 0.14, 0.3, 0.03, -w * 0.28, 0.45, d * 0.362), box(0xc9cdd2, w * 0.14, 0.3, 0.03, w * 0.28, 0.45, d * 0.362),
    ...[-0.47, -0.16, 0.16, 0.47].map((f) => cylinder(0xd9d2c4, 0.045, 0.045, 0.8, w * f, 0.12, d * 0.46)),
  ],
  height: 2.3,
});

const well: Build = (w, d) => {
  const r = Math.min(w, d) / 2;
  return {
    solid: [cylinder(0x8d8b82, r, r, 0.45, 0, 0, 0, 12), cylinder(0x14201f, r * 0.7, r * 0.7, 0.02, 0, 0.45, 0, 12), box(0x6b4a2c, 0.08, 0.7, 0.08, -r * 0.8, 0.4), box(0x6b4a2c, 0.08, 0.7, 0.08, r * 0.8, 0.4), prism(0x7a5a3c, w * 1.05, 0.35, d, 0, 1.1, 0)],
    height: 1.45,
  };
};

const mill: Build = (w, d) => {
  const solid = [plinth(w, d, 0x3a3226, 0.08)];
  for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) solid.push(rod(0x6d5a44, [x, 0, z], [x * 0.2, 2.4, z * 0.2], 0.05));
  for (const y of [0.8, 1.6]) solid.push(box(0x6d5a44, w * (1 - y / 3), 0.06, d * (1 - y / 3), 0, y));
  solid.push(cylinder(0x8a4a32, 0.12, 0.12, 0.2, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(0, 2.5, 0.05));
  for (let i = 0; i < 12; i++) solid.push(box(0x9c968a, 0.16, 0.62, 0.02, 0, 0.18, 0).rotateZ((i / 12) * Math.PI * 2).translate(0, 2.5, 0.2));
  solid.push(box(0x8a4a32, 0.05, 0.4, 0.55, 0, 2.3, -0.4));
  return { solid, height: 3.3 };
};

const scarecrow: Build = (w, d) => ({
  solid: [
    plinth(w, d, 0x5a4a22, 0.08), box(0x6b4a2c, 0.08, 1.2, 0.08), box(0x6b4a2c, 0.9, 0.08, 0.08, 0, 0.85), box(0x7a5a8a, 0.42, 0.45, 0.26, 0, 0.65),
    ball(0xcfa860, 0.17, 0, 1.28, 0), cone(0x5a3e28, 0.28, 0.24, 0, 1.38, 0, 9),
  ],
  height: 1.65,
});

const cart: Build = (w, d) => along(w, d, (l, b) => {
  const solid = [plinth(l, b, 0x2c2418, 0.05), box(0x7d5c38, l * 0.82, 0.1, b * 0.84, -l * 0.06, 0.34), rod(0x6b4a2c, [l * 0.3, 0.38, 0], [l / 2, 0.08, 0], 0.035)];
  for (const z of [-b * 0.42, b * 0.42]) {
    solid.push(box(0x8f6b41, l * 0.82, 0.24, 0.06, -l * 0.06, 0.44, z));
    solid.push(cylinder(0x3a2c1c, 0.24, 0.24, 0.09, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(-l * 0.14, 0.24, z + 0.05));
  }
  return { solid, height: 0.72 };
});

const silo: Build = (w, d) => {
  const r = Math.min(w, d) / 2;
  const solid = [plinth(w, d, 0x55534c, 0.14), cylinder(0xa7a49a, r, r, 2.6, 0, 0, 0, 14)];
  for (const y of [0.7, 1.4, 2.1]) solid.push(cylinder(0x6d6a62, r * 1.02, r * 1.02, 0.07, 0, y, 0, 14));
  solid.push(cone(0x8a4a32, r * 1.08, 0.55, 0, 2.6, 0, 14));
  return { solid, height: 3.15 };
};

/** Anything without a builder, and the fillers that close gaps a hero cannot fit through. */
export const rubble: Build = (w, d, seed) => {
  const solid = [plinth(w, d, 0x35332f, 0.08)];
  const n = Math.max(2, Math.round(w * d * 14));
  for (let i = 0; i < Math.min(n, 40); i++) {
    const s = 0.12 + noise(seed * 31 + i) * 0.16;
    const x = (noise(seed * 17 + i * 3) - 0.5) * Math.max(0, w - s), z = (noise(seed * 23 + i * 7) - 0.5) * Math.max(0, d - s);
    solid.push(box(noise(i + seed) < 0.5 ? 0x6e6b64 : 0x57544e, Math.min(s, w), s * 0.9, Math.min(s, d), 0, 0, 0).rotateY(noise(i) * 0.3).translate(x, 0, z));
  }
  return { solid, height: 0.3 };
};

const BY_NAME: Record<string, Build> = {
  lamp_post: lamp,
  street_tree: streetTree, street_tree_angled: streetTree,
  sandbag_wall: sandbags, sandbags,
  jersey_barrier_h: barrier, jersey_barrier_v: barrier,
  road_barricade: barricade,
  car_wreck_h: car([0x55708c, 0x8b6a3a]), car_wreck_v: car([0xb9b188, 0x55708c]), car_rusted_h: car([0xa06a32, 0x8d5a2c]),
  van_wreck_h: (w, d, seed) => along(w, d, (l, b) => {
    const made = car([0xcfd3d6])(l, b, seed);
    made.solid.push(box(0xcfd3d6, l * 0.62, 0.4, b * 0.86, -l * 0.14, 0.82), box(0x2a2c30, l * 0.45, 0.04, b * 0.7, -l * 0.14, 1.22));
    return { ...made, height: 1.3 };
  }),
  bus_wreck_h: bus, bus_wreck_angled: bus,
  kiosk_booth: kiosk, kiosk_booth_angled: kiosk,
  rooftop_apt: building(2.4, null), rooftop_shop_a: building(1.6, 0x3f7d6c), rooftop_shop_b: building(1.6, 0xb0483a),
  shipping_container: container([0x3f5f82, 0x4a6b8a]), shipping_container_angled: container([0x3f5f82]), container: container([0x8d4434]),
  fence: fence, gate, wire, tower, fuel, ammo: crates, floodlight, radio, generator,
  command: tent(0x66693f, false), barracks: tent(0x6f6d46, false), infirmary: tent(0xd8d4c4, true),
  jeep, truck,
  pine, snag, oak, hay, rocks: water, barn, house, well, mill, scarecrow, cart, silo,
  tractor: (w, d, seed) => along(w, d, (l, b) => {
    const made = jeep(l, b, seed);
    const solid = [plinth(l, b, 0x2c2418, 0.05), box(0xa8402c, l * 0.62, 0.34, b * 0.5, l * 0.18, 0.34), box(0xa8402c, l * 0.3, 0.3, b * 0.7, -l * 0.2, 0.5), box(0x2a2c30, 0.08, 0.5, 0.08, l * 0.3, 0.68)];
    for (const z of [-b / 2 + 0.11, b / 2 - 0.11]) {
      solid.push(cylinder(0x161618, 0.38, 0.38, 0.22, 0, 0, 0, 12).rotateX(Math.PI / 2).translate(-l * 0.26, 0.38, z + 0.11));
      solid.push(cylinder(0x161618, 0.22, 0.22, 0.18, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(l * 0.34, 0.22, z + 0.09));
    }
    for (const g of made.solid) g.dispose();
    return { solid, height: 1.2 };
  }),
};

/** `image` is the map's prop image path, such as "props/lamp_post.png". */
export const builderFor = (image: string): Build => BY_NAME[image.replace(/^.*\//, '').replace(/\.png$/, '')] ?? rubble;
