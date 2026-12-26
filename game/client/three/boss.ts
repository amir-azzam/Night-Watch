// The Hive Mother: the waste tank of ward 3, full of used gel, dragging itself on ropes of it.
// Below half health the drum splits into three plates, and a long arm makes the claw sweep.
// Built from primitives. Nests and supply pods are here too, being the other
// things the horde brings that are not zombies.
import * as THREE from 'three';
import { BOSS } from '../../shared/data/boss';
import { ENEMIES } from '../../shared/data/enemies';
import { EF, type BossSnap, type TelegraphSnap } from '../../shared/protocol';
import { easeAngle } from '../anim/direction';
import { BOSS_ANIM } from '../anim/profiles';
import type { Lerped } from '../interp';
import { ball, box, cylinder, mesh, rod, tint } from './shapes';
import { S } from './stage';

// The gel is the same two colours on every infected thing. Never green: green is healing.
const GEL = 0xc9736b;
const GEL_DARK = 0xa85a55;
const GLOW = 0xff5a4a;
const RADIUS = ENEMIES.hive_mother.radius * S;
/** The long arm reaches as far as the claw sweep does. */
const ARM = BOSS.sweepRange * S;
/** The tear and the core light up this colour while she is stunned. */
const OPEN = 0xff9a8a;
const SWING = 0.3;
const SPLIT_SECONDS = 2;

/** The claw sweep now under way, or null. */
export interface Sweep { angle: number; arc: number; warn: number; swing: number }

/** A gel arm ending in a bent bed frame, built along +z from the side of the tank. */
function longArm() {
  const steel = 0x8b9096;
  const end = ARM - 0.9;
  const bed = [
    rod(steel, [-0.55, 0.25, end], [-0.55, 0.25, ARM], 0.07), rod(steel, [0.55, 0.25, end], [0.55, 0.25, ARM], 0.07),
    ...[0, 1, 2, 3].map((i) => rod(steel, [-0.55, 0.25, end + i * 0.3], [0.55, 0.25, end + i * 0.3], 0.05)),
    rod(steel, [-0.55, 0.25, ARM], [-0.55, 0.9, ARM + 0.15], 0.07), rod(steel, [0.55, 0.25, ARM], [0.55, 0.9, ARM + 0.15], 0.07),
  ];
  return mesh([
    rod(GEL_DARK, [0, 1.2, RADIUS * 0.6], [0, 1.55, ARM * 0.45], 0.34, 7), ball(GEL_DARK, 0.4, 0, 1.55, ARM * 0.45, 1),
    rod(GEL_DARK, [0, 1.55, ARM * 0.45], [0, 0.3, end], 0.24, 7), ball(GEL, 0.34, 0, 0.3, end, 1), ...bed,
  ]);
}

/** One third of the split drum, standing on its own so it can lean out. */
function third(r: number, index: number, label: THREE.Texture | null) {
  const from = (index / 3) * Math.PI * 2 - Math.PI / 3 + 0.14;
  const wide = (Math.PI * 2) / 3 - 0.28;
  const steel = new THREE.MeshLambertMaterial({ color: 0x9ba3a6, side: THREE.DoubleSide, flatShading: true });
  const sheet = (radius: number, height: number, y: number, material: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 10, 1, true, from, wide).translate(0, y + height / 2, 0), material);
    m.castShadow = true;
    return m;
  };
  const rim = new THREE.MeshLambertMaterial({ color: 0x6d747a, side: THREE.DoubleSide });
  const group = new THREE.Group();
  group.add(sheet(r, 2.2, 0.4, steel), sheet(r * 1.06, 0.18, 0.4, rim), sheet(r * 1.05, 0.14, 1.5, rim), sheet(r * 1.06, 0.18, 2.55, rim));
  if (label) group.add(sheet(r * 1.02, 0.75, 1.55, new THREE.MeshLambertMaterial({ map: label })));
  return group;
}

function label() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#e8e6dc';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#2f8f6b';
  g.fillRect(0, 0, 256, 16);
  g.fillRect(14, 40, 66, 48);
  g.fillStyle = '#17181b';
  g.font = 'bold 34px sans-serif';
  g.fillText('WARD 3', 96, 52);
  g.font = 'bold 22px sans-serif';
  g.fillText('GEL WASTE', 96, 86);
  g.fillText('DO NOT OPEN', 96, 112);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

class Tank {
  readonly root = new THREE.Group();
  private body = new THREE.Group(); // what leans and shakes
  private gel: THREE.Mesh;
  private surface: THREE.Group;
  private shell: THREE.MeshLambertMaterial;
  private gelMaterial: THREE.MeshLambertMaterial;
  private ropes: THREE.Group[] = [];
  private closed: THREE.Object3D[];
  private plates: THREE.Group[];
  private core: THREE.Mesh;
  private coreMaterial = new THREE.MeshBasicMaterial({ color: GLOW, toneMapped: false });
  private tear: THREE.Mesh;
  private arm: THREE.Mesh;
  private split = 0;
  private clock = 0;

  constructor() {
    const r = RADIUS * 0.78;
    // Opaque, so a hero standing behind her still shows through as an outline.
    this.gelMaterial = new THREE.MeshLambertMaterial({ color: GEL, emissive: 0x4a100a, flatShading: true });
    this.gel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.9, 1.7, 20).translate(0, 0.85, 0), this.gelMaterial);
    this.gel.position.y = 0.62;
    this.surface = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const bubble = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16 + (i % 3) * 0.08, 1), this.gelMaterial);
      bubble.position.set(Math.cos(i * 2.4) * r * 0.55, 0, Math.sin(i * 2.4) * r * 0.55);
      this.surface.add(bubble);
    }
    this.shell = new THREE.MeshLambertMaterial({ color: 0xbfe0e8, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 2.1, 24, 1, true).translate(0, 1.65, 0), this.shell);
    shell.renderOrder = 2;

    const steel = 0x9ba3a6;
    const frame = [
      cylinder(0x6d747a, r * 1.06, r * 1.1, 0.34, 0, 0.3, 0, 24), cylinder(steel, r * 1.05, r * 1.05, 0.16, 0, 1.5, 0, 24),
      // The top band is a hoop, so the mouth of the tank stays open.
      tint(new THREE.TorusGeometry(r * 1.0, 0.13, 6, 24).rotateX(Math.PI / 2).translate(0, 2.72, 0), 0x6d747a),
    ];
    // The bands are rings, so the gel shows between them.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.5;
      frame.push(box(steel, 0.12, 2.2, 0.12, Math.sin(a) * r * 1.02, 0.55, Math.cos(a) * r * 1.02));
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      frame.push(box(i % 2 ? 0x17181b : 0xe7b130, 0.28, 0.17, 0.08, 0, 0.38, r * 1.09).rotateY(a));
    }
    // A hospital's pipes and valves, torn off at the ends.
    frame.push(
      rod(0x55595f, [r * 0.8, 2.7, 0], [r * 1.35, 2.7, 0], 0.11, 8), rod(0x55595f, [r * 1.35, 2.7, 0], [r * 1.35, 1.1, 0], 0.11, 8),
      rod(0x55595f, [-r * 0.8, 2.6, -0.3], [-r * 1.4, 3.1, -0.3], 0.08, 8), cylinder(0xc23b32, 0.2, 0.2, 0.06, r * 1.35, 2.82, 0, 8),
      cylinder(0xc23b32, 0.03, 0.03, 0.3, r * 1.35, 2.6, 0),
    );
    // The lid is pushed off, so from the game camera the open top is a circle of lit gel.
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(r * 0.86, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: GLOW, toneMapped: false }));
    mouth.position.y = 0.02;
    this.surface.add(mouth);
    // A tear down the front with the gel pushing through it.
    this.tear = mesh([
      ...[0, 1, 2, 3, 4].map((i) => ball(GEL, 0.2 - Math.abs(i - 2) * 0.035, (i % 2 ? 0.06 : -0.05), 0.55 + i * 0.4, r * 1.01, 1)),
      box(GLOW, 0.07, 1.9, 0.06, 0, 0.5, r * 1.08),
    ]);
    // Its geometry is turned about the front of the drum, so it can widen in place.
    this.tear.geometry.translate(0, 0, -r);
    this.tear.position.z = r;
    const lid = mesh([cylinder(0x7b828a, r * 0.95, r * 1.02, 0.2, 0, 0, 0, 24), cylinder(0x5d646b, 0.22, 0.22, 0.14, 0, 0.2, 0, 8)]);
    lid.position.set(-r * 1.15, 2.75, -r * 0.75);
    lid.rotation.set(-0.7, 0, 0.75);

    const stencil = label();
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.035, r * 1.035, 0.75, 16, 1, true, 0.18, 1.1), new THREE.MeshLambertMaterial({ map: stencil }));
    plate.position.y = 1.55;

    // Gel ropes it walks on. Two more come out when the drum splits.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const rope = new THREE.Group();
      const parts = [
        rod(GEL_DARK, [0, 0.75, r * 0.7], [0, 0.55, r * 1.3], 0.2, 7), ball(GEL_DARK, 0.23, 0, 0.55, r * 1.3, 1),
        rod(GEL_DARK, [0, 0.55, r * 1.3], [0, 0.1, r * 1.75], 0.15, 7), ball(GEL, 0.27, 0, 0.12, r * 1.78, 1),
      ];
      rope.add(mesh(parts));
      rope.rotation.y = a;
      this.ropes.push(rope);
      this.root.add(rope);
    }
    const metal = mesh(frame);
    this.gel.castShadow = true;
    this.closed = [metal, shell, plate];
    this.plates = [0, 1, 2].map((i) => third(r, i, i === 0 ? stencil : null));
    this.core = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.34, r * 0.42, 2.3, 10).translate(0, 1.75, 0), this.coreMaterial);
    this.arm = longArm();
    this.arm.visible = false;
    this.root.add(this.arm);
    for (const part of [...this.plates, this.core]) part.visible = false;
    this.body.add(this.gel, this.surface, metal, shell, lid, plate, this.tear, this.core, ...this.plates);
    this.root.add(this.body);
    this.root.add(mesh([cylinder(GEL_DARK, r * 1.35, r * 1.5, 0.08, 0, 0, 0, 20)]));
  }

  /** `state` numbers are seconds since each thing began. */
  /** The claw sweep. `facing` is the tank's own turn, which the arm does not follow. */
  private reach(sweep: Sweep | null, facing: number) {
    this.arm.visible = !!sweep;
    if (!sweep) return;
    const from = sweep.angle + sweep.arc / 2;
    let at = from, out = 0.3 + 0.7 * Math.min(1, sweep.warn * 1.3), lift = 0.5 * sweep.warn;
    if (sweep.swing >= 0) {
      const k = Math.min(1, sweep.swing / SWING);
      at = from - sweep.arc * k;
      lift = 0.5 * (1 - k);
      // Then it is drawn back in.
      out = 1 - 0.7 * Math.max(0, Math.min(1, (sweep.swing - SWING) / 0.5));
    }
    this.arm.rotation.y = Math.atan2(Math.cos(at), Math.sin(at)) - facing;
    this.arm.position.y = lift;
    this.arm.scale.set(1, 1, out);
  }

  pose(dt: number, state: { moving: boolean; mark: number; charge: number; stagger: number; summon: number; hit: number; death: number; broken: boolean; enraged: boolean; stunned: boolean; sweep: Sweep | null }) {
    const dead = state.death >= 0;
    this.clock += dt * (dead ? 0.3 : state.moving ? 2.2 : 1);
    const t = this.clock;
    const b = this.body;
    b.position.set(0, Math.sin(t * 2) * 0.05, 0);
    b.rotation.set(state.moving ? 0.07 : 0, 0, state.moving ? Math.sin(t * 3) * 0.05 : Math.sin(t) * 0.02);
    let swell = 1 + Math.sin(t * 2.6) * 0.012;
    if (state.mark > 0) {
      // Winding up: it rocks back on its ropes and trembles.
      const k = Math.min(1, state.mark);
      b.rotation.x = -0.28 * k;
      b.position.x = Math.sin(t * 45) * 0.06 * k;
    } else if (state.charge > 0) {
      b.rotation.x = 0.45 * Math.min(1, state.charge / 0.4);
    }
    if (state.summon < BOSS_ANIM.summon.seconds) swell += BOSS_ANIM.summon.swell * Math.sin((state.summon / BOSS_ANIM.summon.seconds) * Math.PI);
    if (state.stagger < BOSS_ANIM.stagger.seconds) {
      const k = 1 - state.stagger / BOSS_ANIM.stagger.seconds;
      b.rotation.z = Math.sin(state.stagger * 11) * 0.3 * k;
      b.position.y -= 0.25 * k;
    }
    if (state.hit < 0.12) b.position.x += (Math.random() - 0.5) * 0.08;
    b.scale.set(swell, 1 + (swell - 1) * 0.4, swell);
    this.gel.scale.y = 0.9 + Math.sin(t * 1.7) * 0.06;
    this.surface.position.y = 0.62 + 1.7 * this.gel.scale.y;
    this.surface.children.forEach((bubble, i) => bubble.scale.setScalar(0.7 + 0.5 * Math.abs(Math.sin(t * 1.4 + i * 1.9))));
    this.ropes.forEach((rope, i) => {
      rope.position.y = state.moving ? Math.max(0, Math.sin(t * 4 + i * 2.4)) * 0.22 : 0;
      const reach = 1 + Math.sin(t * 2 + i * 1.3) * 0.05;
      rope.scale.set(reach, 1, reach);
    });
    this.gelMaterial.emissive.setHex(state.hit < 0.09 ? 0xaa6a60 : state.mark > 0 ? 0x8a2a08 : 0x4a100a);

    // The split: the drum comes apart into three plates that lean out on the gel.
    this.split = state.broken ? Math.min(1, this.split + dt / SPLIT_SECONDS) : 0;
    const apart = this.split * this.split * (3 - 2 * this.split);
    for (const part of this.closed) part.visible = !state.broken;
    this.core.visible = state.broken;
    this.plates.forEach((plate, i) => {
      plate.visible = state.broken;
      const a = (i / 3) * Math.PI * 2;
      const out = 0.42 * apart + (dead ? Math.min(1, state.death / 2) * 0.9 : 0);
      plate.position.set(Math.sin(a) * out, 0, Math.cos(a) * out);
      const lean = 0.16 * apart + (dead ? Math.min(1, state.death / 2) * 1.1 : 0);
      plate.rotation.set(Math.cos(a) * lean, 0, -Math.sin(a) * lean);
    });
    // Stunned, the tear opens wide and the core shows: the moment to hit her.
    const open = state.stunned ? 3 : 1;
    this.tear.scale.x += (open - this.tear.scale.x) * Math.min(1, dt * 10);
    const pulse = state.enraged ? 0.5 + 0.5 * Math.sin(this.clock * Math.PI * 4) : 0;
    this.coreMaterial.color.setHex(state.stunned ? OPEN : GLOW).lerp(new THREE.Color(0xffffff), pulse * 0.4);
    if (state.enraged && !dead) {
      this.surface.position.y += 0.25 + pulse * 0.2;
      this.gelMaterial.emissive.setHex(pulse > 0.5 ? 0xaa3a20 : 0x6a1a0a);
    }
    this.reach(dead ? null : state.sweep, this.root.rotation.y);
    if (dead) {
      // It topples, the gel runs out across the floor and the glow goes.
      const k = Math.min(1, state.death / 2);
      b.rotation.z = 1.25 * k * k;
      b.position.set(-0.6 * k, -0.35 * k, 0);
      this.gel.scale.y = 0.9 * (1 - 0.8 * k);
      this.surface.position.y = 0.62 + 1.7 * this.gel.scale.y;
      for (const rope of this.ropes) rope.scale.set(1 + k * 0.5, 1 - k * 0.8, 1 + k * 0.5);
      this.root.position.y = -Math.max(0, state.death - 2.5) * 0.7;
    } else this.root.position.y = 0;
  }
}

interface Mound { group: THREE.Group; hp: number; hitT: number; seed: number }

/** A mat of gel that grows runners. A map quest's root cluster travels as one, drawn darker. */
function nest(root: boolean) {
  const skin = root ? 0x4a3a30 : 0x5b3a38;
  const bulb = root ? 0x8a6a55 : GEL;
  const parts = [cylinder(skin, 0.5, 0.82, 0.18, 0, 0, 0, 12), ball(skin, 0.38, 0, 0.24, 0, 1)];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, d = 0.34 + (i % 3) * 0.12;
    parts.push(ball(i % 2 ? bulb : skin, 0.13 + (i % 3) * 0.05, Math.cos(a) * d, 0.24 + (i % 2) * 0.1, Math.sin(a) * d, 1));
    parts.push(rod(skin, [0, 0.14, 0], [Math.cos(a + 1) * 0.95, 0.03, Math.sin(a + 1) * 0.95], 0.05));
  }
  return mesh(parts);
}

const pod = () => mesh([
  box(0x6f7748, 0.62, 0.42, 0.5), box(0xc8b25a, 0.64, 0.07, 0.52, 0, 0.16), box(0x55603a, 0.66, 0.08, 0.54, 0, 0.42),
  box(0xe8e4da, 0.2, 0.02, 0.07, 0, 0.5), box(0xe8e4da, 0.07, 0.021, 0.2, 0, 0.5),
]);

type Hero = { id: number; x: number; y: number; ls: number };

/** The tank, the nests and the pods, keyed by enemy id. */
export class Fixtures {
  private mounds = new Map<number, Mound>();
  private tank: Tank | null = null;
  private boss: { id: number; x: number; y: number; hp: number; facing: number; moving: number } | null = null;
  private dying = -1;
  private markT = 0;
  private wasMarked = false;
  private charging = 0;
  private wasStunned = false;
  private staggerT = 1e9;
  private summonT = 1e9;
  private summoned = false;
  private hitT = 1e9;
  private clock = 0;
  readonly counts = { staggers: 0 };
  private sweep: Sweep | null = null;
  /** Where her glow lights the ground from, and how strongly. */
  core: { x: number; y: number; power: number } | null = null;

  constructor(private scene: THREE.Scene) {}

  update(list: Lerped[], boss: BossSnap | null, warnings: TelegraphSnap[], heroes: Hero[], nestType: number, podType: number, bossType: number, dt: number) {
    this.clock += dt;
    const present = new Set<number>();
    let tankSeen: Lerped | null = null;
    for (const e of list) {
      if (e.kind === bossType) { tankSeen = e; continue; }
      if (e.kind !== nestType && e.kind !== podType) continue;
      present.add(e.id);
      let m = this.mounds.get(e.id);
      if (!m) {
        const group = new THREE.Group();
        group.add(e.kind === podType ? pod() : nest(!!(e.flags & EF.root)));
        this.scene.add(group);
        m = { group, hp: e.extra, hitT: 1e9, seed: (e.id * 0.618) % 1 };
        this.mounds.set(e.id, m);
      }
      m.hitT = e.extra < m.hp ? 0 : m.hitT + dt;
      m.hp = e.extra;
      m.group.position.set(e.x * S, 0, e.y * S);
      const beat = e.kind === podType ? 1 : 1 + 0.06 * Math.sin((this.clock + m.seed * 6) * 5);
      const squash = m.hitT < 0.12 ? 0.9 : 1;
      m.group.scale.set(beat * (2 - squash), squash * (e.kind === podType ? 1 : 1.04 - (beat - 1)), beat * (2 - squash));
    }
    for (const [id, m] of this.mounds) {
      if (present.has(id)) continue;
      this.remove(m.group);
      this.mounds.delete(id);
    }
    this.followSweep(warnings, dt);
    this.core = null;
    this.poseBoss(tankSeen, boss, heroes, dt);
  }

  /** The claw sweep is the only warning shaped as a cone. When it is gone, the arm swings. */
  private followSweep(warnings: TelegraphSnap[], dt: number) {
    const cone = warnings.find((t) => !t.o && t.arc > 0);
    if (cone) this.sweep = { angle: cone.a, arc: cone.arc, warn: cone.p, swing: -1 };
    else if (this.sweep) {
      this.sweep.swing = Math.max(0, this.sweep.swing) + dt;
      // A warning that was called off early has no swing.
      if (this.sweep.warn < 0.6 || this.sweep.swing > SWING + 0.5) this.sweep = null;
    }
  }

  private remove(group: THREE.Object3D) {
    group.removeFromParent();
    group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }

  private poseBoss(e: Lerped | null, boss: BossSnap | null, heroes: Hero[], dt: number) {
    if (!e || !boss) {
      // Dead: play the collapse once where it stood.
      if (this.tank && this.boss && this.boss.hp <= 0.05 * 100) {
        this.dying = this.dying < 0 ? 0 : this.dying + dt;
        this.tank.pose(dt, { moving: false, mark: 0, charge: 0, stagger: 1e9, summon: 1e9, hit: 1e9, death: this.dying, broken: true, enraged: false, stunned: false, sweep: null });
        if (this.dying > 5) this.dropTank();
      } else if (this.tank) this.dropTank();
      return;
    }
    if (!this.tank) {
      this.tank = new Tank();
      this.scene.add(this.tank.root);
      this.boss = { id: e.id, x: e.x, y: e.y, hp: e.extra, facing: Math.PI / 2, moving: 0 };
    }
    const b = this.boss!;
    this.staggerT += dt;
    this.summonT += dt;
    this.hitT += dt;
    this.charging -= dt;
    if (!this.summoned && boss.hp <= boss.mhp * BOSS.phase2At) {
      this.summoned = true;
      this.summonT = 0;
    }
    if (boss.stunned && !this.wasStunned) {
      this.staggerT = 0;
      this.counts.staggers++;
    }
    this.wasStunned = boss.stunned;
    if (boss.mark) this.markT += dt;
    else {
      if (this.wasMarked) this.charging = 0.6;
      this.markT = 0;
    }
    this.wasMarked = !!boss.mark;
    const moved = Math.hypot(e.x - b.x, e.y - b.y);
    b.moving += (moved / Math.max(dt, 1e-3) - b.moving) * Math.min(1, dt * 8);
    // Faces whoever is marked, else whoever is nearest.
    let target = heroes.find((h) => h.id === boss.mark);
    if (!target) {
      let best = Infinity;
      for (const h of heroes) {
        const d = (h.x - e.x) ** 2 + (h.y - e.y) ** 2;
        if (h.ls === 0 && d < best) { best = d; target = h; }
      }
    }
    if (target) b.facing = easeAngle(b.facing, Math.atan2(target.y - e.y, target.x - e.x), dt, 4);
    if (e.extra < b.hp) this.hitT = 0;
    b.hp = e.extra;
    b.x = e.x;
    b.y = e.y;
    this.tank.root.position.x = e.x * S;
    this.tank.root.position.z = e.y * S;
    this.tank.root.rotation.y = Math.atan2(Math.cos(b.facing), Math.sin(b.facing));
    const broken = boss.hp <= boss.mhp * BOSS.phase2At;
    this.tank.pose(dt, {
      moving: b.moving > 20, mark: this.markT, charge: this.charging, stagger: this.staggerT, summon: this.summonT, hit: this.hitT, death: -1,
      broken, enraged: boss.enraged, stunned: boss.stunned, sweep: this.sweep,
    });
    this.core = { x: e.x, y: e.y, power: boss.stunned ? 16 : broken ? 10 : 6 };
  }

  private dropTank() {
    if (this.tank) this.remove(this.tank.root);
    this.tank = null;
    this.boss = null;
    this.dying = -1;
    this.summoned = false;
    this.wasMarked = false;
    this.wasStunned = false;
  }

  clear() {
    for (const m of this.mounds.values()) this.remove(m.group);
    this.mounds.clear();
    this.dropTank();
  }
}
