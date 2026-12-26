// Every zombie, in a handful of draw calls. The skeleton's clips are baked once into a texture of
// bone matrices, shared by every body, and each instance only says which two frames to blend.
// The bodies themselves are built in code (zombieBody.ts).
import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BURST, ENEMIES, RUSH, SLAM, SPIT } from '../../shared/data/enemies';
import { EF, type TelegraphSnap } from '../../shared/protocol';
import { ENEMY_TYPES, type EnemyTypeId } from '../../shared/types';
import { easeAngle } from '../anim/direction';
import type { Lerped } from '../interp';
import type { Sfx } from '../audio/cues';
import { loadModel } from './models';
import { S } from './stage';
import { BONES, zombieBody, type Bone, type Joints, type Variant } from './zombieBody';

export type ZombieClip = 'idle' | 'walk' | 'run' | 'attack' | 'hit' | 'windup' | 'die' | 'rise';

const FPS = 18;
const CAP = 420;
const CORPSE_CAP = 40;
/** Height of the bodies as built, before a kind scales them. */
const BUILT = 1.8;
/** The skeleton and its clips come from the smallest of the hero models. */
const SKELETON = 'worker';
/** `rise` is the death clip played backwards, so it is not baked again. */
type Baked = Exclude<ZombieClip, 'rise'>;
const SOURCE: Record<Baked, string> = { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Punch_Right', hit: 'HitRecieve', windup: 'Idle', die: 'Death' };
const LOOPS: Record<ZombieClip, boolean> = { idle: true, walk: true, run: true, attack: true, hit: false, windup: false, die: false, rise: false };
const WINDUP_SECONDS = 0.45;
const RISE_SECONDS = 0.7;

type Walker = Exclude<EnemyTypeId, 'nest' | 'pod' | 'hive_mother'>;

/** A bone turned about a world axis, after it is eased `hold` of the way back to standing. */
type Bend = [bone: Bone, x: number, z?: number, hold?: number];

interface Kind {
  /** Height in world units, and how much wider than built. */
  height: number;
  width: number;
  bodies: Variant[];
  walk: ZombieClip;
  /** How it carries itself, and how it stands while a warning of its own fills. */
  stance: Bend[];
  windup: Bend[];
}

const KINDS: Record<Walker, Kind> = {
  // Upright and uneven: head on one side, one arm reaching further than the other.
  shambler: {
    height: 1.62, width: 1.1, bodies: ['gown', 'vest', 'coat'], walk: 'walk',
    stance: [['Abdomen', 0.2], ['Head', 0.12, 0.32], ['UpperArmL', -1.1, 0.05, 0.8], ['UpperArmR', -0.5, -0.1, 0.7], ['LowerArmL', -0.25, 0, 0.6]],
    windup: [['Abdomen', -0.1], ['UpperArmL', -1.6, 0.2, 1], ['UpperArmR', -1.6, -0.2, 1]],
  },
  // Thin and leaning far forward, and it crouches before it sprints.
  runner: {
    height: 1.58, width: 0.95, bodies: ['jogger', 'barefoot'], walk: 'run',
    stance: [['Abdomen', 0.45], ['Head', -0.3], ['UpperArmL', -0.3, 0.15], ['UpperArmR', -0.3, -0.15]],
    windup: [['Abdomen', 0.85], ['Head', -0.6], ['UpperArmL', 0.9, 0.35, 0.9], ['UpperArmR', 0.9, -0.35, 0.9]],
  },
  // Head back before it spits.
  spitter: {
    height: 1.74, width: 1.05, bodies: ['office'], walk: 'walk',
    stance: [['Abdomen', 0.08], ['Head', -0.15], ['UpperArmL', -0.25, 0.1], ['UpperArmR', -0.25, -0.1]],
    windup: [['Torso', -0.3], ['Neck', -0.45], ['Head', -0.5], ['UpperArmL', 0.5, 0.5, 0.8], ['UpperArmR', 0.5, -0.5, 0.8]],
  },
  bloater: {
    height: 1.7, width: 1.15, bodies: ['overalls'], walk: 'walk',
    stance: [['Abdomen', -0.14], ['UpperArmL', -0.2, 0.75, 0.8], ['UpperArmR', -0.2, -0.75, 0.8]],
    windup: [['Abdomen', -0.25], ['Head', -0.4], ['UpperArmL', -0.2, 1.4, 1], ['UpperArmR', -0.2, -1.4, 1]],
  },
  // Both big arms go up for as long as the slam takes to warn.
  brute: {
    height: 3.16, width: 1.05, bodies: ['joined'], walk: 'walk',
    stance: [['Abdomen', 0.24], ['Head', 0.1, -0.2], ['UpperArmL', -0.3, 0.4, 0.5], ['UpperArmR', -0.3, -0.4, 0.5]],
    windup: [['Abdomen', -0.3], ['UpperArmL', -2.7, 0.35, 1], ['UpperArmR', -2.7, -0.35, 1], ['LowerArmL', -0.4, 0, 1], ['LowerArmR', -0.4, 0, 1]],
  },
};
const WALKERS = Object.keys(KINDS) as Walker[];
/** Cloth is multiplied by one of these, so neighbours in the same outfit differ. */
const TINTS = [[1, 1, 1], [0.86, 0.94, 0.82], [0.82, 0.88, 1.05], [1.12, 0.96, 0.84], [0.7, 0.7, 0.72]] as const;

interface Poses {
  texture: THREE.DataTexture;
  joints: Joints;
  clips: Record<Walker, Record<Baked, { from: number; frames: number; seconds: number }>>;
}

/** Plays every clip once for every kind's stance and writes each bone's matrix into a row. */
async function bake(): Promise<Poses> {
  const template = await loadModel(SKELETON);
  const scene = cloneSkeleton(template.scene) as THREE.Group;
  const bones = BONES.map((name) => scene.getObjectByName(name)!);
  const mixer = new THREE.AnimationMixer(scene);
  const clipNamed = (name: string) => template.clips.get(name)!;

  // The bodies are built on the first frame of standing still.
  const stand = mixer.clipAction(clipNamed('Idle'));
  stand.play();
  mixer.setTime(0);
  scene.updateMatrixWorld(true);
  const joints = Object.fromEntries(BONES.map((name, i) => [name, bones[i].getWorldPosition(new THREE.Vector3())])) as Joints;
  const built = bones.map((bone) => bone.matrixWorld.clone().invert());
  const standing = bones.map((bone) => bone.quaternion.clone());

  const clips = {} as Poses['clips'];
  let rows = 0;
  for (const type of WALKERS) {
    clips[type] = {} as Poses['clips'][Walker];
    for (const name of Object.keys(SOURCE) as Baked[]) {
      const seconds = name === 'windup' ? WINDUP_SECONDS : clipNamed(SOURCE[name]).duration;
      const frames = Math.max(2, Math.round(seconds * FPS));
      clips[type][name] = { from: rows, frames, seconds };
      rows += frames;
    }
  }

  const width = BONES.length * 3;
  const data = new Float32Array(width * rows * 4);
  const turn = new THREE.Quaternion(), world = new THREE.Quaternion(), back = new THREE.Quaternion();
  const axisX = new THREE.Vector3(1, 0, 0), axisZ = new THREE.Vector3(0, 0, 1);
  const matrix = new THREE.Matrix4();
  const bend = (list: Bend[], amount: number) => {
    for (const [name, x, z = 0, hold = 0] of list) {
      const at = BONES.indexOf(name);
      const bone = bones[at];
      bone.quaternion.slerp(standing[at], hold * amount);
      bone.parent!.getWorldQuaternion(world);
      turn.setFromAxisAngle(axisZ, z * amount).multiply(back.setFromAxisAngle(axisX, x * amount));
      bone.quaternion.premultiply(world).premultiply(turn).premultiply(world.invert());
    }
  };
  for (const type of WALKERS) {
    for (const name of Object.keys(SOURCE) as Baked[]) {
      const { from, frames, seconds } = clips[type][name];
      const source = clipNamed(SOURCE[name]);
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      const action = mixer.clipAction(source);
      action.play();
      for (let f = 0; f < frames; f++) {
        const k = f / (LOOPS[name] ? frames : frames - 1);
        mixer.setTime(name === 'windup' ? 0 : k * seconds * 0.999);
        // The mixer only writes what changed since last time, so the bends are undone after.
        const posed = bones.map((bone) => bone.quaternion.clone());
        const { stance, windup } = KINDS[type];
        if (name === 'windup') bend(windup, k * (2 - k));
        else if (name === 'walk' || name === 'idle' || name === 'run') bend(stance, 1);
        // Swinging, flinching and falling keep the arms the clip gave them, and a little of the stoop.
        else bend(stance.filter(([bone]) => !/Arm/.test(bone)), name === 'die' ? 1 - k : 1);
        scene.updateMatrixWorld(true);
        bones.forEach((bone, i) => {
          const e = matrix.multiplyMatrices(bone.matrixWorld, built[i]).elements;
          data.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]], ((from + f) * width + i * 3) * 4);
        });
        bones.forEach((bone, i) => bone.quaternion.copy(posed[i]));
      }
    }
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(scene);
  const texture = new THREE.DataTexture(data, width, rows, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return { texture, joints, clips };
}

/**
 * Skins each vertex by its one bone from the baked rows, colours it, and thins out any body that
 * stands between the camera and your hero.
 */
function animated(material: THREE.Material, uniforms: { bones: { value: THREE.Texture | null }; focus: { value: THREE.Vector3 } }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2D bones;
        uniform vec3 focus;
        attribute vec3 zcolor;
        attribute vec3 rig;    // bone, takes the tint, glows
        attribute vec3 frames; // from, to, blend
        attribute vec3 tint;
        attribute vec4 flash;
        varying vec3 vZed;
        varying float vGlow;
        varying float vThin;
        mat3x4 boneAt(float row) {
          int x = int(rig.x) * 3, y = int(row);
          return mat3x4(texelFetch(bones, ivec2(x, y), 0), texelFetch(bones, ivec2(x + 1, y), 0), texelFetch(bones, ivec2(x + 2, y), 0));
        }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        mat3x4 a = boneAt(frames.x), b = boneAt(frames.y);
        mat3x4 pose = a * (1.0 - frames.z) + b * frames.z;
        objectNormal = vec4(objectNormal, 0.0) * pose;`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec4(position, 1.0) * pose;
        vZed = mix(zcolor * mix(vec3(1.0), tint, rig.y), flash.rgb, flash.a);
        vGlow = rig.z;
        // How far this vertex is on screen from your hero's middle, in world units at the
        // hero's depth, and how much nearer the camera it is than your hero.
        vec4 hero = projectionMatrix * viewMatrix * vec4(focus.x, 0.95, focus.z, 1.0);
        vec4 here = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(transformed, 1.0);
        vec2 off = (here.xy / here.w - hero.xy / hero.w) * hero.w / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
        vThin = (1.0 - smoothstep(0.75, 1.15, length(off / vec2(1.0, 1.45)))) * smoothstep(0.0, 0.3, hero.w - here.w);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vZed;\nvarying float vGlow;\nvarying float vThin;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < vThin * 0.86) discard;`)
      .replace('#include <map_fragment>', 'diffuseColor.rgb = vZed;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vZed * vGlow * 0.85;')
      // A thin cold edge, so a body does not melt into the dark ground or into the next one.
      .replace('#include <opaque_fragment>', `outgoingLight += vec3(0.055, 0.065, 0.075) * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'zombie';
}

interface Zombie {
  id: number;
  type: Walker;
  x: number; y: number;
  facing: number;
  speed: number;
  moving: boolean;
  hp: number;
  flags: number;
  phase: number; // seconds into the loop
  clip: ZombieClip;
  clipT: number;
  from: ZombieClip; // the clip it is blending out of
  fromT: number;
  blend: number;
  hitT: number;
  attackT: number;
  swell: number; // seconds since it started to burst
  seed: number;
  windup: number; // the telegraph it is winding up for, 0 if none
  riseT: number;
}

export interface EnemyDamage { x: number; y: number; type: EnemyTypeId; lost: number }

interface Body {
  type: Walker;
  mesh: THREE.InstancedMesh;
  frames: THREE.InstancedBufferAttribute;
  tint: THREE.InstancedBufferAttribute;
  flash: THREE.InstancedBufferAttribute;
  count: number;
}

export class Horde {
  private poses: Poses | null = null;
  private bodies = new Map<Variant, Body>();
  private uniforms = { bones: { value: null as THREE.Texture | null }, focus: { value: new THREE.Vector3(1e6, 0, 1e6) } };
  private shadows: THREE.InstancedMesh;
  private zombies = new Map<number, Zombie>();
  private corpses: (Zombie & { age: number })[] = [];
  private seenTelegraphs = new Set<number>();
  private liveTelegraphs = new Set<number>();
  private matrix = new THREE.Matrix4();
  private quat = new THREE.Quaternion();
  private pos = new THREE.Vector3();
  private size = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  /** Hits taken this frame, for the damage numbers. */
  damage: EnemyDamage[] = [];
  /** Where something died this frame, for the splats. */
  deaths: { x: number; y: number; type: EnemyTypeId }[] = [];
  readonly counts = { deaths: 0, hits: 0, attacks: 0 };

  constructor(private scene: THREE.Scene, private sound: (name: Sfx) => void) {
    // A soft disc under each one stands in for a cast shadow, which would double the triangles.
    this.shadows = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.34, 10).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false }),
      CAP + CORPSE_CAP,
    );
    this.shadows.frustumCulled = false;
    this.shadows.count = 0;
    scene.add(this.shadows);
    void bake().then((poses) => this.build(poses));
  }

  get ready() {
    return !!this.poses;
  }

  private build(poses: Poses) {
    this.poses = poses;
    this.uniforms.bones.value = poses.texture;
    const material = new THREE.MeshLambertMaterial({ flatShading: true });
    animated(material, this.uniforms);
    for (const type of WALKERS) {
      for (const variant of KINDS[type].bodies) {
        const geometry = zombieBody(variant, poses.joints);
        geometry.setAttribute('zcolor', geometry.attributes.color);
        geometry.deleteAttribute('color');
        const cap = type === 'brute' ? 60 : type === 'bloater' || type === 'spitter' ? 120 : CAP;
        const attribute = (name: string, size: number) => {
          const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size).setUsage(THREE.DynamicDrawUsage);
          geometry.setAttribute(name, a);
          return a;
        };
        const frames = attribute('frames', 3), tint = attribute('tint', 3), flash = attribute('flash', 4);
        const mesh = new THREE.InstancedMesh(geometry, material, cap);
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.count = 0;
        this.scene.add(mesh);
        this.bodies.set(variant, { type, mesh, frames, tint, flash, count: 0 });
      }
    }
  }

  has(id: number) {
    return this.zombies.has(id);
  }

  /** Head height in world units, for the health bar. */
  heightOf(type: EnemyTypeId) {
    return KINDS[type as Walker]?.height ?? 1.62;
  }

  /** `rises` says it appeared well inside the view, so something summoned it out of the ground. */
  private add(e: Lerped, type: Walker, rises: boolean): Zombie {
    const seed = (e.id * 0.618) % 1;
    const z: Zombie = {
      id: e.id, type, x: e.x, y: e.y, facing: seed * 6.28, speed: 0, moving: false, hp: e.extra, flags: e.flags,
      phase: seed * 2, clip: rises ? 'rise' : 'idle', clipT: 0, from: rises ? 'rise' : 'idle', fromT: 0, blend: 1,
      hitT: 1e9, attackT: 1e9, swell: 0, seed, windup: 0, riseT: rises ? 0 : 1e9,
    };
    this.zombies.set(e.id, z);
    return z;
  }

  /** `heroes` are who they face, `focus` the hero the camera follows, all in sim units. */
  update(list: Lerped[], heroes: { x: number; y: number; ls: number }[], telegraphs: TelegraphSnap[], focus: { x: number; y: number } | undefined, dt: number) {
    if (focus) this.uniforms.focus.value.set(focus.x * S, 0, focus.y * S);
    // The first snapshot of a run or of a new place is not a summoning.
    const settled = this.zombies.size > 0;
    this.damage.length = 0;
    this.deaths.length = 0;
    const present = new Set<number>();
    for (const e of list) {
      const type = ENEMY_TYPES[e.kind];
      if (type === 'nest' || type === 'pod' || type === 'hive_mother') continue;
      present.add(e.id);
      const rises = settled && !!focus && Math.abs(e.x - focus.x) < 750 && Math.abs(e.y - focus.y) < 420;
      this.step(this.zombies.get(e.id) ?? this.add(e, type, rises), e, heroes, dt);
    }
    this.watch(telegraphs);
    for (const [id, z] of this.zombies) {
      if (present.has(id)) continue;
      this.zombies.delete(id);
      // Gone while well inside the view means it died. Otherwise it only left the area we are sent.
      if (focus && Math.abs(z.x - focus.x) < 1150 && Math.abs(z.y - focus.y) < 700) this.die(z);
    }
    this.draw(dt);
  }

  private die(z: Zombie) {
    this.counts.deaths++;
    this.sound('zombie_death');
    this.deaths.push({ x: z.x, y: z.y, type: z.type });
    if (this.corpses.length >= CORPSE_CAP) this.corpses.shift();
    this.blendTo(z, 'die');
    this.corpses.push({ ...z, age: 0 });
  }

  /** A new hostile warning tells which zombie is attacking, so it can wind up until it lands. */
  private watch(telegraphs: TelegraphSnap[]) {
    const live = this.liveTelegraphs;
    live.clear();
    for (const t of telegraphs) {
      live.add(t.id);
      if (this.seenTelegraphs.has(t.id) || t.o !== 0 || t.arc > 0 || t.gap >= 0) continue;
      this.seenTelegraphs.add(t.id);
      const type: Walker | null = t.len > 0 ? (t.r <= ENEMIES.runner.radius ? 'runner' : null)
        : t.r === SPIT.radius ? 'spitter' : t.r === SLAM.radius ? 'brute' : t.r === BURST.radius ? 'bloater' : null;
      if (!type) continue;
      // A spit lands away from the spitter. The others warn from where the zombie stands.
      const reach = type === 'spitter' ? SPIT.range + 120 : type === 'runner' ? RUSH.within : SLAM.range + 100;
      let best: Zombie | null = null, bestD = reach ** 2;
      for (const z of this.zombies.values()) {
        if (z.type !== type || z.windup) continue;
        const d = (z.x - t.x) ** 2 + (z.y - t.y) ** 2;
        if (d < bestD) { bestD = d; best = z; }
      }
      if (!best) continue;
      best.windup = t.id;
      this.counts.attacks++;
    }
    for (const z of this.zombies.values()) {
      if (!z.windup || live.has(z.windup)) continue;
      z.windup = 0;
      z.attackT = 0;
    }
    for (const id of this.seenTelegraphs) if (!live.has(id)) this.seenTelegraphs.delete(id);
  }

  private blendTo(z: Zombie, clip: ZombieClip) {
    if (z.clip === clip) return;
    z.from = z.clip;
    z.fromT = z.clipT;
    z.clip = clip;
    z.clipT = LOOPS[clip] ? z.phase : 0;
    z.blend = 0;
  }

  private step(z: Zombie, e: Lerped, heroes: { x: number; y: number; ls: number }[], dt: number) {
    z.hitT += dt;
    z.attackT += dt;
    z.riseT += dt;
    if (e.extra < z.hp || (e.flags & EF.hit && !(z.flags & EF.hit))) {
      z.hitT = 0;
      this.counts.hits++;
      this.sound('hit');
      if (e.extra < z.hp) this.damage.push({ x: e.x, y: e.y, type: z.type, lost: (z.hp - e.extra) / 100 });
    }
    const moved = Math.hypot(e.x - z.x, e.y - z.y);
    z.speed += (Math.min(900, moved / Math.max(dt, 1e-3)) - z.speed) * Math.min(1, dt * 10);
    z.moving = z.speed > (z.moving ? 14 : 28);
    let nearest = Infinity, toward = z.facing;
    for (const p of heroes) {
      const d = (p.x - e.x) ** 2 + (p.y - e.y) ** 2;
      if (p.ls !== 0 || d >= nearest) continue;
      nearest = d;
      toward = Math.atan2(p.y - e.y, p.x - e.x);
    }
    const biting = nearest < (ENEMIES[z.type].radius + 55) ** 2;
    // Walking faces the way it goes, attacking faces the hero.
    if (z.moving && !biting && moved > dt * 20) toward = Math.atan2(e.y - z.y, e.x - z.x);
    z.facing = easeAngle(z.facing, toward, dt, 8);
    z.x = e.x;
    z.y = e.y;
    z.hp = e.extra;
    z.flags = e.flags;
    z.swell = e.flags & EF.swell ? z.swell + dt : 0;

    const stunned = !!(e.flags & EF.stun);
    const clip: ZombieClip = z.riseT < RISE_SECONDS ? 'rise'
      : stunned ? 'idle'
      : z.windup ? 'windup'
      : z.attackT < 0.5 || biting ? 'attack'
      : z.hitT < 0.16 && !z.moving ? 'hit'
      : z.moving ? KINDS[z.type].walk : 'idle';
    this.blendTo(z, clip);
  }

  private advance(z: Zombie, dt: number) {
    const moving = z.clip === 'walk' || z.clip === 'run';
    const size = KINDS[z.type].height / 1.62;
    // Legs keep pace with the ground covered. A big body steps more slowly.
    const rate = moving ? Math.max(0.5, Math.min(2, z.speed / Math.max(1, ENEMIES[z.type].speed))) / Math.sqrt(size) : z.flags & EF.stun ? 0.25 : 1;
    z.clipT += dt * rate;
    z.phase += dt * rate;
    z.fromT += dt;
    z.blend = Math.min(1, z.blend + dt / 0.14);
  }

  private frame(type: Walker, clip: ZombieClip, t: number) {
    const clips = this.poses!.clips[type];
    if (clip === 'rise') {
      const c = clips.die;
      return c.from + Math.round((c.frames - 1) * (1 - Math.min(1, t / RISE_SECONDS)));
    }
    const c = clips[clip];
    const k = t / c.seconds;
    return c.from + Math.min(c.frames - 1, Math.floor((LOOPS[clip] ? k % 1 : Math.min(1, k)) * c.frames));
  }

  private draw(dt: number) {
    if (!this.poses) return;
    let n = 0;
    for (const body of this.bodies.values()) body.count = 0;
    const put = (z: Zombie, sink: number) => {
      if (n >= CAP + CORPSE_CAP) return;
      const kind = KINDS[z.type];
      const body = this.bodies.get(kind.bodies[Math.floor(z.seed * 7919) % kind.bodies.length])!;
      const i = body.count;
      if (i >= body.mesh.instanceMatrix.count) return;
      body.count++;
      const swell = z.swell ? 1 + Math.min(0.45, z.swell / BURST.swell / 2) + 0.06 * Math.sin(z.swell * 40) : 1;
      // No two are quite the same height.
      const scale = (kind.height / BUILT) * (0.95 + ((z.seed * 37) % 1) * 0.1);
      const wide = scale * kind.width;
      this.quat.setFromAxisAngle(this.up, Math.atan2(Math.cos(z.facing), Math.sin(z.facing)));
      const tremble = z.flags & EF.stun ? Math.sin(z.phase * 90 + z.seed * 20) * 0.02 : 0;
      this.pos.set(z.x * S + tremble, -sink, z.y * S);
      this.size.set(wide * swell, scale * (1 + (swell - 1) * 0.3), wide * swell);
      this.matrix.compose(this.pos, this.quat, this.size);
      body.mesh.setMatrixAt(i, this.matrix);
      const tint = TINTS[Math.floor(z.seed * 131) % TINTS.length];
      body.tint.setXYZ(i, tint[0], tint[1], tint[2]);
      // Zombies are under fire most of the time, so the flash is faint.
      if (z.hitT < 0.06) body.flash.setXYZW(i, 1, 1, 1, 0.22);
      else if (z.swell) body.flash.setXYZW(i, 1, 0.42, 0.02, 0.6);
      else if (z.flags & EF.stun) body.flash.setXYZW(i, 0.25, 0.45, 0.7, 0.22);
      else if (z.flags & EF.slow) body.flash.setXYZW(i, 0.2, 0.4, 0.7, 0.15);
      else body.flash.setXYZW(i, 0, 0, 0, 0);
      body.frames.setXYZ(i, this.frame(z.type, z.from, z.fromT), this.frame(z.type, z.clip, z.clipT), z.blend);
      this.matrix.makeScale(wide, 1, wide).setPosition(z.x * S, 0.03, z.y * S);
      this.shadows.setMatrixAt(n, this.matrix);
      n++;
    };
    for (const z of this.zombies.values()) {
      this.advance(z, dt);
      put(z, 0);
    }
    this.corpses = this.corpses.filter((c) => {
      c.age += dt;
      c.clipT += dt;
      c.fromT += dt;
      c.blend = Math.min(1, c.blend + dt / 0.1);
      c.hitT += dt;
      if (c.age > 2.4) return false;
      put(c, Math.max(0, c.age - 1.5) * 0.4 * KINDS[c.type].height);
      return true;
    });
    for (const body of this.bodies.values()) {
      body.mesh.count = body.count;
      body.mesh.visible = body.count > 0;
      if (!body.count) continue;
      body.mesh.instanceMatrix.needsUpdate = true;
      body.frames.needsUpdate = body.tint.needsUpdate = body.flash.needsUpdate = true;
    }
    this.shadows.count = n;
    this.shadows.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.zombies.clear();
    this.corpses = [];
    this.seenTelegraphs.clear();
    for (const body of this.bodies.values()) body.mesh.count = 0;
    this.shadows.count = 0;
  }
}
