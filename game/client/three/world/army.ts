import { along, black, type Builder, Finish as F, iron, type Model, type Point, rust, sides, steel, timber } from './model';
import { barrel, caseBox, coils, crate, jerrycan, lantern, mesh, olive, plank, rope, sacks, tarp } from './kit';
import { sign } from './materials';
import { dim } from './structures';

// The checkpoint's fences, tents, tower, vehicles and machines.

const canvas = 0x9c9068, pipe = 0x6b574a;

/** Rusty posts with chain link between them and wire on top. */
export function chainFence(m: Model, w: number, h: number, wired = true) {
  for (const i of sides) m.post(pipe, 0.036, h + 0.1, i * (w / 2 - 0.036), 0, 0, F.Rust, 8);
  for (const y of [0.09, h * 0.52, h]) m.pipe(pipe, [-w / 2, y, 0], [w / 2, y, 0], 0.021, F.Rust, 6);
  mesh(m, w - 0.08, h - 0.1, 0.09, 0.15);
  if (wired) coils(m, w, h + 0.2, 0.17, 0.9);
}

/** A cast concrete barrier, with black and yellow stripes on every other one. */
export function jersey(m: Model, l: number, b: number, h: number, s: number, bands = 0xc29a3a) {
  const c = [0xa8a195, 0x9a948a, 0xb0a898][Math.floor(s * 3)];
  m.hull(c, [[0, l, b], [0.09, l, b], [0.24, l * 0.995, b * 0.56], [h - 0.03, l * 0.985, b * 0.42], [h, l * 0.97, b * 0.36]], F.Concrete);
  for (const i of sides) {
    m.box(0x4c4841, 0.13, 0.07, b * 1.0, i * l * 0.3, 0, 0, F.Plain);
    m.post(iron, 0.018, 0.09, i * l * 0.33, h - 0.02, 0, F.Rust, 5);
  }
  if (s < 0.55) {
    const n = Math.max(3, Math.round(l / 0.3)), front = b * 0.28, back = b * 0.21, y0 = 0.27, y1 = h - 0.07;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.15) * l * 0.92 / n - l * 0.46, step = l * 0.46 / n;
      m.quad(i % 2 ? 0x3a3631 : bands, [x, y0, front + 0.012], [x + step * 1.6, y0, front + 0.012], [x + step * 2, y1, back + 0.012], [x + step * 0.4, y1, back + 0.012], F.Paint);
    }
  }
}

export const barrierBlock: Builder = along((m, w, d, s) => jersey(m, w, d, 0.62, s));

export const fence: Builder = along((m, w, d, s) => {
  m.at(0, 0, -d * 0.36, 0, () => chainFence(m, w, 1.32));
  // Something is kept against each stretch of it.
  const kind = Math.floor(s * 4);
  if (kind === 0) {
    caseBox(m, 0.56, 0.4, -w * 0.28, 0, d * 0.1, 0.34);
    caseBox(m, 0.5, 0.36, -w * 0.27, 0.34, d * 0.09, 0.28);
    caseBox(m, 0.44, 0.34, w * 0.04, 0, d * 0.16, 0.3, 0x55593f);
    barrel(m, 0.17, 0.5, w * 0.32, 0, d * 0.12);
  } else if (kind === 1) {
    m.at(-w * 0.12, 0, d * 0.13, 0, () => sacks(m, w * 0.7, d * 0.6, 3, s * 50));
    m.at(w * 0.37, 0, d * 0.08, 0.1, () => {
      for (let i = 0; i < 4; i++) m.beam(plank, [-0.18 + i * 0.12, 0.01, 0.12], [-0.2 + i * 0.12, 0.74, -0.14], 0.085, 0.02);
      for (const y of [0.18, 0.58]) m.beam(plank, [-0.24, y, 0.08 - y * 0.3], [0.24, y, 0.08 - y * 0.3], 0.02, 0.07);
    });
  } else if (kind === 2) {
    m.at(0, 0, d * 0.13, 0, () => jersey(m, w * 0.94, d * 0.52, 0.5, s));
  } else {
    m.at(-w * 0.2, 0, d * 0.1, 0, () => tarp(m, w * 0.54, d * 0.62, [[-0.2, 0, 0.4, 0.4, 0.44], [0.2, 0.03, 0.36, 0.36, 0.3]], 0x5e6446, 0.04, s));
    jerrycan(m, w * 0.2, 0, d * 0.16, olive, 0.3);
    jerrycan(m, w * 0.32, 0, d * 0.12, 0x7a4a3a, -0.2);
  }
});

/** A stretch of the gate line: striped barriers with a fence behind them. */
export const gatePost: Builder = along((m, w, d, s) => {
  m.at(0, 0, -d * 0.34, 0, () => chainFence(m, w, 1.3));
  m.at(-w * 0.25, 0, d * 0.18, 0, () => jersey(m, w * 0.49, d * 0.6, 0.55, 0.2));
  m.at(w * 0.25, 0, d * 0.2, 0, () => jersey(m, w * 0.49, d * 0.58, 0.55, 0.8));
  sign(m, 13, 0.52, 0.2, w * 0.2, 0.84, -d * 0.31);
});

export const wire: Builder = along((m, w, d) => {
  const r = d * 0.42;
  coils(m, w, r, r, 1);
  coils(m, w * 0.96, r * 1.05, r * 0.86, 1, 0x85796c);
  for (const i of sides) for (const j of sides) m.beam(pipe, [i * w * 0.46 - 0.05, 0, j * d * 0.4], [i * w * 0.46 + 0.05, 0.74, -j * d * 0.12], 0.035, 0.035, F.Rust);
  m.pipe(pipe, [-w * 0.46, 0.5, 0], [w * 0.46, 0.5, 0], 0.014, F.Rust, 5);
});

export const tower: Builder = (m, w, d, s) => {
  const wood = 0x8c7052, base = 1.42, zc = -d / 2 + base / 2 + 0.02, r = w * 0.44, q = base * 0.44, deck = 2, cabin = 0x6d7458;
  for (const i of sides) for (const j of sides) {
    m.box(0x8b8378, 0.26, 0.1, 0.26, i * r, 0, zc + j * q, F.Concrete);
    m.box(wood, 0.13, deck, 0.13, i * r, 0.05, zc + j * q, F.Wood);
  }
  for (const i of sides) for (const [a, b] of [[0.15, 1.02], [1.06, 1.94]]) {
    for (const j of sides) {
      m.beam(wood, [-r * i, a, zc + j * q], [r * i, b, zc + j * q], 0.07, 0.05);
      m.beam(wood, [j * r, a, zc - q * i], [j * r, b, zc + q * i], 0.05, 0.07);
    }
    m.box(wood, r * 2, 0.07, 0.07, 0, b, zc + i * q, F.Wood);
  }
  // Cabin: boards below, dirty windows above, and a sheet roof with four slopes.
  m.box(wood, w * 1.08, 0.09, base * 1.1, 0, deck, zc, F.Wood);
  m.box(cabin, w * 0.94, 0.46, base * 0.94, 0, deck + 0.09, zc, F.Boards);
  m.box(s > 0.5 ? 0xb0783c : 0x2f3a3c, w * 0.9, 0.5, base * 0.9, 0, deck + 0.55, zc, s > 0.5 ? F.Blinds : F.Glass);
  for (const i of sides) for (let k = 0; k <= 3; k++) {
    m.box(cabin, 0.06, 0.5, 0.06, (k / 3 - 0.5) * w * 0.9, deck + 0.55, zc + i * base * 0.455, F.Wood);
    m.box(cabin, 0.06, 0.5, 0.06, i * w * 0.455, deck + 0.55, zc + (k / 3 - 0.5) * base * 0.9, F.Wood);
  }
  for (const y of [0.53, 0.8, 1.04]) for (const i of sides) {
    m.box(cabin, w * 0.95, 0.045, 0.04, 0, deck + y, zc + i * base * 0.465, F.Wood);
    m.box(cabin, 0.04, 0.045, base * 0.95, i * w * 0.465, deck + y, zc, F.Wood);
  }
  m.hull(0x93806f, [[deck + 1.06, w * 1.32, base * 1.34, 0, zc], [deck + 1.1, w * 1.32, base * 1.34, 0, zc], [deck + 1.62, w * 0.12, base * 0.12, 0, zc]], F.Zinc);
  for (const i of sides) for (const j of sides) m.beam(rust, [i * w * 0.65, deck + 1.12, zc + j * base * 0.66], [0, deck + 1.65, zc], 0.06, 0.05, F.Rust);
  // Steep steps up to a landing, with sandbags at their foot.
  const z0 = d / 2 - 0.05, z1 = zc + base * 0.55;
  for (const i of sides) {
    m.beam(wood, [-0.22 + i * 0.27, 0.02, z0], [-0.22 + i * 0.27, deck + 0.05, z1], 0.05, 0.12);
    m.beam(wood, [-0.22 + i * 0.29, 0.72, z0 + 0.02], [-0.22 + i * 0.29, deck + 0.7, z1 + 0.02], 0.045, 0.045);
    m.beam(wood, [-0.22 + i * 0.29, 0.02, z0], [-0.22 + i * 0.29, 0.74, z0], 0.045, 0.045);
  }
  for (let i = 0; i < 10; i++) {
    const t = (i + 0.7) / 10;
    m.box(wood, 0.5, 0.035, 0.16, -0.22, t * deck, z0 + (z1 - z0) * t, F.Wood);
  }
  m.at(w * 0.29, 0, d / 2 - 0.3, 0, () => sacks(m, w * 0.4, 0.5, 4, s * 40));
  crate(m, 0.4, 0.36, w * 0.28, 0, zc + q * 0.1, 0.34);
  // A floodlight on the corner.
  m.box(0x4a4d42, 0.28, 0.2, 0.13, w * 0.42, deck + 0.2, zc + base * 0.56, F.Paint, 0.35);
  m.box(0xffd08a, 0.23, 0.15, 0.02, w * 0.42, deck + 0.2, zc + base * 0.56 + 0.07, F.Bulb, 0.35);
  m.light(w * 0.42, deck + 0.24, zc + base * 0.56 + 0.16, 0xffbe72, 1.35);
};

/**
 * An army tent with its open end toward the camera. One sheet makes both walls and the roof and
 * sags between the poles. Inside there is a floor, beds and a lamp.
 */
export const tent = (medical: boolean, cloth = canvas, wall = 0.92): Builder => (m, w, d, s) => {
  const half = w * 0.455, z0 = -d / 2 + 0.05, z1 = d / 2 - 0.12, ridge = 1.86, poles = 3, long = z1 - z0;
  const path: Point[] = [[-half * 1.04, 0, 0], [-half, wall, 0], [-half * 1.05, wall * 0.97, 0], [0, ridge, 0], [half * 1.05, wall * 0.97, 0], [half, wall, 0], [half * 1.04, 0, 0]];
  const span = [0, 0.2, 0.215, 0.5, 0.785, 0.8, 1];
  const profile = (u: number) => {
    let i = 1;
    while (i < 6 && u > span[i]) i++;
    const t = (u - span[i - 1]) / (span[i] - span[i - 1]);
    return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t, i === 3 || i === 4 ? Math.sin(t * Math.PI) : 0] as const;
  };
  m.sheet(cloth, 40, 16, w * 1.7, long, (u, v) => {
    const [x, y, slope] = profile(u), bay = Math.abs(Math.sin(v * poles * Math.PI));
    const fold = Math.sin(v * 31 + u * 17 + s * 9) * 0.008 + Math.sin(u * 60 + v * 5) * 0.006;
    return [x, Math.max(0, y - (slope * 0.05 + (y > 1 ? 0.03 : 0)) * bay + fold * (y > 0.05 ? 1 : 0)), z1 - v * long];
  }, F.Cloth);
  const front = z1 - 0.01, gap = w * 0.2, head = 1.18;
  // The front is two wide flaps tied back, with a rolled strip over the opening.
  for (const i of sides) {
    m.sheet(cloth, 8, 10, w * 0.4, 1.5, (u, v) => {
      const edge = i * (gap + (i > 0 ? u : 1 - u) * (half - gap)), top = Math.min(ridge - 0.04, wall + (ridge - wall) * (1 - Math.abs(edge) / half));
      const y = top * (1 - v), tied = Math.max(0, 1 - Math.abs(Math.abs(edge) - gap) / 0.3) * Math.sin(Math.min(1, v * 1.2) * Math.PI) * 0.12;
      return [edge + i * tied, y, front + Math.sin(edge * 24 + s) * 0.014 + Math.sin(v * 3) * 0.02];
    }, F.Cloth);
    m.beam(plank, [i * half * 1.04, wall, front + 0.02], [0, ridge + 0.02, front + 0.02], 0.045, 0.045);
    m.post(plank, 0.028, wall, i * half, 0, front + 0.02, F.Wood, 6);
    // Ropes run to pegs that stand at the edge of the solid.
    for (const t of [0.02, 0.36, 0.68, 1]) rope(m, [i * half * 1.03, wall, z1 - t * long], [i * (w / 2 - 0.02), 0.03, z1 - t * long + (t < 0.1 ? 0.08 : 0)], 0.01, 0.009, 0x9c8a68);
    for (const t of [0.02, 0.36, 0.68, 1]) m.box(timber, 0.03, 0.12, 0.03, i * (w / 2 - 0.02), 0, z1 - t * long + (t < 0.1 ? 0.08 : 0), F.Wood);
  }
  m.quad(cloth, [-gap - 0.06, head, front + 0.012], [gap + 0.06, head, front + 0.012], [gap * 0.4, ridge - 0.1, front + 0.012], [-gap * 0.4, ridge - 0.1, front + 0.012], F.Cloth);
  m.pipe(dim(cloth, 0.9), [-gap - 0.1, head, front + 0.05], [gap + 0.1, head, front + 0.05], 0.06, F.Cloth, 9);
  if (!medical) {
    // A stove pipe through the cloth.
    m.pipe(0x57504a, [half * 0.42, 1.2, z0 + long * 0.3], [half * 0.42, 1.98, z0 + long * 0.3], 0.05, F.Rust, 9);
    m.post(0x57504a, 0.085, 0.05, half * 0.42, 1.98, z0 + long * 0.3, F.Rust, 9, 0.5);
    m.smoke(half * 0.42, 2.06, z0 + long * 0.3, 0xc2b3a0, 1.2);
  }
  // Inside.
  m.box(0x81694f, half * 1.9, 0.02, long * 0.96, 0, 0.004, 0, F.Planks);
  m.hull(dim(cloth, 0.55), [[0, half * 1.9, 0.03, 0, z0 + 0.4], [wall - 0.06, half * 1.9, 0.03, 0, z0 + 0.4], [ridge - 0.12, 0.1, 0.03, 0, z0 + 0.4]], F.Cloth);
  const deep = front - 0.62;
  if (medical) {
    m.box(0xc8c3b4, 0.6, 0.06, 0.95, gap * 0.35, 0.3, deep, F.Cloth);
    for (const i of sides) for (const j of sides) m.post(steel, 0.014, 0.3, gap * 0.35 + i * 0.27, 0, deep + j * 0.42, F.Iron, 5);
    for (const y of [0.16, 0.42]) m.box(steel, 0.32, 0.02, 0.3, -gap * 0.7, y, deep + 0.25, F.Iron);
    for (const i of sides) for (const j of sides) m.post(steel, 0.01, 0.46, -gap * 0.7 + i * 0.15, 0.02, deep + 0.25 + j * 0.14, F.Iron, 5);
    m.box(0xd8d3c6, 0.2, 0.14, 0.18, -gap * 0.7, 0.44, deep + 0.25);
    m.box(0x8c3126, 0.08, 0.02, 0.05, -gap * 0.7, 0.58, deep + 0.25);
  } else {
    m.box(plank, gap * 1.3, 0.05, 0.5, -gap * 0.1, 0.42, deep + 0.05, F.Wood);
    for (const i of sides) for (const j of sides) m.box(plank, 0.05, 0.42, 0.05, -gap * 0.1 + i * gap * 0.58, 0, deep + 0.05 + j * 0.2, F.Wood);
    m.box(0xc9bd98, 0.5, 0.008, 0.34, -gap * 0.2, 0.47, deep + 0.05, F.Plain, 0, 0.2);
    caseBox(m, 0.36, 0.28, gap * 0.6, 0, deep + 0.25, 0.24);
  }
  m.post(0xffc069, 0.045, 0.07, 0, 1.08, deep + 0.1, F.Bulb, 8);
  m.light(0, 0.75, deep + 0.3, 0xffb054, 1.05);
  lantern(m, -gap - 0.16, 0.78, front + 0.08, 0.7);
  // Duckboards and kit at the door.
  for (let i = 0; i < 6; i++) m.box(plank, 0.1, 0.03, 0.26, -gap * 0.8 + i * gap * 0.32, 0.004, front + 0.0, F.Wood);
  if (medical) {
    for (const i of sides) {
      const a = Math.atan2(ridge - wall, half * 1.05), x = i * half * 0.52, y = wall + (ridge - wall) * 0.49, wide = 0.94;
      const tilt = (u: number, v: number, up: number): Point => [x + u * Math.cos(a), y - i * u * Math.sin(a) + up, 0.12 - v];
      const patch = (c: number, hw: number, hh: number, up: number) => m.quad(c, tilt(-hw, -hh, up), tilt(hw, -hh, up), tilt(hw, hh, up), tilt(-hw, hh, up), F.Cloth);
      if (cloth === canvas || wall !== 0.92) patch(0xe4dfcf, wide / 2, wide / 2, 0.035);
      patch(0x2f6b46, wide * 0.36, wide * 0.13, 0.05);
      patch(0x2f6b46, wide * 0.13, wide * 0.36, 0.052);
    }
  }
};

export const ammo: Builder = along((m, w, d, s) => {
  const n = s > 0.45;
  caseBox(m, w * 0.48, d * 0.9, -w * 0.25, 0, 0, 0.32);
  caseBox(m, w * 0.48, d * 0.86, w * 0.25, 0, 0.01, 0.32, 0x575c40);
  caseBox(m, w * 0.44, d * 0.76, -w * 0.2, 0.32, -0.02, 0.27, 0x646a49);
  if (n) caseBox(m, w * 0.4, d * 0.7, w * 0.24, 0.32, 0, 0.24, 0x4f543c);
  else m.at(w * 0.24, 0.32, 0, 0, () => m.box(0x575c40, w * 0.44, 0.03, d * 0.8, 0.02, 0.16, -d * 0.2, F.Paint, -1.1));
  if (s > 0.7) m.at(0, 0.02, 0, 0, () => tarp(m, w * 0.96, d * 0.9, [[-w * 0.2, 0, w * 0.4, d * 0.7, 0.6], [w * 0.22, 0, w * 0.4, d * 0.7, n ? 0.56 : 0.34]], 0x5d6446, 0.16, s));
});

export const fuel: Builder = (m, w, d, s) => {
  const r = Math.min(w, d) * 0.34;
  barrel(m, r, 0.66, -w / 2 + r + 0.01, 0, -d / 2 + r + 0.01, s > 0.4 ? 0x7f5442 : 0x5f6446);
  jerrycan(m, w * 0.33, 0, -d * 0.12, 0x7a4a3a, 1.4);
  jerrycan(m, w * 0.33, 0, d * 0.2, olive, 1.5);
  jerrycan(m, -w * 0.12, 0, d * 0.36, olive, 0.1);
};

/** Two lamps on a tall tripod over a power box. */
export const lampMast: Builder = (m, w, d, s) => {
  const h = 2.75;
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    m.pipe(0x6d6a58, [Math.cos(a) * w * 0.44, 0.02, Math.sin(a) * d * 0.4 - 0.06], [0, 1.05, -0.06], 0.026, F.Paint, 7);
    m.post(iron, 0.05, 0.025, Math.cos(a) * w * 0.44, 0, Math.sin(a) * d * 0.4 - 0.06, F.Iron, 8);
  }
  m.post(0x6d6a58, 0.035, h, 0, 0.3, -0.06, F.Paint, 8);
  m.box(0x55523f, 0.78, 0.05, 0.05, 0, h + 0.26, -0.06, F.Iron);
  for (const i of sides) {
    m.box(0x494a40, 0.33, 0.24, 0.14, i * 0.24, h + 0.02, 0.02, F.Paint, 0.42);
    m.box(0xffd28e, 0.28, 0.19, 0.02, i * 0.24, h + 0.01, 0.095, F.Bulb, 0.42);
  }
  m.light(0, h + 0.05, 0.2, 0xffc47c, 1.7);
  m.box(0x5e6246, 0.42, 0.3, 0.3, w * 0.22, 0, d * 0.28);
  m.box(steel, 0.28, 0.1, 0.02, w * 0.22, 0.13, d * 0.28 + 0.15, F.Iron);
  m.hose(black, [[0, 0.8, -0.04], [0.06, 0.3, 0.08], [w * 0.1, 0.02, d * 0.2], [w * 0.22, 0.12, d * 0.24]], 0.014);
  caseBox(m, 0.4, 0.28, -w * 0.24, 0, d * 0.3, 0.24, s > 0.5 ? 0x5a5f43 : 0x6b4636);
};

export const radio: Builder = (m, w, d) => {
  m.box(0x64684c, 0.62, 0.5, 0.48, -w * 0.18, 0, -d * 0.12);
  m.box(0x575b41, 0.56, 0.06, 0.42, -w * 0.18, 0.5, -d * 0.12);
  for (let i = 0; i < 4; i++) m.box(steel, 0.1, 0.07, 0.015, -w * 0.18 - 0.2 + i * 0.13, 0.26, -d * 0.12 + 0.245, F.Iron);
  m.box(0xffb45e, 0.06, 0.03, 0.02, -w * 0.18 + 0.16, 0.13, -d * 0.12 + 0.245, F.Bulb);
  const h = 3.5, x = -w * 0.18, z = -d * 0.12;
  m.post(0x8f8d80, 0.03, h, x, 0.5, z, F.Paint, 7);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.3;
    rope(m, [x, 2.5, z], [Math.cos(a) * w * 0.46, 0.04, Math.sin(a) * d * 0.46], 0.05, 0.007, 0x6d675a);
    m.box(0xcfccbf, 0.09, 0.46, 0.05, x + Math.cos(a) * 0.14, 2.9 + i * 0.22, z + Math.sin(a) * 0.14, F.Paint, 0, -a);
  }
  for (let i = 0; i < 4; i++) m.box(steel, 0.7 - i * 0.12, 0.018, 0.018, x, 2.2 + i * 0.13, z, F.Iron);
  m.box(plank, 0.62, 0.05, 0.4, w * 0.22, 0.42, d * 0.12, F.Wood);
  for (const i of sides) for (const j of sides) m.box(plank, 0.05, 0.42, 0.05, w * 0.22 + i * 0.26, 0, d * 0.12 + j * 0.15, F.Wood);
  m.box(0x5f6348, 0.34, 0.2, 0.22, w * 0.2, 0.47, d * 0.1);
  for (const i of sides) m.pipe(0x2c2b27, [w * 0.2 + i * 0.08, 0.57, d * 0.1 + 0.11], [w * 0.2 + i * 0.08, 0.57, d * 0.1 + 0.125], 0.035, F.Plain, 10);
  m.box(0xffc070, 0.05, 0.03, 0.01, w * 0.2, 0.6, d * 0.1 + 0.116, F.Bulb);
  caseBox(m, 0.4, 0.3, w * 0.26, 0, -d * 0.28, 0.26);
  m.hose(black, [[x + 0.3, 0.1, z + 0.1], [0, 0.02, d * 0.3], [w * 0.1, 0.02, d * 0.38], [w * 0.2, 0.2, d * 0.2]], 0.015);
};

/** A field generator: a yellow tank over the engine, inside a frame of bent tube. */
export const genset: Builder = along((m, w, d) => {
  const L = w * 0.46, B = d * 0.42, tube = 0x5b5b45;
  for (const j of sides) {
    m.hose(tube, [[-L, 0.1, j * B], [-L, 0.66, j * B], [-L + 0.09, 0.74, j * B], [L - 0.09, 0.74, j * B], [L, 0.66, j * B], [L, 0.1, j * B]], 0.026, F.Paint, 7);
    m.pipe(tube, [-L, 0.12, j * B], [L, 0.12, j * B], 0.03, F.Paint, 7);
    for (const i of sides) {
      m.pipe(tube, [i * L, 0.66, -B], [i * L, 0.66, B], 0.024, F.Paint, 7);
      m.pipe(0x2b2826, [i * L * 0.7, 0.09, j * B * 0.92], [i * L * 0.7, 0.09, j * d * 0.49], 0.09, F.Plain, 12);
    }
  }
  m.box(0x4a4638, L * 1.9, 0.06, B * 1.8, 0, 0.13, 0, F.Iron);
  m.hull(0xb08a37, [[0.44, L * 1.25, B * 1.45, -L * 0.24], [0.62, L * 1.25, B * 1.45, -L * 0.24], [0.7, L * 1.1, B * 1.1, -L * 0.24]]);
  m.post(iron, 0.045, 0.05, -L * 0.24, 0.7, 0, F.Iron, 8);
  m.box(0x57534a, L * 0.9, 0.26, B * 1.2, -L * 0.3, 0.18, 0, F.Iron);
  for (let i = 0; i < 6; i++) m.box(0x6c675c, L * 0.95, 0.014, B * 1.35, -L * 0.3, 0.2 + i * 0.04, 0, F.Iron);
  m.pipe(0x655a49, [L * 0.05, 0.32, 0], [L * 0.52, 0.32, 0], B * 0.6, F.Paint, 14);
  m.box(0x8c7134, L * 0.5, 0.4, B * 1.5, L * 0.66, 0.2, 0);
  for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) m.pipe(0xcfc9b8, [L * 0.56 + i * L * 0.22, 0.49 - k * 0.13, B * 0.75], [L * 0.56 + i * L * 0.22, 0.49 - k * 0.13, B * 0.77], 0.04, F.Plain, 10);
  m.box(0xff8a3c, 0.03, 0.03, 0.012, L * 0.86, 0.29, B * 0.765, F.Bulb);
  m.pipe(rust, [L * 0.3, 0.6, -B * 0.4], [L * 0.3, 1.02, -B * 0.4], 0.042, F.Rust, 9);
  m.pipe(rust, [L * 0.3, 1.0, -B * 0.4], [L * 0.44, 1.1, -B * 0.4], 0.04, F.Rust, 9);
  m.smoke(L * 0.46, 1.12, -B * 0.4, 0x9a8f86, 0.75);
  m.hose(black, [[L * 0.7, 0.24, B * 0.76], [L * 0.8, 0.04, d * 0.46], [L * 0.3, 0.025, d * 0.47], [-L * 0.5, 0.025, d * 0.46]], 0.02);
});

const tyre = (m: Model, x: number, z: number, r: number, wide: number, hub: number) => {
  m.pipe(0x2a2725, [x, r, z - wide / 2], [x, r, z + wide / 2], r, F.Plain, 18);
  for (let i = 0; i < 14; i++) m.box(0x35312e, 0.035, 0.035, wide * 1.02, x + Math.cos(i * 0.449) * r * 0.98, r + Math.sin(i * 0.449) * r * 0.98 - 0.017, z, F.Plain, 0, 0, i * 0.449);
  const side = Math.sign(z);
  m.pipe(hub, [x, r, z], [x, r, z + side * (wide / 2 + 0.006)], r * 0.56, F.Paint, 12);
  m.pipe(iron, [x, r, z], [x, r, z + side * (wide / 2 + 0.02)], r * 0.2, F.Iron, 8);
};

function star(m: Model, x: number, y: number, z: number, r: number) {
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628, b = a + 0.628, p = (t: number, k: number): Point => [x + Math.cos(t) * k, y, z - Math.sin(t) * k];
    const [u, v] = i % 2 ? [r * 0.4, r] : [r, r * 0.4];
    m.quad(0xcdc7b2, p(a, u), p(b, v), [x, y, z], [x, y, z], F.Paint);
  }
  for (let i = 0; i < 20; i++) m.box(0xcdc7b2, 0.026, 0.004, r * 0.4, x + Math.cos(i * 0.314) * r * 1.22, y - 0.004, z + Math.sin(i * 0.314) * r * 1.22, F.Paint, 0, -i * 0.314);
}

/** An open field car, or with `load` the longer truck with a canvas back. */
export const jeep = (load = false): Builder => along((m, w, d, s) => {
  const c = s > 0.5 ? 0x67694a : 0x5f6143, l = w * 0.99, b = d * 0.9, r = load ? 0.26 : 0.235, bonnet = l * (load ? 0.25 : 0.36), nose = l / 2 - 0.05, cowl = nose - bonnet, tail = -l / 2 + 0.1;
  m.box(0x37342b, l * 0.94, 0.1, b * 0.62, 0, 0.24, 0, F.Iron);
  // Tub, flat wings and a tapered bonnet with a slotted grille.
  m.box(c, cowl - tail, 0.08, b * 0.88, (cowl + tail) / 2, 0.32);
  for (const j of sides) {
    m.box(c, cowl - tail - (load ? 0 : 0.34), 0.26, 0.045, (cowl + tail) / 2 - (load ? 0 : 0.17), 0.38, j * b * 0.43);
    m.box(c, bonnet + 0.06, 0.035, b * 0.23, nose - bonnet / 2, 0.52, j * b * 0.38);
    m.box(c, 0.05, 0.2, b * 0.2, cowl + 0.03, 0.34, j * b * 0.38);
    m.box(0x3d3a30, cowl - tail - 0.5, 0.05, 0.1, 0, 0.27, j * b * 0.47, F.Iron);
    for (const x of load ? [l * 0.34, -l * 0.16, -l * 0.36] : [l * 0.31, -l * 0.3]) tyre(m, x, j * (d / 2 - 0.095), r, 0.17, c);
    m.pipe(0xd8d2bb, [nose - 0.01, 0.55, j * b * 0.3], [nose + 0.025, 0.55, j * b * 0.3], 0.065, F.Glass, 12);
    m.box(0x7d2f24, 0.02, 0.05, 0.07, -l / 2 + 0.08, 0.44, j * b * 0.36);
  }
  m.hull(c, [[0.36, bonnet, b * 0.52, nose - bonnet / 2], [0.64, bonnet, b * 0.52, nose - bonnet / 2], [0.71, bonnet * 0.97, b * 0.4, nose - bonnet / 2]]);
  for (let i = -3; i <= 3; i++) m.box(0x26241f, 0.02, 0.22, 0.026, nose + 0.002, 0.4, i * b * 0.066, F.Plain);
  m.box(c, 0.05, 0.09, b * 0.98, nose + 0.03, 0.27, 0, F.Iron);
  star(m, nose - bonnet * 0.5, 0.716, 0, Math.min(b * 0.14, bonnet * 0.3));
  // Windscreen, wheel and seats.
  m.box(0x3b4646, 0.02, 0.33, b * 0.8, cowl - 0.04, 0.72, 0, F.Cracked, 0, 0, 0.16);
  for (const j of [-1, 0, 1]) m.box(c, 0.035, 0.37, 0.035, cowl - 0.04, 0.7, j * b * 0.41, F.Paint, 0, 0, 0.16);
  for (const y of [0.69, 1.04]) m.box(c, 0.035, 0.035, b * 0.86, cowl - (y > 1 ? 0.1 : 0.03), y, 0);
  m.pipe(black, [cowl - 0.12, 0.62, b * 0.2], [cowl - 0.26, 0.78, b * 0.2], 0.014, F.Plain, 5);
  m.hose(black, Array.from({ length: 9 }, (_, i): Point => [cowl - 0.26 + Math.sin(i * 0.785) * 0.06, 0.79 + Math.sin(i * 0.785) * 0.07, b * 0.2 + Math.cos(i * 0.785) * 0.115]), 0.011);
  for (const j of sides) {
    m.box(0x77684a, 0.3, 0.09, b * 0.32, cowl - 0.42, 0.44, j * b * 0.21, F.Cloth);
    m.box(0x7e6f50, 0.08, 0.3, b * 0.32, cowl - 0.58, 0.5, j * b * 0.21, F.Cloth, 0, 0, 0.16);
  }
  if (load) {
    const bed = cowl - 0.72, len = bed - tail, x = (bed + tail) / 2;
    m.box(c, len, 0.34, b * 0.98, x, 0.46);
    m.sheet(0x6f6d4e, 14, 8, b * 1.9, len, (u, v) => {
      const a = (u - 0.5) * 2, up = 1 - Math.abs(a) ** 3.2, rib = Math.abs(Math.sin(v * 3 * Math.PI));
      return [bed - v * len, 0.76 + up * (0.62 - 0.035 * rib) + (Math.abs(a) > 0.97 ? -0.04 : 0), -a * b * 0.49];
    }, F.Cloth);
    for (const e of [bed, tail]) m.hull(0x5f5e42, [[0.76, 0.02, b * 0.96, e], [1.2, 0.02, b * 0.86, e], [1.35, 0.02, b * 0.45, e]], F.Cloth);
    for (const j of sides) for (let i = 0; i < 5; i++) rope(m, [bed - (i + 0.5) * len / 5, 0.86, j * b * 0.495], [bed - (i + 0.5) * len / 5, 0.68, j * b * 0.5], 0, 0.007);
    jerrycan(m, -l / 2 + 0.16, 0.36, 0, olive, Math.PI / 2);
  } else {
    // Roll bar, spare wheel, and kit in the back.
    m.hose(c, [[tail + 0.24, 0.5, -b * 0.41], [tail + 0.24, 1.12, -b * 0.4], [tail + 0.24, 1.2, -b * 0.3], [tail + 0.24, 1.2, b * 0.3], [tail + 0.24, 1.12, b * 0.4], [tail + 0.24, 0.5, b * 0.41]], 0.022, F.Paint, 7);
    m.box(c, 0.04, 0.3, b * 0.88, tail, 0.36);
    caseBox(m, 0.26, b * 0.36, tail + 0.17, 0.4, -b * 0.2, 0.2);
    jerrycan(m, tail + 0.17, 0.4, b * 0.2, 0x6b6f4b, 0.2);
    m.pipe(0x2a2725, [-l / 2 + 0.005, 0.56, b * 0.16], [-l / 2 + 0.09, 0.56, b * 0.16], 0.18, F.Plain, 14);
  }
});

/** The gate itself: a truss over the road with the number of the camp on it. */
export function gateArch(m: Model, w: number, h: number) {
  const c = 0x5f6348, half = w / 2;
  for (const i of sides) {
    for (const j of sides) m.box(c, 0.12, h, 0.12, i * (half - j * 0.22), 0, 0, F.Paint);
    for (let k = 0; k < 6; k++) m.beam(c, [i * (half - 0.22), 0.1 + k * h / 6, 0], [i * (half + 0.22) * 1, 0.1 + (k + 1) * h / 6 - 0.05, 0], 0.05, 0.05, F.Paint);
    m.box(0x8b8378, 0.8, 0.16, 0.5, i * half, 0, 0, F.Concrete);
    m.beam(c, [i * (half - 0.2), h * 0.72, 0], [i * (half - 1.1), h - 0.1, 0], 0.12, 0.1, F.Paint);
    m.hull(c, [[h, 0.7, 0.34, i * (half - 0.1)], [h + 0.62, 0.32, 0.3, i * (half - 0.32)]]);
    // Hanging lamps in cages.
    const x = i * half * 0.52;
    m.pipe(iron, [x, h, 0.1], [x, h - 0.2, 0.14], 0.014, F.Iron, 5);
    m.box(0x4b4d3c, 0.34, 0.07, 0.24, x, h - 0.26, 0.14);
    m.box(0xffc982, 0.27, 0.13, 0.18, x, h - 0.39, 0.14, F.Bulb);
    for (let k = -1; k <= 1; k++) m.box(iron, 0.014, 0.15, 0.2, x + k * 0.12, h - 0.4, 0.14, F.Plain);
    m.light(x, h - 0.36, 0.3, 0xffbe70, 1.6);
  }
  for (const y of [h, h + 0.62]) for (const j of sides) m.box(c, w - 0.4, 0.09, 0.08, 0, y, j * 0.13);
  const n = Math.round(w / 0.62);
  for (let k = 0; k < n; k++) m.beam(c, [-half + 0.3 + k * (w - 0.6) / n, h + (k % 2 ? 0.62 : 0.05), 0.13], [-half + 0.3 + (k + 1) * (w - 0.6) / n, h + (k % 2 ? 0.05 : 0.62), 0.13], 0.055, 0.04, F.Paint);
  m.box(0x4c5139, 1.62, 1.12, 0.07, 0, h - 0.22, 0.2);
  sign(m, 1, 1.44, 0.96, 0, h - 0.14, 0.24);
  for (const i of sides) for (const j of sides) m.pipe(iron, [i * 0.73, h + 0.34 + j * 0.46, 0.23], [i * 0.73, h + 0.34 + j * 0.46, 0.255], 0.03, F.Iron, 7);
}

/** A striped boom on its post, swung up. */
export function boom(m: Model) {
  m.box(0x9a4a30, 0.26, 0.72, 0.24, 0, 0, 0);
  m.box(0x7d3b27, 0.3, 0.06, 0.28, 0, 0.72, 0);
  for (let i = 0; i < 9; i++) {
    const a = 1.38, t = 0.2 + i * 0.27;
    m.beam(i % 2 ? 0xa33a2a : 0xd6d0be, [Math.cos(a) * -t, 0.66 + Math.sin(a) * t, 0.1], [Math.cos(a) * -(t + 0.27), 0.66 + Math.sin(a) * (t + 0.27), 0.1], 0.075, 0.05, F.Paint);
  }
}

export const sandbags: Builder = along((m, w, d, s) => sacks(m, w, d, 4, s * 90, 0xa28c68));
