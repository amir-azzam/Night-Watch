import { black, type Builder, Finish as F, iron, type Model, noise, rust, sides, steel } from './model';
import { sign } from './materials';
import { barrel, caseBox, crate, lantern, workbench } from './kit';
import { ivy } from './nature';

// Parts of buildings, and the rail yard's buildings.

const frame = 0x3d4146, stone = 0x928b80, board = 0x6c5c4b;

/** A window with small panes. `lit` is the colour of the light behind it, or 0 for dark glass. */
export function casement(m: Model, x: number, y: number, z: number, w: number, h: number, lit = 0, cols = 3, rows = 3, c = frame) {
  m.box(c, w + 0.1, h + 0.1, 0.05, x, y - 0.05, z, F.Paint);
  m.box(lit || 0x1d262c, w, h, 0.03, x, y, z + 0.018, lit ? F.Blinds : F.Glass);
  for (let i = 1; i < cols; i++) m.box(c, 0.02, h, 0.03, x - w / 2 + i * w / cols, y, z + 0.03);
  for (let i = 1; i < rows; i++) m.box(c, w, 0.02, 0.03, x, y + i * h / rows, z + 0.03);
  m.box(stone, w + 0.2, 0.06, 0.11, x, y - 0.1, z + 0.03, F.Concrete);
  if (lit) m.light(x, y + h * 0.4, z + 0.25, 0xffa94e, w * 0.75);
}

/** A bent-neck lamp on a wall that faces the camera. */
export function gooseneck(m: Model, x: number, y: number, z: number, size = 0.95, c = 0xffab50) {
  m.pipe(iron, [x, y, z], [x, y + 0.12, z + 0.12], 0.016, F.Iron, 5);
  m.pipe(iron, [x, y + 0.12, z + 0.12], [x, y + 0.08, z + 0.24], 0.016, F.Iron, 5);
  m.post(0x4a5149, 0.13, 0.075, x, y - 0.02, z + 0.25, F.Paint, 12, 0.3);
  m.post(c, 0.055, 0.04, x, y - 0.045, z + 0.25, F.Bulb, 8);
  m.light(x, y - 0.03, z + 0.27, c, size);
}

/** One slope of a sheet roof with its ridge along z. The lower edge is a little ragged. */
export function slopes(m: Model, w: number, d: number, y: number, rise: number, c: number, over = 0.14, finish = F.Roof, z = 0) {
  const run = w / 2 + over, long = Math.hypot(run, rise * run / (w / 2)), a = Math.atan2(rise, w / 2), n = Math.max(2, Math.round(d / 0.95));
  for (const i of sides) for (let k = 0; k < n; k++) {
    const tone = [c, dim(c, 0.88), dim(c, 1.08)][Math.floor(noise(k * 7 + i) * 3)];
    m.box(tone, long, 0.045, d / n - 0.006, i * run / 2, y + rise - rise * run / w + 0.01 + noise(k + i) * 0.008, z + (k + 0.5) * d / n - d / 2, finish, 0, 0, -i * a);
  }
  m.box(dim(c, 0.8), 0.2, 0.05, d + 0.02, 0, y + rise + 0.02, z, F.Rust);
}

export const dim = (c: number, k: number) => [16, 8, 0].reduce((sum, at) => sum | Math.min(255, Math.round((c >> at & 255) * k)) << at, 0);

/** Bricks laid round an opening, and a lintel arch over it. */
function arch(m: Model, x: number, y: number, z: number, r: number, c: number, n = 13) {
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) * Math.PI / n;
    m.box(c, 0.2, Math.PI * r / n * 1.04, 0.1, x + Math.cos(a) * (r + 0.09), y + Math.sin(a) * (r + 0.09) * 0.62 - Math.PI * r / n / 2, z, F.Brick, 0, 0, a);
  }
}

/** The brick engine shed: an arched door standing open on a lit workshop. */
export const engineShed: Builder = (m, w, d, s) => {
  const front = d / 2 - 0.5, back = -d / 2, depth = front - back, h = 2.25, rise = 1.25, door = 1.35, tall = 1.55, brick = 0x9a6253;
  const room = front - 2.1;
  // Walls stand apart from the room, so the doorway is a real hole.
  for (const i of sides) m.box(brick, w / 2 - door, h, 0.24, i * (w / 2 + door) / 2, 0, front - 0.12, F.Brick);
  for (const i of sides) m.box(brick, 0.24, h, depth, i * (w / 2 - 0.12), 0, (front + back) / 2, F.Brick);
  m.box(brick, w, h, 0.24, 0, 0, back + 0.12, F.Brick);
  m.box(brick, door * 2, h - tall - 0.5, 0.24, 0, tall + 0.5, front - 0.12, F.Brick);
  m.hull(brick, [[h, w, 0.24, 0, front - 0.12], [h + rise, 0.05, 0.24, 0, front - 0.12]], F.Brick);
  m.hull(brick, [[h, w, 0.2, 0, back + 0.1], [h + rise, 0.05, 0.2, 0, back + 0.1]], F.Brick);
  for (const i of sides) {
    for (let k = 0; k < 9; k++) m.box(stone, 0.24, 0.13, 0.05, i * (w / 2 - 0.12), 0.05 + k * 0.25, front + 0.01, F.Concrete);
    m.box(stone, w / 2 - door - 0.02, 0.22, 0.06, i * (w / 2 + door) / 2, 0, front + 0.015, F.Concrete);
  }
  // The room: warm walls, a swept floor, a bench and a lamp over it.
  m.box(0x7c6a56, door * 2 + 1.4, 0.02, 2.1, 0, 0.005, room + 1.05, F.Concrete);
  m.box(0xa57d5a, door * 2 + 1.6, h, 0.1, 0, 0, room, F.Brick);
  for (const i of sides) m.box(0x8e6f55, 0.1, h, 2, i * (door + 0.75), 0, room + 1, F.Brick);
  m.at(-0.62, 0, room + 0.75, 0, () => workbench(m, 1.15, 0.5, s, false));
  m.box(0x8c3428, 0.44, 0.46, 0.3, 0.72, 0, room + 0.4);
  for (let i = 0; i < 4; i++) m.box(steel, 0.38, 0.012, 0.31, 0.72, 0.08 + i * 0.1, room + 0.41, F.Iron);
  crate(m, 0.4, 0.36, 0.95, 0, room + 0.95, 0.34);
  barrel(m, 0.13, 0.36, -1.12, 0, room + 1.35, 0x57707a);
  m.pipe(black, [0.1, h, room + 1], [0.1, 1.5, room + 1], 0.01, F.Plain, 4);
  m.post(0x4a5149, 0.2, 0.1, 0.1, 1.42, room + 1, F.Paint, 12, 0.3);
  m.post(0xffb45c, 0.08, 0.05, 0.1, 1.37, room + 1, F.Bulb, 8);
  m.light(0.1, 1.1, room + 1.1, 0xffa347, 1.9);
  m.light(0, 0.4, front - 0.2, 0xffa347, 1.5);
  // Arch with a fanlight, and doors folded back on the wall.
  arch(m, 0, tall, front + 0.02, door, 0x8d5546, 17);
  m.box(0xd79b52, door * 1.9, 0.5, 0.04, 0, tall + 0.03, front - 0.06, F.Blinds);
  for (let i = -3; i <= 3; i++) m.box(frame, 0.025, 0.52, 0.05, i * door * 0.27, tall + 0.02, front - 0.03);
  m.box(frame, door * 2, 0.07, 0.09, 0, tall - 0.02, front - 0.03, F.Paint);
  for (const i of sides) {
    const x = i * (door + 0.52), z = front + 0.05;
    m.box(0x6a7f88, 0.98, tall + 0.24, 0.06, x, 0.03, z, F.Boards);
    for (const y of [0.12, 0.8, 1.55]) m.box(0x5b6f78, 0.98, 0.09, 0.04, x, y, z + 0.045, F.Boards);
    m.beam(0x5b6f78, [x - i * 0.42, 0.2, z + 0.05], [x + i * 0.42, 1.55, z + 0.05], 0.09, 0.03, F.Boards);
    gooseneck(m, i * (door + 0.35), tall + 0.62, front, 1.05);
    casement(m, i * (w / 2 - 0.72), 0.62, front + 0.01, 0.72, 0.98, 0xd98a3c, 4, 5);
    for (let k = 0; k < 3; k++) m.at(i * w / 2, 0, back + 0.85 + k * 1.2, i * Math.PI / 2, () => casement(m, 0, 0.62, 0, 0.66, 0.98, k === 1 ? 0 : 0xb7743a, 3, 4));
  }
  sign(m, 3, 1.9, 0.27, 0, h + 0.14, front + 0.02);
  // Slate-grey sheets, a lit skylight, a cowl and a brick stack.
  slopes(m, w, depth + 0.24, h, rise, 0x71736f, 0.16, F.Roof, (front + back) / 2);
  const fall = Math.atan2(rise, w / 2);
  for (const i of sides) for (const z of [-0.9, 0.5]) {
    const x = i * w * 0.24, y = h + rise * 0.52 + 0.05;
    m.box(0x57534c, 1.05, 0.06, 0.62, x, y, z - 0.2, F.Iron, 0, 0, -i * fall);
    m.box(z > 0 ? 0xc98a45 : 0x39464c, 0.95, 0.07, 0.5, x, y + 0.012, z - 0.2, z > 0 ? F.Blinds : F.Cracked, 0, 0, -i * fall);
    m.box(0x57534c, 0.03, 0.085, 0.52, x, y + 0.01, z - 0.2, F.Iron, 0, 0, -i * fall);
  }
  for (const z of [-1.2, 0.9]) {
    m.post(steel, 0.17, 0.32, 0, h + rise, z, F.Zinc, 14);
    m.post(0x6d6259, 0.25, 0.14, 0, h + rise + 0.36, z, F.Rust, 14, 0.24);
  }
  m.box(brick, 0.42, 1.35, 0.42, w * 0.3, h + 0.35, -d * 0.25, F.Brick);
  m.box(stone, 0.52, 0.09, 0.52, w * 0.3, h + 1.66, -d * 0.25, F.Concrete);
  m.smoke(w * 0.3, h + 1.8, -d * 0.25, 0xb3a598, 1.9);
  for (const i of sides) {
    m.pipe(0x5a4c42, [i * (w / 2 + 0.14), h - 0.03, back], [i * (w / 2 + 0.14), h - 0.03, front], 0.045, F.Rust, 7);
    m.pipe(0x5a4c42, [i * (w / 2 + 0.03), 0.1, front - 0.05], [i * (w / 2 + 0.03), h, front - 0.05], 0.035, F.Rust, 7);
  }
  ivy(m, -w / 2 + 0.42, h + 0.42, front + 0.02, 0.85, 1.9, s, 0xe0a070);
  ivy(m, -w / 2 + 0.2, 1.9, front + 0.05, 0.6, 1.7, s + 4, 0xc8b070);
  // What the crew keeps against the front wall.
  const z = front + 0.28;
  m.box(0x9a3a2b, 0.42, 0.5, 0.28, door + 1.18, 0, z);
  for (let i = 0; i < 4; i++) m.box(0x6d2a20, 0.37, 0.01, 0.29, door + 1.18, 0.09 + i * 0.1, z + 0.005);
  m.box(0x5d6963, 0.34, 0.62, 0.3, door + 1.62, 0, z);
  barrel(m, 0.14, 0.4, door + 1.98, 0, z - 0.03, 0x4d6470);
  for (let i = 0; i < 3; i++) {
    m.post([0x74302a, 0x4c5a5e, 0x6b6a55][i], 0.075, 0.56, -door - 1.35 - i * 0.19, 0, z, F.Paint, 10);
    m.post(iron, 0.03, 0.06, -door - 1.35 - i * 0.19, 0.56, z, F.Iron, 6);
  }
  caseBox(m, 0.4, 0.26, -door - 1.1, 0, z, 0.24);
  crate(m, 0.36, 0.32, -w / 2 + 0.3, 0, z, 0.3);
};

/** The goods shed: a blue cabin with a rusty roof, and a porch where someone still works. */
export const goodsShed: Builder = (m, w, d, s) => {
  const cabin = w * 0.66, left = -w / 2 + cabin / 2, h = 1.85, front = d / 2 - 0.42, deep = d - 0.42, z = (front - d / 2) / 2, blue = 0x72868c;
  m.box(blue, cabin, h, deep, left, 0, z, F.Boards);
  m.box(stone, cabin + 0.04, 0.16, deep + 0.04, left, 0, z, F.Masonry);
  for (const i of sides) m.hull(blue, [[h, 0.06, deep, left + i * (cabin / 2 - 0.03), z], [h + 0.95, 0.06, 0.05, left + i * (cabin / 2 - 0.03), z]], F.Boards);
  for (const x of [left - cabin / 2, left + cabin / 2]) m.box(board, 0.12, h, 0.1, x, 0, front, F.Wood);
  m.box(board, cabin, 0.12, 0.08, left, h - 0.12, front + 0.01, F.Wood);
  // The ridge runs along the shed, so the near slope faces the camera.
  const reach = deep / 2 + 0.22, a = Math.atan2(0.95, deep / 2), long = reach / Math.cos(a), n = 8, span = w * 0.99;
  for (const i of sides) for (let k = 0; k < n; k++) {
    const x = (k + 0.5) * span / n - span / 2;
    if (i > 0 && x > left + cabin / 2 + 0.1) continue;
    m.box([0x8d6d58, 0x7a6a5e, 0x9b6a4d][Math.floor(noise(k * 5 + i * 3 + s) * 3)], span / n - 0.008, 0.05, long, x, h + 0.95 - reach * Math.tan(a) / 2, z + i * reach / 2, F.Roof, i * a);
  }
  m.box(0x6d5546, span, 0.05, 0.2, 0, h + 0.97, z, F.Rust);
  m.box(0x9a5a45, 0.36, 1.1, 0.36, left - cabin * 0.22, h + 0.42, z - 0.3, F.Brick);
  m.box(stone, 0.45, 0.08, 0.45, left - cabin * 0.22, h + 1.5, z - 0.3, F.Concrete);
  m.smoke(left - cabin * 0.22, h + 1.62, z - 0.3, 0xb9aa9c, 1.7);
  // Porch: two posts, a beam, and a bench in the light of a lantern.
  const edge = w / 2 - 0.1;
  for (const [x, zz] of [[edge, front - 0.25], [left + cabin / 2 + 0.3, front - 0.25]]) {
    m.box(board, 0.11, h, 0.11, x, 0, zz, F.Wood);
    m.beam(board, [x, h - 0.45, zz], [x + (x > 1 ? -0.36 : 0.36), h - 0.05, zz], 0.07, 0.07);
  }
  m.box(board, w / 2 - left - cabin / 2, 0.12, 0.12, (w / 2 + left + cabin / 2) / 2, h - 0.03, front - 0.25, F.Wood);
  m.box(0x76644f, w - cabin, 0.05, deep, (left + cabin / 2 + w / 2) / 2, 0, z, F.Wood);
  m.at((left + cabin / 2 + w / 2) / 2 + 0.08, 0.04, front + 0.05, 0, () => workbench(m, 1.36, 0.56, s));
  crate(m, 0.5, 0.46, left + cabin / 2 + 0.42, 0.05, front - 0.75, 0.42, 0x8a5a42);
  crate(m, 0.44, 0.42, left + cabin / 2 + 0.95, 0.05, front - 0.8, 0.38);
  crate(m, 0.38, 0.36, left + cabin / 2 + 0.6, 0.47, front - 0.78, 0.3, 0x8a5a42);
  // Front wall: door, two lit windows, tools, drums and planks.
  m.box(board, 0.7, 1.36, 0.06, left - 0.2, 0.02, front + 0.01, F.Planks);
  casement(m, left - 0.2, 0.82, front + 0.03, 0.46, 0.42, 0xd98f45, 3, 2, board);
  casement(m, left + 0.98, 0.62, front + 0.01, 0.84, 0.76, 0xd98f45, 4, 3, 0x7b694f);
  casement(m, left - 1.5, 0.62, front + 0.01, 0.84, 0.76, 0xc27b3a, 4, 3, 0x7b694f);
  gooseneck(m, left - 0.2, 1.62, front, 0.9);
  for (let i = 0; i < 4; i++) {
    const x = left + 1.62 + i * 0.13;
    m.beam(board, [x, 0.02, front + 0.22], [x + 0.05, 1.05, front + 0.05], 0.025, 0.025);
    m.box(steel, 0.12, 0.17, 0.02, x, 0.01, front + 0.24, F.Iron, -0.2);
  }
  barrel(m, 0.16, 0.46, left - 0.95, 0, front + 0.2);
  barrel(m, 0.15, 0.42, left + 0.4, 0, front + 0.2, 0x6f7a78);
  for (let i = 0; i < 3; i++) m.box(0x7c6954, 0.8, 0.07, 0.2, left - 1.75, i * 0.075, front + 0.18, F.Wood, 0, i * 0.05);
  m.box(0x94614e, 0.34, 0.95, 0.34, left - 1.1, h + 0.35, z + 0.15, F.Brick);
  m.box(stone, 0.42, 0.07, 0.42, left - 1.1, h + 1.28, z + 0.15, F.Concrete);
  m.post(steel, 0.1, 0.32, left + 0.9, h + 0.5, z + 0.35, F.Zinc, 12);
  m.post(0x5b524a, 0.16, 0.08, left + 0.9, h + 0.84, z + 0.35, F.Rust, 12, 0.3);
  sign(m, 12, 1.1, 0.19, left + 0.4, h - 0.32, front + 0.03);
};

export const signalTower: Builder = (m, w, d) => {
  const base = 1.15, h = 0.95, r = w * 0.49;
  m.box(0x8f5f50, w * 0.88, base, d * 0.88, 0, 0, 0, F.Brick);
  m.box(stone, w * 0.92, 0.16, d * 0.92, 0, 0, 0, F.Concrete);
  casement(m, w * 0.18, 0.42, d * 0.44, 0.42, 0.48, 0, 2, 2);
  m.box(0x54483c, 0.4, 0.88, 0.05, -w * 0.22, 0.02, d * 0.445, F.Planks);
  m.box(board, w * 0.98, 0.1, d * 0.98, 0, base, 0, F.Wood);
  m.box(0x7d8a83, w * 0.9, 0.4, d * 0.9, 0, base + 0.1, 0, F.Boards);
  m.box(0xd08d48, w * 0.86, 0.46, d * 0.86, 0, base + 0.5, 0, F.Blinds);
  for (const i of sides) for (let k = 0; k <= 4; k++) {
    m.box(0xb8b19d, 0.045, 0.48, 0.045, (k / 4 - 0.5) * w * 0.88, base + 0.49, i * d * 0.44);
    m.box(0xb8b19d, 0.045, 0.48, 0.045, i * w * 0.44, base + 0.49, (k / 4 - 0.5) * d * 0.88);
  }
  for (const i of sides) for (const [a, b, c, e] of [[w * 0.9, 0.04, 0, i * d * 0.445], [0.04, d * 0.9, i * w * 0.445, 0]]) m.box(0xb8b19d, a, 0.035, b, c, base + 0.71, e);
  m.hull(0x6d6f6c, [[base + h, w * 1.16, d * 1.16], [base + h + 0.05, w * 1.16, d * 1.16], [base + h + 0.5, w * 0.2, d * 0.2]], F.Roof);
  m.post(iron, 0.03, 0.4, 0, base + h + 0.48, 0);
  gooseneck(m, r * 0.66, base + 0.06, d * 0.46, 1.1);
  sign(m, 11, 0.62, 0.14, 0, base + 0.2, d * 0.455);
  for (let i = 0; i < 6; i++) m.box(board, 0.26, 0.03, 0.09, -r + 0.14, 0.1 + i * 0.19, d * 0.46 - i * 0.012, F.Wood);
};

/** Steel containers, two high, with doors at one end and the locking bars on them. */
export function box20(m: Model, l: number, b: number, y: number, c: number, s: number) {
  const h = 1.1;
  m.box(c, l * 0.97, h - 0.1, b * 0.95, 0, y + 0.05, 0, F.Zinc);
  m.box(dim(c, 0.92), l * 0.97, 0.02, b * 0.95, 0, y + h - 0.045, 0, F.Paint);
  for (let i = 0; i < 9; i++) m.box(dim(c, 0.86), 0.05, 0.022, b * 0.92, (i - 4) * l * 0.106, y + h - 0.03, 0, F.Paint);
  for (const i of sides) {
    for (const j of sides) {
      m.box(c, 0.08, h, 0.08, i * (l / 2 - 0.04), y, j * (b / 2 - 0.04));
      for (const t of [0, h - 0.07]) m.box(iron, 0.1, 0.07, 0.1, i * (l / 2 - 0.05), y + t, j * (b / 2 - 0.05), F.Iron);
    }
    for (const t of [0, h - 0.06]) {
      m.box(c, l - 0.1, 0.06, 0.05, 0, y + t, i * (b / 2 - 0.025));
      m.box(c, 0.05, 0.06, b - 0.1, i * (l / 2 - 0.025), y + t, 0);
    }
    for (const j of [-0.32, -0.1, 0.1, 0.32]) m.box(steel, 0.02, h - 0.12, 0.022, i * (l / 2 - 0.005), y + 0.06, j * b, F.Iron);
  }
  sign(m, noise(s * 5) > 0.5 ? 3 : 9, 0.72, 0.2, -l * 0.26, y + h * 0.62, b / 2 - 0.018);
}

export const containers = (tall: boolean): Builder => (m, w, d, s) => {
  const turn = d > w, l = turn ? d : w, b = turn ? w : d, tones = [0x44627e, 0x86472f, 0x5d6a60, 0x50708a, 0x8d6a3c];
  m.at(0, 0, 0, turn ? -Math.PI / 2 : 0, () => {
    const pick = (k: number) => tones[Math.floor(noise(s * 13 + k) * tones.length)];
    box20(m, l, b, 0, pick(1), s);
    if (!tall) return;
    m.at(0, 0, 0, (noise(s) - 0.5) * 0.05, () => box20(m, l * 0.985, b * 0.97, 1.1, pick(2), s + 1));
  });
};

export const fuelTank: Builder = (m, w, d, s) => {
  const r = Math.min(w, d) * 0.485, h = 1.75, c = s > 0.5 ? 0x9b9a90 : 0x8d8470;
  m.post(stone, r * 1.02, 0.12, 0, 0, 0, F.Concrete, 24);
  m.post(c, r * 0.94, h, 0, 0.12, 0, F.Paint, 26);
  m.post(c, r * 0.95, 0.24, 0, h + 0.12, 0, F.Roof, 26, 0.2);
  for (const y of [0.5, 0.98, 1.44, 1.83]) m.post(dim(c, 0.72), r * 0.955, 0.035, 0, y, 0, F.Rust, 26);
  m.post(iron, 0.12, 0.12, 0, h + 0.34, 0, F.Iron, 10);
  for (const i of sides) m.pipe(steel, [r * 0.42 + i * 0.12, 0.15, r * 0.9], [r * 0.42 + i * 0.12, h + 0.3, r * 0.86], 0.014, F.Iron, 5);
  for (let i = 0; i < 12; i++) m.box(steel, 0.24, 0.014, 0.022, r * 0.42, 0.22 + i * 0.145, r * 0.9, F.Iron);
  m.pipe(0x8c3b2b, [-r * 0.5, 0.3, r * 0.76], [-r * 0.5, 0.3, r * 0.98], 0.06, F.Paint, 9);
  m.pipe(0x8c3b2b, [-r * 0.5, 0.3, r * 0.96], [-r * 0.5, 0.05, r * 0.96], 0.05, F.Paint, 9);
  m.post(0x8c3b2b, 0.09, 0.015, -r * 0.5, 0.38, r * 0.9, F.Paint, 10);
  sign(m, 10, 0.62, 0.15, -r * 0.18, 1.12, r * 0.965);
};

export const reel: Builder = (m, w, d, s) => {
  const r = Math.min(w, d) * 0.49, wood = s > 0.5 ? 0x8f775c : 0x7d6853;
  m.post(0x3a3633, r * 0.64, 0.74, 0, 0.06, 0, F.Iron, 20);
  for (let i = 0; i < 9; i++) m.post(i % 2 ? 0x2d2b2a : 0x3f3b38, r * (0.75 + noise(i + s) * 0.03), 0.07, 0, 0.08 + i * 0.077, 0, F.Plain, 20);
  for (const y of [0, 0.78]) {
    m.post(wood, r, 0.075, 0, y, 0, F.Planks, 22);
    m.post(rust, r * 1.005, 0.02, 0, y + 0.028, 0, F.Rust, 22);
  }
  m.post(0x4a433c, r * 0.2, 0.02, 0, 0.855, 0, F.Iron, 12);
  m.post(black, r * 0.09, 0.024, 0, 0.856, 0, F.Plain, 10);
  for (let i = 0; i < 6; i++) m.post(iron, 0.022, 0.02, Math.cos(i * 1.047) * r * 0.55, 0.855, Math.sin(i * 1.047) * r * 0.55, F.Iron, 6);
  if (s > 0.62) lantern(m, r * 0.3, 0.86, r * 0.2, 0.9);
  else if (s < 0.3) caseBox(m, 0.3, 0.22, -r * 0.1, 0.86, -r * 0.1, 0.18);
};
