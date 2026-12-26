import { along, black, type Builder, Finish as F, iron, Leaf, type Model, noise, type Point, rust, sides, steel, timber } from './model';
import { barrel, crate, jerrycan, rope } from './kit';
import { boulder, tuft } from './nature';
import { sign } from './materials';
import { casement, dim } from './structures';

// The farm: grey weathered wood, faded red boards, rusty sheet.

const grey = 0x8d8880, red = 0xa2594c, tinRoof = 0x8b8f92;

/** Roof sheets between two points of a gable, repeated along z. */
function sheets(m: Model, a: [number, number], b: [number, number], z0: number, z1: number, c: number, s: number, step = 0.62) {
  const n = Math.max(1, Math.round((z1 - z0) / step)), long = Math.hypot(b[0] - a[0], b[1] - a[1]), tilt = Math.atan2(b[1] - a[1], b[0] - a[0]);
  for (let i = 0; i < n; i++) {
    const k = noise(i * 7.3 + a[0] * 3 + s), rusty = k > 0.74;
    m.box(rusty ? 0x84614d : dim(c, 0.86 + k * 0.28), long + 0.05, 0.035, (z1 - z0) / n - 0.004, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.017 + k * 0.012, z0 + (i + 0.5) * (z1 - z0) / n, rusty ? F.Roof : F.Zinc, 0, 0, tilt);
  }
}

/** A door of boards with a Z of braces, hung at x and swung open by `yaw`. */
function barnDoor(m: Model, x: number, z: number, w: number, h: number, yaw: number, side: number, c: number) {
  m.at(x, 0.03, z, yaw, () => {
    const cx = side * w / 2;
    m.box(c, w, h, 0.045, cx, 0, 0, F.Boards);
    for (const f of sides) {
      for (const y of [0.03, h / 2 - 0.04, h - 0.11]) m.box(0xa59b8c, w, 0.08, 0.025, cx, y, f * 0.032, F.Wood);
      for (const i of sides) m.box(0xa59b8c, 0.075, h, 0.025, cx + i * (w / 2 - 0.04), 0, f * 0.032, F.Wood);
      m.beam(0xa59b8c, [cx - w * 0.42, 0.1, f * 0.034], [cx + w * 0.42, h / 2 - 0.04, f * 0.034], 0.06, 0.02);
      m.beam(0xa59b8c, [cx - w * 0.42, h / 2 + 0.04, f * 0.034], [cx + w * 0.42, h - 0.1, f * 0.034], 0.06, 0.02);
    }
  });
}

export const barn: Builder = (m, w, d, s) => {
  const lean = w * 0.2, bw = w - lean, x0 = lean / 2, half = bw / 2, front = d / 2 - 0.5, back = -d / 2, wall = 1.42, knee: [number, number] = [half * 0.62, 2.36], top = 2.86, door = 0.74, tall = 1.36;
  const zc = (front + back) / 2, deep = front - back;
  m.at(x0, 0, 0, 0, () => {
    for (const i of sides) {
      m.box(red, half - door, wall, 0.09, i * (half + door) / 2, 0, front - 0.045, F.Boards);
      m.box(red, 0.09, wall, deep, i * (half - 0.045), 0, zc, F.Boards);
      m.box(0x7d776d, half - door, 0.2, 0.13, i * (half + door) / 2, 0, front - 0.03, F.Masonry);
      m.box(0x7d776d, 0.12, 0.2, deep, i * (half - 0.04), 0, zc, F.Masonry);
      m.box(0x9a9184, 0.09, wall + 0.02, 0.05, i * (half - 0.04), 0, front + 0.015, F.Wood);
    }
    m.box(red, door * 2, wall - tall, 0.09, 0, tall, front - 0.045, F.Boards);
    for (const z of [front - 0.045, back + 0.05]) m.hull(red, [[wall - 0.01, bw, 0.08, 0, z], [knee[1], knee[0] * 2, 0.08, 0, z], [top, 0.04, 0.08, 0, z]], F.Boards);
    // Dim room with straw on the floor.
    m.box(0x5a4838, bw - 0.2, 1.9, 0.04, 0, 0, front - 1.5, F.Planks);
    m.box(0x8c7a55, door * 2.4, 0.03, 1.5, 0, 0.004, front - 0.7, F.Straw);
    for (const i of sides) m.box(0x55443a, 0.04, 1.6, 1.4, i * (half - 0.14), 0, front - 0.8, F.Planks);
    bales(m, 0.62, -0.42, front - 1.1, s, 2);
    crate(m, 0.36, 0.34, 0.5, 0, front - 1.05, 0.32);
    m.light(0.05, 0.9, front - 0.8, 0xffb765, 0.85);
    m.post(0xffc070, 0.04, 0.07, 0.05, 1.0, front - 0.9, F.Bulb, 7);
    for (const i of sides) barnDoor(m, i * door, front + 0.03, door * 0.94, tall, i * -(0.92 + noise(s + i) * 0.35), i, red);
    m.box(0x55504a, door * 2.6, 0.05, 0.05, 0, tall + 0.04, front + 0.03, F.Iron);
    // Loft hatch with a beam over it.
    m.box(0x231e1b, 0.46, 0.46, 0.02, 0, 1.86, front + 0.002, F.Plain);
    for (const i of sides) m.box(0xa59b8c, 0.06, 0.58, 0.04, i * 0.26, 1.8, front + 0.012, F.Wood);
    for (const y of [1.8, 2.32]) m.box(0xa59b8c, 0.58, 0.06, 0.04, 0, y, front + 0.012, F.Wood);
    m.box(0xa59b8c, 0.07, 0.07, 0.5, 0, 2.5, front + 0.2, F.Wood);
    rope(m, [0, 2.5, front + 0.4], [0.02, 1.7, front + 0.4], 0, 0.009);
    const over = 0.18, z0 = back - 0.06, z1 = front + 0.24;
    for (const i of sides) {
      const eave: [number, number] = [i * (half + over), wall - 0.2], k: [number, number] = [i * knee[0], knee[1] + 0.04];
      if (i < 0) { sheets(m, eave, k, z0, z1, tinRoof, s); sheets(m, k, [0, top + 0.05], z0, z1, tinRoof, s + 1); }
      else { sheets(m, k, eave, z0, z1, tinRoof, s + 2); sheets(m, [0, top + 0.05], k, z0, z1, tinRoof, s + 3); }
      m.beam(0xa59b8c, [eave[0], eave[1], z1 - 0.03], [k[0], k[1] - 0.03, z1 - 0.03], 0.05, 0.09);
      m.beam(0xa59b8c, [k[0], k[1] - 0.03, z1 - 0.03], [0, top, z1 - 0.03], 0.05, 0.09);
    }
    m.box(rust, 0.16, 0.05, z1 - z0, 0, top + 0.05, (z0 + z1) / 2, F.Rust);
    for (const i of sides) for (const z of [-0.7, 0.3]) m.at(i * half, 0, z, i * Math.PI / 2, () => casement(m, 0, 0.62, 0, 0.44, 0.44, 0, 2, 2, 0xa59b8c));
  });
  // A lean-to on the west side, and what stands in front of it.
  const lx = -w / 2 + lean / 2, lz = front - 0.35, ld = 1.5;
  m.box(dim(red, 0.9), lean, 0.98, ld, lx, 0, lz - ld / 2, F.Boards);
  m.box(tinRoof, lean + 0.28, 0.035, ld + 0.24, lx - 0.04, 1.14, lz - ld / 2, F.Roof, 0, 0, 0.42);
  m.post(0xa58d66, 0.11, 0.03, lx, 0.6, lz + 0.02, F.Plain, 12);
  barrel(m, 0.15, 0.44, lx - 0.16, 0, lz + 0.24, 0x7d5241);
  barrel(m, 0.15, 0.42, lx + 0.18, 0, lz + 0.22, 0x55707a);
  m.box(steel, 0.62, 0.05, 0.26, lx + 0.32, 0.03, lz + 0.62, F.Zinc);
  for (const i of sides) m.box(steel, 0.62, 0.22, 0.025, lx + 0.32, 0.03, lz + 0.62 + i * 0.13, F.Zinc);
  for (const i of sides) m.box(steel, 0.025, 0.22, 0.26, lx + 0.32 + i * 0.3, 0.03, lz + 0.62, F.Zinc);
  sign(m, 4, 0.72, 0.16, x0, 1.56, front + 0.02);
};

/** One bale, tied twice, with loose ends of straw. */
function bale(m: Model, l: number, h: number, b: number, x: number, y: number, z: number, yaw: number) {
  m.at(x, y, z, yaw, () => {
    m.hull(0xa99a6e, [[0, l * 0.97, b * 0.96], [h * 0.08, l, b], [h * 0.9, l, b * 0.99], [h, l * 0.96, b * 0.94]], F.Straw);
    for (const i of sides) m.box(0x6b5c40, 0.012, h * 1.015, b * 1.015, i * l * 0.24, 0, 0, F.Plain);
    for (let i = 0; i < 7; i++) {
      const u = noise(i + x * 9 + z) - 0.5, v = noise(i * 3 + y) - 0.5;
      m.beam(0xbfae7c, [u * l, h * 0.99, v * b], [u * l + v * 0.2, h + 0.035, v * b + u * 0.16], 0.008, 0.008, F.Plain);
    }
  });
}

function bales(m: Model, l: number, x: number, z: number, s: number, rows: number) {
  for (let r = 0; r < rows; r++) bale(m, l, 0.3, 0.36, x + (noise(r + s) - 0.5) * 0.08, r * 0.3, z, (noise(r * 3 + s) - 0.5) * 0.16);
}

/** Bales piled two and three high, with one fallen in front. */
export const hay: Builder = (m, w, d, s) => {
  const l = w / 2, b = d / 2, h = 0.3;
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) for (let r = 0; r < (j === 0 ? 2 : i === (s > 0.5 ? 1 : 0) ? 2 : 1); r++) {
    bale(m, l * 0.97, h, b * 0.96, (i - 0.5) * l, r * h, (j - 0.5) * b, (noise(i * 5 + j * 3 + r + s) - 0.5) * 0.05);
  }
  bale(m, l * 0.95, h, b * 0.94, -l * 0.2 + s * l * 0.5, h * 2, -b * 0.45, 0.2 - s * 0.4);
  if (w > 1.2) bale(m, l * 0.9, h, b * 0.9, l * 0.1, h * 3, -b * 0.42, 0.5 - s);
};

export const silo: Builder = (m, w, d, s) => {
  const r = w * 0.47, z = -d / 2 + r + 0.03, h = 3.3;
  m.post(0x77716a, r * 1.03, 0.16, 0, 0, z, F.Concrete, 26);
  m.post(0x97948e, r, h, 0, 0.1, z, F.Roof, 26);
  for (let i = 0; i < 9; i++) m.post(0x7b5644, r * 1.012, 0.035, 0, 0.36 + i * 0.36, z, F.Rust, 26);
  // A dome of plates with ribs.
  let last = r;
  for (let i = 1; i <= 4; i++) {
    const a = i * Math.PI / 9, next = r * Math.cos(a), y = h + 0.1 + r * 0.72 * Math.sin((i - 1) * Math.PI / 9), up = r * 0.72 * (Math.sin(a) - Math.sin((i - 1) * Math.PI / 9));
    m.post(0x86715f, last, up, 0, y, z, F.Roof, 26, next / last);
    last = next;
  }
  m.post(0x6b4a3a, last * 1.05, 0.1, 0, h + 0.1 + r * 0.72 * Math.sin(4 * Math.PI / 9), z, F.Rust, 14, 0.7);
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628;
    for (let k = 0; k < 4; k++) {
      const p = (t: number): Point => [Math.cos(a) * r * Math.cos(t) * 1.01, h + 0.12 + r * 0.73 * Math.sin(t), z + Math.sin(a) * r * Math.cos(t) * 1.01];
      m.beam(0x6b4a3a, p(k * 0.349), p((k + 1) * 0.349), 0.03, 0.03, F.Rust);
    }
  }
  // Ladder in a cage.
  const x = r * 0.5, zz = z + r * 0.9;
  for (const i of sides) m.pipe(0x6b4a3a, [x + i * 0.13, 0.2, zz], [x + i * 0.13, h + 0.3, zz], 0.014, F.Rust, 5);
  for (let i = 0; i < 17; i++) m.box(0x6b4a3a, 0.26, 0.016, 0.02, x, 0.3 + i * 0.19, zz, F.Rust);
  for (let i = 0; i < 6; i++) m.hose(0x6b4a3a, [[x - 0.15, 1.1 + i * 0.42, zz], [x - 0.12, 1.1 + i * 0.42, zz + 0.2], [x, 1.1 + i * 0.42, zz + 0.27], [x + 0.12, 1.1 + i * 0.42, zz + 0.2], [x + 0.15, 1.1 + i * 0.42, zz]], 0.01, F.Rust, 4);
  // Feed shed and drums at its foot.
  const f = d / 2 - 0.42;
  m.box(red, w * 0.56, 0.62, 0.62, -w * 0.18, 0, f - 0.05, F.Boards);
  m.box(0x8d6f5e, w * 0.66, 0.035, 0.84, -w * 0.18, 0.7, f - 0.04, F.Roof, 0.26);
  m.box(0x3b332d, w * 0.24, 0.44, 0.02, -w * 0.18, 0.02, f + 0.265, F.Planks);
  barrel(m, 0.15, 0.44, w * 0.26, 0, f + 0.05, 0x55707a);
  jerrycan(m, w * 0.42, 0, f + 0.14, 0x7a4a3a, 0.4);
};

/** A tractor from the fifties, pointing along x. */
export const tractor: Builder = along((m, w, d, s) => {
  const c = 0xa8503c, l = w, b = d, big = 0.36, small = 0.19, rear = -l / 2 + big + 0.01, front = l / 2 - small - 0.01;
  const wheel = (x: number, z: number, r: number, wide: number) => {
    const side = Math.sign(z);
    m.pipe(0x423d39, [x, r, z - wide / 2], [x, r, z + wide / 2], r * 0.94, F.Plain, 20);
    for (let i = 0; i < 20; i++) for (const j of sides) {
      const a = i * 0.314 + j * 0.06;
      m.box(0x59524c, r * 0.12, r * 0.12, wide * 0.52, x + Math.cos(a) * r * 0.94, r + Math.sin(a) * r * 0.94 - r * 0.06, z + j * wide * 0.25, F.Plain, 0, j * 0.4, a);
    }
    m.pipe(c, [x, r, z], [x, r, z + side * (wide / 2 + 0.01)], r * 0.6, F.Paint, 14);
    m.pipe(0x5b2f28, [x, r, z], [x, r, z + side * (wide / 2 + 0.02)], r * 0.42, F.Rust, 14);
    m.pipe(iron, [x, r, z], [x, r, z + side * (wide / 2 + 0.035)], r * 0.14, F.Iron, 8);
  };
  for (const j of sides) {
    wheel(rear, j * (b / 2 - 0.13), big, 0.2);
    wheel(front, j * (b / 2 - 0.24), small, 0.12);
    // Mudguards cover the inner half of the tyre, so its tread shows from above.
    const guard = j * (b / 2 - 0.21);
    m.hose(c, Array.from({ length: 9 }, (_, i): Point => [rear + Math.cos(0.1 + i * 0.33) * (big + 0.05), big + Math.sin(0.1 + i * 0.33) * (big + 0.05), guard + j * 0.07]), 0.018, F.Paint, 5);
    for (let i = 0; i < 9; i++) {
      const a = 0.26 + i * 0.3;
      m.box(c, 0.135, 0.02, 0.15, rear + Math.cos(a) * (big + 0.05), big + Math.sin(a) * (big + 0.05), guard, F.Paint, 0, 0, a + Math.PI / 2);
    }
    m.pipe(0xd8cfae, [front + 0.02, 0.62, j * 0.13], [front + 0.07, 0.62, j * 0.13], 0.045, F.Glass, 10);
  }
  m.box(iron, l * 0.5, 0.2, 0.26, rear + 0.24, 0.3, 0, F.Iron);
  m.pipe(iron, [rear, big, -b / 2 + 0.1], [rear, big, b / 2 - 0.1], 0.05, F.Iron, 8);
  m.pipe(iron, [front, small, -b / 2 + 0.26], [front, small, b / 2 - 0.26], 0.03, F.Iron, 7);
  m.box(iron, 0.09, 0.22, 0.12, front, small, 0, F.Iron);
  // The footplate closes the gap between the guards.
  m.box(0x4d4540, 0.34, 0.03, b - 0.5, rear + 0.2, 0.44, 0, F.Iron);
  const bl = front - rear - 0.22, bx = front - bl / 2 + 0.04;
  m.box(0x55504a, bl * 0.86, 0.2, 0.2, bx - 0.04, 0.36, 0, F.Iron);
  m.hull(c, [[0.5, bl, 0.34, bx], [0.7, bl, 0.34, bx], [0.78, bl * 0.97, 0.2, bx]]);
  m.box(0x2f2b28, 0.02, 0.32, 0.2, front + 0.045, 0.38, 0, F.Plain);
  for (let i = 0; i < 5; i++) m.box(0x9a8f80, 0.012, 0.3, 0.012, front + 0.058, 0.39, (i - 2) * 0.042, F.Iron);
  for (const j of sides) for (let i = 0; i < 4; i++) m.box(0x3b2723, bl * 0.5, 0.012, 0.01, bx + 0.08, 0.57 + i * 0.03, j * 0.173, F.Plain);
  m.post(0x4b3d35, 0.024, 0.42, bx + 0.12, 0.74, 0.05, F.Rust, 8);
  m.post(0x4b3d35, 0.035, 0.12, bx + 0.12, 0.98, 0.05, F.Rust, 8);
  m.post(iron, 0.03, 0.1, bx - 0.14, 0.75, 0, F.Iron, 8);
  // Seat on a spring, wheel and levers.
  m.beam(iron, [rear + 0.12, 0.5, 0], [rear - 0.02, 0.74, 0], 0.05, 0.02, F.Iron);
  m.hull(c, [[0.74, 0.22, 0.24, rear - 0.02], [0.78, 0.25, 0.28, rear - 0.02]]);
  m.box(c, 0.03, 0.2, 0.26, rear - 0.14, 0.78, 0, F.Paint, 0, 0, 0.2);
  m.pipe(iron, [bx - bl / 2 + 0.02, 0.68, 0], [rear + 0.2, 0.92, 0], 0.012, F.Iron, 5);
  m.hose(black, Array.from({ length: 9 }, (_, i): Point => [rear + 0.2 + Math.sin(i * 0.785) * 0.05, 0.92 + Math.sin(i * 0.785) * 0.06, Math.cos(i * 0.785) * 0.12]), 0.011, F.Plain, 5);
});

/** Posts and split rails, one of them fallen. */
export const railFence: Builder = along((m, w, d, s) => {
  const lean = (k: number) => (noise(k + s * 9) - 0.5) * 0.12, z = 0;
  for (const i of [-1, 0, 1]) {
    const x = i * w * 0.46;
    m.pipe(grey, [x, 0, z], [x + lean(i), 0.86 + lean(i + 5), z + lean(i + 3)], 0.052, F.Bark, 7, 0.85);
  }
  for (const i of sides) for (let k = 0; k < 3; k++) {
    const y = 0.24 + k * 0.24, drop = k === 2 && noise(s * 7 + i) > 0.55;
    m.pipe(dim(grey, 0.85 + noise(k + i + s) * 0.3), [i * w * 0.49, y + lean(k), z + 0.05], [0, drop ? 0.03 : y + lean(k + 9), z + (drop ? 0.24 : 0.05)], 0.032, F.Bark, 6, 0.8);
  }
  m.pipe(grey, [-w * 0.4, 0.02, d * 0.2], [-w * 0.16, 0.7, -0.05], 0.03, F.Bark, 6, 0.8);
  boulder(m, w * 0.32, d * 0.22, 0.17, s);
  boulder(m, -w * 0.1, d * 0.3, 0.1, s + 2);
  for (let i = 0; i < 8; i++) tuft(m, (noise(i + s) - 0.5) * w, (noise(i * 3 + s) - 0.5) * d * 0.8, 0.5, i + s, i % 2 ? 0xa9b0a0 : 0xb9a98a, i % 4 ? Leaf.Turf : Leaf.Grass);
});

export const house: Builder = (m, w, d, s) => {
  const porch = 0.75, front = d / 2 - porch, back = -d / 2, deep = front - back, zc = (front + back) / 2, h = 1.72, rise = 1.15, c = 0x8f8f88, x = w * 0.46;
  m.box(c, x * 2, h, deep, 0, 0, zc, F.Boards);
  m.box(0x77726a, x * 2 + 0.05, 0.2, deep + 0.05, 0, 0, zc, F.Masonry);
  m.hull(c, [[h, x * 2, deep, 0, zc], [h + rise, 0.06, deep, 0, zc]], F.Boards);
  const z1 = front + 0.12, z0 = back - 0.08;
  sheets(m, [-x - 0.22, h - 0.26], [0, h + rise + 0.05], z0, z1, 0x868a8c, s, 0.7);
  sheets(m, [0, h + rise + 0.05], [x + 0.22, h - 0.26], z0, z1, 0x868a8c, s + 4, 0.7);
  m.box(rust, 0.18, 0.05, z1 - z0, 0, h + rise + 0.05, (z0 + z1) / 2, F.Rust);
  for (const i of sides) {
    m.beam(0xaaa294, [i * (x + 0.2), h - 0.28, z1 - 0.02], [0, h + rise, z1 - 0.02], 0.05, 0.1);
    m.box(0xaaa294, 0.1, h, 0.06, i * (x - 0.03), 0, front + 0.012, F.Wood);
  }
  // Porch with posts, a sagging roof, steps and a chair.
  m.box(0x81796c, x * 2, 0.16, porch * 0.92, 0, 0, front + porch * 0.46, F.Planks);
  for (const px of [-x + 0.08, -x * 0.36, x * 0.36, x - 0.08]) m.box(0xa39b8d, 0.08, 1.36, 0.08, px, 0.14, front + porch - 0.12, F.Wood);
  m.box(0xa39b8d, x * 2, 0.09, 0.08, 0, 1.46, front + porch - 0.12, F.Wood);
  for (let i = 0; i < 7; i++) m.box(i === 4 ? 0x84614d : 0x85898b, x * 2 / 7 - 0.01, 0.035, porch + 0.22, (i - 3) * x * 2 / 7, 1.6 - (i === 5 ? 0.04 : 0), front + porch * 0.5, i === 4 ? F.Roof : F.Zinc, 0.2);
  for (const i of sides) m.box(0xa39b8d, x * 0.62, 0.05, 0.05, i * x * 0.68, 0.56, front + porch - 0.12, F.Wood);
  for (const i of sides) for (let k = 0; k < 6; k++) m.box(0xa39b8d, 0.03, 0.4, 0.03, i * (x * 0.4 + k * x * 0.11), 0.16, front + porch - 0.12, F.Wood);
  m.box(0x5f4c3c, 0.62, 1.28, 0.05, 0, 0.16, front + 0.01, F.Planks);
  casement(m, 0, 0.94, front + 0.03, 0.38, 0.36, 0xd99a50, 2, 2, 0x6c5c4b);
  casement(m, -x * 0.6, 0.62, front + 0.01, 0.62, 0.66, 0xcf9146, 2, 2, 0xaaa294);
  casement(m, x * 0.6, 0.62, front + 0.01, 0.62, 0.66, 0, 2, 2, 0xaaa294);
  for (const a of [0.24, -0.2]) m.box(grey, 0.9, 0.11, 0.03, x * 0.6, 0.86 + a * 0.4, front + 0.07, F.Wood, 0, 0, a);
  for (const i of sides) for (const z of [-0.8, 0.5]) m.at(i * x, 0, zc + z, i * Math.PI / 2, () => casement(m, 0, 0.62, 0, 0.56, 0.62, z > 0 && i > 0 ? 0xb8803c : 0, 2, 2, 0xaaa294));
  casement(m, 0, h + 0.24, front + 0.01, 0.42, 0.4, 0, 2, 2, 0xaaa294);
  m.box(0x8c6455, 0.42, 1.5, 0.42, -x * 0.5, h + 0.3, zc - 0.5, F.Brick);
  m.box(0x8b857a, 0.5, 0.08, 0.5, -x * 0.5, h + 1.8, zc - 0.5, F.Concrete);
  m.smoke(-x * 0.5, h + 1.92, zc - 0.5, 0xb4bcc0, 1.8);
  crate(m, 0.36, 0.3, x * 0.78, 0.16, front + 0.24, 0.28);
  m.box(0x74553f, 0.3, 0.04, 0.28, -x * 0.74, 0.42, front + 0.34, F.Wood);
  m.box(0x74553f, 0.3, 0.4, 0.03, -x * 0.74, 0.44, front + 0.2, F.Wood, -0.14);
  for (const i of sides) for (const j of sides) m.box(0x74553f, 0.03, 0.28, 0.03, -x * 0.74 + i * 0.13, 0.16, front + 0.34 + j * 0.12, F.Wood);
  for (let i = 0; i < 2; i++) m.box(0x8b8375, 0.8, 0.07, 0.14, 0, 0.02 + (1 - i) * 0.06, d / 2 - 0.1 + i * 0.03, F.Wood);
};

export const well: Builder = (m, w, d) => {
  const r = Math.min(w, d) * 0.46;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) {
    const a = (i + (j % 2) * 0.5) * 0.5236;
    m.box(dim(0x928d82, 0.8 + noise(i * 3 + j) * 0.35), 0.15, 0.15, r * 0.54, Math.cos(a) * (r - 0.075), j * 0.152, Math.sin(a) * (r - 0.075), F.Rock, 0, -a);
  }
  m.post(0x141414, r - 0.14, 0.02, 0, 0.4, 0, F.Plain, 16);
  for (const i of sides) {
    m.box(0x8b8070, 0.09, 1.5, 0.09, i * r * 0.86, 0, 0, F.Wood);
    m.beam(0x8b8070, [i * r * 0.86, 1.1, 0], [i * r * 0.5, 1.46, 0], 0.05, 0.05);
  }
  m.pipe(timber, [-r * 0.86, 1.06, 0], [r * 0.86, 1.06, 0], 0.06, F.Bark, 9);
  m.pipe(iron, [r * 0.86, 1.06, 0], [r * 0.86 + 0.12, 1.06, 0], 0.016, F.Iron, 5);
  m.pipe(iron, [r * 0.98, 1.06, 0], [r * 0.98, 0.88, 0.06], 0.014, F.Iron, 5);
  rope(m, [0.05, 1.05, 0.05], [0.05, 0.74, 0.05], 0, 0.012);
  m.post(0x7b6a55, 0.09, 0.17, 0.05, 0.58, 0.05, F.Planks, 10, 1.15);
  sheets(m, [-w * 0.56, 1.34], [0, 1.86], -d * 0.42, d * 0.42, 0x7f7468, 1, 0.33);
  sheets(m, [0, 1.86], [w * 0.56, 1.34], -d * 0.42, d * 0.42, 0x7f7468, 5, 0.33);
};

export const mill: Builder = (m, w, d, s) => {
  const h = 3.1;
  for (const i of sides) for (const j of sides) {
    m.beam(0x77706a, [i * w * 0.44, 0, j * d * 0.42], [i * 0.1, h, j * 0.1], 0.06, 0.06, F.Rust);
    m.box(0x8b857a, 0.24, 0.1, 0.24, i * w * 0.43, 0, j * d * 0.41, F.Concrete);
  }
  for (let k = 0; k < 5; k++) {
    const t0 = k / 5, t1 = (k + 1) / 5, at = (t: number) => [w * 0.44 * (1 - t) + 0.1 * t, d * 0.42 * (1 - t) + 0.1 * t];
    const [ax, az] = at(t0), [bx, bz] = at(t1);
    for (const i of sides) {
      m.beam(0x77706a, [-ax, t0 * h, i * az], [bx, t1 * h, i * bz], 0.03, 0.03, F.Rust);
      m.beam(0x77706a, [i * ax, t0 * h, az], [i * bx, t1 * h, -bz], 0.03, 0.03, F.Rust);
      m.beam(0x77706a, [-bx, t1 * h, i * bz], [bx, t1 * h, i * bz], 0.03, 0.03, F.Rust);
      m.beam(0x77706a, [i * bx, t1 * h, -bz], [i * bx, t1 * h, bz], 0.03, 0.03, F.Rust);
    }
  }
  m.pipe(iron, [0, h + 0.12, -0.3], [0, h + 0.12, 0.34], 0.07, F.Rust, 9);
  // Blades: two are gone and one hangs.
  m.pipe(iron, [0, h + 0.12, 0.34], [0, h + 0.12, 0.42], 0.1, F.Iron, 10);
  for (let i = 0; i < 16; i++) {
    if (i === 3 || i === 10) continue;
    const a = i * Math.PI / 8 + s, bent = i === 11 ? 0.5 : 0;
    m.box(noise(i + s) > 0.6 ? 0x84614d : 0x8f9294, 0.2, 0.62, 0.02, Math.sin(a) * 0.62, h + 0.12 + Math.cos(a) * 0.62 - 0.31, 0.38, F.Zinc, bent, 0.35, -a);
  }
  for (const r of [0.42, 0.84]) for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    m.beam(iron, [Math.sin(a) * r, h + 0.12 + Math.cos(a) * r, 0.4], [Math.sin(a + 0.3927) * r, h + 0.12 + Math.cos(a + 0.3927) * r, 0.4], 0.018, 0.018, F.Iron);
  }
  m.hull(0x84614d, [[h - 0.12, 0.03, 0.5, 0, -0.62], [h + 0.36, 0.03, 0.36, 0, -0.66]], F.Roof);
  m.post(0x7b8f94, 0.05, h, 0, 0, 0, F.Rust, 7);
  m.post(0x8f8b84, w * 0.24, 0.42, w * 0.08, 0, d * 0.22, F.Zinc, 16);
  m.post(0x27343a, w * 0.22, 0.01, w * 0.08, 0.37, d * 0.22, F.Glass, 16);
};

export const scarecrow: Builder = (m, w, d, s) => {
  m.beam(timber, [0, 0, 0], [0.04, 1.5, 0], 0.055);
  m.beam(timber, [-0.46, 1.12, 0], [0.48, 1.18, 0], 0.045);
  m.hull(0x6d4c42, [[0.5, 0.44, 0.24, 0.01], [0.86, 0.32, 0.2, 0.02], [1.2, 0.42, 0.2, 0.03]], F.Cloth);
  for (const i of sides) {
    m.hull(0x6d4c42, [[1.02, 0.26, 0.15, i * 0.3], [1.19, 0.3, 0.13, i * 0.29]], F.Cloth);
    for (let k = 0; k < 5; k++) m.beam(0xb8a878, [i * 0.42, 1.12, 0], [i * (0.52 + k * 0.012), 1.0 + k * 0.05, (k - 2) * 0.03], 0.012, 0.012, F.Plain);
    m.hull(0x545c5e, [[0.14, 0.13, 0.13, i * 0.09], [0.54, 0.18, 0.18, i * 0.09]], F.Cloth);
  }
  m.rock(0xb3a17a, 0.13, 0.16, 0.13, 0.04, 1.36, 0.01, F.Cloth);
  m.post(0x7b6a4a, 0.24, 0.02, 0.04, 1.44, 0, F.Straw, 14, 0.96);
  m.post(0x7b6a4a, 0.13, 0.14, 0.04, 1.46, 0, F.Straw, 12, 0.72);
  for (let i = 0; i < 7; i++) tuft(m, (noise(i + s) - 0.5) * w * 0.8, (noise(i * 3 + s) - 0.5) * d * 0.8, 0.5, i, 0xbba985, Leaf.Grass);
};

export const wagon: Builder = along((m, w, d, s) => {
  m.box(grey, w * 0.86, 0.06, d * 0.74, 0, 0.42, 0, F.Planks);
  for (const j of sides) {
    m.box(grey, w * 0.86, 0.26, 0.035, 0, 0.46, j * d * 0.36, F.Boards);
    for (let i = -1; i <= 1; i++) m.box(dim(grey, 0.8), 0.045, 0.34, 0.05, i * w * 0.38, 0.4, j * d * 0.375, F.Wood);
    for (const i of sides) {
      const x = i * w * 0.27, r = 0.26, z = j * (d / 2 - 0.03);
      for (let k = 0; k < 12; k++) {
        const a = k * 0.5236;
        m.beam(0x6d6459, [x + Math.cos(a) * r, r + Math.sin(a) * r, z], [x + Math.cos(a + 0.5236) * r, r + Math.sin(a + 0.5236) * r, z], 0.04, 0.04);
        if (k % 2) m.beam(0x7b7264, [x, r, z], [x + Math.cos(a) * r, r + Math.sin(a) * r, z], 0.022, 0.022);
      }
      m.pipe(iron, [x, r, z - 0.03], [x, r, z + 0.028], 0.05, F.Rust, 8);
    }
  }
  bale(m, 0.52, 0.28, 0.36, -w * 0.14, 0.48, 0, 0.1);
  bale(m, 0.48, 0.28, 0.34, w * 0.24, 0.48, 0.02, 1.4 + s * 0.3);
  m.pipe(grey, [w * 0.42, 0.4, 0], [w * 0.5, 0.05, 0.04], 0.03, F.Bark, 6);
});

/** Boulders, reeds and drift along a stretch of the river. The middle is left to the water. */
export const riverbed: Builder = (m, w, d, s) => {
  const n = Math.round(d * 5.4);
  for (let i = 0; i < n; i++) {
    const k = noise(i * 3 + s * 7), side = i % 2 ? 1 : -1, middle = i % 7 === 0;
    const size = 0.12 + noise(i * 5 + s) ** 2 * 0.46, x = middle ? (k - 0.5) * w * 0.6 : side * (w / 2 - size - k * 0.5), z = (noise(i * 7.7 + s) - 0.5) * (d - size * 2);
    boulder(m, x, z, size, i + s * 9, [0x7d8486, 0x6d7577, 0x8b8f8d][i % 3], size > 0.2 ? F.Boulder : F.Rock);
  }
  for (let i = 0; i < d * 5; i++) {
    const side = noise(i + s) > 0.5 ? 1 : -1, x = side * (w / 2 - noise(i * 3) * 0.42), z = (noise(i * 5 + s) - 0.5) * d;
    tuft(m, x, z, 0.6 + noise(i) * 0.4, i, [0xa8b0a0, 0xb8a988, 0x9aa79a][i % 3], i % 3 ? Leaf.Grass : Leaf.Turf);
  }
  for (let i = 0; i < d / 3.4; i++) {
    const z = (noise(i * 9 + s) - 0.5) * d * 0.8, x = (noise(i * 11 + s) - 0.5) * w * 0.4, a = noise(i + s * 3) * 3;
    m.pipe(0x6f665c, [x - Math.cos(a) * 0.55, 0.03, z - Math.sin(a) * 0.4], [x + Math.cos(a) * 0.55, 0.12, z + Math.sin(a) * 0.4], 0.075, F.Bark, 8, 0.7);
  }
};
