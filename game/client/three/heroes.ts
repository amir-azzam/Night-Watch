// One animated hero: which way it faces, and which clip says what it is doing.
import * as THREE from 'three';
import type { PlayerSnap } from '../../shared/protocol';
import { HEROES } from '../../shared/data/heroes';
import type { HeroId } from '../../shared/types';
import { easeAngle } from '../anim/direction';
import { slotColor } from '../palette';
import { HERO_BUILDS, pieces, type Bone, type Fitting } from './gear';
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

const BODY_ORDER = 2;
const SILHOUETTE_ORDER = 1;

/**
 * Heroes have to read against a dark street and a crowd, so they keep some light of their own and
 * a pale edge, whatever colour their parts are.
 */
function lifted(material: THREE.Material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight += diffuseColor.rgb * 0.45 + vec3(0.22) * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'hero';
}

/**
 * The body again in one flat colour, drawn only where something is in front of it. It goes after
 * the zombies and before the hero, so a hero in a crowd still shows where they are.
 */
function silhouette(meshes: THREE.SkinnedMesh[], color: number) {
  const material = new THREE.MeshBasicMaterial({ color, depthFunc: THREE.GreaterDepth, depthWrite: false });
  for (const mesh of meshes) {
    if (!mesh.visible) continue;
    const copy = new THREE.SkinnedMesh(mesh.geometry, material);
    copy.bind(mesh.skeleton, mesh.bindMatrix);
    copy.position.copy(mesh.position);
    copy.quaternion.copy(mesh.quaternion);
    copy.scale.copy(mesh.scale);
    copy.frustumCulled = false;
    copy.renderOrder = SILHOUETTE_ORDER;
    mesh.parent!.add(copy);
  }
  return material;
}

/** A hero's body with its gear, loaded once per view. */
async function assemble(id: HeroId, color: number) {
  const build = HERO_BUILDS[id];
  const template = await loadModel(build.model);
  const { root, model, meshes } = instance(template, build.height);
  const animator = new Animator(model, template.clips);
  // Gear is fitted to the pose it is mostly seen in, so held things sit right in the hands.
  animator.play(build.idle, { fade: 0 });
  animator.update(0);
  if (build.hide) {
    for (const mesh of meshes) if (build.hide.test(mesh.name) || build.hide.test(mesh.parent?.name ?? '')) mesh.visible = false;
  }
  for (const mesh of meshes) {
    const material = mesh.material as THREE.MeshLambertMaterial;
    const color = build.tint[material.name];
    if (color !== undefined) material.color.setHex(color);
  }
  root.updateMatrixWorld(true);
  const bone = (name: Bone) => model.getObjectByName(name);
  const fit: Fitting = {
    at: (name) => {
      const found = bone(name)?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3(0, 1, 0);
      // The head bone sits at the top of the neck. Headgear is measured from a little under it.
      if (name === 'Head') found.y -= HEAD_DROP;
      return found;
    },
    put: (name, solid, glow, see) => {
      const target = bone(name);
      if (!target) return;
      for (const mesh of pieces(solid, glow, see)) {
        root.add(mesh);
        mesh.updateMatrixWorld(true);
        target.attach(mesh);
      }
    },
  };
  build.gear(fit);
  // The body is broadened after fitting, so the gear broadens with it.
  model.scale.x *= build.width;
  model.scale.z *= 1 + (build.width - 1) * 0.6;
  const materials: THREE.MeshLambertMaterial[] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.renderOrder = BODY_ORDER;
    if (o.material instanceof THREE.MeshLambertMaterial && !o.material.transparent) materials.push(o.material);
  });
  for (const material of materials) lifted(material);
  const through = silhouette(meshes, new THREE.Color(color).multiplyScalar(0.75).getHex());
  return { root, animator, materials, through };
}

export class HeroView {
  readonly root = new THREE.Group();
  state: HeroState = 'idle';
  private body: Awaited<ReturnType<typeof assemble>> | null = null;
  private colors: THREE.Color[] = [];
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

  constructor(readonly hero: HeroId, p: PlayerSnap) {
    this.look = p.aim;
    this.hp = p.hp;
    this.shield = p.sh;
    this.life = p.ls;
    this.root.visible = false;
    void assemble(hero, slotColor(p.c)).then((body) => {
      if (this.gone) return;
      this.body = body;
      this.colors = body.materials.map((m) => m.color.clone());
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
      body.materials.forEach((m, i) => {
        m.color.copy(this.colors[i]);
        if (grey) m.color.lerp(new THREE.Color(0x555555), 0.75);
      });
    }
    if (faded !== this.faded) {
      this.faded = faded;
      for (const m of body.materials) {
        m.transparent = faded;
        m.opacity = faded ? 0.45 : 1;
        m.needsUpdate = true;
      }
    }
    if (glow !== this.glow) {
      this.glow = glow;
      for (const m of body.materials) m.emissive.setHex(glow);
    }
    // Blinks while it cannot be hurt.
    if (p.inv && p.ls === 0 && Math.floor(this.clock * 8) % 2) this.root.visible = false;
  }

  destroy() {
    this.gone = true;
    this.root.removeFromParent();
    this.body?.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      (o.material as THREE.Material).dispose();
    });
    this.body?.through.dispose();
  }
}
