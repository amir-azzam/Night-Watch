// The zombies, built in code on the skeleton of the CC0 humanoid models: adult proportions, a few
// hundred triangles each, and the clothes they wore that week. Every vertex follows one bone.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const BONES = [
  'Hips', 'Abdomen', 'Torso', 'Chest', 'Neck', 'Head',
  'UpperArmL', 'LowerArmL', 'WristL', 'UpperArmR', 'LowerArmR', 'WristR',
  'UpperLegL', 'LowerLegL', 'FootL', 'UpperLegR', 'LowerLegR', 'FootR',
] as const;
export type Bone = (typeof BONES)[number];
/** Where each joint stands in the pose the bodies are built on. */
export type Joints = Record<Bone, THREE.Vector3>;

/** The gel is the same two colours on every one. Never green: green is healing. */
export const GEL = 0xc9736b;
export const GEL_GLOW = 0xff5a4a;

const SKIN = 0x8f8b7c, SKIN_DARK = 0x6d695c, HAIR = 0x2a241e, SHOE = 0x1f1d1b, BONE_DRY = 0xb9b2a0;

export type Variant = 'gown' | 'vest' | 'coat' | 'jogger' | 'barefoot' | 'office' | 'overalls' | 'joined';

/** `cloth` marks the parts that take the instance's tint, so a crowd is not all one colour. */
function part(geometry: THREE.BufferGeometry, bone: Bone, hex: number, { cloth = false, glow = 0, seed = 0 } = {}) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  const count = g.attributes.position.count;
  const color = new THREE.Color(hex);
  const colors = new Float32Array(count * 3);
  const info = new Float32Array(count * 3);
  const at = g.attributes.position;
  for (let i = 0; i < count; i++) {
    // Grime: each face is a little darker or lighter, the same every time.
    const face = Math.floor(i / 3);
    const n = Math.abs(Math.sin((face + seed * 31 + at.getY(i) * 13) * 12.9898) * 43758.5453) % 1;
    const worn = glow ? 1 : 0.82 + n * 0.3;
    colors[i * 3] = color.r * worn;
    colors[i * 3 + 1] = color.g * worn;
    colors[i * 3 + 2] = color.b * worn;
    info[i * 3] = BONES.indexOf(bone);
    info[i * 3 + 1] = cloth ? 1 : 0;
    info[i * 3 + 2] = glow;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('rig', new THREE.BufferAttribute(info, 3));
  return g;
}

const UP = new THREE.Vector3(0, 1, 0);

/** A tapered limb from one point to another. Width runs along x and depth along z. */
function limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, sides = 6, depth = 1) {
  const along = b.clone().sub(a);
  const length = along.length();
  const g = new THREE.CylinderGeometry(rb, ra, length, sides, 1, false);
  g.scale(1, 1, depth);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

const lump = (r: number, x: number, y: number, z: number, detail = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.IcosahedronGeometry(r, detail).scale(sx, sy, sz).translate(x, y, z);
const block = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

interface Look {
  torso: number; sleeve: number; legs: number; shins: number; feet: number;
  /** Which of those take the tint. */
  tinted: ('torso' | 'sleeve' | 'legs')[];
  /** Width and depth of the trunk, and how thick the limbs are. */
  chest: number; waist: number; thick: number;
  hair: boolean;
}

const LOOKS: Record<Variant, Look> = {
  gown: { torso: 0xaeb6b2, sleeve: 0xaeb6b2, legs: SKIN, shins: SKIN, feet: SKIN_DARK, tinted: ['torso', 'sleeve'], chest: 1, waist: 0.92, thick: 0.92, hair: true },
  vest: { torso: 0x3d4248, sleeve: 0x4a4e52, legs: 0x33373d, shins: 0x33373d, feet: SHOE, tinted: ['legs', 'sleeve'], chest: 1.08, waist: 1, thick: 1.05, hair: false },
  coat: { torso: 0x55483a, sleeve: 0x55483a, legs: 0x333d4c, shins: 0x333d4c, feet: SHOE, tinted: ['torso', 'sleeve'], chest: 1.08, waist: 1.08, thick: 1.05, hair: true },
  jogger: { torso: 0x4c5a66, sleeve: SKIN, legs: 0x24272c, shins: SKIN, feet: 0x8a8d90, tinted: ['torso'], chest: 0.9, waist: 0.8, thick: 0.82, hair: true },
  barefoot: { torso: 0x9ca49c, sleeve: SKIN, legs: 0x9ca49c, shins: SKIN, feet: SKIN_DARK, tinted: ['torso', 'legs'], chest: 0.88, waist: 0.78, thick: 0.8, hair: true },
  office: { torso: 0xb4b6ae, sleeve: 0xb4b6ae, legs: 0x34322f, shins: 0x34322f, feet: SHOE, tinted: ['torso', 'sleeve'], chest: 0.95, waist: 0.9, thick: 0.9, hair: true },
  overalls: { torso: 0x4f5a52, sleeve: SKIN, legs: 0x4f5a52, shins: 0x4f5a52, feet: SHOE, tinted: ['torso', 'legs'], chest: 1.55, waist: 2.1, thick: 1.15, hair: false },
  joined: { torso: 0x6c675c, sleeve: SKIN_DARK, legs: 0x3c3a36, shins: SKIN_DARK, feet: SHOE, tinted: ['torso'], chest: 1.75, waist: 1.45, thick: 1.6, hair: false },
};

/** One body in the pose of `j`, facing +z, as a single geometry. */
export function zombieBody(variant: Variant, j: Joints): THREE.BufferGeometry {
  const look = LOOKS[variant];
  const out: THREE.BufferGeometry[] = [];
  let seed = 1;
  const add = (g: THREE.BufferGeometry, bone: Bone, hex: number, options: { cloth?: boolean; glow?: number } = {}) =>
    out.push(part(g, bone, hex, { ...options, seed: seed++ }));
  const tinted = (name: 'torso' | 'sleeve' | 'legs') => look.tinted.includes(name);
  const { chest, waist, thick } = look;
  const up = (p: THREE.Vector3, dy: number, dz = 0) => p.clone().add(new THREE.Vector3(0, dy, dz));

  // Trunk: hips, belly, ribs, shoulders.
  add(limb(up(j.Hips, -0.07), up(j.Abdomen, 0.02), 0.135 * waist, 0.12 * waist, 7, 0.72), 'Hips', look.legs, { cloth: tinted('legs') });
  add(limb(j.Abdomen, j.Torso, 0.115 * waist, 0.12 * chest, 7, 0.7), 'Abdomen', look.torso, { cloth: tinted('torso') });
  add(limb(j.Torso, j.Chest, 0.125 * chest, 0.19 * chest, 7, 0.62), 'Torso', look.torso, { cloth: tinted('torso') });
  add(limb(j.Chest, up(j.Chest, 0.09), 0.19 * chest, 0.075, 7, 0.62), 'Chest', look.torso, { cloth: tinted('torso') });

  // Neck and head.
  add(limb(up(j.Neck, -0.02), up(j.Head, 0.04), 0.052, 0.045), 'Neck', SKIN);
  const h = j.Head;
  add(lump(0.105, h.x, h.y + 0.125, h.z + 0.005, 1, 0.92, 1.18, 1), 'Head', SKIN);
  add(block(0.085, 0.045, 0.07, h.x, h.y + 0.035, h.z + 0.055), 'Head', SKIN_DARK);
  for (const side of [-1, 1]) add(block(0.035, 0.022, 0.02, h.x + side * 0.038, h.y + 0.135, h.z + 0.098), 'Head', 0x17130f);
  add(block(0.055, 0.016, 0.015, h.x, h.y + 0.06, h.z + 0.095), 'Head', 0x3a1f1a);
  if (look.hair) add(lump(0.108, h.x, h.y + 0.16, h.z - 0.022, 0, 0.98, 1, 1.02), 'Head', HAIR);

  // Arms and legs.
  for (const side of ['L', 'R'] as const) {
    const shoulder = j[`UpperArm${side}`], elbow = j[`LowerArm${side}`], wrist = j[`Wrist${side}`];
    add(limb(shoulder, elbow, 0.062 * thick, 0.045 * thick), `UpperArm${side}`, look.sleeve, { cloth: tinted('sleeve') });
    add(limb(elbow, wrist, 0.045 * thick, 0.03 * thick), `LowerArm${side}`, look.sleeve === SKIN || variant === 'gown' ? SKIN : look.sleeve, { cloth: tinted('sleeve') && variant !== 'gown' });
    const along = wrist.clone().sub(elbow).normalize();
    add(limb(wrist, wrist.clone().addScaledVector(along, 0.13 * thick), 0.035 * thick, 0.018, 5, 0.55), `Wrist${side}`, SKIN_DARK);

    const hip = j[`UpperLeg${side}`], knee = j[`LowerLeg${side}`], ankle = j[`Foot${side}`];
    add(limb(up(hip, 0.02), knee, 0.092 * thick, 0.06 * thick), `UpperLeg${side}`, look.legs, { cloth: tinted('legs') });
    add(limb(knee, up(ankle, 0.04), 0.062 * thick, 0.04 * thick), `LowerLeg${side}`, look.shins, { cloth: tinted('legs') && look.shins === look.legs });
    add(block(0.1 * thick, 0.07, 0.23, ankle.x, ankle.y + 0.03, ankle.z + 0.055), `Foot${side}`, look.feet);
  }

  const wound = (x: number, y: number, z: number, r: number, bone: Bone) => {
    add(lump(r, x, y, z, 0, 1, 1.25, 0.7), bone, GEL, { glow: 0.25 });
    add(lump(r * 0.45, x, y + r * 0.2, z + r * 0.55), bone, GEL_GLOW, { glow: 1 });
  };
  const c = j.Chest, t = j.Torso, a = j.Abdomen;

  if (variant === 'gown' || variant === 'barefoot') {
    // The gown hangs open below the waist.
    add(new THREE.CylinderGeometry(0.135 * waist, 0.21 * waist, variant === 'gown' ? 0.46 : 0.3, 9, 1, true).scale(1, 1, 0.75)
      .translate(j.Hips.x, j.Hips.y - (variant === 'gown' ? 0.2 : 0.12), j.Hips.z), 'Hips', look.torso, { cloth: true });
  }
  switch (variant) {
    case 'gown':
    case 'coat':
      wound(c.x + 0.16, c.y - 0.02, c.z + 0.08, 0.075, 'Chest');
      if (variant === 'coat') {
        add(new THREE.CylinderGeometry(0.15, 0.24, 0.42, 9, 1, true).scale(1, 1, 0.72).translate(j.Hips.x, j.Hips.y - 0.14, j.Hips.z), 'Hips', look.torso, { cloth: true });
        add(block(0.07, 0.34, 0.02, t.x, t.y + 0.07, t.z + 0.115), 'Torso', 0x6a6f74);
      }
      break;
    case 'vest':
      // A rail worker's vest, dulled, with its two bands.
      add(limb(up(j.Abdomen, 0.05), up(j.Chest, 0.02), 0.135, 0.205, 7, 0.68), 'Torso', 0xa06a26);
      for (const dy of [0.07, 0.16]) add(limb(up(t, dy), up(t, dy + 0.028), 0.176, 0.184, 7, 0.69), 'Torso', 0xb9b8a8);
      wound(c.x - 0.17, c.y, c.z + 0.07, 0.07, 'Chest');
      break;
    case 'jogger':
      for (const side of ['L', 'R'] as const) {
        const hip = j[`UpperLeg${side}`], knee = j[`LowerLeg${side}`], ankle = j[`Foot${side}`];
        wound(hip.x, (hip.y + knee.y) / 2, (hip.z + knee.z) / 2 + 0.07, 0.055, `UpperLeg${side}`);
        wound((knee.x + ankle.x) / 2, (knee.y + ankle.y) / 2, (knee.z + ankle.z) / 2 + 0.045, 0.04, `LowerLeg${side}`);
      }
      break;
    case 'barefoot':
      for (const side of ['L', 'R'] as const) {
        const knee = j[`LowerLeg${side}`], ankle = j[`Foot${side}`];
        wound((knee.x + ankle.x) / 2, (knee.y + ankle.y) / 2, (knee.z + ankle.z) / 2 + 0.045, 0.045, `LowerLeg${side}`);
      }
      break;
    case 'office': {
      add(block(0.035, 0.3, 0.015, t.x, t.y + 0.05, t.z + 0.115), 'Torso', 0x5a2f2a);
      // The swollen throat, pale with something yellow in it.
      const n = j.Neck;
      add(lump(0.11, n.x, n.y - 0.02, n.z + 0.1, 1, 1.05, 0.95, 0.9), 'Neck', 0xc9b98a, { glow: 0.2 });
      add(lump(0.055, n.x, n.y - 0.03, n.z + 0.19, 0), 'Neck', 0xd7e36a, { glow: 1 });
      wound(a.x, a.y + 0.03, a.z + 0.09, 0.075, 'Abdomen');
      break;
    }
    case 'overalls':
      // A belly you can see is full, and straps over the shoulders.
      add(lump(0.3, a.x, a.y + 0.06, a.z + 0.05, 1, 1.05, 0.95, 0.95), 'Abdomen', 0xa98a72);
      add(lump(0.2, a.x + 0.03, a.y + 0.08, a.z + 0.17, 1), 'Abdomen', GEL, { glow: 0.35 });
      add(lump(0.08, a.x - 0.1, a.y + 0.14, a.z + 0.31), 'Abdomen', GEL_GLOW, { glow: 1 });
      add(lump(0.055, a.x + 0.12, a.y - 0.02, a.z + 0.33), 'Abdomen', GEL_GLOW, { glow: 1 });
      for (const side of [-1, 1]) add(limb(new THREE.Vector3(side * 0.17, a.y + 0.05, a.z + 0.24), new THREE.Vector3(side * 0.13, c.y + 0.07, c.z + 0.06), 0.022, 0.022, 4), 'Torso', 0x3c453f);
      break;
    case 'joined': {
      // Two bodies joined at the ribs: a second pair of arms, a third head on the back, badges.
      for (const side of ['L', 'R'] as const) {
        const sign = side === 'L' ? 1 : -1;
        const from = new THREE.Vector3(t.x + sign * 0.2, t.y + 0.02, t.z - 0.06);
        const elbow = new THREE.Vector3(t.x + sign * 0.47, t.y - 0.22, t.z + 0.1);
        const hand = new THREE.Vector3(t.x + sign * 0.5, t.y - 0.55, t.z + 0.3);
        add(limb(from, elbow, 0.09, 0.062), 'Torso', SKIN_DARK);
        add(limb(elbow, hand, 0.062, 0.042), 'Torso', SKIN);
        add(lump(0.07, hand.x, hand.y, hand.z, 0, 1, 0.8, 1.2), 'Torso', SKIN_DARK);
      }
      add(lump(0.13, c.x - 0.14, c.y + 0.12, c.z - 0.17, 1, 0.92, 1.15, 1), 'Chest', SKIN_DARK);
      add(lump(0.11, c.x + 0.2, c.y + 0.04, c.z - 0.1, 1), 'Chest', BONE_DRY);
      add(limb(new THREE.Vector3(c.x - 0.28, c.y, c.z + 0.14), new THREE.Vector3(a.x + 0.1, a.y, a.z + 0.17), 0.025, 0.02, 4), 'Torso', GEL_GLOW, { glow: 1 });
      wound(c.x + 0.3, c.y - 0.04, c.z + 0.08, 0.1, 'Chest');
      for (const [x, y] of [[-0.17, 0.05], [0.02, -0.07], [0.15, 0.11], [-0.07, 0.16], [0.19, -0.11]]) {
        add(block(0.075, 0.1, 0.014, t.x + x, t.y + y, t.z + 0.19 + Math.abs(x) * -0.12), 'Torso', 0xe9ebe6, { glow: 0.45 });
      }
      break;
    }
  }

  const merged = mergeGeometries(out, false)!;
  for (const g of out) g.dispose();
  return merged;
}
