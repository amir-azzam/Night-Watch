// Sparks, gel, flames, bolts and the few small lights. Everything comes from fixed pools: 600
// particles, 48 bolts and 6 point lights, which is the design's budget. The lights are in the
// scene from the start, because adding one later would recompile every shader.
import * as THREE from 'three';
import { S } from './stage';

const PARTICLES = 600;
const BOLTS = 160;
const LIGHTS = 6;
/** World units a second squared. */
const GRAVITY = 9;

interface Particle { x: number; y: number; z: number; vx: number; vy: number; vz: number; fall: number; age: number; life: number; size: number }
interface Bolt { age: number; life: number; width: number }
interface Glow { x: number; y: number; z: number; color: number; power: number; reach: number; age: number; life: number }

const flat = (additive: boolean) => new THREE.MeshBasicMaterial({
  toneMapped: false, transparent: additive, depthWrite: !additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
});

/** A ring buffer of particles drawn as one instanced mesh. */
class Spray {
  readonly mesh: THREE.InstancedMesh;
  private list: Particle[];
  private next = 0;
  private matrix = new THREE.Matrix4();
  private color = new THREE.Color();

  constructor(private cap: number, additive: boolean) {
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), flat(additive), cap);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 5 : 0;
    this.mesh.setColorAt(0, this.color);
    this.list = Array.from({ length: cap }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fall: 0, age: 1, life: 0, size: 0 }));
  }

  add(p: Omit<Particle, 'age'>, hex: number) {
    const i = this.next;
    this.next = (i + 1) % this.cap;
    Object.assign(this.list[i], p, { age: 0 });
    this.mesh.setColorAt(i, this.color.setHex(hex));
    this.mesh.instanceColor!.needsUpdate = true;
  }

  step(dt: number) {
    let live = false;
    for (let i = 0; i < this.cap; i++) {
      const p = this.list[i];
      p.age += dt;
      let size = 0;
      if (p.age < p.life) {
        live = true;
        p.vy -= p.fall * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < 0.04) { p.y = 0.04; p.vx *= 0.6; p.vz *= 0.6; p.vy = 0; }
        size = p.size * (1 - p.age / p.life);
      }
      this.matrix.makeScale(size, size, size).setPosition(p.x, p.y, p.z);
      this.mesh.setMatrixAt(i, this.matrix);
    }
    this.mesh.visible = live;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    for (const p of this.list) p.life = 0;
    this.step(0);
  }
}

export class Effects {
  private sparks = new Spray(PARTICLES / 2, true);
  private chunks = new Spray(PARTICLES / 2, false);
  private bolts: Bolt[] = Array.from({ length: BOLTS }, () => ({ age: 1, life: 0, width: 0 }));
  private boltMesh: THREE.InstancedMesh;
  private boltAt = Array.from({ length: BOLTS }, () => new THREE.Matrix4());
  private nextBolt = 0;
  private lights: THREE.PointLight[] = [];
  private flashes: Glow[] = [];
  private steady: Glow[] = [];
  private matrix = new THREE.Matrix4();
  private color = new THREE.Color();
  private turn = new THREE.Quaternion();
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private dir = new THREE.Vector3();
  private xAxis = new THREE.Vector3(1, 0, 0);
  private size = new THREE.Vector3();
  private still = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(scene: THREE.Scene) {
    this.boltMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), flat(true), BOLTS);
    this.boltMesh.frustumCulled = false;
    this.boltMesh.renderOrder = 5;
    this.boltMesh.setColorAt(0, this.color);
    scene.add(this.sparks.mesh, this.chunks.mesh, this.boltMesh);
    for (let i = 0; i < LIGHTS; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 8, 1.6);
      this.lights.push(light);
      scene.add(light);
    }
  }

  /**
   * Bright specks thrown from a point, in sim units and `up` world units high. With `angle` they
   * fly that way in a narrow fan, else all round. `speed` is world units a second.
   */
  spark(x: number, y: number, up: number, color: number, count: number, speed: number, angle?: number) {
    if (this.still.matches) return;
    for (let i = 0; i < count; i++) {
      const a = angle === undefined ? Math.random() * Math.PI * 2 : angle + (Math.random() - 0.5) * 0.7;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.sparks.add({
        x: x * S, y: up, z: y * S, vx: Math.cos(a) * v, vy: Math.random() * speed * 0.5, vz: Math.sin(a) * v,
        fall: GRAVITY, life: 0.18 + Math.random() * 0.22, size: 0.035 + Math.random() * 0.035,
      }, color);
    }
  }

  /** Solid bits that fall and lie for a moment: gel, splinters, earth. */
  chunk(x: number, y: number, up: number, color: number, count: number, speed: number) {
    if (this.still.matches) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      this.chunks.add({
        x: x * S, y: up, z: y * S, vx: Math.cos(a) * v, vy: speed * (0.5 + Math.random()), vz: Math.sin(a) * v,
        fall: GRAVITY, life: 0.5 + Math.random() * 0.5, size: 0.05 + Math.random() * 0.07,
      }, color);
    }
  }

  /** A flame or an ember that rises. */
  ember(x: number, y: number, color: number) {
    if (this.still.matches) return;
    this.sparks.add({
      x: x * S, y: 0.08, z: y * S, vx: (Math.random() - 0.5) * 0.3, vy: 0.8 + Math.random() * 0.9, vz: (Math.random() - 0.5) * 0.3,
      fall: -0.4, life: 0.35 + Math.random() * 0.35, size: 0.07 + Math.random() * 0.06,
    }, color);
  }

  /** A straight bright bar between two sim points, `up` world units high, that thins away. */
  bolt(x0: number, y0: number, x1: number, y1: number, up: number, color: number, width: number, life = 0.18, up1 = up) {
    const i = this.nextBolt;
    this.nextBolt = (i + 1) % BOLTS;
    this.from.set(x0 * S, up, y0 * S);
    this.to.set(x1 * S, up1, y1 * S);
    this.dir.subVectors(this.to, this.from);
    const length = this.dir.length();
    if (length < 1e-4) return;
    this.turn.setFromUnitVectors(this.xAxis, this.dir.divideScalar(length));
    this.boltAt[i].compose(this.from.add(this.to).multiplyScalar(0.5), this.turn, this.size.set(length, 1, 1));
    this.boltMesh.setColorAt(i, this.color.setHex(color));
    this.boltMesh.instanceColor!.needsUpdate = true;
    Object.assign(this.bolts[i], { age: 0, life, width });
  }

  /** A light that dies away: a muzzle or a blast. */
  flash(x: number, y: number, up: number, color: number, power: number, life: number, reach = 7) {
    if (this.flashes.length < 24) this.flashes.push({ x: x * S, y: up, z: y * S, color, power, reach, age: 0, life });
  }

  /** A light that stays for as long as it is asked for each frame: fire, a beacon, her core. */
  glow(x: number, y: number, up: number, color: number, power: number, reach = 7) {
    this.steady.push({ x: x * S, y: up, z: y * S, color, power, reach, age: 0, life: 1 });
  }

  /** `near` is where the camera looks, so the lights go to what is on screen. */
  step(dt: number, near: THREE.Vector3) {
    this.sparks.step(dt);
    this.chunks.step(dt);
    let live = false;
    for (let i = 0; i < BOLTS; i++) {
      const b = this.bolts[i];
      b.age += dt;
      const thick = b.age < b.life ? b.width * (1 - b.age / b.life) : 0;
      if (thick) live = true;
      this.matrix.copy(this.boltAt[i]).scale(this.size.set(thick ? 1 : 0, thick, thick));
      this.boltMesh.setMatrixAt(i, this.matrix);
    }
    this.boltMesh.visible = live;
    this.boltMesh.instanceMatrix.needsUpdate = true;

    for (const f of this.flashes) f.age += dt;
    this.flashes = this.flashes.filter((f) => f.age < f.life);
    const wanted = [...this.flashes, ...this.steady]
      .filter((g) => Math.abs(g.x - near.x) < 14 && Math.abs(g.z - near.z) < 10)
      .sort((a, b) => b.power - a.power);
    this.lights.forEach((light, i) => {
      const g = wanted[i];
      if (!g) return void (light.intensity = 0);
      light.position.set(g.x, g.y, g.z);
      light.color.setHex(g.color);
      light.distance = g.reach;
      light.intensity = g.power * (1 - g.age / g.life);
    });
    this.steady.length = 0;
  }

  clear() {
    this.sparks.clear();
    this.chunks.clear();
    for (const b of this.bolts) b.life = 0;
    this.flashes.length = 0;
    this.steady.length = 0;
    this.step(0, this.from.set(0, 0, 0));
  }
}
