// What makes each of the ten heroes themselves: the base model, its colours, and the gear and
// weapon hung on its bones. Looks follow characters/heroes.json.
import * as THREE from 'three';
import type { HeroId } from '../../shared/types';
import { ball, box, cone, cylinder, glowing, merge, painted, rod, tint } from './shapes';

/**
 * Hangs pieces on a bone. Pieces are authored in the hero's own space, in world units: +z is
 * forward, +y up and +x the hero's left. `at` gives where a bone is in that space.
 */
export interface Fitting {
  at(bone: Bone): THREE.Vector3;
  put(bone: Bone, solid: THREE.BufferGeometry[], glow?: THREE.BufferGeometry[], see?: THREE.Material): void;
}

export type Bone = 'Head' | 'Neck' | 'Chest' | 'Hips' | 'WristL' | 'WristR' | 'LowerArmL' | 'LowerArmR' | 'ShoulderL' | 'ShoulderR' | 'LowerLegL' | 'LowerLegR';

export interface HeroBuild {
  model: string;
  height: number;
  /** Stretches the body sideways, for the broad and the slight. */
  width: number;
  /** New colours by the base model's material names. */
  tint: Record<string, number>;
  /** Meshes of the base model that are taken off. */
  hide?: RegExp;
  idle: string;
  attack: string;
  cast: string;
  gear(fit: Fitting): void;
}

const glass = new THREE.MeshLambertMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.35 });

/** Offsets a set of pieces to a point. */
const shift = (at: THREE.Vector3, parts: THREE.BufferGeometry[], dx = 0, dy = 0, dz = 0) => {
  for (const g of parts) g.translate(at.x + dx, at.y + dy, at.z + dz);
  return parts;
};

const hair = (fit: Fitting, parts: THREE.BufferGeometry[]) => fit.put('Head', shift(fit.at('Head'), parts));

const goggles = (color: number) => [box(0x26282c, 0.34, 0.07, 0.05, 0, 0.3, 0.14), box(color, 0.11, 0.08, 0.03, -0.08, 0.29, 0.17), box(color, 0.11, 0.08, 0.03, 0.08, 0.29, 0.17)];

export const HERO_BUILDS: Record<HeroId, HeroBuild> = {
  // Special forces: helmet with a night vision mount, plate carrier, wolf patch, carbine.
  torven: {
    model: 'swat', height: 1.92, width: 1.08,
    tint: { Swat: 0x4d5434, Swat_Black: 0x22251d, Skin: 0x1b1c19, Visor: 0x3b4a42 },
    idle: 'Idle_Gun', attack: 'Idle_Gun_Shoot', cast: 'Interact',
    gear(fit) {
      fit.put('Head', shift(fit.at('Head'), [box(0x3f452c, 0.1, 0.09, 0.08, 0, 0.45, 0.2), cylinder(0x15170f, 0.035, 0.035, 0.14, -0.06, 0.38, 0.22), cylinder(0x15170f, 0.035, 0.035, 0.14, 0.06, 0.38, 0.22)]));
      const chest = fit.at('Chest');
      fit.put('Chest', shift(chest, [
        box(0x6b6646, 0.44, 0.34, 0.12, 0, -0.16, 0.15), box(0x55503a, 0.11, 0.15, 0.07, -0.13, -0.14, 0.23), box(0x55503a, 0.11, 0.15, 0.07, 0, -0.14, 0.23), box(0x55503a, 0.11, 0.15, 0.07, 0.13, -0.14, 0.23),
        box(0x6b6646, 0.4, 0.34, 0.1, 0, -0.14, -0.17), box(0x1c1e18, 0.09, 0.16, 0.08, 0.16, 0.06, -0.2), cylinder(0x1c1e18, 0.012, 0.012, 0.35, 0.16, 0.2, -0.2),
      ]));
      fit.put('ShoulderL', shift(fit.at('ShoulderL'), [box(0x8f9296, 0.03, 0.12, 0.12, 0.17, -0.07, 0)]));
      const hand = fit.at('WristR');
      fit.put('WristR', shift(hand, [
        box(0xa89466, 0.09, 0.12, 0.46, 0, -0.04, 0.14), box(0x1d1e1c, 0.05, 0.05, 0.36, 0, 0.0, 0.52), box(0x1d1e1c, 0.085, 0.085, 0.24, 0, -0.015, 0.78),
        box(0x8d7b54, 0.06, 0.2, 0.09, 0, -0.22, 0.2), box(0xa89466, 0.07, 0.11, 0.2, 0, -0.06, -0.14), box(0x2a2c29, 0.05, 0.07, 0.16, 0, 0.09, 0.16),
      ]));
    },
  },
  // Fireworks: a puff of black hair, goggles, blast apron, gauntlets, a three tube launch staff.
  pella: {
    model: 'punkw', height: 1.84, width: 0.96,
    tint: { Skin: 0x9a6645, Pink: 0x2a2b2e, Black: 0x232325, Grey: 0x3a3d42, Hair_Brown: 0x14100e, Brown: 0x4b3020 },
    idle: 'Idle_Gun', attack: 'Punch_Right', cast: 'Punch_Right',
    gear(fit) {
      hair(fit, [ball(0x15110f, 0.27, 0, 0.52, -0.05, 1), ...goggles(0x9fd0e8)]);
      fit.put('Hips', shift(fit.at('Hips'), [box(0x3d3f44, 0.42, 0.55, 0.05, 0, -0.45, 0.15)]));
      const chest = fit.at('Chest');
      fit.put('Chest', shift(chest, [
        rod(0x5a3820, [-0.2, 0.14, 0.17], [0.2, -0.3, 0.17], 0.035),
        ...[0, 1, 2, 3].flatMap((i) => [cylinder(0xd9d4c8, 0.035, 0.035, 0.14, -0.15 + i * 0.1, 0.02 - i * 0.1, 0.22), cylinder(0xff5fa2, 0.038, 0.038, 0.04, -0.15 + i * 0.1, 0.16 - i * 0.1, 0.22)]),
      ]));
      for (const side of ['L', 'R'] as const) fit.put(`LowerArm${side}`, shift(fit.at(`Wrist${side}`), [box(0x6b4426, 0.15, 0.17, 0.15, 0, -0.06, -0.02)]));
      // The staff leans out past the shoulder, so from above it reads as one long diagonal.
      const side = -0.45, back = -0.45;
      const staff = [
        cylinder(0x7c8288, 0.035, 0.035, 2.1, 0, -0.75, 0),
        ...[[-0.07, 0], [0.07, 0], [0, 0.08]].flatMap(([x, z]) => [cylinder(0x4b5058, 0.06, 0.06, 0.34, x, 1.25, z), cylinder(0xff5fa2, 0.068, 0.068, 0.07, x, 1.55, z)]),
      ];
      for (const g of staff) g.rotateZ(side).rotateX(back).translate(0, 0, 0.08);
      const flame = new THREE.Vector3(0, 1.72, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), side).applyAxisAngle(new THREE.Vector3(1, 0, 0), back);
      const hand = fit.at('WristR');
      fit.put('WristR', shift(hand, staff), [ball(0xff9ac6, 0.13, hand.x + flame.x, hand.y + flame.y, hand.z + flame.z + 0.08)]);
    },
  },
  // Paramedic: navy with grey bands, silver bun, a big green pack with a white cross, vial launcher.
  sivra: {
    model: 'womanB', height: 1.78, width: 1.06,
    tint: { White: 0x27355a, Skin: 0x6f4630, Grey: 0x202b48, Hair_Blond: 0xc9ccd2, Hair_Brown: 0xb4b7bd, Brown: 0x15161a, Orange: 0x9aa0a8 },
    idle: 'Idle_Gun', attack: 'Idle_Gun_Shoot', cast: 'Interact',
    gear(fit) {
      hair(fit, [ball(0xc9ccd2, 0.13, 0, 0.46, -0.16, 1)]);
      const chest = fit.at('Chest');
      fit.put('Chest', shift(chest, [
        box(0x4cc46a, 0.6, 0.62, 0.26, 0, -0.36, -0.3), box(0x3a9c53, 0.62, 0.05, 0.28, 0, -0.14, -0.3),
        box(0xf4f6f4, 0.36, 0.03, 0.11, 0, 0.265, -0.3), box(0xf4f6f4, 0.11, 0.031, 0.26, 0, 0.265, -0.3),
        box(0xf4f6f4, 0.3, 0.1, 0.02, 0, -0.1, -0.44), box(0xf4f6f4, 0.1, 0.3, 0.02, 0, -0.2, -0.441),
        box(0xaeb4bc, 0.46, 0.05, 0.3, 0, -0.14, 0.01), rod(0x1c1d20, [-0.1, 0.12, 0.14], [0, -0.06, 0.18], 0.015),
      ]));
      const hand = fit.at('WristR');
      fit.put('WristR', shift(hand, [
        box(0x565c63, 0.1, 0.11, 0.36, 0, -0.03, 0.14), cylinder(0x6a7077, 0.05, 0.05, 0.3, 0, -0.15, 0).rotateX(Math.PI / 2).translate(0, 0.12, 0.42),
        cylinder(0x454a50, 0.13, 0.13, 0.11, 0, 0, 0, 10).rotateZ(Math.PI / 2).translate(0.055, -0.05, 0.14),
      ]), [0, 1, 2, 3, 4, 5].map((i) => ball(0x66ff8a, 0.033, hand.x + 0.07, hand.y - 0.05 + Math.sin(i) * 0.08, hand.z + 0.14 + Math.cos(i) * 0.08)));
    },
  },
  // Bomb suit: quilted bulk, a collar past the ears, domed helmet and visor, a tall ballistic shield.
  brontel: {
    model: 'swat', height: 1.98, width: 1.42,
    tint: { Swat: 0x43474d, Swat_Black: 0x1d1f23, Skin: 0xb7896b, Visor: 0x1d1f23 },
    idle: 'Idle', attack: 'Punch_Left', cast: 'Punch_Right',
    gear(fit) {
      fit.put('Head', shift(fit.at('Head'), [
        ball(0x17181b, 0.27, 0, 0.38, -0.03, 1), box(0x8a5f45, 0.16, 0.04, 0.03, 0, 0.19, 0.19), box(0x9ea2a6, 0.14, 0.035, 0.04, 0, 0.19, 0.2),
      ]), [ball(0x3f7dff, 0.035, 0.2, 0.55, 0.05)].map((g) => g.translate(fit.at('Head').x, fit.at('Head').y, fit.at('Head').z)), undefined);
      fit.put('Head', shift(fit.at('Head'), [box(0xa9cbe0, 0.3, 0.13, 0.04, 0, 0.3, 0.23)]), undefined, glass);
      const chest = fit.at('Chest');
      fit.put('Chest', shift(chest, [
        cylinder(0x50555c, 0.34, 0.3, 0.22, 0, 0.06, -0.06, 8), box(0x202226, 0.52, 0.34, 0.12, 0, -0.2, 0.15), box(0x50555c, 0.56, 0.4, 0.12, 0, -0.2, -0.17),
      ]));
      for (const side of ['L', 'R'] as const) fit.put(`LowerLeg${side}`, shift(fit.at(`LowerLeg${side}`), [box(0x17181b, 0.17, 0.3, 0.07, 0, -0.34, 0.11)]));
      const arm = fit.at('WristL');
      fit.put('WristL', shift(arm, [
        box(0x24262b, 0.82, 1.32, 0.07, -0.06, -0.72, 0.2), box(0x3f7dff, 0.84, 0.3, 0.075, -0.06, 0.26, 0.2), box(0x9fd4ee, 0.42, 0.08, 0.08, -0.06, 0.14, 0.2),
        box(0x5c6068, 0.06, 1.32, 0.085, -0.46, -0.72, 0.2), box(0x5c6068, 0.06, 1.32, 0.085, 0.34, -0.72, 0.2),
      ]));
      fit.put('WristR', shift(fit.at('WristR'), [cylinder(0x5c6068, 0.06, 0.06, 0.34, 0, 0, 0).rotateX(Math.PI / 2).translate(0, -0.03, -0.08), box(0x2b2d31, 0.14, 0.14, 0.1, 0, -0.1, 0.28)]));
    },
  },
  // Furnace hand: a foil suit and hood with a dark window, a fuel cylinder, a belt of nozzles.
  ombru: {
    model: 'astronaut', height: 1.94, width: 1.22,
    tint: { SciFi_Light_Accent: 0xaeb6be, SciFi_Light: 0xd5dce3, SciFi_MainDark: 0x6c737b, SciFi_Main: 0xc4ccd4, Grey: 0x2a2d31 },
    idle: 'Idle_Gun', attack: 'Punch_Right', cast: 'Interact',
    gear(fit) {
      const hips = fit.at('Hips');
      const flames: THREE.BufferGeometry[] = [];
      const belt = [cylinder(0x4a4f56, 0.31, 0.33, 0.1, 0, -0.02, 0, 14), cylinder(0xc4ccd4, 0.3, 0.44, 0.55, 0, -0.55, 0, 12)];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
        belt.push(rod(0x3a3e44, [x * 0.3, 0.03, z * 0.3], [x * 0.46, 0.03, z * 0.46], 0.028));
        flames.push(ball(0xff7a1a, 0.05, hips.x + x * 0.49, hips.y + 0.05, hips.z + z * 0.49));
      }
      fit.put('Hips', shift(hips, belt), flames);
      const chest = fit.at('Chest');
      fit.put('Chest', shift(chest, [cylinder(0x5b6169, 0.17, 0.17, 0.72, 0, -0.42, -0.32, 10), ball(0x5b6169, 0.17, 0, 0.3, -0.32, 1), rod(0x2a2d31, [0.12, -0.36, -0.3], [0.3, -0.5, -0.05], 0.03)]));
      const hand = fit.at('WristR');
      fit.put('WristR', shift(hand, [cylinder(0x4a4f56, 0.035, 0.035, 0.5, 0, 0, 0).rotateX(Math.PI / 2).translate(0, -0.03, -0.1), cylinder(0x30343a, 0.11, 0.05, 0.16, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(0, -0.03, 0.46)]),
        [ball(0xff9a3a, 0.08, hand.x, hand.y - 0.03, hand.z + 0.6)]);
    },
  },
  // Courier: a signal red hood, black tights, a flat black bag and a long one edged blade.
  kestil: {
    model: 'hooded', height: 1.82, width: 0.9, hide: /sword/i,
    tint: { Metal: 0x6f747b, Brown2: 0xe23b3b, Metal_Dark: 0x26282c, Black: 0x17181b, LightBrown: 0xe23b3b, DarkBrown: 0x1a1b1f, Skin: 0xe3b393, Gold: 0x8a8f96, White: 0xd8d8d8, Brown: 0x8c2222 },
    idle: 'Idle_Sword', attack: 'Sword_Slash', cast: 'Punch_Left',
    gear(fit) {
      const head = fit.at('Head');
      fit.put('Head', shift(head, [ball(0xe23b3b, 0.24, 0, 0.36, -0.06, 1), box(0xc7692f, 0.2, 0.05, 0.06, 0, 0.36, 0.16), cone(0xe23b3b, 0.16, 0.26, 0, 0.36, -0.22).rotateX(-0.1)]));
      fit.put('Chest', shift(fit.at('Chest'), [box(0x1b1c20, 0.4, 0.3, 0.14, 0, -0.24, -0.22), rod(0x3a3d42, [-0.2, 0.12, 0.14], [0.2, -0.3, 0.14], 0.025)]));
      for (const side of ['L', 'R'] as const) fit.put(`LowerLeg${side}`, shift(fit.at(`LowerLeg${side}`), [box(0x6c7076, 0.14, 0.14, 0.08, 0, -0.08, 0.09)]));
      const hand = fit.at('WristR');
      // Grip behind the hand, then a long straight blade: dark spine, bright edge, chisel tip.
      const blade = [box(0x1a1b1e, 0.05, 0.06, 0.26, 0, -0.03, -0.08), box(0x565b63, 0.028, 0.07, 1.06, 0, -0.035, 0.58), box(0xe4eaf0, 0.034, 0.03, 1.06, 0, -0.06, 0.58), box(0xe4eaf0, 0.028, 0.05, 0.1, 0, -0.045, 1.15)];
      fit.put('WristR', shift(hand, blade));
    },
  },
  // Demolition: a yellow vest with grey bands, bald head, braided grey beard, a rail hammer.
  dorrum: {
    model: 'worker', height: 2.06, width: 1.24,
    tint: { Black: 0x222224, Grey: 0x9aa0a6, Brown2: 0x6d4a2c, Brown: 0x9b7a4e, Worker_Yellow: 0xc99a7a, Worker_Vest: 0xf5c518, LightBrown: 0x8a6a45, Skin: 0xd2a58a, Eyebrows: 0x8d9096, Moustache: 0x9a9da3 },
    idle: 'Idle_Sword', attack: 'Sword_Slash', cast: 'Punch_Right',
    gear(fit) {
      hair(fit, [cone(0x9a9da3, 0.14, 0.34, 0, 0, 0).rotateX(Math.PI).translate(0, 0.42, 0.18), box(0x9a9da3, 0.24, 0.08, 0.08, 0, 0.17, 0.16)]);
      fit.put('Chest', shift(fit.at('Chest'), [
        box(0xf5c518, 0.5, 0.42, 0.34, 0, -0.26, 0), box(0xbfc4ca, 0.52, 0.06, 0.36, 0, -0.2, 0), box(0xbfc4ca, 0.52, 0.06, 0.36, 0, -0.02, 0),
      ]));
      fit.put('Hips', shift(fit.at('Hips'), [box(0x3a2a1c, 0.5, 0.11, 0.34, 0, -0.06, 0), box(0x5a4028, 0.13, 0.2, 0.1, 0.2, -0.22, 0.16)]));
      const hand = fit.at('WristR');
      fit.put('WristR', shift(hand, [
        cylinder(0x8a9097, 0.035, 0.035, 1.35, 0, -0.45, 0.04),
        // An I shaped length of rail.
        box(0x7a4a32, 0.52, 0.09, 0.22, 0, 0.84, 0.04), box(0x7a4a32, 0.52, 0.16, 0.08, 0, 0.93, 0.04), box(0x7a4a32, 0.52, 0.09, 0.22, 0, 1.09, 0.04),
        box(0xc3c7cc, 0.02, 0.1, 0.23, -0.265, 1.085, 0.04), box(0xc3c7cc, 0.02, 0.1, 0.23, 0.265, 1.085, 0.04),
      ]));
    },
  },
  // Ranger: a charcoal triangle of a poncho edged in violet, braids, a wide bow and a quiver.
  veskir: {
    model: 'advw', height: 1.96, width: 0.92,
    tint: { LightGreen: 0x5c6650, Skin: 0x4a2f22, Green: 0x3c4434, White: 0x55595f, Brown2: 0x4a3524, Gold: 0x6a6e74, Brown_02: 0x3b2a1c, Hair_Brown: 0x0f0c0b, Brown: 0x5a3c26 },
    idle: 'Idle_Gun', attack: 'Idle_Gun_Shoot', cast: 'Punch_Left',
    gear(fit) {
      hair(fit, [ball(0x100c0b, 0.19, 0, 0.42, -0.06, 1), ...[-0.1, 0, 0.1].map((x) => cylinder(0x100c0b, 0.035, 0.025, 0.42, x, -0.02, -0.19))]);
      const chest = fit.at('Chest');
      fit.put('Chest', shift(chest, [tint(new THREE.ConeGeometry(0.56, 0.66, 4).rotateY(Math.PI / 4).scale(1, 1, 0.72).translate(0, -0.18, -0.02), 0x3b3d42), tint(new THREE.TorusGeometry(0.39, 0.02, 4, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4).scale(1, 1, 0.72).translate(0, -0.52, -0.02), 0xa77bff)]));
      fit.put('Hips', shift(fit.at('Hips'), [
        box(0x3a2a1c, 0.12, 0.42, 0.14, -0.28, -0.24, -0.12),
        ...[0, 1, 2].flatMap((i) => [cylinder(0x8a6a45, 0.01, 0.01, 0.24, -0.31 + i * 0.03, 0.16, -0.12), box(0xa77bff, 0.02, 0.09, 0.07, -0.31 + i * 0.03, 0.34, -0.12)]),
      ]));
      const hand = fit.at('WristL');
      const bow: THREE.BufferGeometry[] = [];
      // The limbs curve back from the grip, and a string runs between the cams.
      const limb: [number, number, number][] = [[0, 0, 0.16], [0, 0.34, 0.12], [0, 0.62, -0.02]];
      for (const s of [-1, 1]) {
        bow.push(rod(0x16181b, [limb[0][0], 0, limb[0][2]], [0, s * limb[1][1], limb[1][2]], 0.028), rod(0x16181b, [0, s * limb[1][1], limb[1][2]], [0, s * limb[2][1], limb[2][2]], 0.022));
        bow.push(cylinder(0x4a4f56, 0.06, 0.06, 0.03, 0, 0, 0, 10).rotateZ(Math.PI / 2).translate(0.015, s * 0.64, -0.03));
      }
      bow.push(rod(0xd7dbe0, [0, 0.64, -0.06], [0, -0.64, -0.06], 0.006, 3), box(0xa77bff, 0.03, 0.03, 0.12, 0.04, 0.12, 0.16));
      fit.put('WristL', shift(hand, bow, 0, 0, 0.04));
    },
  },
  // Cold chain: an off white parka, black bob, a milk can flask ringed in cyan, a canister launcher.
  nacreth: {
    model: 'womanA', height: 1.76, width: 0.96,
    tint: { Skin: 0xc79b78, Red: 0xe4e2da, Brown: 0x18161a, LimeGreen: 0x49505c, Gold: 0xb7bcc3 },
    idle: 'Idle_Gun', attack: 'Idle_Gun_Shoot', cast: 'Interact',
    gear(fit) {
      hair(fit, [ball(0x121016, 0.22, 0, 0.4, -0.05, 1), box(0x121016, 0.4, 0.2, 0.24, 0, 0.17, -0.09)]);
      fit.put('Hips', shift(fit.at('Hips'), [cylinder(0xe4e2da, 0.25, 0.36, 0.52, 0, -0.42, 0, 10), cylinder(0x9aa0a8, 0.07, 0.07, 0.07, 0.3, -0.02, 0.1, 10).rotateZ(Math.PI / 2).translate(0.3, -0.3, 0)]));
      const chest = fit.at('Chest');
      const frost = [cylinder(0xc7ccd2, 0.3, 0.3, 0.3, 0, -0.14, -0.34, 12), cylinder(0xf4f8fb, 0.31, 0.31, 0.26, 0, -0.38, -0.34, 12)];
      fit.put('Chest', shift(chest, [...frost, cylinder(0x9aa0a8, 0.23, 0.3, 0.1, 0, 0.16, -0.34, 12), cylinder(0x767c84, 0.12, 0.12, 0.1, 0, 0.26, -0.34, 12), cylinder(0x8d949c, 0.21, 0.21, 0.07, 0, 0.08, -0.03, 10), rod(0x55595f, [0.18, -0.28, -0.32], [0.3, -0.36, 0.06], 0.035)]),
        [tint(new THREE.TorusGeometry(0.265, 0.035, 6, 14).rotateX(Math.PI / 2).translate(chest.x, chest.y + 0.19, chest.z - 0.34), 0x6fe0ff)]);
      const hand = fit.at('WristR');
      fit.put('WristR', shift(hand, [box(0x565c63, 0.16, 0.14, 0.34, 0, -0.06, 0.16), box(0x2c3036, 0.19, 0.17, 0.1, 0, -0.075, 0.46)]), [box(0x6fe0ff, 0.09, 0.09, 0.02, hand.x, hand.y - 0.035, hand.z + 0.52)]);
    },
  },
  // Warehouse mechanic: a lime helmet with a lamp, red plaits, a remote tray, antennas, a grabber.
  tullo: {
    model: 'womanB', height: 1.58, width: 1.0,
    tint: { White: 0x787d85, Skin: 0xe6b596, Grey: 0x5d626a, Hair_Blond: 0xc4512f, Hair_Brown: 0xc4512f, Brown: 0x1b1c1f, Orange: 0x3a3d42 },
    idle: 'Idle_Gun', attack: 'Punch_Right', cast: 'Interact',
    gear(fit) {
      const head = fit.at('Head');
      fit.put('Head', shift(head, [
        ball(0xb6e03a, 0.22, 0, 0.5, -0.02, 1), cylinder(0x8fb02c, 0.26, 0.26, 0.04, 0, 0.44, -0.02, 12),
        ...[-1, 1].flatMap((s) => [ball(0xc4512f, 0.07, s * 0.2, 0.22, -0.08), ball(0xc4512f, 0.055, s * 0.24, 0.11, -0.08)]),
      ]), [box(0xffffff, 0.09, 0.06, 0.04, head.x, head.y + 0.52, head.z + 0.2)]);
      const chest = fit.at('Chest');
      fit.put('Chest', shift(chest, [
        box(0x141518, 0.52, 0.05, 0.3, 0, -0.2, 0.3), rod(0x55595f, [-0.12, -0.14, 0.3], [-0.12, -0.04, 0.3], 0.025), rod(0x55595f, [0.12, -0.14, 0.3], [0.12, -0.04, 0.3], 0.025),
        box(0x4ad0a0, 0.16, 0.01, 0.1, 0, -0.145, 0.33),
        ...[-1, 1].flatMap((s) => [rod(0x17181b, [s * 0.16, 0.05, -0.18], [s * 0.32, 0.72, -0.24], 0.012), ball(0x17181b, 0.04, s * 0.32, 0.74, -0.24)]),
      ]));
      fit.put('Hips', shift(fit.at('Hips'), [box(0x17181b, 0.42, 0.09, 0.3, 0, -0.06, 0), ...[-0.2, -0.07, 0.07, 0.2].map((x) => box(0x26282c, 0.1, 0.13, 0.08, x, -0.17, 0.17))]));
      const hand = fit.at('WristR');
      fit.put('WristR', shift(hand, [
        cylinder(0xa6adb5, 0.022, 0.022, 0.8, 0, 0, 0).rotateX(Math.PI / 2).translate(0, -0.03, -0.1),
        rod(0x55595f, [0, -0.03, 0.7], [-0.09, -0.03, 0.88], 0.02), rod(0x55595f, [0, -0.03, 0.7], [0.09, -0.03, 0.88], 0.02),
      ]));
    },
  },
};

/** Builds the meshes of one `put`, ready to be attached to a bone. */
export function pieces(solid: THREE.BufferGeometry[], glow?: THREE.BufferGeometry[], see?: THREE.Material) {
  const out: THREE.Mesh[] = [];
  if (solid.length) {
    const m = new THREE.Mesh(merge(solid), see ?? painted.clone());
    m.castShadow = !see;
    out.push(m);
  }
  if (glow?.length) out.push(new THREE.Mesh(merge(glow), glowing));
  return out;
}
