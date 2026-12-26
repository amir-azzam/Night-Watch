import { Finish as F, Leaf, type Model, noise, sides } from './model';
import { litter, rough, tuft } from './nature';
import { type Scrap, scrap } from './kit';
import type { Grounds } from './site';
import type { Plot } from './ground';

// Ways to scatter small things that every map uses. All of it can be walked through or over.

export interface Greens { tints: number[]; tall?: Leaf; size: number }

/** Grass and blown leaves against the foot of every solid. */
export function footings({ map, at }: Grounds, greens: Greens, leaves: number[], thick = 1, skip?: RegExp) {
  for (const p of map.props) {
    if (!p.collide || skip?.test(p.image)) continue;
    const [cx, cz, w, d] = p.collide.map((v) => v / 100), n = Math.round((w + d) * 2.4 * thick);
    for (let i = 0; i < n; i++) {
      const k = noise(i * 3 + p.x), side = Math.floor(noise(i * 7 + p.y) * 4);
      const x = side < 2 ? cx + k * w : cx + (side === 2 ? -0.07 : w + 0.07), z = side < 2 ? cz + (side ? d + 0.05 : -0.05) : cz + k * d;
      if (noise(i + p.x) > 0.4) tuft(at(x, z), x, z, greens.size * (0.7 + noise(i * 5) * 0.7), i + p.x, greens.tints[i % greens.tints.length], i % 6 === 0 ? Leaf.Weed : Leaf.Turf);
    }
    if (leaves.length) litter(at(cx, cz), cx + w / 2, cz + d + 0.2, Math.max(0.7, w * 0.55), Math.round(6 + w * 3), p.x + p.y, leaves);
  }
}

/** Grass in drifts. `grows` says how likely it is at a point, from 0 to 1. */
export function meadow({ at, clear }: Grounds, count: number, greens: Greens, grows: (x: number, z: number) => number, margin = 2) {
  const span = 48 + margin * 2;
  for (let i = 0; i < count; i++) {
    const x = noise(i * 8.751) * span - margin, z = noise(i * 2.393) * span - margin, k = noise(i * 24);
    if (rough(x * 0.7 + 3, z * 0.7) * 0.75 + k * 0.25 > grows(x, z) || !clear(x, z, 0.05)) continue;
    const m = at(x, z), cell = i % 9 === 0 ? greens.tall ?? Leaf.Weed : Leaf.Turf;
    tuft(m, x, z, greens.size * (0.7 + k * 0.8), i, greens.tints[i % greens.tints.length], cell);
  }
}

export function scraps({ at, clear }: Grounds, kinds: Scrap[], count: number, free: (x: number, z: number) => boolean = () => true) {
  let n = 0;
  for (let i = 0; i < count; i++) {
    const x = 1 + noise(i * 5.17 + 3) * 46, z = 1 + noise(i * 3.71 + 8) * 46;
    if (clear(x, z, 0.75) && free(x, z)) scrap(at(x, z), kinds[n++ % kinds.length], x, z, noise(i) * 6.28, i);
  }
}

/**
 * Walks round the map in steps of 3 m, just past the edge that stops people. Edges are 0 north,
 * 1 west, 2 south and 3 east. In `draw`, x runs along the edge and -z leads away from the map.
 */
export function edges({ at }: Grounds, out: number, draw: (m: Model, edge: number, i: number, x: number, z: number) => void) {
  for (let edge = 0; edge < 4; edge++) for (let i = 0; i < 18; i++) {
    const a = edge * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), p = i * 3 - 25.5, r = 24 + out;
    const x = 24 + c * p - s * r, z = 24 - s * p - c * r, m = at(x, z);
    m.at(x, 0, z, a, () => draw(m, edge, i, x, z));
  }
}

const inside = (plots: Plot[], x: number, z: number) => Math.min(...plots.map(([px, pz, w, d, r]) => {
  const a = Math.abs(x - px - w / 2) - w / 2 + r, b = Math.abs(z - pz - d / 2) - d / 2 + r;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r;
}));

/**
 * Kerb stones along the outline of the paved plots. `along` is called every half metre or so with a
 * point on the road side of the kerb and the way the kerb runs there.
 */
export function kerbs({ at }: Grounds, plots: Plot[], c: number, along: (x: number, z: number, yaw: number, i: number) => void, high = 0.06) {
  const step = 0.5;
  let i = 0;
  for (let z = -4; z < 52; z += step) for (let x = -4; x < 52; x += step) {
    const v = [inside(plots, x, z), inside(plots, x + step, z), inside(plots, x + step, z + step), inside(plots, x, z + step)];
    const corners = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]], cuts: number[][] = [];
    for (let k = 0; k < 4; k++) {
      const a = v[k], b = v[(k + 1) % 4], p = corners[k], q = corners[(k + 1) % 4], t = a / (a - b);
      if (a < 0 !== b < 0) cuts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
    if (cuts.length !== 2) continue;
    const [[ax, az], [bx, bz]] = cuts, long = Math.hypot(bx - ax, bz - az), X = (ax + bx) / 2, Z = (az + bz) / 2;
    if (long < 0.04) continue;
    const yaw = -Math.atan2(bz - az, bx - ax), nx = -(bz - az) / long, nz = (bx - ax) / long;
    const out = inside(plots, X + nx * 0.1, Z + nz * 0.1) > 0 ? 1 : -1;
    const tone = 0.82 + noise(i * 1.7) * 0.3, lift = high * (0.75 + noise(i * 2.9) * 0.4);
    at(X, Z).box([16, 8, 0].reduce((sum, bit) => sum | Math.min(255, Math.round((c >> bit & 255) * tone)) << bit, 0), long + 0.03, lift, 0.15, X - nx * out * 0.05, 0, Z - nz * out * 0.05, F.Concrete, 0, yaw);
    along(X + nx * out * 0.09, Z + nz * out * 0.09, yaw + (out < 0 ? Math.PI : 0), i++);
  }
}

/** An iron grate over a drain, level with the road. */
export function grate(m: Model, x: number, z: number, yaw: number, w = 0.5, d = 0.3, steam = noise(x * 3 + z) > 0.45) {
  if (steam) m.smoke(x, 0.02, z, 0x9aa6b2, 1.1);
  m.at(x, 0, z, yaw, () => {
    m.box(0x4a443c, w + 0.1, 0.012, d + 0.1, 0, 0, 0, F.Concrete);
    m.box(0x0d0d0e, w, 0.006, d, 0, 0.01, 0, F.Plain);
    for (let i = 0; i < 9; i++) m.box(0x5c4a3d, w * 0.045, 0.012, d, (i - 4) * w * 0.115, 0.012, 0, F.Iron);
    for (const i of [-1, 0, 1]) m.box(0x5c4a3d, w, 0.012, 0.03, 0, 0.013, i * d * 0.48, F.Iron);
  });
}

/** A round pole with cross arms and glass knobs, and wires on to the next one along x. */
export function pole(m: Model, h: number, wires = 0, sag = 0.5) {
  m.post(0x6d5a48, 0.075, h, 0, 0, 0, F.Bark, 9, 0.72);
  for (const y of [h - 0.25, h - 0.6]) {
    m.box(0x66543f, 1.2, 0.07, 0.07, 0, y, 0.06, F.Wood);
    for (const x of [-0.52, -0.25, 0.25, 0.52]) m.post(0x7f9a94, 0.025, 0.07, x, y + 0.07, 0.06, F.Plain, 6);
  }
  if (wires) for (const j of sides) m.hose(0x24211f, [[j * 0.5, h - 0.17, 0.06], [wires / 2, h - 0.17 - sag, 0.06], [wires + j * 0.5, h - 0.17, 0.06]], 0.011, F.Plain, 3);
}
