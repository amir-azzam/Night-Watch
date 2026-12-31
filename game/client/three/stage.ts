// The renderer, the tilted camera that follows your hero, and the lights. Sim x/y is world x/z.
import * as THREE from 'three';
import type { TelegraphSnap } from '../../shared/protocol';
import { noteGpu } from '../gpu';
import { frameFight } from './world/framing';
import { LOOKS, skyLight } from './world/looks';
import { Post } from './world/post';
import { SHADE_LAYER } from './world/still';
import type { MapId } from '../../shared/data/map';

/** World units per sim unit, so a hero stands a little under two units tall. */
export const S = 0.01;
export const PITCH = (55 * Math.PI) / 180;
const FOV = 30;
/** Ground shown across the middle of the screen, and the most shown from near to far. */
const WIDE = 18.5;
const DEEP = 11.5;

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 1, 120);
  /** Where the camera looks, on the ground. */
  readonly target = new THREE.Vector3(24, 0, 24);
  width = 1;
  height = 1;
  private distance = 20;
  private boom = 20;
  private sun = new THREE.DirectionalLight(0xffffff, 2);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 2);
  private placed = false;
  private shakeLeft = 0;
  private shakeFor = 1;
  private shakeBy = 0;
  private sunAt = new THREE.Vector3(-9, 18, 7);
  private skies = new Map<MapId, THREE.WebGLRenderTarget>();
  private post = new Post();
  private ray = new THREE.Raycaster();
  private floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private v = new THREE.Vector3();
  private ndc = new THREE.Vector2();

  constructor(parent: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    noteGpu(this.renderer.getContext());
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    // Several passes make one frame, so the draw count is cleared by hand once per frame.
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    parent.append(this.renderer.domElement);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const box = this.sun.shadow.camera;
    box.left = box.bottom = -16;
    box.right = box.top = 16;
    box.near = 1;
    box.far = 60;
    box.layers.enable(SHADE_LAYER);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.scene.fog = new THREE.Fog(0x000000, 20, 50);
    this.scene.background = new THREE.Color(0x101214);
    this.setLook('city');
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  setLook(map: MapId) {
    const look = LOOKS[map] ?? LOOKS.city;
    (this.scene.background as THREE.Color).setHex(look.fog);
    this.scene.fog!.color.setHex(look.fog);
    this.hemi.color.setHex(look.sky);
    this.hemi.groundColor.setHex(look.ground);
    this.hemi.intensity = look.hemi;
    this.sun.color.setHex(look.sun);
    this.sun.intensity = look.sunPower;
    const [x, z, up] = look.from;
    const rise = (up * Math.PI) / 180;
    const flat = Math.cos(rise) / Math.hypot(x, z);
    this.sunAt.set(x * flat, Math.sin(rise), z * flat).multiplyScalar(26);
    let sky = this.skies.get(map);
    if (!sky) this.skies.set(map, (sky = skyLight(this.renderer, look, this.sunAt)));
    this.scene.environment = sky.texture;
    this.scene.environmentIntensity = look.shine;
    this.post.setGrade(look.grade);
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.renderer.setSize(this.width, this.height);
    const { x, y } = this.renderer.getDrawingBufferSize(this.ndc);
    this.post.resize(x, y);
    const aspect = this.width / this.height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const half = Math.tan((FOV * Math.PI) / 360);
    // A very wide or very tall window zooms in rather than seeing past what the server sends.
    this.distance = Math.min(WIDE / (2 * half * aspect), (DEEP * Math.sin(PITCH)) / (2 * half));
    const fog = this.scene.fog as THREE.Fog;
    fog.near = this.distance + 3;
    fog.far = this.distance + 26;
  }

  /** Eases toward a point in sim units. A jump of a screen or more is taken at once. */
  follow(x: number, y: number, dt: number, boss?: {x:number;y:number}, warnings: TelegraphSnap[] = []) {
    const shot = boss && Math.hypot(x-boss.x,y-boss.y)<1630
      ? frameFight({x,y},boss,warnings,this.camera.aspect,PITCH,Math.tan(FOV*Math.PI/360),this.distance)
      : {x,y,distance:this.distance};
    const tx = shot.x*S, tz = shot.y*S;
    const speed = shot.distance > this.boom ? 11 : 2.7;
    this.boom += (shot.distance-this.boom)*(!this.placed?1:1-Math.exp(-speed*dt));
    const fog = this.scene.fog as THREE.Fog;
    fog.near = this.boom + .8;
    fog.far = this.boom + 17;
    const far = Math.hypot(tx - this.target.x, tz - this.target.z);
    const k = !this.placed || far > 8 ? 1 : 1 - Math.exp(-9 * dt);
    this.placed = true;
    this.target.x += (tx - this.target.x) * k;
    this.target.z += (tz - this.target.z) * k;
    let ox = 0, oz = 0;
    if (this.shakeLeft > 0) {
      this.shakeLeft -= dt;
      const amount = this.shakeBy * Math.max(0, this.shakeLeft / this.shakeFor);
      ox = (Math.random() - 0.5) * 2 * amount;
      oz = (Math.random() - 0.5) * 2 * amount;
    }
    this.camera.position.set(
      this.target.x + ox,
      Math.sin(PITCH) * this.boom,
      this.target.z + Math.cos(PITCH) * this.boom + oz,
    );
    this.camera.lookAt(this.target.x + ox, 0, this.target.z + oz);
    this.camera.updateMatrixWorld();
    // The shadow box moves in whole texels, so edges do not crawl as the camera walks.
    const texel = 32 / this.sun.shadow.mapSize.x;
    const sx = Math.round(this.target.x / texel) * texel, sz = Math.round(this.target.z / texel) * texel;
    this.sun.target.position.set(sx, 0, sz);
    this.sun.position.set(sx + this.sunAt.x, this.sunAt.y, sz + this.sunAt.z);
  }

  forget() {
    this.placed = false;
    this.shakeLeft = 0;
  }

  shake(seconds: number, amount: number) {
    this.shakeLeft = this.shakeFor = seconds;
    this.shakeBy = amount;
  }

  /** The ground point under a screen position, in sim units. */
  ground(px: number, py: number, out: { x: number; y: number }) {
    this.ray.setFromCamera(this.ndc.set((px / this.width) * 2 - 1, 1 - (py / this.height) * 2), this.camera);
    if (this.ray.ray.intersectPlane(this.floor, this.v)) {
      out.x = this.v.x / S;
      out.y = this.v.z / S;
    }
    return out;
  }

  /** Screen position of a sim point lifted `up` world units. Writes into `out`. */
  project(x: number, y: number, up: number, out: { x: number; y: number }) {
    this.v.set(x * S, up, y * S).project(this.camera);
    out.x = (this.v.x + 1) * 0.5 * this.width;
    out.y = (1 - this.v.y) * 0.5 * this.height;
    return out;
  }

  /** Whether a sim point is on screen, give or take `margin` world units. */
  sees(x: number, y: number, margin = 2) {
    const zoom = this.boom / this.distance;
    return Math.abs(x * S - this.target.x) < WIDE * .65 * zoom + margin && Math.abs(y * S - this.target.z) < DEEP * .65 * zoom + margin;
  }

  render() {
    this.renderer.info.reset();
    this.post.render(this.renderer, this.scene, this.camera);
  }
}
