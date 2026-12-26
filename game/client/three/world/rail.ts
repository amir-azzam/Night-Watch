import { along, black, type Builder, Finish as F, iron, type Model, noise, rust, sides, steel } from './model';
import { sign } from './materials';
import { barrel, crate, tarp } from './kit';

const yellow = 0xb88428;

/** Two axles in a sprung frame, seen from the side. */
function bogie(m: Model, x: number, b: number) {
  for (const j of sides) {
    const X = x + j * 0.27;
    m.pipe(iron, [X, 0.27, -b * 0.42], [X, 0.27, b * 0.42], 0.035);
    for (const i of sides) {
      m.pipe(0x4a4643, [X, 0.27, i * b * 0.3], [X, 0.27, i * b * 0.38], 0.18, F.Iron, 14);
      m.pipe(rust, [X, 0.27, i * b * 0.38], [X, 0.27, i * b * 0.42], 0.075, F.Rust, 8);
    }
  }
  for (const i of sides) {
    const z = i * b * 0.43;
    m.box(0x4b3d35, 0.72, 0.085, 0.05, x, 0.3, z, F.Rust);
    m.box(0x4b3d35, 0.2, 0.2, 0.06, x, 0.2, z, F.Rust);
    for (const j of sides) {
      m.box(0x57483d, 0.14, 0.14, 0.075, x + j * 0.27, 0.2, z, F.Iron);
      m.beam(0x4b3d35, [x + j * 0.1, 0.22, z], [x + j * 0.32, 0.34, z], 0.05, 0.04, F.Rust);
    }
  }
}

function underframe(m: Model, l: number, b: number) {
  m.box(0x463a33, l * 0.985, 0.1, b * 0.9, 0, 0.37, 0, F.Rust);
  for (const i of sides) {
    bogie(m, i * l * 0.33, b);
    m.box(iron, 0.05, 0.12, 0.14, i * l * 0.488, 0.33, 0, F.Iron);
    m.box(0x3c3734, 0.34, 0.16, b * 0.4, i * l * 0.09, 0.2, 0, F.Iron);
  }
}

const reds = [0x9a6440, 0x84583a, 0xa8784c], blues = [0x5f7885, 0x6d8189];

/** A wooden goods wagon. Some stand with a door open and part of their load inside. */
export const boxcar: Builder = along((m, l, b, s) => {
  const blue = s > 0.7, c = blue ? blues[Math.floor(s * 20) % 2] : reds[Math.floor(s * 30) % 3], skin = blue ? F.Paint : F.Rust;
  const open = noise(s * 91) > 0.42, low = 0.46, tall = 1.16, gap = 0.56, body = b * 0.93;
  underframe(m, l, b);
  const half = l * 0.49;
  for (const i of sides) m.box(c, half - gap, tall, body, i * (half + gap) / 2, low, 0, skin);
  m.box(c, gap * 2, tall, 0.06, 0, low, -body / 2 + 0.03, skin);
  m.box(0x4d4036, gap * 2, 0.05, body, 0, low, 0, F.Wood);
  if (open) {
    m.box(0x2c2420, gap * 2, tall * 0.96, 0.02, 0, low + 0.03, -body / 2 + 0.08, F.Wood);
    if (noise(s * 7) > 0.5) for (let i = 0; i < 4; i++) barrel(m, 0.13, 0.36, -0.36 + i * 0.24, low + 0.05, body * 0.16 - (i % 2) * 0.26, i === 2 ? 0x57707a : 0x7d7468);
    else {
      crate(m, 0.4, 0.34, -0.26, low + 0.05, body * 0.18, 0.32);
      crate(m, 0.32, 0.3, 0.2, low + 0.05, body * 0.2, 0.26);
      crate(m, 0.3, 0.28, -0.24, low + 0.38, body * 0.16, 0.24);
    }
  }
  const z = body / 2, shift = open ? gap * 1.86 : 0;
  // The sliding door with its cross-bracing, and the rail it hangs from.
  m.box(blue ? 0x546c78 : 0x8a5c3c, gap * 2.02, tall * 0.98, 0.04, shift, low + 0.01, z + 0.012, F.Boards);
  for (const y of [0.05, tall / 2 - 0.03, tall - 0.1]) m.box(c, gap * 2.02, 0.05, 0.03, shift, low + y, z + 0.04, skin);
  for (const i of sides) m.box(c, 0.05, tall * 0.98, 0.03, shift + i * gap * 0.97, low + 0.01, z + 0.04, skin);
  m.beam(c, [shift - gap * 0.92, low + 0.1, z + 0.045], [shift + gap * 0.92, low + tall / 2, z + 0.045], 0.05, 0.02, skin);
  m.box(iron, l * 0.62, 0.035, 0.05, gap * 0.7, low + tall - 0.015, z + 0.035, F.Iron);
  m.box(iron, l * 0.62, 0.03, 0.045, gap * 0.7, low - 0.03, z + 0.035, F.Iron);
  for (const side of sides) {
    for (let i = 1; i < 5; i++) for (const j of sides) {
      const x = j * (gap + (half - gap) * i / 4 - 0.02);
      m.box(c, 0.045, tall, 0.05, x, low, side * z, skin);
    }
    m.box(c, half * 2, 0.06, 0.05, 0, low + tall - 0.06, side * z, skin);
    m.box(c, half * 2, 0.07, 0.05, 0, low, side * z, skin);
    for (let i = 0; i < 6; i++) m.box(steel, 0.24, 0.014, 0.03, side * (half - 0.2), low + 0.06 + i * 0.18, z + 0.045, F.Iron);
    m.beam(iron, [side * (gap + 0.12), low, z + 0.02], [side * (half - 0.1), low - 0.16, z - 0.05], 0.025, 0.025, F.Iron);
  }
  // A shallow roof of separate sheets with a running board.
  const top = low + tall;
  for (const i of sides) {
    const n = 6;
    for (let k = 0; k < n; k++) {
      const x = (k + 0.5) / n * l * 0.99 - l * 0.495, tone = blue ? [0x77858a, 0x64727a][k % 2] : [0x846246, 0x96704c, 0x785640][(k + Math.floor(s * 9)) % 3];
      m.box(tone, l * 0.99 / n - 0.012, 0.03, b * 0.53, x, top + 0.035, i * b * 0.247, F.Roof, i * 0.19);
    }
  }
  for (const i of sides) m.box(plankTone, l * 0.98, 0.022, 0.09, 0, top + 0.115, i * 0.055, F.Wood);
  for (let k = -3; k <= 3; k++) m.box(iron, 0.03, 0.03, 0.26, k * l * 0.155, top + 0.088, 0, F.Iron);
  m.post(iron, 0.09, 0.02, l * 0.42, top + 0.1, -b * 0.2);
  sign(m, blue ? 3 : 9, blue ? 0.74 : 0.4, 0.19, -half + (blue ? 0.52 : 0.36), low + tall * 0.6, z + 0.031);
  if (!open && noise(s * 17) > 0.62) m.at(l * 0.25, top - 0.42, b * 0.16, 0.1, () => tarp(m, 1.1, b * 0.74, [[0, -0.1, 1, 0.4, 0.55], [-0.1, 0.2, 0.7, 0.2, 0.5]], 0x5a5a48, 0, s));
});
const plankTone = 0x7d6c5c;

export const tankCar: Builder = along((m, l, b, s) => {
  const c = s > 0.5 ? 0x3b3735 : 0x46403c, r = b * 0.43, y = 1.02, half = l * 0.44;
  underframe(m, l, b);
  m.box(0x3d332e, l * 0.95, 0.05, b * 0.98, 0, 0.45, 0, F.Rust);
  m.pipe(c, [-half, y, 0], [half, y, 0], r, F.Paint, 24);
  for (const i of sides) {
    m.pipe(c, [i * half, y, 0], [i * (half + 0.06), y, 0], r, F.Paint, 24, 0.86);
    m.pipe(c, [i * (half + 0.06), y, 0], [i * (half + 0.1), y, 0], r * 0.86, F.Paint, 24, 0.5);
    for (const a of [0.12, 0.32, 0.45]) m.pipe(0x54443a, [i * l * a, y, 0], [i * l * a + 0.03, y, 0], r + 0.014, F.Rust, 24, 1, true);
    m.box(0x4b3d35, 0.18, 0.24, b * 0.7, i * l * 0.33, 0.46, 0, F.Rust);
    // The walkway round the tank and its hand rail.
    m.box(iron, l * 0.95, 0.022, 0.12, 0, 0.5, i * b * 0.44, F.Iron);
    m.pipe(0x6b6258, [-l * 0.46, 0.86, i * b * 0.485], [l * 0.46, 0.86, i * b * 0.485], 0.013, F.Iron, 5);
    for (let k = -3; k <= 3; k++) m.pipe(0x6b6258, [k * l * 0.15, 0.5, i * b * 0.485], [k * l * 0.15, 0.86, i * b * 0.485], 0.012, F.Iron, 4);
  }
  m.post(c, 0.24, 0.2, 0, y + r - 0.05, 0, F.Paint, 18);
  m.post(0x57493f, 0.26, 0.03, 0, y + r + 0.14, 0, F.Rust, 18);
  m.post(c, 0.2, 0.05, 0, y + r + 0.17, 0, F.Iron, 14, 0.8);
  for (let i = 0; i < 6; i++) m.post(steel, 0.02, 0.03, Math.cos(i * 1.047) * 0.21, y + r + 0.17, Math.sin(i * 1.047) * 0.21, F.Iron, 5);
  m.box(iron, 0.8, 0.02, 0.62, 0, y + r - 0.02, 0, F.Iron);
  for (const i of sides) {
    m.pipe(steel, [0.32 + i * 0.12, 0.5, b * 0.47], [0.32 + i * 0.12, y + r * 0.72, b * 0.44], 0.014, F.Iron, 5);
    m.pipe(0x6b6258, [i * 0.38, y + r, 0.29], [i * 0.38, y + r + 0.26, 0.29], 0.012, F.Iron, 4);
    m.pipe(0x6b6258, [i * 0.38, y + r, -0.29], [i * 0.38, y + r + 0.26, -0.29], 0.012, F.Iron, 4);
  }
  for (const i of sides) m.pipe(0x6b6258, [-0.38, y + r + 0.26, i * 0.29], [0.38, y + r + 0.26, i * 0.29], 0.012, F.Iron, 4);
  for (let i = 0; i < 8; i++) m.box(steel, 0.25, 0.014, 0.024, 0.32, 0.56 + i * 0.11, b * 0.462, F.Iron);
  sign(m, 10, 0.62, 0.13, -l * 0.22, y - 0.1, r + 0.015);
});

export const shunter: Builder = along((m, l, b) => {
  underframe(m, l, b);
  const deck = 0.5, cab = -l * 0.24, hood = l * 0.17;
  m.box(yellow, l * 0.97, 0.12, b * 0.97, 0, 0.4, 0);
  m.box(0x54493c, l * 0.97, 0.025, b * 0.97, 0, deck + 0.015, 0, F.Iron);
  // The engine hood, with louvred doors, a radiator and a hot stack.
  m.box(yellow, l * 0.55, 0.62, b * 0.56, hood, deck, 0);
  m.hull(yellow, [[deck + 0.62, l * 0.55, b * 0.56, hood], [deck + 0.71, l * 0.54, b * 0.4, hood]]);
  for (const i of sides) {
    const z = i * b * 0.285;
    for (let k = 0; k < 6; k++) {
      const x = hood - l * 0.23 + k * l * 0.092;
      m.box(yellow, l * 0.084, 0.5, 0.022, x, deck + 0.05, z);
      m.box(iron, 0.02, 0.06, 0.03, x + l * 0.03, deck + 0.27, z + i * 0.012, F.Iron);
      if (k % 2) for (let j = 0; j < 6; j++) m.box(0x4a3f2c, l * 0.06, 0.016, 0.026, x, deck + 0.12 + j * 0.058, z + i * 0.006, F.Plain, i * 0.4);
    }
    m.box(0x5d4c2c, l * 0.55, 0.03, 0.03, hood, deck + 0.61, z);
  }
  m.post(black, 0.07, 0.3, hood + 0.1, deck + 0.68, 0, F.Iron, 12);
  m.post(0x5a4a3f, 0.085, 0.04, hood + 0.1, deck + 0.95, 0, F.Rust, 12);
  m.smoke(hood + 0.1, deck + 1.02, 0, 0xa3958a, 1.4);
  for (const x of [-0.5, 0.62]) {
    m.post(iron, 0.17, 0.05, hood + x, deck + 0.7, 0, F.Iron, 14);
    for (let i = 0; i < 4; i++) m.box(iron, 0.28, 0.012, 0.016, hood + x, deck + 0.755, 0, F.Iron, 0, i * 0.785);
  }
  m.box(iron, 0.2, 0.09, 0.26, hood - 0.75, deck + 0.7, 0, F.Iron);
  // The cab, with a curved roof and real window openings.
  const cw = 1.12, cb = b * 0.84, ch = 1.18;
  m.box(yellow, cw, 0.62, cb, cab, deck);
  for (const i of sides) for (const j of sides) m.box(yellow, 0.1, ch, 0.09, cab + i * (cw / 2 - 0.05), deck, j * (cb / 2 - 0.045));
  m.box(0x20262a, cw * 0.92, 0.42, cb * 0.94, cab, deck + 0.62, 0, F.Glass);
  for (const j of sides) m.box(yellow, 0.07, 0.44, 0.05, cab, deck + 0.61, j * (cb / 2 - 0.02));
  for (const i of sides) for (const j of [-0.33, 0, 0.33]) m.box(yellow, 0.05, 0.44, 0.06, cab + i * (cw / 2 - 0.02), deck + 0.61, j * cb);
  m.box(yellow, cw, 0.14, cb, cab, deck + 1.04);
  m.hull(0x6d5b45, [[deck + ch, cw * 1.1, cb * 1.1, cab], [deck + ch + 0.05, cw * 1.1, cb * 1.06, cab], [deck + ch + 0.12, cw * 1.06, cb * 0.6, cab]], F.Rust);
  m.box(yellow, 0.34, 1.06, 0.03, cab + 0.28, deck, cb / 2 + 0.005);
  sign(m, 9, 0.3, 0.17, cab - 0.24, deck + 0.24, cb / 2 + 0.02);
  // Striped ends, hand rails, steps and lamps.
  for (const i of sides) {
    const x = i * l * 0.475;
    m.box(yellow, 0.06, 0.34, b * 0.9, x, 0.28);
    for (let k = -3; k <= 3; k++) m.box(black, 0.066, 0.3, 0.075, x, 0.3, k * b * 0.125, F.Paint, -0.5);
    for (const j of sides) {
      for (let k = 0; k < 3; k++) m.box(0x5e5548, 0.24, 0.02, 0.17, x - i * 0.14, 0.14 + k * 0.13, j * b * 0.4, F.Iron);
      m.pipe(yellow, [x, deck, j * b * 0.45], [x, deck + 0.5, j * b * 0.45], 0.016, F.Paint, 5);
      m.pipe(yellow, [x, deck + 0.5, j * b * 0.45], [x, deck + 0.5, j * b * 0.14], 0.016, F.Paint, 5);
      m.pipe(yellow, [x, deck, j * b * 0.14], [x, deck + 0.5, j * b * 0.14], 0.016, F.Paint, 5);
    }
    const X = i > 0 ? hood + l * 0.278 : cab - cw / 2 - 0.02;
    m.pipe(0x4a4034, [X, deck + (i > 0 ? 0.52 : 0.98), 0], [X + i * 0.05, deck + (i > 0 ? 0.52 : 0.98), 0], 0.09, F.Iron, 12);
    m.pipe(0xffc873, [X + i * 0.05, deck + (i > 0 ? 0.52 : 0.98), 0], [X + i * 0.058, deck + (i > 0 ? 0.52 : 0.98), 0], 0.07, F.Bulb, 12);
    m.light(X + i * 0.12, deck + (i > 0 ? 0.52 : 0.98), 0, 0xffb95e, 0.7);
  }
  for (const j of sides) {
    const z = j * b * 0.47;
    m.pipe(yellow, [cab + cw / 2 + 0.05, deck + 0.46, z], [l * 0.45, deck + 0.46, z], 0.015, F.Paint, 5);
    for (let k = 0; k < 6; k++) m.pipe(yellow, [cab + cw / 2 + 0.05 + k * l * 0.112, deck, z], [cab + cw / 2 + 0.05 + k * l * 0.112, deck + 0.46, z], 0.013, F.Paint, 4);
  }
});
