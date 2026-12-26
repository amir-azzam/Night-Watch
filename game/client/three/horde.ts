// Every zombie, in a handful of draw calls. The zombie model's clips are baked once into a
// texture of vertex positions, and each instance only says which two frames to blend. Each kind
// is a different size and colour, with its own extra parts.
import * as THREE from 'three';
import { BURST, ENEMIES, SLAM, SPIT } from '../../shared/data/enemies';
import { EF, type TelegraphSnap } from '../../shared/protocol';
import { ENEMY_TYPES, type EnemyTypeId } from '../../shared/types';
import { easeAngle } from '../anim/direction';
import type { Lerped } from '../interp';
import type { Sfx } from '../audio/cues';
import { loadModel } from './models';
import { ball, box, cylinder, merge, rod } from './shapes';
import { S } from './stage';

export type ZombieClip = 'idle' | 'walk' | 'run' | 'attack' | 'hit' | 'die';

const FPS = 18;
const CAP = 420;
const CORPSE_CAP = 80;
const HEIGHT = 1.62; // world units of the baked model
const SOURCE: Record<ZombieClip, string> = { idle: 'Idle', walk: 'Walk', run: 'Run_Arms', attack: 'Punch', hit: 'HitReact', die: 'Death' };
const LOOPS: Record<ZombieClip, boolean> = { idle: true, walk: true, run: true, attack: true, hit: false, die: false };

type Walker = Exclude<EnemyTypeId, 'nest' | 'pod' | 'hive_mother'>;

interface Kind {
  /** Width, height and depth next to the baked model. */
  scale: [number, number, number];
  /** Clothes and skin. A kind with more than one mixes them through the crowd. */
  tints: number[];
  walk: ZombieClip;
}

// Sizes and tints follow the v4 design: a brute is twice a shambler each way.
const KINDS: Record<Walker, Kind> = {
  shambler: { scale: [0.82, 1, 0.82], tints: [0x7f8c7a, 0x8a8478, 0x6f7f86], walk: 'walk' },
  runner: { scale: [0.7, 0.975, 0.75], tints: [0x97907f], walk: 'run' },
  spitter: { scale: [0.82, 1.07, 0.85], tints: [0x86906b], walk: 'walk' },
  bloater: { scale: [1.5, 1.05, 1.5], tints: [0x8e8a72], walk: 'walk' },
  brute: { scale: [1.64, 1.95, 1.64], tints: [0x7a7468], walk: 'walk' },
};
/** The gel is the same two colours on every one. Never green: green is healing. */
const GEL = 0xc9736b;
const GEL_GLOW = 0xff5a4a;
const WHITE = new THREE.Color(0xffffff), FUSE = new THREE.Color(0xffb020), STUN = new THREE.Color(0xfff0a0), ICE = new THREE.Color(0x6ac8ff);
const WALKERS = Object.keys(KINDS) as Walker[];

interface Baked {
  geometry: THREE.BufferGeometry;
  positions: THREE.DataTexture;
  map: THREE.Texture | null;
  clips: Record<ZombieClip, { from: number; frames: number; seconds: number }>;
}

/** Plays every clip once and writes each vertex of each frame into a float texture row. */
async function bake(): Promise<Baked> {
  const template = await loadModel('zombie');
  const scene = template.scene;
  const meshes: THREE.SkinnedMesh[] = [];
  scene.traverse((o) => { if (o instanceof THREE.SkinnedMesh) meshes.push(o); });
  scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(scene, true);
  const scale = HEIGHT / (bounds.max.y - bounds.min.y);
  const vertices = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0);

  const clips = {} as Baked['clips'];
  let frames = 0;
  for (const name of Object.keys(SOURCE) as ZombieClip[]) {
    const seconds = template.clips.get(SOURCE[name])!.duration;
    const count = Math.max(2, Math.round(seconds * FPS));
    clips[name] = { from: frames, frames: count, seconds };
    frames += count;
  }

  const data = new Float32Array(vertices * frames * 4);
  const mixer = new THREE.AnimationMixer(scene);
  const v = new THREE.Vector3();
  for (const name of Object.keys(SOURCE) as ZombieClip[]) {
    const { from, frames: count, seconds } = clips[name];
    mixer.stopAllAction();
    const action = mixer.clipAction(template.clips.get(SOURCE[name])!);
    action.play();
    for (let f = 0; f < count; f++) {
      mixer.setTime((f / (LOOPS[name] ? count : count - 1)) * seconds * 0.999);
      scene.updateMatrixWorld(true);
      let at = (from + f) * vertices * 4;
      for (const mesh of meshes) {
        mesh.skeleton.update();
        const count2 = mesh.geometry.attributes.position.count;
        for (let i = 0; i < count2; i++) {
          mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).multiplyScalar(scale);
          data[at] = v.x;
          data[at + 1] = v.y - bounds.min.y * scale;
          data[at + 2] = v.z;
          data[at + 3] = 1;
          at += 4;
        }
      }
    }
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(scene);

  // One geometry for all the meshes, in the order their positions were written.
  const uv = new Float32Array(vertices * 2);
  const index: number[] = [];
  let base = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry;
    const count = g.attributes.position.count;
    for (let i = 0; i < count; i++) {
      uv[(base + i) * 2] = g.attributes.uv?.getX(i) ?? 0;
      uv[(base + i) * 2 + 1] = g.attributes.uv?.getY(i) ?? 0;
    }
    for (let i = 0; i < g.index!.count; i++) index.push(base + g.index!.getX(i));
    base += count;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices * 3), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const positions = new THREE.DataTexture(data, vertices, frames, THREE.RGBAFormat, THREE.FloatType);
  positions.needsUpdate = true;
  const map = (meshes[meshes.length - 1].material as THREE.MeshStandardMaterial).map;
  return { geometry, positions, map, clips };
}

/** Swaps the vertex position for the blend of two baked frames. */
function animated(material: THREE.Material, positions: THREE.DataTexture) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.bakedPositions = { value: positions };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2D bakedPositions;\nattribute vec3 frames;')
      .replace('#include <begin_vertex>', `vec3 transformed = mix(
        texelFetch(bakedPositions, ivec2(gl_VertexID, int(frames.x)), 0).xyz,
        texelFetch(bakedPositions, ivec2(gl_VertexID, int(frames.y)), 0).xyz,
        frames.z);`);
    // The pack's skin is a cartoon green. Keep only its light and shade, so each kind's tint decides.
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb = vec3(min(1.3, 0.22 + dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * 1.7));`);
  };
  material.customProgramCacheKey = () => 'baked';
}

/** Extra parts, in the model's own space: standing on the origin, HEIGHT tall, facing +z. */
const EXTRAS: Record<Walker, () => THREE.BufferGeometry> = {
  // One shoulder wound.
  shambler: () => merge([ball(GEL, 0.13, 0.22, 1.02, 0.06, 0), ball(GEL_GLOW, 0.06, 0.26, 1.06, 0.13, 0)]),
  // Lit hips, the legs that sprint.
  runner: () => merge([ball(GEL_GLOW, 0.1, -0.13, 0.62, 0.05, 0), ball(GEL_GLOW, 0.1, 0.13, 0.62, 0.05, 0), ball(GEL, 0.14, 0, 0.66, 0.02, 0)]),
  // A pale lump under the chin.
  spitter: () => merge([ball(0xd7e36a, 0.19, 0, 0.98, 0.3, 1), ball(GEL, 0.13, 0, 0.72, 0.22, 1)]),
  // A stretched belly you can see is full.
  bloater: () => merge([ball(GEL, 0.34, 0, 0.8, 0.08, 1), ball(GEL_GLOW, 0.14, 0.16, 0.92, 0.3, 1), ball(GEL_GLOW, 0.09, -0.2, 0.74, 0.3, 1)]),
  // Two bodies joined: a second pair of arms, a third head on the back, hospital badges.
  brute: () => merge([
    ball(0x7a7468, 0.19, -0.1, 1.38, -0.2, 1), rod(0x6e685e, [-0.24, 0.9, -0.05], [-0.56, 0.45, 0.24], 0.085), rod(0x6e685e, [0.24, 0.86, -0.05], [0.58, 0.38, 0.2], 0.085),
    rod(GEL_GLOW, [-0.16, 1.1, 0.17], [0.14, 0.62, 0.2], 0.03), ball(GEL, 0.13, 0.22, 1.14, -0.12, 0),
    ...[[-0.16, 0.92], [0.02, 0.8], [0.14, 0.98], [-0.06, 1.04], [0.18, 0.76]].flatMap(([x, y]) => [box(0xf2f4f6, 0.09, 0.12, 0.02, x, y, 0.24), box(0x3f7dff, 0.09, 0.03, 0.025, x, y + 0.09, 0.24)]),
  ]),
};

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
}

export interface EnemyDamage { x: number; y: number; type: EnemyTypeId; lost: number }

export class Horde {
  private baked: Baked | null = null;
  private body: THREE.InstancedMesh | null = null;
  private frames!: THREE.InstancedBufferAttribute;
  private extras = new Map<Walker, THREE.InstancedMesh>();
  private shadows: THREE.InstancedMesh;
  private zombies = new Map<number, Zombie>();
  private corpses: (Zombie & { age: number })[] = [];
  private seenTelegraphs = new Set<number>();
  private matrix = new THREE.Matrix4();
  private quat = new THREE.Quaternion();
  private pos = new THREE.Vector3();
  private size = new THREE.Vector3();
  private color = new THREE.Color();
  private up = new THREE.Vector3(0, 1, 0);
  /** Hits taken this frame, for the damage numbers. */
  damage: EnemyDamage[] = [];
  /** Where something died this frame, for the splats. */
  deaths: { x: number; y: number; type: EnemyTypeId }[] = [];
  readonly counts = { deaths: 0, hits: 0, attacks: 0 };

  constructor(private scene: THREE.Scene, private sound: (name: Sfx) => void) {
    // A soft disc under each one stands in for a cast shadow, which would double the triangles.
    this.shadows = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.42, 14).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }),
      CAP + CORPSE_CAP,
    );
    this.shadows.frustumCulled = false;
    this.shadows.count = 0;
    scene.add(this.shadows);
    void bake().then((baked) => this.build(baked));
  }

  get ready() {
    return !!this.body;
  }

  private build(baked: Baked) {
    this.baked = baked;
    this.frames = new THREE.InstancedBufferAttribute(new Float32Array((CAP + CORPSE_CAP) * 3), 3).setUsage(THREE.DynamicDrawUsage);
    baked.geometry.setAttribute('frames', this.frames);
    const material = new THREE.MeshLambertMaterial({ map: baked.map, flatShading: true });
    animated(material, baked.positions);
    const body = new THREE.InstancedMesh(baked.geometry, material, CAP + CORPSE_CAP);
    body.frustumCulled = false;
    body.receiveShadow = true;
    body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    body.setColorAt(0, this.color);
    body.count = 0;
    this.body = body;
    this.scene.add(body);
    for (const type of WALKERS) {
      const make = EXTRAS[type];
      const extra = new THREE.InstancedMesh(make(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x1a0604 }), type === 'shambler' || type === 'runner' ? CAP : 140);
      extra.frustumCulled = false;
      extra.count = 0;
      this.extras.set(type, extra);
      this.scene.add(extra);
    }
  }

  has(id: number) {
    return this.zombies.has(id);
  }

  /** Head height in world units, for the health bar. */
  heightOf(type: EnemyTypeId) {
    return HEIGHT * (KINDS[type as Walker]?.scale[1] ?? 1);
  }

  private add(e: Lerped, type: Walker): Zombie {
    const seed = (e.id * 0.618) % 1;
    const z: Zombie = {
      id: e.id, type, x: e.x, y: e.y, facing: seed * 6.28, speed: 0, moving: false, hp: e.extra, flags: e.flags,
      phase: seed * 2, clip: 'idle', clipT: 0, from: 'idle', fromT: 0, blend: 1, hitT: 1e9, attackT: 1e9, swell: 0, seed,
    };
    this.zombies.set(e.id, z);
    return z;
  }

  /** `heroes` are who they face, `focus` the hero the camera follows, all in sim units. */
  update(list: Lerped[], heroes: { x: number; y: number; ls: number }[], telegraphs: TelegraphSnap[], focus: { x: number; y: number } | undefined, dt: number) {
    this.damage.length = 0;
    this.deaths.length = 0;
    const present = new Set<number>();
    for (const e of list) {
      const type = ENEMY_TYPES[e.kind];
      if (type === 'nest' || type === 'pod' || type === 'hive_mother') continue;
      present.add(e.id);
      this.step(this.zombies.get(e.id) ?? this.add(e, type), e, heroes, dt);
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

  /** A new hostile circle tells which zombie is attacking, so it can swing. */
  private watch(telegraphs: TelegraphSnap[]) {
    const live = new Set<number>();
    for (const t of telegraphs) {
      live.add(t.id);
      if (this.seenTelegraphs.has(t.id) || t.o !== 0 || t.len !== 0) continue;
      this.seenTelegraphs.add(t.id);
      const type: Walker | null = t.r === SPIT.radius ? 'spitter' : t.r === SLAM.radius ? 'brute' : null;
      if (!type) continue;
      let best: Zombie | null = null, bestD = 700 ** 2;
      for (const z of this.zombies.values()) {
        if (z.type !== type || z.attackT < 0.9) continue;
        const d = (z.x - t.x) ** 2 + (z.y - t.y) ** 2;
        if (d < bestD) { bestD = d; best = z; }
      }
      if (!best) continue;
      best.attackT = 0;
      this.counts.attacks++;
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
    const clip: ZombieClip = stunned ? 'idle'
      : z.attackT < 0.9 || biting ? 'attack'
      : z.hitT < 0.16 && !z.moving ? 'hit'
      : z.moving ? KINDS[z.type].walk : 'idle';
    this.blendTo(z, clip);
  }

  private advance(z: Zombie, dt: number) {
    const moving = z.clip === 'walk' || z.clip === 'run';
    const size = KINDS[z.type].scale[1];
    // Legs keep pace with the ground covered. A big body steps more slowly.
    const rate = moving ? Math.max(0.5, Math.min(2, z.speed / Math.max(1, ENEMIES[z.type].speed))) / Math.sqrt(size) : z.flags & EF.stun ? 0.25 : 1;
    z.clipT += dt * rate;
    z.phase += dt * rate;
    z.fromT += dt;
    z.blend = Math.min(1, z.blend + dt / 0.14);
  }

  private frame(clip: ZombieClip, t: number) {
    const c = this.baked!.clips[clip];
    const k = t / c.seconds;
    return c.from + Math.min(c.frames - 1, Math.floor((LOOPS[clip] ? k % 1 : Math.min(1, k)) * c.frames));
  }

  private draw(dt: number) {
    const body = this.body;
    if (!body) return;
    let n = 0;
    const extraCounts = new Map<Walker, number>();
    const put = (z: Zombie, sink: number) => {
      if (n >= CAP + CORPSE_CAP) return;
      const kind = KINDS[z.type];
      const swell = z.swell ? 1 + Math.min(0.45, z.swell / BURST.swell / 2) + 0.06 * Math.sin(z.swell * 40) : 1;
      const [sx, sy, sz] = kind.scale;
      this.quat.setFromAxisAngle(this.up, Math.atan2(Math.cos(z.facing), Math.sin(z.facing)));
      this.pos.set(z.x * S, -sink, z.y * S);
      this.size.set(sx * swell, sy * (1 + (swell - 1) * 0.3), sz * swell);
      this.matrix.compose(this.pos, this.quat, this.size);
      body.setMatrixAt(n, this.matrix);
      this.color.setHex(kind.tints[Math.floor(z.seed * kind.tints.length)]);
      // Zombies are under fire most of the time, so the flash is faint.
      if (z.hitT < 0.06) this.color.lerp(WHITE, 0.3);
      else if (z.swell) this.color.lerp(FUSE, 0.6);
      else if (z.flags & EF.stun) this.color.lerp(STUN, 0.6);
      else if (z.flags & EF.slow) this.color.lerp(ICE, 0.4);
      // Lifted a touch, so a crowd stands out from the dark ground.
      this.color.multiplyScalar(1.15);
      body.setColorAt(n, this.color);
      this.frames.setXYZ(n, this.frame(z.from, z.fromT), this.frame(z.clip, z.clipT), z.blend);
      const extra = this.extras.get(z.type);
      const at = extraCounts.get(z.type) ?? 0;
      if (extra && at < extra.instanceMatrix.count) {
        extra.setMatrixAt(at, this.matrix);
        extraCounts.set(z.type, at + 1);
      }
      this.matrix.makeScale(sx, 1, sz).setPosition(z.x * S, 0.03, z.y * S);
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
      put(c, Math.max(0, c.age - 1.4) * 0.35 * KINDS[c.type].scale[1]);
      return true;
    });
    body.count = n;
    body.instanceMatrix.needsUpdate = true;
    body.instanceColor!.needsUpdate = true;
    this.frames.needsUpdate = true;
    this.shadows.count = n;
    this.shadows.instanceMatrix.needsUpdate = true;
    for (const [type, extra] of this.extras) {
      extra.count = extraCounts.get(type) ?? 0;
      extra.instanceMatrix.needsUpdate = true;
    }
  }

  clear() {
    this.zombies.clear();
    this.corpses = [];
    this.seenTelegraphs.clear();
    if (this.body) this.body.count = 0;
    this.shadows.count = 0;
    for (const extra of this.extras.values()) extra.count = 0;
  }
}
