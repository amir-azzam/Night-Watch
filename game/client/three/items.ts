// Things that are not creatures: pickups, projectiles and the objects of the quests.
import * as THREE from 'three';
import { PICKUP_KINDS, PROJ_KINDS, ZONE_KINDS, type PickupKind, type ProjKind, type Snapshot } from '../../shared/protocol';
import type { Lerped } from '../interp';
import type { Tone } from '../palette';
import type { Painter } from './painter';
import { ball, box, cylinder, merge, mesh, rod, tint } from './shapes';
import { S } from './stage';

interface PickupLook { make(): THREE.BufferGeometry; size: number; lift: number; spin: number; beam?: number }

const PICKUPS: Record<PickupKind, PickupLook> = {
  xp1: { make: () => tint(new THREE.OctahedronGeometry(0.085), 0x3e88b8), size: 1, lift: 0.16, spin: 2 },
  xp2: { make: () => tint(new THREE.OctahedronGeometry(0.13), 0x8b6bc2), size: 1, lift: 0.2, spin: 2 },
  xp3: { make: () => tint(new THREE.OctahedronGeometry(0.17), 0xd8a848), size: 1, lift: 0.25, spin: 2 },
  heal: { make: () => merge([box(0x42e88b, 0.34, 0.11, 0.12, 0, -0.055), box(0x42e88b, 0.11, 0.34, 0.12, 0, -0.17)]), size: 1, lift: 0.36, spin: 1.5 },
  vacuum: { make: () => tint(new THREE.TorusGeometry(0.17, 0.065, 6, 10, Math.PI * 1.35).rotateZ(-0.55), 0xe2504a), size: 1, lift: 0.34, spin: 1.5 },
  gold: { make: () => tint(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 12).rotateX(Math.PI / 2), 0xffc23a), size: 1, lift: 0.24, spin: 3 },
  // An access card stays a key card, so it is never taken for the item chest.
  card: { make: () => merge([box(0xefe6cf, 0.42, 0.28, 0.04, 0, -0.14), box(0x3f7dff, 0.42, 0.07, 0.05, 0, 0.04), box(0xd9a92b, 0.09, 0.08, 0.05, -0.12, -0.07)]), size: 1.1, lift: 0.55, spin: 1.2, beam: 0xefe6cf },
  item: { make: () => merge([box(0x6b4a2c, 0.4, 0.22, 0.28, 0, -0.11), box(0xe7b55b, 0.42, 0.05, 0.3, 0, 0.02), box(0xe7b55b, 0.08, 0.24, 0.3, 0, -0.11)]), size: 1.1, lift: 0.45, spin: 1.2, beam: 0xe7b55b },
};

/** Every projectile points along +z and is tinted by its owner's colour. */
const SHOTS: Record<ProjKind, () => THREE.BufferGeometry> = {
  shell: () => merge([ball(0xffffff, 0.13), rod(0xbbbbbb, [0, 0, -0.34], [0, 0, 0], 0.05)]),
  seed: () => ball(0xffffff, 0.11, 0, 0, 0, 1),
  round: () => box(0xffffff, 0.05, 0.05, 0.36, 0, -0.025),
  hook: () => merge([box(0xffffff, 0.66, 0.05, 0.12, 0, -0.025), box(0xcccccc, 0.12, 0.05, 0.66, 0, -0.025)]),
  blade: () => merge([box(0xffffff, 0.56, 0.035, 0.12, 0, -0.018), box(0xaaaaaa, 0.12, 0.05, 0.14, 0, -0.025)]),
  arrow: () => merge([box(0xdddddd, 0.035, 0.035, 0.7, 0, -0.018), tint(new THREE.ConeGeometry(0.07, 0.18, 4).rotateX(Math.PI / 2).translate(0, 0, 0.42), 0xffffff), box(0xffffff, 0.15, 0.015, 0.14, 0, -0.008, -0.32)]),
  rivet: () => cylinder(0xffffff, 0.06, 0.06, 0.2).rotateX(Math.PI / 2),
  drop: () => merge([ball(0xffffff, 0.13, 0, 0, 0, 1), ball(0xcccccc, 0.07, 0, 0, -0.14, 1)]),
  // A picker robot: low body, two legs a side and one clamp.
  crab: () => merge([
    box(0xffffff, 0.34, 0.14, 0.4, 0, -0.04), box(0x55585f, 0.2, 0.06, 0.24, 0, 0.1),
    ...[-1, 1].flatMap((s) => [box(0x26282c, 0.09, 0.1, 0.46, s * 0.21, -0.17), rod(0xa6adb5, [s * 0.1, 0.02, 0.18], [s * 0.04, 0.0, 0.38], 0.025)]),
  ]),
  drone: () => merge([box(0xffffff, 0.26, 0.09, 0.26, 0, -0.045), ...[-1, 1].flatMap((s) => [-1, 1].map((f) => cylinder(0x777777, 0.1, 0.1, 0.015, s * 0.19, 0.06, f * 0.19, 8)))]),
};
/** Tullo's evolved robot carries a clamp on each shoulder, held wide open, and a dark stripe down its back. */
const TWIN_CRAB = () => merge([
  box(0xffffff, 0.38, 0.15, 0.42, 0, -0.04), box(0x55585f, 0.24, 0.06, 0.26, 0, 0.11), box(0x15171a, 0.09, 0.02, 0.4, 0, 0.165), box(0x15171a, 0.09, 0.1, 0.02, 0, 0, -0.215),
  ...[-1, 1].flatMap((s) => [
    box(0x26282c, 0.09, 0.1, 0.5, s * 0.23, -0.17),
    rod(0xa6adb5, [s * 0.15, 0.06, 0.14], [s * 0.23, 0.12, 0.34], 0.035),
    ...[-1, 1].flatMap((f) => [rod(0xffffff, [s * 0.23, 0.12, 0.34], [s * 0.23 + f * 0.105, 0.12, 0.44], 0.03), rod(0xffffff, [s * 0.23 + f * 0.105, 0.12, 0.44], [s * 0.23 + f * 0.06, 0.12, 0.58], 0.026)]),
  ]),
]);
/** What the server sends as the size of an evolved minion. */
const EVOLVED_MINION = 30;
const SHOT_HEIGHT: Partial<Record<ProjKind, number>> = { crab: 0.24, drone: 1.3 };

/** An InstancedMesh that is refilled from nothing each frame. */
class Batch {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;

  constructor(scene: THREE.Scene, geometry: THREE.BufferGeometry, material: THREE.Material, cap: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, cap);
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  add(matrix: THREE.Matrix4, color?: THREE.Color) {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    this.mesh.setMatrixAt(this.n, matrix);
    if (color) this.mesh.setColorAt(this.n, color);
    this.n++;
  }

  commit() {
    this.mesh.count = this.n;
    this.n = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

interface Item { kind: PickupKind; x: number; y: number; tx: number; ty: number; pulled: number }
interface Leaving { kind: PickupKind; x: number; y: number; hero: number; age: number }

const COLLECT_SECONDS = 0.12;
const COLLECT_REACH = 260;

export class Pickups {
  private batches = new Map<PickupKind, Batch>();
  private beams: Batch;
  private items = new Map<number, Item>();
  private leaving: Leaving[] = [];
  private clock = 0;
  private matrix = new THREE.Matrix4();
  private quat = new THREE.Quaternion();
  private pos = new THREE.Vector3();
  private size = new THREE.Vector3();
  private color = new THREE.Color();
  private up = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    const xpMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x0b0f14 });
    const lit = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x1a1a1a });
    for (const kind of PICKUP_KINDS) {
      const xp = kind.startsWith('xp');
      this.batches.set(kind, new Batch(scene, PICKUPS[kind].make(), xp ? xpMat : lit, xp ? 900 : 80));
    }
    // A column of light, so a card or an item can be found across the screen.
    const beam = new THREE.CylinderGeometry(0.16, 0.26, 3.4, 10, 1, true).translate(0, 1.7, 0);
    this.beams = new Batch(scene, beam, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 40);
  }

  update(list: Snapshot['pk'], heroes: { id: number; x: number; y: number; ls: number }[], ground: Painter, dt: number) {
    this.clock += dt;
    const present = new Set<number>();
    for (const [id, kindIndex, x, y] of list) {
      present.add(id);
      const kind = PICKUP_KINDS[kindIndex];
      let item = this.items.get(id);
      if (!item) this.items.set(id, (item = { kind, x, y, tx: x, ty: y, pulled: -1 }));
      item.kind = kind;
      if (Math.hypot(x - item.tx, y - item.ty) > 1 && item.pulled < 0) item.pulled = 0;
      item.tx = x;
      item.ty = y;
      const look = PICKUPS[kind];
      let lift = look.lift;
      if (item.pulled >= 0) {
        item.pulled += dt;
        // Slow to leave the ground, then quick: the follow tightens over a quarter second.
        const rate = 5 + 30 * Math.min(1, item.pulled / 0.25) ** 2;
        const k = 1 - Math.exp(-rate * dt);
        item.x += (item.tx - item.x) * k;
        item.y += (item.ty - item.y) * k;
      } else {
        item.x = item.tx;
        item.y = item.ty;
        lift += Math.sin(this.clock * 3.4 + id * 1.7) * 0.05;
        ground.fillStyle(0x000000, 0.3).fillEllipse(item.x, item.y, 30 * look.size, 18 * look.size);
      }
      this.draw(kind, item.x, item.y, lift, this.clock * look.spin + id, look.size);
      if (look.beam !== undefined) {
        this.matrix.makeTranslation(item.x * S, 0, item.y * S);
        this.beams.add(this.matrix, this.color.setHex(look.beam));
      }
    }

    for (const [id, item] of this.items) {
      if (present.has(id)) continue;
      this.items.delete(id);
      let hero = 0, best = COLLECT_REACH;
      for (const h of heroes) {
        const d = Math.hypot(h.x - item.x, h.y - item.y);
        if (h.ls === 0 && d < best) { best = d; hero = h.id; }
      }
      if (hero && item.kind !== 'card' && item.kind !== 'item') this.leaving.push({ kind: item.kind, x: item.x, y: item.y, hero, age: 0 });
    }
    this.leaving = this.leaving.filter((l) => {
      l.age += dt;
      const h = heroes.find((o) => o.id === l.hero);
      if (!h || l.age >= COLLECT_SECONDS) return false;
      const k = (l.age / COLLECT_SECONDS) ** 2;
      this.draw(l.kind, l.x + (h.x - l.x) * k, l.y + (h.y - l.y) * k, PICKUPS[l.kind].lift + k, this.clock * 9, 1 - 0.7 * k);
      return true;
    });
    for (const batch of this.batches.values()) batch.commit();
    this.beams.commit();
  }

  private draw(kind: PickupKind, x: number, y: number, lift: number, turn: number, size: number) {
    this.quat.setFromAxisAngle(this.up, turn);
    this.matrix.compose(this.pos.set(x * S, lift, y * S), this.quat, this.size.setScalar(size));
    this.batches.get(kind)!.add(this.matrix);
  }

  clear() {
    this.items.clear();
    this.leaving = [];
    for (const batch of this.batches.values()) batch.commit();
    this.beams.commit();
  }
}

const TRAIL_UNITS = 100;

export class Projectiles {
  private batches = new Map<ProjKind, Batch>();
  private trails = new Map<number, { x: number; y: number }[]>();
  private matrix = new THREE.Matrix4();
  private quat = new THREE.Quaternion();
  private pos = new THREE.Vector3();
  private size = new THREE.Vector3();
  private color = new THREE.Color();
  private white = new THREE.Color(1, 1, 1);
  private up = new THREE.Vector3(0, 1, 0);
  private clock = 0;
  private streaks: Batch;
  private twinCrabs: Batch;

  constructor(scene: THREE.Scene) {
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    for (const kind of PROJ_KINDS) this.batches.set(kind, new Batch(scene, SHOTS[kind](), material, 400));
    this.twinCrabs = new Batch(scene, TWIN_CRAB(), material, 40);
    // A thin glow trailing each shot, so its path reads at a glance.
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending });
    this.streaks = new Batch(scene, box(0xffffff, 0.05, 0.05, 0.75, 0, -0.025, -0.45), glow, 400);
  }

  update(list: Lerped[], toneOf: (owner: number) => Tone, ground: Painter, dt: number) {
    this.clock += dt;
    const spinning = new Set<number>();
    for (const q of list) {
      const kind = PROJ_KINDS[q.kind];
      const tone = toneOf(q.owner);
      const mine = tone.strength === 1;
      const height = SHOT_HEIGHT[kind] ?? 0.85;
      let turn = Math.atan2(Math.cos(q.extra), Math.sin(q.extra));
      let size = mine ? 1 : 0.8;
      if (kind === 'hook') {
        turn = this.clock * 3 * Math.PI * 2;
        size *= Math.max(1, (q.flags * 2.2) / 96);
        spinning.add(q.id);
        this.trail(q, tone, ground, size);
      } else if (kind === 'blade') {
        turn = -this.clock * 16;
        size *= (q.flags / 34) * 1.1;
      }
      if (kind === 'crab') ground.fillStyle(tone.color, 0.35 * tone.strength).fillCircle(q.x, q.y, 34);
      this.quat.setFromAxisAngle(this.up, turn);
      this.matrix.compose(this.pos.set(q.x * S, height, q.y * S), this.quat, this.size.setScalar(size));
      // Your own shots are bright; an ally's are dimmed. A little white keeps dark colours readable.
      this.color.setHex(tone.color).lerp(this.white, mine ? 0.15 : 0);
      if (!mine) this.color.multiplyScalar(0.55);
      (kind === 'crab' && q.flags === EVOLVED_MINION ? this.twinCrabs : this.batches.get(kind)!).add(this.matrix, this.color);
      if (kind !== 'hook' && kind !== 'blade' && kind !== 'crab' && kind !== 'drone') this.streaks.add(this.matrix, this.color);
    }
    this.streaks.commit();
    this.twinCrabs.commit();
    for (const id of this.trails.keys()) if (!spinning.has(id)) this.trails.delete(id);
    for (const batch of this.batches.values()) batch.commit();
  }

  /** A ribbon along the last stretch the blade flew, thinning and fading toward the tail. */
  private trail(q: Lerped, tone: Tone, ground: Painter, scale: number) {
    const path = this.trails.get(q.id) ?? [];
    this.trails.set(q.id, path);
    path.push({ x: q.x, y: q.y });
    let length = 0;
    for (let i = path.length - 1; i > 0; i--) {
      length += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
      if (length > TRAIL_UNITS) {
        path.splice(0, i - 1);
        break;
      }
    }
    for (let i = 1; i < path.length; i++) {
      const k = i / path.length;
      ground.lineStyle(40 * scale * k, tone.color, 0.4 * k * tone.strength);
      ground.lineBetween(path[i - 1].x, path[i - 1].y, path[i].x, path[i].y);
    }
  }

  clear() {
    this.trails.clear();
    this.streaks.commit();
    this.twinCrabs.commit();
    for (const batch of this.batches.values()) batch.commit();
  }
}

const crate = () => mesh([
  box(0x8d744a, 0.95, 0.62, 0.7), box(0x3d4a2c, 0.97, 0.1, 0.72, 0, 0.16), box(0x3d4a2c, 0.97, 0.1, 0.72, 0, 0.46),
  box(0xfff4d6, 0.3, 0.02, 0.09, 0, 0.62), box(0xfff4d6, 0.09, 0.021, 0.3, 0, 0.62),
]);
const chest = () => mesh([
  box(0x6b4a2c, 0.86, 0.36, 0.54), cylinder(0x7d5c38, 0.27, 0.27, 0.86, 0, 0, 0, 12).rotateZ(Math.PI / 2).translate(0.43, 0.36, 0),
  box(0xe7b55b, 0.1, 0.62, 0.57, -0.3), box(0xe7b55b, 0.1, 0.62, 0.57, 0.3), box(0xe7b55b, 0.16, 0.18, 0.04, 0, 0.24, 0.28),
]);
const flag = () => mesh([cylinder(0xd8d0b8, 0.035, 0.035, 1.9, 0, 0, 0), box(0xfff4d6, 0.72, 0.44, 0.04, 0.38, 1.4), box(0x3d382a, 0.72, 0.08, 0.05, 0.38, 1.58), ball(0xfff4d6, 0.07, 0, 1.94, 0)]);
const generator = () => mesh([
  box(0x2a2c30, 1.32, 0.16, 0.9), box(0x4a515c, 1.24, 0.66, 0.78, 0, 0.16), cylinder(0x70757c, 0.1, 0.1, 0.4, 0.4, 0.82, -0.2),
  ...[-2, -1, 0, 1, 2].map((i) => box(0xfff4d6, 0.05, 0.4, 0.02, i * 0.18, 0.3, 0.4)),
]);
/** The powder car: a flat rail trolley with six grey drums, a hand lamp and a red pennant. */
const powderCar = () => mesh([
  box(0x4a3a2a, 1.9, 0.14, 1.05, 0, 0.24), box(0x2a2c30, 1.95, 0.06, 0.9, 0, 0.18),
  ...[-0.65, 0.65].flatMap((x) => [-0.48, 0.48].map((z) => cylinder(0x1c1d20, 0.19, 0.19, 0.1, 0, -0.05, 0, 10).rotateX(Math.PI / 2).translate(x, 0.19, z))),
  ...[-0.55, 0, 0.55].flatMap((x) => [-0.25, 0.25].flatMap((z) => [cylinder(0x767c80, 0.21, 0.21, 0.5, x, 0.38, z, 10), cylinder(0x3a3d40, 0.22, 0.22, 0.05, x, 0.58, z, 10)])),
  cylinder(0x3a3d40, 0.02, 0.02, 0.9, -0.88, 0.38, 0), box(0xc4402f, 0.34, 0.22, 0.03, -0.7, 1.04),
  box(0x2a2c30, 0.05, 0.3, 0.05, 0.88, 0.38), ball(0xffd27a, 0.11, 0.88, 0.76, 0),
]);
const can = () => mesh([box(0xb8452f, 0.36, 0.46, 0.22), box(0x26282c, 0.2, 0.08, 0.08, 0.02, 0.46), box(0xfff4d6, 0.22, 0.04, 0.23, 0, 0.22)]);
const mine = () => mesh([cylinder(0x1b1d21, 0.2, 0.24, 0.11, 0, 0, 0, 8), ball(0xff6a4a, 0.055, 0, 0.14, 0)]);

/** Keeps a handful of one kind of object, and hides the ones not asked for this frame. */
class Props {
  private made: THREE.Object3D[] = [];
  private n = 0;

  constructor(private scene: THREE.Scene, private make: () => THREE.Object3D) {}

  put(x: number, y: number, lift = 0) {
    let o = this.made[this.n];
    if (!o) {
      o = this.make();
      this.scene.add(o);
      this.made[this.n] = o;
    }
    this.n++;
    o.visible = true;
    o.position.set(x * S, lift, y * S);
    return o;
  }

  commit() {
    for (let i = this.n; i < this.made.length; i++) this.made[i].visible = false;
    this.n = 0;
  }
}

/** The crate, chest, flag, generator, cans and mines. */
export class Objects {
  private crates: Props;
  private chests: Props;
  private flags: Props;
  private generators: Props;
  private cans: Props;
  private cars: Props;
  private mines: Props;
  private beams: Props;

  constructor(scene: THREE.Scene) {
    this.crates = new Props(scene, crate);
    this.chests = new Props(scene, chest);
    this.flags = new Props(scene, flag);
    this.generators = new Props(scene, generator);
    this.cans = new Props(scene, can);
    this.cars = new Props(scene, powderCar);
    this.mines = new Props(scene, mine);
    const light = new THREE.CylinderGeometry(0.28, 0.42, 3.6, 12, 1, true).translate(0, 1.8, 0);
    const glow = new THREE.MeshBasicMaterial({ color: 0xe8be68, transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.beams = new Props(scene, () => new THREE.Mesh(light, glow));
  }

  update(snap: Snapshot | null) {
    if (snap) {
      const { q, mq, chest, z } = snap;
      if (q && q.phase !== 'marked') {
        this.crates.put(q.x, q.y);
        if (q.phase === 'waiting') this.beams.put(q.x, q.y);
      }
      if (q?.phase === 'active') {
        if (q.flag) {
          const carried = !!q.flag[2];
          this.flags.put(q.flag[0] + (carried ? 30 : 0), q.flag[1] - (carried ? 20 : 0), carried ? 0.5 : 0);
        }
        if (q.gen) this.generators.put(q.gen[0], q.gen[1]);
      }
      if (mq?.phase === 'active') {
        if (mq.kind === 'carry') for (const [x, y, , , done] of mq.points) if (!done) this.generators.put(x, y);
        if (mq.kind === 'escort' && mq.path) {
          const [first, last] = [mq.path[0], mq.path[mq.path.length - 1]];
          const [x, y] = mq.points[0];
          this.cars.put(x, y).rotation.y = -Math.atan2(last[1] - first[1], last[0] - first[0]);
        }
        for (const [x, y, carrier] of mq.cans) this.cans.put(x, y - (carrier ? 30 : 0), carrier ? 1.5 : 0);
      }
      if (chest) {
        this.chests.put(chest.x, chest.y);
        this.beams.put(chest.x, chest.y);
      }
      for (const [kind, x, y] of z) if (ZONE_KINDS[kind] === 'mine') this.mines.put(x, y);
    }
    for (const set of [this.crates, this.chests, this.flags, this.generators, this.cans, this.cars, this.mines, this.beams]) set.commit();
  }
}
