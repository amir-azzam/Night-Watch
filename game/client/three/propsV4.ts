// The blockers of Varrow General and the Line Nine rail yard, built like the ones in props.ts:
// to the size of the collision box, at the heights of `propTypes` in docs/design-v4.md.
import type * as THREE from 'three';
import { along, noise, pick, plinth, type Build } from './props';
import { ball, box, cone, cylinder, prism, rod } from './shapes';

const WALL = 0x8f9691, WINDOW = 0x1c2733, LIT = 0xbfe6da, GREEN = 0x2f8f6b, TYRE = 0x101113;

/** Rows of windows on the south face, a few of them lit. */
function windows(solid: THREE.BufferGeometry[], glow: THREE.BufferGeometry[], w: number, d: number, rows: number, from: number, step: number, seed: number) {
  const columns = Math.max(2, Math.round(w / 0.8));
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < columns; i++) {
      const lit = noise(seed * 100 + row * 7 + i * 13) > 0.82;
      (lit ? glow : solid).push(box(lit ? LIT : WINDOW, (w / columns) * 0.5, step * 0.5, 0.03, -w / 2 + (w / columns) * (i + 0.5), from + row * step, d / 2));
    }
  }
}

const roofTop = (w: number, d: number, h: number) => [box(0x6d7370, w, 0.12, d, 0, h), box(0x34383b, w - 0.24, 0.02, d - 0.24, 0, h + 0.12)];

const mainBlock: Build = (w, d, seed) => {
  const deep = d * 0.82, back = -(d - deep) / 2;
  const solid = [box(WALL, w, 2.85, deep, 0, 0, back), ...roofTop(w, deep, 2.85).map((g) => g.translate(0, 0, back))];
  const glow: THREE.BufferGeometry[] = [];
  const front = back + deep / 2;
  windows(solid, glow, w, front * 2, 3, 1.35, 0.5, seed);
  // Glass doors under a canopy, and the hospital's green plus over them.
  solid.push(box(0x5f7a80, w * 0.56, 0.08, d * 0.28, 0, 1.05, d / 2 - d * 0.14));
  for (const x of [-w * 0.27, -w * 0.09, w * 0.09, w * 0.27]) solid.push(box(0x565c60, 0.09, 1.05, 0.09, x, 0, d / 2 - 0.05));
  glow.push(box(LIT, w * 0.34, 0.8, 0.02, 0, 0.05, front + 0.01));
  glow.push(box(GREEN, 0.62, 0.2, 0.05, 0, 2.62, front + 0.02), box(GREEN, 0.2, 0.62, 0.05, 0, 2.41, front + 0.02));
  solid.push(box(0x7d8286, 1.2, 0.4, 0.8, -w * 0.28, 2.99, back), box(0x7d8286, 0.8, 0.3, 0.7, w * 0.3, 2.99, back));
  return { solid, glow, height: 3.3 };
};

const wardWing: Build = (w, d, seed) => {
  const solid = [box(WALL, w * 0.93, 2.5, d), ...roofTop(w * 0.93, d, 2.5)];
  const glow: THREE.BufferGeometry[] = [];
  windows(solid, glow, w * 0.93, d, 3, 0.35, 0.75, seed);
  // Fire stairs down one side.
  for (let i = 0; i < 3; i++) {
    solid.push(box(0x3f4447, w * 0.08, 0.05, d * 0.5, w * 0.48, 0.75 + i * 0.75, 0));
    solid.push(rod(0x3f4447, [w * 0.48, i * 0.75, d * 0.2], [w * 0.48, 0.75 + i * 0.75, -d * 0.2], 0.03));
  }
  return { solid, glow, height: 2.65 };
};

const clinic: Build = (w, d) => {
  const solid = [box(0x84897f, w, 1.85, d), ...roofTop(w, d, 1.85), box(GREEN, w, 0.14, 0.04, 0, 1.45, d / 2)];
  for (let i = 0; i < 4; i++) {
    const x = -w / 2 + (w / 4) * (i + 0.5);
    solid.push(box(0x5d6266, w * 0.18, 0.95, 0.03, x, 0.1, d / 2));
    for (let k = 1; k < 7; k++) solid.push(box(0x44484c, w * 0.18, 0.02, 0.05, x, 0.1 + k * 0.13, d / 2));
  }
  return { solid, height: 2 };
};

const laundry: Build = (w, d, seed) => {
  const solid = [box(0x7d827e, w, 1.85, d), ...roofTop(w, d, 1.85)];
  const glow: THREE.BufferGeometry[] = [];
  windows(solid, glow, w, d, 1, 1.15, 0.6, seed);
  for (const x of [-w * 0.25, w * 0.2]) solid.push(cylinder(0x9ba3a6, 0.14, 0.14, 0.75, x, 1.97, -d * 0.15, 10), cylinder(0x6d737a, 0.19, 0.19, 0.08, x, 2.72, -d * 0.15, 10));
  // The chute she got people out by.
  solid.push(box(0xb4b8b2, 0.5, 0.08, 1.25, w * 0.3, 0, 0).rotateX(0.75).translate(0, 0.62, d / 2 - 0.42), box(TYRE, 0.55, 0.5, 0.03, w * 0.3, 0.95, d / 2));
  return { solid, glow, height: 2.75 };
};

function wheels(solid: THREE.BufferGeometry[], l: number, b: number, at: number[], r: number) {
  for (const x of at) for (const z of [-b / 2 + 0.1, b / 2 - 0.1]) {
    solid.push(cylinder(TYRE, r, r, 0.2, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(x * l, r, z + 0.1));
  }
}

const ambulance: Build = (w, d) => along(w, d, (l, b) => {
  const solid = [plinth(l, b, 0x1c1d20, 0.06), box(0xc4c7c2, l * 0.64, 0.95, b * 0.95, -l * 0.17, 0.25), box(0xc4c7c2, l * 0.32, 0.6, b * 0.9, l * 0.33, 0.25)];
  solid.push(box(WINDOW, l * 0.02, 0.26, b * 0.82, l * 0.49, 0.55), box(GREEN, l * 0.65, 0.14, b * 0.96, -l * 0.17, 0.55));
  solid.push(box(GREEN, 0.5, 0.03, 0.16, -l * 0.17, 1.2), box(GREEN, 0.16, 0.031, 0.5, -l * 0.17, 1.2));
  wheels(solid, l, b, [-0.32, 0.32], 0.22);
  return { solid, glow: [box(0xff8a4a, 0.14, 0.08, b * 0.4, l * 0.26, 0.85)], height: 1.3 };
});

const triageTent: Build = (w, d) => {
  const solid = [box(0xbfc2ba, w, 0.75, d), prism(0xd0d2cb, w, 0.85, d, 0, 0.75, 0), box(0x23272a, w * 0.22, 0.62, 0.04, 0, 0, d / 2)];
  const slope = Math.atan2(0.85, d / 2);
  for (const [sx, sz] of [[0.72, 0.22], [0.22, 0.66]]) solid.push(box(GREEN, sx, 0.03, sz).rotateX(slope).translate(0, 1.21 + (sx < 0.5 ? 0.002 : 0), d * 0.235));
  return { solid, glow: [ball(0xbfe6da, 0.07, w * 0.16, 0.7, d / 2 + 0.05)], height: 1.7 };
};

const morgueTrailer: Build = (w, d) => along(w, d, (l, b) => {
  const solid = [plinth(l, b, 0x1c1d20, 0.06), box(0xb9bfbf, l * 0.92, 1.05, b * 0.94, -l * 0.04, 0.42), box(0x6d7376, l * 0.1, 0.5, b * 0.7, l * 0.45, 0.42)];
  for (let i = 0; i < 9; i++) solid.push(box(0xa3a9aa, 0.04, 0.98, b * 0.96, -l * 0.46 + l * 0.1 * i, 0.45));
  // Frost around the doors.
  solid.push(box(0xdfeef2, 0.03, 0.9, b * 0.8, -l * 0.5, 0.5));
  wheels(solid, l, b, [-0.34, -0.2], 0.22);
  return { solid, height: 1.5 };
});

const hospitalCar: Build = (w, d, seed) => along(w, d, (l, b) => {
  const body = pick([0x55606b, 0x6a4a3e, 0x84857d, 0x39434d], seed);
  const solid = [plinth(l, b, 0x1c1d20, 0.06), box(body, l, 0.4, b * 0.92, 0, 0.18), box(body, l * 0.5, 0.32, b * 0.82, -l * 0.06, 0.58), box(WINDOW, l * 0.52, 0.19, b * 0.84, -l * 0.06, 0.64)];
  wheels(solid, l, b, [-0.33, 0.33], 0.19);
  return { solid, height: 0.95 };
});

const busNine: Build = (w, d) => along(w, d, (l, b) => {
  const solid = [plinth(l, b, 0x1c1d20, 0.06), box(0xb6b09a, l, 0.92, b * 0.94, 0, 0.22), box(0x3f6f78, l, 0.26, b * 0.96, 0, 0.36), box(WINDOW, l * 0.9, 0.32, b * 0.96, 0, 0.74)];
  solid.push(box(0x3f6f78, l * 0.96, 0.12, b * 0.84, 0, 1.14));
  // Steel mesh over the windows.
  for (let i = 0; i <= 22; i++) solid.push(box(0x7d8286, 0.025, 0.36, b * 0.98, -l * 0.45 + (l * 0.9 * i) / 22, 0.72));
  wheels(solid, l, b, [-0.34, 0.32], 0.28);
  return { solid, height: 1.45 };
});

const oxygenTank: Build = (w, d) => {
  const r = Math.min(w, d) * 0.32;
  const solid = [plinth(w, d, 0x4a4d4f, 0.1), cylinder(0xc4c8c6, r, r, 1.95, 0, 0.1, 0, 14), ball(0xc4c8c6, r, 0, 2.05, 0, 1), cylinder(GREEN, r * 1.02, r * 1.02, 0.18, 0, 1.3, 0, 14)];
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) solid.push(box(0x565c60, 0.07, 0.75, 0.07, x, 0, z));
  for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) solid.push(box(0x565c60, w, 0.05, 0.05, 0, 0.72, z));
  return { solid, height: 2.4 };
};

const planter: Build = (w, d, seed) => {
  const bark = 0x4a3c30;
  const solid = [box(0x6f7370, w, 0.6, d), box(0x2a2620, w * 0.82, 0.02, d * 0.82, 0, 0.6), cylinder(bark, 0.05, 0.11, 1.2, 0, 0.6, 0, 6)];
  for (let i = 0; i < 5; i++) {
    const a = seed * 6 + i * 1.3, h = 1.2 + i * 0.16;
    solid.push(rod(bark, [0, h, 0], [Math.cos(a) * 0.55, h + 0.45, Math.sin(a) * 0.4], 0.025));
  }
  return { solid, height: 2.4 };
};

/** Where the Hive Mother's tank stood: a ring of cut steel with torn pipes. */
const wasteCradle: Build = (w, d, seed) => {
  const r = Math.min(w, d) * 0.36;
  const solid = [plinth(w, d, 0x3a3f42, 0.14), cylinder(0x23272a, r * 0.8, r * 0.8, 0.03, 0, 0.14, 0, 16)];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    solid.push(box(0x6d5248, 0.12, 0.3 + noise(seed + i) * 0.3, 0.3, 0, 0, 0).rotateY(-a).translate(Math.cos(a) * r, 0.14, Math.sin(a) * r));
  }
  for (const [x, z] of [[-w / 2 + 0.1, 0.3], [w / 2 - 0.1, -0.4]]) solid.push(rod(0x8a5a44, [x, 0.2, z], [x * 0.5, 0.5, z * 0.6], 0.08, 8));
  return { solid, glow: [cylinder(0x8a3a30, r * 0.35, r * 0.35, 0.02, r * 0.25, 0.17, r * 0.2, 9)], height: 0.6 };
};

/** Wheels of a wagon: small, on two bogies. */
function bogies(solid: THREE.BufferGeometry[], l: number, b: number) {
  for (const x of [-0.34, 0.34]) solid.push(box(0x232528, l * 0.2, 0.14, b * 0.7, x * l, 0.14));
  wheels(solid, l, b, [-0.4, -0.28, 0.28, 0.4], 0.16);
}

const boxcar: Build = (w, d, seed) => along(w, d, (l, b) => {
  const paint = pick([0x8c4a31, 0x6f4a3a, 0x4f6472, 0x5d5a40], seed);
  const solid = [box(paint, l * 0.97, 1.18, b * 0.92, 0, 0.36), box(0x34302c, l * 0.99, 0.09, b * 0.96, 0, 1.54), box(0x2a2c30, l, 0.08, b * 0.8, 0, 0.3)];
  for (let i = 0; i <= 8; i++) solid.push(box(paint, 0.05, 1.14, b * 0.96, -l * 0.47 + (l * 0.94 * i) / 8, 0.38));
  // A closed sliding door.
  solid.push(box(0x3f3630, l * 0.24, 1.0, b * 0.98, 0, 0.42), box(0x8b8f93, l * 0.27, 0.04, b, 0, 1.44));
  bogies(solid, l, b);
  return { solid, height: 1.7 };
});

const tankCar: Build = (w, d, seed) => along(w, d, (l, b) => {
  const paint = pick([0x4a4d50, 0x8a8674, 0x6a4a3a], seed);
  const r = b * 0.42;
  const solid = [box(0x2a2c30, l, 0.12, b * 0.8, 0, 0.3), cylinder(paint, r, r, l * 0.86, 0, 0, 0, 12).translate(0, -l * 0.43, 0).rotateZ(Math.PI / 2).translate(0, 0.42 + r, 0)];
  for (const x of [-l * 0.43, l * 0.43]) solid.push(ball(paint, r * 0.98, x, 0.42 + r, 0, 1));
  for (const x of [-l * 0.2, l * 0.2]) solid.push(cylinder(0x34373a, r * 1.04, r * 1.04, 0.08, 0, 0, 0, 12).translate(0, -0.04, 0).rotateZ(Math.PI / 2).translate(x, 0.42 + r, 0));
  solid.push(cylinder(0x34373a, 0.14, 0.14, 0.18, 0, 0.4 + 2 * r, 0, 9));
  bogies(solid, l, b);
  return { solid, height: 1.6 };
});

const locomotive: Build = (w, d) => along(w, d, (l, b) => {
  const yellow = 0xb08a2e;
  const solid = [box(0x2a2c30, l, 0.2, b * 0.94, 0, 0.3), box(yellow, l * 0.64, 0.7, b * 0.66, l * 0.15, 0.5), box(yellow, l * 0.26, 1.25, b * 0.9, -l * 0.33, 0.5)];
  solid.push(box(WINDOW, l * 0.27, 0.36, b * 0.92, -l * 0.33, 1.18), box(0x3a3d40, l * 0.3, 0.08, b * 0.96, -l * 0.33, 1.75));
  for (let i = 0; i < 7; i++) solid.push(box(0x5a5048, 0.06, 0.4, b * 0.68, l * (-0.08 + i * 0.07), 0.62));
  solid.push(cylinder(0x2a2c30, 0.09, 0.11, 0.35, l * 0.28, 1.2, 0, 9), box(0x1c1d20, l * 0.02, 0.22, b * 0.94, l * 0.49, 0.3));
  bogies(solid, l, b);
  return { solid, glow: [box(0xffe2a8, 0.04, 0.12, 0.22, l * 0.47, 0.9)], height: 1.85 };
});

const signalTower: Build = (w, d) => {
  const solid = [box(0x7a4a3e, w, 1.7, d), box(0x6d6a62, w, 0.12, d, 0, 1.7), box(0x4f6472, w * 0.9, 0.95, d * 0.9, 0, 1.82), box(WINDOW, w * 0.93, 0.5, d * 0.93, 0, 2.1), prism(0x34383b, w, 0.55, d, 0, 2.77, 0)];
  for (let i = 0; i < 8; i++) solid.push(box(0x8b8f93, 0.34, 0.06, 0.18, -w / 2 + 0.17 + i * 0.16, i * 0.22, d / 2 - 0.09));
  return { solid, glow: [box(0xe9d9b0, w * 0.3, 0.34, 0.02, w * 0.18, 2.16, d * 0.47)], height: 3.4 };
};

/** Open toward the south, with crates under the roof. */
const goodsShed: Build = (w, d, seed) => {
  const solid = [plinth(w, d, 0x34302a, 0.12), box(0x6b5236, w, 1.35, 0.14, 0, 0, -d / 2 + 0.07), box(0x6b5236, 0.14, 1.35, d, -w / 2 + 0.07), box(0x6b5236, 0.14, 1.35, d, w / 2 - 0.07)];
  for (let i = 0; i <= 5; i++) solid.push(box(0x4a3a2a, 0.12, 1.35, 0.12, -w / 2 + 0.07 + ((w - 0.14) * i) / 5, 0, d / 2 - 0.07));
  solid.push(prism(0x565c60, w, 0.45, d, 0, 1.35, 0));
  for (let i = 0; i < 9; i++) {
    const s = 0.32 + noise(seed + i) * 0.25;
    solid.push(box(noise(i) < 0.5 ? 0x8a6a44 : 0x6d5a3c, s, s, s, -w / 2 + 0.5 + (w - 1) * (i / 8), 0.12, -d * 0.18 + noise(i * 5) * d * 0.3));
  }
  return { solid, height: 1.8 };
};

const containerStack: Build = (w, d, seed) => along(w, d, (l, b) => {
  const solid: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 2; row++) {
    const paint = pick([0x8d4434, 0x3f5f82, 0x5d6b4a, 0x8a6a2e], noise(seed * 9 + row));
    solid.push(box(paint, l, 1.14, b, 0, row * 1.18), box(0x2a2c30, l, 0.04, b, 0, row * 1.18 + 1.14));
    const ribs = Math.round(l / 0.22);
    for (let i = 0; i < ribs; i += 2) solid.push(box(paint, l / ribs, 1.04, b + 0.02, -l / 2 + (l / ribs) * (i + 0.5), row * 1.18 + 0.05));
  }
  return { solid, height: 2.4 };
});

const engineShed: Build = (w, d) => {
  const brick = 0x84503f;
  const solid = [box(brick, w, 1.9, d)];
  const glow: THREE.BufferGeometry[] = [];
  // Two arched doors.
  for (const x of [-w * 0.22, w * 0.22]) {
    solid.push(box(0x1a1512, 1.6, 1.15, 0.03, x, 0, d / 2), cylinder(0x1a1512, 0.8, 0.8, 0.03, 0, 0, 0, 16).rotateX(Math.PI / 2).translate(x, 1.15, d / 2 - 0.015));
  }
  glow.push(box(0xe9d9b0, 0.9, 0.2, 0.02, 0, 1.55, d / 2 + 0.01));
  // Sawtooth roof.
  for (let i = 0; i < 4; i++) {
    const x = -w / 2 + (w / 4) * (i + 0.5);
    solid.push(box(0x565c60, w / 4, 0.08, d, 0, 0, 0).rotateZ(0.25).translate(x, 2.16, 0), box(0x2a3540, 0.05, 0.45, d * 0.9, x + w / 8 - 0.03, 1.9));
  }
  return { solid, glow, height: 2.6 };
};

/** A stone arch in a cut hillside, rubble inside and a red glow behind it. Faces west. */
const tunnelPortal: Build = (w, d, seed) => {
  const solid = [box(0x4a4136, w * 0.6, 2.4, d, w * 0.2), box(0x3d3a2a, w * 0.6, 0.25, d, w * 0.2, 2.4)];
  const open = d * 0.2;
  for (const z of [-d / 2, d / 2]) solid.push(box(0x6f6a60, w * 0.4, 2.0, d / 2 - open, -w * 0.3, 0, z - Math.sign(z) * (d / 4 - open / 2)));
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    solid.push(box(0x8a857a, w * 0.42, 0.42, 0.55).rotateX(a - Math.PI / 2).translate(-w * 0.3, 1.35 + Math.sin(a) * 1.3, Math.cos(a) * open * 0.95));
  }
  solid.push(box(0x0c0a09, 0.06, 2.2, open * 1.8, -w * 0.1));
  for (let i = 0; i < 16; i++) {
    const s = 0.18 + noise(seed + i) * 0.36;
    solid.push(ball(noise(i) < 0.5 ? 0x5d574c : 0x6f685c, s, -w * 0.45 + noise(i * 3) * w * 0.25, s * 0.5, (noise(i * 7) - 0.5) * open * 1.7));
  }
  return { solid, glow: [box(0x9a3226, 0.02, 0.5, open * 0.9, -w * 0.14, 0.7), box(0xff5a4a, 0.02, 0.1, open * 0.5, -w * 0.15, 0.95)], height: 3 };
};

const cableReel: Build = (w, d) => {
  const r = Math.min(w, d) / 2;
  return { solid: [cylinder(0x8f6b41, r, r, 0.12, 0, 0, 0, 14), cylinder(0x2a2c30, r * 0.68, r * 0.68, 0.82, 0, 0.12, 0, 14), cylinder(0x8f6b41, r, r, 0.12, 0, 0.94, 0, 14), cylinder(0x3a2c1c, r * 0.18, r * 0.18, 0.04, 0, 1.06, 0, 8)], height: 1.1 };
};

const sleeperStack: Build = (w, d) => along(w, d, (l, b) => {
  const solid: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) {
    const turned = row % 2;
    solid.push(turned
      ? box(0x4a382a, l * 0.11, 0.16, b, -l / 2 + l * 0.14 + i * l * 0.24, row * 0.17)
      : box(0x5a4432, l, 0.16, b * 0.22, 0, row * 0.17, -b / 2 + b * 0.125 + i * b * 0.25));
  }
  return { solid, height: 0.7 };
});

const lightMast: Build = (w, d) => ({
  solid: [box(0x3a3d40, w, 0.14, d), cylinder(0x54585c, 0.06, 0.09, 2.75, 0, 0.14, 0), box(0x34383e, 0.7, 0.2, 0.22, 0, 2.86, 0)],
  glow: [box(0xe9d9b0, 0.24, 0.14, 0.03, -0.2, 2.89, 0.12), box(0xe9d9b0, 0.24, 0.14, 0.03, 0.2, 2.89, 0.12)],
  height: 3,
});

const waterTower: Build = (w, d) => {
  const solid = [plinth(w, d, 0x3a3226, 0.08)];
  for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) for (const z of [-d / 2 + 0.1, d / 2 - 0.1]) solid.push(rod(0x5b4630, [x, 0, z], [x * 0.75, 2.1, z * 0.75], 0.08));
  solid.push(rod(0x5b4630, [-w / 2 + 0.1, 0.3, d / 2 - 0.1], [w * 0.36, 1.8, d * 0.36], 0.035), rod(0x5b4630, [w / 2 - 0.1, 0.3, d / 2 - 0.1], [-w * 0.36, 1.8, d * 0.36], 0.035));
  const r = Math.min(w, d) * 0.48;
  solid.push(cylinder(0x8a6a44, r, r, 0.95, 0, 2.1, 0, 14), cylinder(0x34302c, r * 1.02, r * 1.02, 0.06, 0, 2.4, 0, 14), cylinder(0x34302c, r * 1.02, r * 1.02, 0.06, 0, 2.75, 0, 14), cone(0x565c60, r * 1.08, 0.4, 0, 3.05, 0, 14));
  return { solid, height: 3.45 };
};

const fuelTank: Build = (w, d) => {
  const r = Math.min(w, d) * 0.46;
  const solid = [plinth(w, d, 0x3a3834, 0.1), cylinder(0x9a9284, r, r, 1.6, 0, 0.1, 0, 16), cylinder(0x6a3a2a, r * 1.02, r * 1.02, 0.14, 0, 1.1, 0, 16), cone(0x7d776a, r * 1.02, 0.2, 0, 1.7, 0, 16)];
  solid.push(box(0x3a3d40, 0.3, 1.7, 0.05, 0, 0.1, r + 0.02));
  return { solid, height: 1.9 };
};

const craneLeg: Build = (w, d) => {
  const solid = [box(0x34373a, w, 0.18, d), box(0xb08a2e, w * 0.42, 3.82, d * 0.42, 0, 0.18)];
  for (let i = 0; i < 6; i++) solid.push(rod(0x8a6a24, [-w * 0.24, 0.4 + i * 0.6, d * 0.22], [w * 0.24, 0.9 + i * 0.6, d * 0.22], 0.02, 4));
  return { solid, height: 4 };
};

export const V4_PROPS: Record<string, Build> = {
  main_block: mainBlock, ward_wing: wardWing, clinic, laundry, ambulance, car: hospitalCar, triage_tent: triageTent,
  morgue_trailer: morgueTrailer, bus_nine: busNine, oxygen_tank: oxygenTank, planter, waste_cradle: wasteCradle,
  boxcar, tank_car: tankCar, locomotive, signal_tower: signalTower, goods_shed: goodsShed, container_stack: containerStack,
  engine_shed: engineShed, tunnel_portal: tunnelPortal, cable_reel: cableReel, sleeper_stack: sleeperStack,
  light_mast: lightMast, water_tower: waterTower, fuel_tank: fuelTank, crane_leg: craneLeg,
};
