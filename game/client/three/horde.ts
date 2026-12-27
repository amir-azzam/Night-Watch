// Every zombie, in a handful of draw calls. The skeleton's clips are baked once into a texture of
// bone matrices, shared by every body, and each instance only says which two frames to blend.
// The same joint layout drives the infected and the crew.
import * as THREE from 'three';
import { BURST, ENEMIES, RUSH, SLAM, SPIT } from '../../shared/data/enemies';
import { EF, type TelegraphSnap } from '../../shared/protocol';
import { ENEMY_TYPES, type EnemyTypeId } from '../../shared/types';
import { easeAngle } from '../anim/direction';
import type { Lerped } from '../interp';
import type { Sfx } from '../audio/cues';
import { S } from './stage';
import { bake, infected, kinds as KINDS, loops, strideLength, type Walker, type Variant, type Clip } from './characters/infected';

export type ZombieClip = Clip | 'rise';
const CAP = 420;
const CORPSE_CAP = 40;
/** Set by the server on a runner while it rushes. The same bit as EF.rush in shared/protocol.ts. */
const RUSH_FLAG = 32;
// Triangles the whole frame may hold. Everyone gets the light model first, and whoever matters most
// gets the full one from what the scene leaves over. Some is held back, since the scene is last frame's.
const SCENE_TRIANGLES = 560_000;
const HOLD = 1.15; // a full model gives way only to someone this much more important
const NEAR = 760; // units from your hero. Beyond this nobody can tell the two apart.
const RISE_SECONDS = .7;
const WALKERS = Object.keys(KINDS) as Walker[];
const TINTS = [[1,1,1],[.8,.88,.98],[.95,.86,.76],[1.1,1.02,.9],[.76,.72,.72]] as const;
type Poses = ReturnType<typeof bake>;

/** The painted clothes, skin and faces. Tests run without a page and see plain cloth. */
function painted() {
  const map = typeof document === 'undefined' ? new THREE.Texture() : new THREE.TextureLoader().load('models/infected.webp');
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function animated(material: THREE.Material, uniforms: { bones: { value: THREE.Texture | null } }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2D bones;
        varying vec3 clothP;
        attribute vec3 zcolor;
        attribute vec4 rig;    // bone, wears the paint, glows, kind (0 cloth, 1 skin, 2 eye, 3 shin gel)
        attribute vec3 frames; // from, to, blend
        attribute vec4 tint;   // color of the clothes, and 1 during a rush
        attribute vec4 flash;
        varying vec3 vZed;
        varying float vGlow;
        varying float rawGlow;
        varying float vDead;
        varying float vKind;
        varying vec4 vWear;
        varying vec4 vFlash;
        mat3x4 boneAt(float row) {
          int x = int(rig.x) * 3, y = int(row);
          return mat3x4(texelFetch(bones, ivec2(x, y), 0), texelFetch(bones, ivec2(x + 1, y), 0), texelFetch(bones, ivec2(x + 2, y), 0));
        }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        mat3x4 a = boneAt(frames.x), b = boneAt(frames.y);
        mat3x4 pose = a * (1.0 - frames.z) + b * frames.z;
        objectNormal = vec4(objectNormal, 0.0) * pose;`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec4(position, 1.0) * pose;
        clothP = position;
        vDead = max(0.,-flash.a);
        vZed = zcolor;
        vKind = rig.w;
        // Skin takes little of the color that sets the clothes apart.
        vWear = vec4(mix(tint.rgb, vec3(1.), rig.w > .5 ? .7 : 0.), rig.y);
        vFlash = vec4(flash.rgb, max(0.,flash.a));
        rawGlow = rig.z;
        // Only the gel in the shins lights up, and only while it runs its rush.
        vGlow = (rig.z + (rig.w > 2.5 ? 1.5 * tint.w : 0.)) * (1. - vDead);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vZed; varying vec3 clothP; varying float vGlow; varying float rawGlow; varying float vDead; varying float vKind; varying vec4 vWear; varying vec4 vFlash;
        const vec3 luma = vec3(.35,.5,.15);`)
      .replace('#include <map_fragment>', `
        vec3 ink = texture2D(map, vMapUv).rgb;
        // Threads of darker gel run under the surface of every lump.
        float cell = sin(clothP.x*.9+sin(clothP.y*.7)*1.6)*cos(clothP.y*.8+sin(clothP.z*.9)*1.4);
        vec3 lump = vZed * mix(vec3(.9), vec3(.92,.66,.66) * (.5 + .5*smoothstep(-.7,.6,cell)), step(.01,rawGlow));
        diffuseColor.rgb = mix(lump, pow(ink,vec3(.92)) * .94 * vWear.rgb * vZed, vWear.a);
        diffuseColor.rgb = mix(diffuseColor.rgb, vFlash.rgb, vFlash.a);
        diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*.3+vec3(.03,.008,.01),vDead);`)
      .replace('#include <normal_fragment_maps>', `
        vec2 du=dFdx(vMapUv), dv=dFdy(vMapUv);
        float relief=dot(ink,luma);
        vec2 slope=vec2(dot(texture2D(map,vMapUv+du).rgb,luma),dot(texture2D(map,vMapUv+dv).rgb,luma))-relief;
        vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition);
        vec3 r1=cross(py,normal), r2=cross(normal,px);
        float det=dot(px,r1);
        normal=normalize(abs(det)*normal-sign(det)*(slope.x*r1+slope.y*r2)*.02*vWear.a*step(vKind,.5));`)
      .replace('#include <emissivemap_fragment>', `
        vec3 eye = normalize(vViewPosition);
        float facing = saturate(dot(normal, eye));
        // Gel lets light through where it is thick, and catches one hard highlight because it is wet.
        float wet = pow(saturate(dot(reflect(-eye,normal), normalize(vec3(-.3,.86,.42)))),24.);
        float gelled = step(.01,vGlow)*(1.-vWear.a*.75);
        totalEmissiveRadiance += vGlow * vec3(1.,.09,.06) * (.1+.9*facing*facing*facing+.35*smoothstep(.2,.9,cell));
        // Skin is damp, and an eye is wet.
        totalEmissiveRadiance += (1.-vDead) * wet * (vKind > 1.5 && vKind < 2.5 ? vec3(.5,.42,.38) : vKind > .5 && vKind < 1.5 ? vec3(.05,.046,.04) : vec3(0.));
        totalEmissiveRadiance += gelled * (1.-vDead) * (wet*vec3(1.,.8,.74)*.7 + pow(1.-facing,3.)*vec3(.16,.012,.012));`)
      .replace('#include <opaque_fragment>', `
        // Enough sky on the shoulders to lift each one off the one behind.
        outgoingLight += diffuseColor.rgb*.14;
        outgoingLight += vec3(.07,.076,.09)*(1.-vDead)*pow(1.-facing,3.)*(.3+.7*saturate(normal.y));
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
  rushing: boolean;
  biting: boolean;
  near: boolean; // drawn with the full model
  riseT: number;
}

export interface EnemyDamage { id: number; x: number; y: number; type: EnemyTypeId; lost: number }

interface Body {
  type: Walker;
  mesh: THREE.InstancedMesh;
  frames: THREE.InstancedBufferAttribute;
  tint: THREE.InstancedBufferAttribute;
  flash: THREE.InstancedBufferAttribute;
  triangles: number;
  count: number;
}

/** Someone in view, and how much they matter to the picture. */
interface Shown { z: Zombie; sink: number; variant: Variant; score: number }

export class Horde {
  private poses: Poses | null = null;
  // By variant, and once more with ' far' for the lighter model.
  private bodies = new Map<string, Body>();
  private focus: { x: number; y: number } | undefined;
  private uniforms = { bones: { value: null as THREE.Texture | null } };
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
  // What the camera saw in the last frame. Nobody outside it is drawn.
  private view: THREE.Frustum | null = null;
  private eye = new THREE.Vector3();
  private renderer: THREE.WebGLRenderer | null = null;
  private shown: Shown[] = [];
  private drawnTriangles = 0;
  private sphere = new THREE.Sphere();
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
    const seen = new THREE.Matrix4();
    this.shadows.onBeforeRender = (renderer, _scene, camera) => {
      this.renderer = renderer;
      this.eye.setFromMatrixPosition(camera.matrixWorld);
      this.view ??= new THREE.Frustum();
      this.view.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    };
    scene.add(this.shadows);
    this.build(bake());
  }

  get ready() {
    return !!this.poses;
  }

  private build(poses: Poses) {
    this.poses = poses;
    this.uniforms.bones.value = poses.texture;
    const material = new THREE.MeshLambertMaterial({ map: painted(), side: THREE.DoubleSide }); // torn cloth shows its inside
    animated(material, this.uniforms);
    for (const type of WALKERS) {
      for (const variant of KINDS[type].bodies) for (const far of [false, true]) {
        const geometry = infected(variant, far);
        geometry.setAttribute('zcolor', geometry.attributes.color);
        geometry.deleteAttribute('color');
        const cap = type === 'brute' ? 60 : type === 'bloater' || type === 'spitter' ? 120 : CAP;
        const attribute = (name: string, size: number) => {
          const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size).setUsage(THREE.DynamicDrawUsage);
          geometry.setAttribute(name, a);
          return a;
        };
        const frames = attribute('frames', 3), tint = attribute('tint', 4), flash = attribute('flash', 4);
        const mesh = new THREE.InstancedMesh(geometry, material, cap);
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.count = 0;
        this.scene.add(mesh);
        this.bodies.set(far ? variant + ' far' : variant, { type, mesh, frames, tint, flash, triangles: geometry.attributes.position.count / 3, count: 0 });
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
      hitT: 1e9, attackT: 1e9, swell: 0, seed, windup: 0, rushing: false, biting: false, near: false, riseT: rises ? 0 : 1e9,
    };
    this.zombies.set(e.id, z);
    return z;
  }

  /** `heroes` are who they face, `focus` the hero the camera follows, all in sim units. */
  update(list: Lerped[], heroes: { x: number; y: number; ls: number }[], telegraphs: TelegraphSnap[], focus: { x: number; y: number } | undefined, dt: number) {
    // The first snapshot of a run or of a new place is not a summoning.
    const settled = this.zombies.size > 0;
    this.focus = focus;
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
    this.corpses.push({ ...z, rushing: false, age: 0 });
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
    z.clipT = clip !== 'rise' && loops(clip) ? z.phase : 0;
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
      if (e.extra < z.hp) this.damage.push({ id: z.id, x: e.x, y: e.y, type: z.type, lost: (z.hp - e.extra) / 100 });
    }
    const moved = Math.hypot(e.x - z.x, e.y - z.y);
    if (z.clip === 'walk' || z.clip === 'run' || z.clip === 'sprint') {
      const cycle = this.poses!.clips[z.type][z.clip].seconds;
      const distance = strideLength(z.clip)*this.scale(z);
      z.clipT += Math.min(moved*S,.22) * cycle / distance;
    }
    z.speed += (Math.min(900, moved / Math.max(dt, 1e-3)) - z.speed) * Math.min(1, dt * 10);
    z.moving = z.speed > (z.moving ? 14 : 28);
    let nearest = Infinity, toward = z.facing;
    for (const p of heroes) {
      const d = (p.x - e.x) ** 2 + (p.y - e.y) ** 2;
      if (p.ls !== 0 || d >= nearest) continue;
      nearest = d;
      toward = Math.atan2(p.y - e.y, p.x - e.x);
    }
    const biting = z.biting = nearest < (ENEMIES[z.type].radius + 55) ** 2;
    // Walking faces the way it goes, attacking faces the hero.
    if (z.moving && !biting && moved > dt * 20) toward = Math.atan2(e.y - z.y, e.x - z.x);
    z.facing = easeAngle(z.facing, toward, dt, 8);
    z.x = e.x;
    z.y = e.y;
    z.hp = e.extra;
    z.flags = e.flags;
    z.swell = e.flags & EF.swell ? z.swell + dt : 0;

    const stunned = !!(e.flags & EF.stun);
    z.rushing = z.type === 'runner' && !stunned && (e.flags & RUSH_FLAG) !== 0;
    const clip: ZombieClip = z.riseT < RISE_SECONDS ? 'rise'
      : stunned ? 'idle'
      : z.rushing ? 'sprint'
      : z.windup ? 'windup'
      : z.attackT < 0.5 || biting ? 'attack'
      : z.hitT < 0.16 && (!z.moving || z.hitT < .09) ? 'hit'
      : z.moving ? KINDS[z.type].walk : 'idle';
    this.blendTo(z, clip);
  }

  private scale(z:Zombie) {
    return KINDS[z.type].height / 180 * (.95 + ((z.seed*37)%1)*.1);
  }

  private advance(z: Zombie, dt: number) {
    const rate = z.flags & EF.stun ? .25 : 1;
    if(z.clip !== 'walk' && z.clip !== 'run' && z.clip !== 'sprint') z.clipT += dt * rate;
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
    return c.from + Math.min(c.frames - 1, Math.floor((loops(clip) ? k % 1 : Math.min(1, k)) * c.frames));
  }

  /** Put someone on the list for this frame, unless the camera cannot see them. */
  private show(z: Zombie, sink: number) {
    if (this.shown.length >= CAP + CORPSE_CAP) return;
    const kind = KINDS[z.type];
    // Room for raised arms, and for the camera to move before the next frame.
    this.sphere.center.set(z.x * S, kind.height * .5, z.y * S);
    this.sphere.radius = kind.height * .8 + .6;
    if (this.view && !this.view.intersectsSphere(this.sphere)) return;
    const away = this.focus ? Math.hypot(z.x - this.focus.x, z.y - this.focus.y) : 0;
    const threat = z.clip === 'die' ? .5 : z.rushing || z.windup || z.swell ? 1.8 : z.biting ? 1.5 : 1;
    const size = this.view ? kind.height / Math.max(1, this.eye.distanceTo(this.sphere.center)) : kind.height;
    const score = away > (z.near ? NEAR * HOLD : NEAR) ? 0 : size * threat * (2 - Math.min(1, away / NEAR)) * (z.near ? HOLD : 1);
    this.shown.push({ z, sink, score, variant: kind.bodies[Math.floor(z.seed * 7919) % kind.bodies.length] });
  }

  /** Decide who gets the full model: those who matter most, for as long as the frame has room. */
  private rank() {
    const cost = (variant: string) => this.bodies.get(variant)!.triangles;
    // The counters still hold the whole of the last frame. What was not ours is what the scene needs.
    const scene = this.renderer ? Math.max(0, this.renderer.info.render.triangles - this.drawnTriangles) : 0;
    let room = SCENE_TRIANGLES - scene;
    for (const { variant } of this.shown) room -= cost(variant + ' far');
    this.shown.sort((a, b) => b.score - a.score || a.z.id - b.z.id);
    for (const { z, variant, score } of this.shown) {
      const extra = cost(variant) - cost(variant + ' far');
      z.near = score > 0 && room >= extra;
      if (z.near) room -= extra;
    }
  }

  private draw(dt: number) {
    if (!this.poses) return;
    this.shown.length = 0;
    let n = 0;
    for (const body of this.bodies.values()) body.count = 0;
    const put = ({ z, sink, variant }: Shown) => {
      const body = this.bodies.get(z.near ? variant : variant + ' far')!;
      const i = body.count;
      if (i >= body.mesh.instanceMatrix.count) return;
      body.count++;
      const swell = z.swell ? 1 + Math.min(0.25, z.swell / BURST.swell / 4) + 0.06 * Math.sin(z.swell * 40) : 1;
      // No two are quite the same height.
      const scale = this.scale(z);
      this.quat.setFromAxisAngle(this.up, Math.atan2(Math.cos(z.facing), Math.sin(z.facing)));
      const tremble = z.flags & EF.stun ? Math.sin(z.phase * 90 + z.seed * 20) * 0.02 : 0;
      this.pos.set(z.x * S + tremble, -sink, z.y * S);
      this.size.set(scale * swell, scale * (1 + (swell - 1) * 0.3), scale * swell);
      this.matrix.compose(this.pos, this.quat, this.size);
      body.mesh.setMatrixAt(i, this.matrix);
      const tint = TINTS[Math.floor(z.seed * 131) % TINTS.length];
      body.tint.setXYZW(i, tint[0], tint[1], tint[2], z.rushing ? 1 : 0);
      // Zombies are under fire most of the time, so every tint is faint. Your hero has to stand out.
      if(z.clip==='die') body.flash.setXYZW(i,0,0,0,-Math.min(1,z.clipT*2.8));
      else if (z.hitT < 0.06) body.flash.setXYZW(i, 1, 0.82, 0.74, 0.1);
      else if (z.swell) body.flash.setXYZW(i, 0.77, 0.12, 0.1, 0.36);
      else if (z.flags & EF.stun) body.flash.setXYZW(i, 0.25, 0.45, 0.7, 0.1);
      else if (z.flags & EF.slow) body.flash.setXYZW(i, 0.2, 0.4, 0.7, 0.06);
      else body.flash.setXYZW(i, 0, 0, 0, 0);
      const current = this.frame(z.type,z.clip,z.clipT);
      if(z.blend < 1 || z.clip === 'rise') {
        body.frames.setXYZ(i,this.frame(z.type,z.from,z.fromT),current,z.blend);
      } else {
        const c = this.poses!.clips[z.type][z.clip];
        const at = z.clipT/c.seconds*c.frames;
        const next = current+1 < c.from+c.frames ? current+1 : loops(z.clip) ? c.from : current;
        body.frames.setXYZ(i,current,next,at%1);
      }
      this.matrix.makeScale(scale*100*KINDS[z.type].girth, 1, scale*100*KINDS[z.type].girth).setPosition(z.x * S, 0.03, z.y * S);
      this.shadows.setMatrixAt(n, this.matrix);
      n++;
    };
    for (const z of this.zombies.values()) {
      this.advance(z, dt);
      this.show(z, 0);
    }
    this.corpses = this.corpses.filter((c) => {
      c.age += dt;
      c.clipT += dt;
      c.fromT += dt;
      c.blend = Math.min(1, c.blend + dt / 0.1);
      c.hitT += dt;
      if (c.age > 2.4) return false;
      this.show(c, Math.max(0, c.age - 1.5) * 0.4 * KINDS[c.type].height);
      return true;
    });
    this.rank();
    for (const one of this.shown) put(one);
    this.drawnTriangles = this.shadows.geometry.index!.count / 3 * n;
    for (const body of this.bodies.values()) {
      body.mesh.count = body.count;
      this.drawnTriangles += body.count * body.triangles;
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
