// One animated hero: which way it faces, and which clip says what it is doing.
import * as THREE from 'three';
import type { PlayerSnap } from '../../shared/protocol';
import { HEROES } from '../../shared/data/heroes';
import type { HeroId } from '../../shared/types';
import { easeAngle } from '../anim/direction';
import { slotColor } from '../palette';
import { HERO_BUILDS, type Bone, type Fitting } from './gear';
import { heroMeshes, mergeHero, type GearPiece } from './heroMesh';
import { Animator, instance, loadModel } from './models';
import { S } from './stage';

export type HeroState = 'idle' | 'run' | 'attack' | 'cast' | 'hit' | 'die';

const ATTACK = 0.34;
const CAST = 0.55;
const HIT = 0.24;
const FLASH = 0.1;
/** A hit shows red. A hero never turns white, because white is the revive circle. */
const HURT = 0x8a120a;
const HEAD_DROP = 0.19;
const EVOLVED = 0x5a4310;

/** A hero's body with its gear, loaded once per view. */
async function assemble(id: HeroId, color: number, mine: boolean) {
  const build = HERO_BUILDS[id];
  const template = await loadModel(build.model);
  const { root, model, meshes } = instance(template, build.height);
  const animator = new Animator(model, template.clips);
  // Gear is fitted to the pose it is mostly seen in, so held things sit right in the hands.
  animator.play(build.idle, { fade: 0 });
  animator.update(0);
  root.updateMatrixWorld(true);
  const bone = (name: Bone) => model.getObjectByName(name);
  const gear: GearPiece[] = [];
  const fit: Fitting = {
    at: (name) => {
      const found = bone(name)?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3(0, 1, 0);
      // The head bone sits at the top of the neck. Headgear is measured from a little under it.
      if (name === 'Head') found.y -= HEAD_DROP;
      return found;
    },
    put: (name, solid, glow) => {
      for (const geometry of solid) gear.push({ bone: name, geometry, glow: false });
      for (const geometry of glow ?? []) gear.push({ bone: name, geometry, glow: true });
    },
  };
  build.gear(fit);
  const { geometry, skeleton, unit } = mergeHero(meshes, gear, bone, (mesh) => {
    const named = (what: RegExp) => what.test(mesh.name) || what.test(mesh.parent?.name ?? '');
    if (build.hide && named(build.hide)) return null;
    const material = mesh.material as THREE.MeshLambertMaterial;
    const covered = build.trousers !== undefined && material.name === 'Skin' && named(/Legs/);
    const tint = covered ? build.trousers : build.tint[material.name];
    return tint === undefined ? material.color : new THREE.Color(tint);
  });
  for (const mesh of meshes) (mesh.material as THREE.Material).dispose();
  // The body is broadened after fitting, so the gear broadens with it.
  model.scale.x *= build.width;
  model.scale.z *= 1 + (build.width - 1) * 0.6;
  const parts = heroMeshes(geometry, skeleton, color, (mine ? 0.024 : 0.016) * unit);
  root.add(parts.group);
  return { root, animator, geometry, ...parts };
}

export class HeroView {
  readonly root = new THREE.Group();
  state: HeroState = 'idle';
  private body: Awaited<ReturnType<typeof assemble>> | null = null;
  private look: number;
  private last: { x: number; y: number } | null = null;
  private speed = 0;
  private hp: number;
  private shield: number;
  private life: number;
  private hitT = 1e9;
  private attackT = 1e9;
  private castT = 1e9;
  private popT = 1e9;
  private aimed = 0;
  private restart = false;
  private grey = false;
  private faded = false;
  private glow = 0;
  private clock = Math.random() * 10;
  private gone = false;

  constructor(readonly hero: HeroId, p: PlayerSnap, mine: boolean) {
    this.look = p.aim;
    this.hp = p.hp;
    this.shield = p.sh;
    this.life = p.ls;
    this.root.visible = false;
    void assemble(hero, slotColor(p.c), mine).then((body) => {
      if (this.gone) return;
      this.body = body;
      this.root.add(body.root);
    });
  }

  /** The signature weapon went off. */
  fire(aim: number) {
    if (this.attackT > ATTACK * 0.7) this.restart = true;
    this.attackT = 0;
    this.aimed = aim;
  }

  cast(aim: number) {
    this.castT = 0;
    this.aimed = aim;
    this.restart = true;
  }

  /** `ownAim` is the mouse direction of your own hero in manual aim, else null. */
  update(p: PlayerSnap, dt: number, ownAim: number | null) {
    this.clock += dt;
    this.hitT += dt;
    this.attackT += dt;
    this.castT += dt;
    this.popT += dt;
    const vx = this.last ? p.x - this.last.x : 0;
    const vy = this.last ? p.y - this.last.y : 0;
    this.last = { x: p.x, y: p.y };
    const moved = Math.hypot(vx, vy);
    this.speed += (Math.min(900, moved / Math.max(dt, 1e-3)) - this.speed) * Math.min(1, dt * 12);
    // Two thresholds, so a speed that hovers does not flicker between standing and running.
    const running = p.ls === 0 && this.speed > (this.state === 'run' ? 25 : 60);
    if (p.ls === 0 && this.life === 0 && (p.hp < this.hp || (p.sh < this.shield && p.sh > 0))) this.hitT = 0;
    if (p.ls === 0 && this.life !== 0) this.popT = 0; // revived or respawned
    this.hp = p.hp;
    this.shield = p.sh;
    this.life = p.ls;

    const busy = this.attackT < ATTACK || this.castT < CAST;
    let want = this.look;
    if (p.ls === 0) {
      if (ownAim !== null) want = ownAim;
      else if (busy) want = this.aimed;
      else if (running && moved > 0.5) want = Math.atan2(vy, vx);
      else want = p.aim;
    }
    this.look = easeAngle(this.look, want, dt, busy ? 30 : 14);

    this.root.visible = p.ls !== 2;
    this.root.position.set(p.x * S, 0, p.y * S);
    this.root.rotation.y = Math.atan2(Math.cos(this.look), Math.sin(this.look));
    const pop = Math.min(1, 0.4 + this.popT * 2.4);
    this.root.scale.setScalar(pop);
    if (!this.body || p.ls === 2) {
      this.state = p.ls === 2 ? 'die' : this.state;
      return;
    }

    const build = HERO_BUILDS[this.hero];
    const animator = this.body.animator;
    const backwards = running && vx * Math.cos(this.look) + vy * Math.sin(this.look) < -0.35 * moved;
    const stride = Math.max(0.6, Math.min(1.6, this.speed / HEROES[this.hero].stats.moveSpeed)) * (backwards ? -1 : 1);
    const ranged = HEROES[this.hero].range === 'ranged';
    if (p.ls === 1) {
      this.state = 'die';
      animator.play('Death', { once: true });
    } else if (this.castT < CAST) {
      this.state = 'cast';
      animator.play(build.cast, { once: true, fade: 0.08, speed: animator.seconds(build.cast) / CAST, restart: this.restart });
    } else if (this.attackT < ATTACK && !(running && ranged)) {
      this.state = 'attack';
      animator.play(build.attack, { once: true, fade: 0.06, speed: animator.seconds(build.attack) / (ATTACK * 1.2), restart: this.restart });
    } else if (running) {
      // A shooter on the move keeps running and shoots from the hip.
      this.state = 'run';
      animator.play(ranged && this.attackT < ATTACK ? 'Run_Shoot' : 'Run', { speed: stride });
    } else if (this.hitT < HIT) {
      this.state = 'hit';
      animator.play('HitRecieve', { once: true, fade: 0.05, speed: animator.seconds('HitRecieve') / HIT });
    } else {
      this.state = 'idle';
      animator.play(build.idle);
    }
    this.restart = false;
    animator.update(dt);
    this.paint(p);
  }

  private paint(p: PlayerSnap) {
    const body = this.body!;
    const grey = p.ls === 1;
    const faded = p.away;
    const flash = this.hitT < FLASH;
    const glow = flash ? HURT : p.ev ? EVOLVED : 0;
    if (grey !== this.grey) {
      this.grey = grey;
      body.grey.value = grey ? 0.75 : 0;
    }
    if (faded !== this.faded) {
      this.faded = faded;
      body.outline.visible = !faded;
      body.body.transparent = faded;
      body.body.opacity = faded ? 0.45 : 1;
      body.body.needsUpdate = true;
    }
    if (glow !== this.glow) {
      this.glow = glow;
      body.body.emissive.setHex(glow);
    }
    // Blinks while it cannot be hurt.
    if (p.inv && p.ls === 0 && Math.floor(this.clock * 8) % 2) this.root.visible = false;
  }

  destroy() {
    this.gone = true;
    this.root.removeFromParent();
    if (!this.body) return;
    this.body.geometry.dispose();
    this.body.body.dispose();
    this.body.outline.dispose();
    this.body.through.dispose();
  }
}
