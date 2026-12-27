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
import { box, mesh, rod } from './shapes';
import { claw, colony, enamel, hatch, jelly, pipes, plate, rupture, spill, tendril, viscera, webs } from './characters/waste';
import { S } from './stage';

// The gel is the same two colours on every infected thing. Never green: green is healing.
const GLOW = 0xff5a4a;
const RADIUS = ENEMIES.hive_mother.radius * S;
/** The long arm reaches as far as the claw sweep does. */
const ARM = BOSS.sweepRange * S;
/** The tear and the core light up this colour while she is stunned. */
const OPEN = 0xf58a76;
/** The arm holds back for this share of the warning, then crosses the cone in what is left of it. */
const WIND = 0.75;
const SWING = BOSS.sweepWarn * (1 - WIND);
const SPLIT_SECONDS = 2;

type Cone = Pick<TelegraphSnap, 'id' | 'o' | 'a' | 'arc' | 'p'>;
const ease = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };

/**
 * The long arm, driven by the warnings alone. It crosses each cone once, so that it reaches the far edge
 * as the hit lands. The server starts the opposite cone in the same tick, so an arm that is still on its
 * way finishes the first one before it takes up the second.
 */
export class Claw {
  /** Where the arm points, how far it is out (0.3 to 1) and how high. Null while it is put away. */
  pose: { at: number; out: number; lift: number } | null = null;
  /** The cone it is acting out. */
  private cone: Cone | null = null;
  private done = -1;
  private progress = 0;
  private share = 0; // of the arc it has crossed
  private from = 0; // where it pointed when it took up the cone
  private start = 0; // the edge of the cone it crosses from

  update(warnings: readonly Cone[], dt: number) {
    // No other hostile warning is a cone.
    const cones = warnings.filter((t) => !t.o && t.arc > 0 && t.id !== this.done);
    const live = this.cone && cones.find((t) => t.id === this.cone!.id);
    const next = cones.find((t) => t.id !== this.cone?.id);
    if (!this.cone && next) this.take(next);
    else if (live) {
      // Snapshots come in steps. Between two of them the arm keeps its own time, but never runs far ahead.
      this.progress = Math.max(live.p, Math.min(this.progress + dt / BOSS.sweepWarn, live.p + 0.09));
      this.share = Math.max(this.share, Math.min(1, (this.progress - WIND) / (1 - WIND), this.share + (dt / SWING) * 2));
    } else if (this.cone) {
      // Gone. It landed if the swing had begun, or if the next one is already here. Otherwise it was called off.
      if (this.share > 0 || next) this.share += dt / SWING;
      else this.drop();
    }
    if (this.cone && !live && this.share >= 1) {
      this.share = 1;
      this.point(dt);
      this.drop();
      if (next) this.take(next);
      return;
    }
    this.point(dt);
  }

  private take(cone: Cone) {
    const edge = cone.a + cone.arc / 2, turn = 2 * Math.PI;
    // Out of rest it starts where the arc does. From a cone just crossed it goes on round the same way.
    this.pose ??= { at: edge, out: 0.3, lift: 0 };
    this.from = this.pose.at;
    this.start = this.from - (((this.from - edge) % turn) + turn) % turn;
    this.cone = cone;
    this.progress = cone.p;
    this.share = 0;
  }

  private drop() {
    if (this.cone) this.done = this.cone.id;
    this.cone = null;
  }

  private point(dt: number) {
    const pose = this.pose;
    if (!pose) return;
    if (!this.cone) {
      pose.out -= dt * 1.4;
      pose.lift = Math.max(0, pose.lift - dt * 2);
      if (pose.out <= 0.3) this.pose = null;
      return;
    }
    const { arc } = this.cone, { start } = this, wind = ease(this.progress / 0.6);
    pose.at = this.share > 0 ? start - arc * this.share : this.from + (start - this.from) * wind;
    pose.out += ((this.share > 0 ? 1 : 0.5 + 0.4 * wind) - pose.out) * Math.min(1, dt * 12);
    pose.lift = this.share > 0 ? Math.min(pose.lift, 0.5 * (1 - this.share)) : pose.lift + (0.5 * wind - pose.lift) * Math.min(1, dt * 12);
  }

  reset() {
    this.pose = this.cone = null;
    this.share = this.progress = 0;
  }
}

class Tank {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private liquid = viscera();
  private heart = viscera(true);
  private stencil = enamel();
  private gel: THREE.Mesh;
  private surface = new THREE.Group();
  private ropes: THREE.Group[] = [];
  private plates: THREE.Group[];
  private core: THREE.Mesh;
  private tear = rupture(this.heart.material);
  private webs = webs(RADIUS*.78);
  private arm = claw(ARM);
  private needle = mesh([rod(0x942a1d,[0,0,0],[0,.156,0],.016)]);
  private lid = hatch(RADIUS*.78);
  private pool = spill();
  private split = 0;
  private clock = 0;

  constructor() {
    const r=RADIUS*.78;
    const material=this.liquid.material;
    this.gel=new THREE.Mesh(jelly(r,2.36),material);
    this.gel.position.y=.35;
    this.core=new THREE.Mesh(new THREE.SphereGeometry(.78,20,14).translate(0,.72,0),this.heart.material);
    this.core.position.y=1.07;
    this.surface.add(new THREE.Mesh(new THREE.SphereGeometry(r*.92,30,14).scale(1,.17,1),material));
    for(let i=0;i<13;i++){
      const a=i*2.4,d=.3+.58*((i*137)%23)/23;
      const lump=new THREE.Mesh(new THREE.SphereGeometry(.09+(i%4)*.048,9,6),material);
      lump.position.set(Math.cos(a)*d,.12,Math.sin(a)*d);
      this.surface.add(lump);
    }
    this.plates=[0,1,2].map(i=>plate(r,i,this.stencil));
    this.needle.position.set(-.69,2.23,1.34);
    // The tear is in the front plate and goes with it.
    this.tear.position.set(0,0,r+.02);
    this.plates[0].add(this.tear);
    this.lid.position.set(-r*.88,2.76,-r*.84);
    this.lid.rotation.set(-.72,.24,.65);
    this.body.add(this.gel,this.surface,this.lid,this.needle,pipes(r),this.webs,this.core,...this.plates);
    this.root.add(this.body,this.arm,this.pool);
    for(let i=0;i<8;i++){
      const rope=new THREE.Group();
      rope.rotation.y=(i<6?i/6:(i===6?.25:.75))*2*Math.PI+.34;
      rope.add(tendril(i));
      this.ropes.push(rope);
      this.root.add(rope);
    }
  }

  dispose(){
    this.stencil.dispose();
    this.liquid.material.dispose();
    this.heart.material.dispose();
    this.pool.material.dispose();
    for(const plate of this.plates) {
      const skin=plate.children[0] as THREE.Mesh<THREE.BufferGeometry,THREE.Material>;
      skin.material.dispose();
    }
  }

  /** The claw sweep. `facing` is the tank's own turn, which the arm does not follow. */
  private reach(claw: Claw['pose'], facing: number) {
    this.arm.visible = !!claw;
    if (!claw) return;
    this.arm.rotation.y = Math.atan2(Math.cos(claw.at), Math.sin(claw.at)) - facing;
    this.arm.position.y = claw.lift;
    this.arm.scale.set(1, 1, claw.out);
  }

  pose(dt: number, state: { moving: boolean; mark: number; charge: number; stagger: number; summon: number; hit: number; death: number; broken: boolean; enraged: boolean; stunned: boolean; claw: Claw['pose'] }) {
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
    this.liquid.time.value=this.heart.time.value=t;
    this.gel.scale.y = .99 + Math.sin(t * 1.7) * .026;
    this.pool.scale.set(1.84,.065,1.84);
    this.needle.rotation.z=state.broken?-1.14:-.2+Math.sin(t)*.29;
    this.lid.rotation.x=-.68-.07*Math.sin(t)-state.mark*.23;
    this.surface.position.y = .35 + 2.36 * this.gel.scale.y;
    this.surface.children.forEach((bubble,i)=>{
      if(!i) return;
      const boil=Math.sin(t*(state.enraged?6:2.3)+i*2.4);
      bubble.position.y=.12+.1*boil;
      bubble.scale.setScalar(.94+.35*boil);
    });
    this.ropes.forEach((rope, i) => {
      rope.visible=i<6||state.broken;
      const step=Math.sin(t*2.1+i*2.09);
      rope.position.y=state.moving?Math.max(0,step)*.23:0;
      rope.position.z=state.moving?Math.cos(t*2.1+i*2.09)*.29:0;
      const reach = 1 + Math.sin(t * 2 + i * 1.3) * 0.05;
      rope.scale.set(reach, 1, reach);
    });
    // Stunned, the heart is what lights up. The gel round it only warms, so the plates and strands keep their edges.
    this.liquid.material.emissive.setHex(state.hit<.09?0x9c3029:state.mark>0?0xc93c30:state.stunned?0xa02a24:0x861820);
    this.heart.material.emissive.setHex(state.hit<.09?0xd0564a:state.stunned?OPEN:state.mark>0?GLOW:0xb82a26);

    // The split: the drum comes apart into three plates that lean out on the gel.
    this.split = state.broken ? Math.min(1, this.split + dt / SPLIT_SECONDS) : 0;
    const apart = this.split * this.split * (3 - 2 * this.split);
    this.core.visible = state.broken;
    this.plates.forEach((plate, i) => {
      const a = (i / 3) * Math.PI * 2;
      const out = 0.42 * apart + (dead ? Math.min(1, state.death / 2) * 0.9 : 0);
      plate.position.set(Math.sin(a) * out, 0, Math.cos(a) * out);
      const lean = 0.16 * apart + (dead ? Math.min(1, state.death / 2) * 1.1 : 0);
      plate.rotation.set(Math.cos(a) * lean, 0, -Math.sin(a) * lean);
    });
    // Stunned, the tear opens wide and the core shows: the moment to hit her.
    const open = state.stunned ? 2.3 : 1;
    this.tear.scale.x += (open - this.tear.scale.x) * Math.min(1, dt * 10);
    this.tear.scale.z = .75 + .25 * this.tear.scale.x + .08 * Math.sin(t * 2.6);
    this.webs.visible = apart > .04 && !dead;
    this.webs.scale.set(.76 + .24 * apart, 1, .76 + .24 * apart);
    const pulse = state.enraged ? 0.5 + 0.5 * Math.sin(this.clock * Math.PI * 4) : 0;
    this.core.scale.set(1,1.15+.62*apart+.16*pulse,1);
    this.liquid.heat.value=.1+.2*apart+.3*pulse+(state.stunned?.12:0);
    this.heart.heat.value=state.stunned?1:.25+.35*apart+.4*pulse;
    if (state.enraged && !dead) {
      this.gel.scale.y+=.1+.06*pulse;
      this.surface.position.y=.35+2.36*this.gel.scale.y;

    }
    this.reach(dead ? null : state.claw, this.root.rotation.y);
    if (dead) {
      // It topples, the gel runs out across the floor and the glow goes.
      const k = Math.min(1, state.death / 2);
      b.rotation.z = 1.25 * k * k;
      b.position.set(-0.6 * k, -0.35 * k, 0);
      this.gel.scale.y = .95*(1-.93*k);
      this.core.scale.y=2*(1-k);
      this.liquid.material.emissive.multiplyScalar(1-k);
      this.heart.material.emissive.multiplyScalar(1-k);
      this.heart.heat.value*=1-k;
      this.pool.scale.set(1.84+1.15*k,.08,1.84+.92*k);
      this.surface.position.y = .35 + 2.36 * this.gel.scale.y;
      for (const rope of this.ropes) rope.scale.set(1 + k * 0.5, 1 - k * 0.8, 1 + k * 0.5);
      this.root.position.y = -Math.max(0, state.death - 2.5) * 0.7;
    } else this.root.position.y = 0;
  }
}

interface Mound { group: THREE.Group; hp: number; hitT: number; seed: number }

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
  readonly claw = new Claw();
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
        group.add(e.kind === podType ? pod() : colony(!!(e.flags & EF.root)));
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
    if (tankSeen && boss) this.claw.update(warnings, dt); else this.claw.reset();
    this.core = null;
    this.poseBoss(tankSeen, boss, heroes, dt);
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
        this.tank.pose(dt, { moving: false, mark: 0, charge: 0, stagger: 1e9, summon: 1e9, hit: 1e9, death: this.dying, broken: true, enraged: false, stunned: false, claw: null });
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
      broken, enraged: boss.enraged, stunned: boss.stunned, claw: this.claw.pose,
    });
    this.core = { x: e.x, y: e.y, power: boss.stunned ? 9 : broken ? 6.5 : 4.5 };
  }

  private dropTank() {
    if (this.tank) { this.tank.dispose(); this.remove(this.tank.root); }
    this.tank = null;
    this.claw.reset();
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
