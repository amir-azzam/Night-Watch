import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ENEMIES } from '../../shared/data/enemies';
import { HEROES } from '../../shared/data/heroes';
import { DIFFICULTY, REVIVE_RADIUS, hpGrowth } from '../../shared/data/rules';
import { ZONE_KINDS, type Fx, type PlayerSnap, type Snapshot } from '../../shared/protocol';
import { ENEMY_TYPES, type AimMode, type EnemyTypeId } from '../../shared/types';
import { easeAngle } from '../anim/direction';
import { Controls, ShotWatch, arrows, type GameDeps, type Renderer } from '../controls';
import { drawFx, fxLife, loader, plus, type LiveFx } from '../draw/world';
import type { Lerped } from '../interp';
import { TouchLayer, type Preview } from '../touch/layer';
import { touchOn } from '../touch/mode';
import { HAZARD, HEAL, OBJECTIVE, css, slotColor, toneFor, type Tone } from '../palette';
import { Fixtures } from './boss';
import { auraCircles, mapQuestCircles, pulseCircle, questCircles, reviveCircle, warningCircle, zoneCircles, type Circle, type Owner } from './circleMap';
import { Circles } from './circles';
import { Effects } from './effects';
import { HeroView } from './heroes';
import { Horde } from './horde';
import { Objects, Pickups, Projectiles } from './items';
import { MapScene } from './map';
import { Overlay } from './overlay';
import { Painter } from './painter';
import { S, Stage } from './stage';

const EVOLVED = 0xedc264;

const PULSE_SECONDS = 0.45;
const UNDER_HEIGHT = 0.045;

const GEL = 0xc9736b, GEL_GLOW = 0xff5a4a, MUZZLE = 0xffd080, FIRE = 0xffa040;
const ALLY_PULSES = 12;
const GROAN_EVERY = 5;
const NEST = ENEMY_TYPES.indexOf('nest'), POD = ENEMY_TYPES.indexOf('pod'), BOSS_TYPE = ENEMY_TYPES.indexOf('hive_mother');
const SPLAT: Record<EnemyTypeId, [color: number, radius: number]> = {
  shambler: [0x57292d, 40], runner: [0x602c33, 36], spitter: [0x733338, 46], bloater: [0x682c33, 90],
  brute: [0x522127, 100], nest: [0x6e2830, 100], hive_mother: [0x742a30, 260], pod: [0x8a6a3a, 0],
};
const HEAD: Record<string, number> = { brontel: 2.35, dorrum: 2.4, veskir: 2.25, tullo: 2.0, torven: 2.2, ombru: 2.25 };

function nearestDowned(p: PlayerSnap, players: PlayerSnap[]) {
  if (p.ls !== 0) return undefined;
  let best: { id: number; x: number; y: number } | undefined;
  let bestD = REVIVE_RADIUS ** 2;
  for (const o of players) {
    if (o.id === p.id || o.ls !== 1) continue;
    const d = (o.x - p.x) ** 2 + (o.y - p.y) ** 2;
    if (d > bestD || (d === bestD && best && best.id < o.id)) continue;
    best = { id: o.id, x: o.x, y: o.y };
    bestD = d;
  }
  return best;
}

const glow = (color: number, strength: number, white = 0) =>
  new THREE.Color(color).lerp(new THREE.Color(0xffffff), white).multiplyScalar(strength).getHex();

interface Mark { kind: 'splat' | 'level' | 'dodge'; x: number; y: number; r: number; a: number; color: number; age: number; life: number }

const SPLAT_CAP = 256;

const PREVIEW = 0xededed;
/** On touch the camera looks this far south of the hero, past the vitals strip along the bottom. */
const TOUCH_SOUTH = 70;

/** One merged splat of radius 1, instanced, so up to a hundred and sixty are not cut into triangles again every frame. */
function splatShape() {
  const blots = [new THREE.CircleGeometry(0.7, 20)];
  for (let i = 0; i < 4; i++) {
    const blot = new THREE.CircleGeometry(0.18 + (i % 3) * 0.08, 16);
    blots.push(blot.translate(Math.cos(i * 1.7) * 0.75, Math.sin(i * 1.7) * 0.75, 0));
  }
  return mergeGeometries(blots).rotateX(Math.PI / 2);
}

class Splats {
  private alpha = new THREE.InstancedBufferAttribute(new Float32Array(SPLAT_CAP), 1).setUsage(THREE.DynamicDrawUsage);
  private color = new THREE.Color();
  private count = 0;
  readonly mesh: THREE.InstancedMesh;

  constructor() {
    const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = 'attribute float fade;\nvarying float vFade;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;');
      shader.fragmentShader = 'varying float vFade;\n' + shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade;');
    };
    material.customProgramCacheKey = () => 'splat';
    const shape = splatShape();
    shape.setAttribute('fade', this.alpha);
    this.mesh = new THREE.InstancedMesh(shape, material, SPLAT_CAP);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, this.color);
    this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  begin() {
    this.count = 0;
  }

  add(x: number, y: number, r: number, turn: number, color: number, alpha: number) {
    if (this.count >= SPLAT_CAP) return;
    const i = this.count++;
    const m = this.mesh.instanceMatrix.array, at = i * 16;
    const cos = Math.cos(turn) * r * S, sin = Math.sin(turn) * r * S;
    m.fill(0, at, at + 16);
    m[at] = cos;
    m[at + 2] = sin;
    m[at + 5] = 1;
    m[at + 8] = -sin;
    m[at + 10] = cos;
    m[at + 12] = x * S;
    m[at + 13] = UNDER_HEIGHT;
    m[at + 14] = y * S;
    m[at + 15] = 1;
    this.mesh.setColorAt(i, this.color.setHex(color));
    this.alpha.setX(i, alpha);
  }

  end() {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    if (!this.count) return;
    for (const a of [this.mesh.instanceMatrix, this.mesh.instanceColor!, this.alpha]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

export class Renderer3D implements Renderer {
  private stage: Stage;
  private map: MapScene;
  // Made before `under`: at one render order the older object draws first, so splats lie beneath the marks.
  private splats = new Splats();
  private under = new Painter(UNDER_HEIGHT, true, 1);
  private over = new Painter(0.07, false, 10);
  private circles: Circles;
  private owners = new Map<number, Owner>();
  private allyPulses: number[] = [];

  readonly gallery: Circle[] = [];
  private overlay: Overlay;
  private horde: Horde;
  private fixtures: Fixtures;
  private pickups: Pickups;
  private projectiles: Projectiles;
  private objects: Objects;
  private controls: Controls;
  private touch: TouchLayer;
  private watch: ShotWatch;
  private heroes = new Map<number, { view: HeroView; x: number; y: number; dashing: boolean; aim: number }>();
  private effects: Effects;
  private bossTrail = { x: 0, y: 0 };
  private fx: LiveFx[] = [];
  private pendingFx: Fx[] = [];
  private marks: Mark[] = [];
  private level = 0;
  private boss: { hp: number; x: number; y: number } | null = null;
  private pointer = { x: 0, y: 0 };
  private cursor = { x: 0, y: 0 };
  private cursorAngle = 0;
  private groanIn = GROAN_EVERY;
  private last = performance.now();
  private fps = 60;
  private toneOf: (owner: number) => Tone = () => ({ color: slotColor(0), strength: 1 });
  private at = { x: 0, y: 0 };
  /**
   * For the performance probe, one entry a frame, newest last: milliseconds since the frame
   * before and spent inside it, what the GPU was asked to draw, and submitted infected bodies including corpses.
   */
  readonly timing = { frame: [] as number[], work: [] as number[], calls: [] as number[], triangles: [] as number[], zombies: [] as number[] };

  constructor(private deps: GameDeps, parent: HTMLElement) {
    this.stage = new Stage(parent);
    this.map = new MapScene(this.stage.scene, this.stage.renderer);
    this.stage.scene.add(this.splats.mesh, this.under.mesh, this.over.mesh);
    this.overlay = new Overlay(parent, this.stage);
    this.circles = new Circles(this.stage.scene);
    this.effects = new Effects(this.stage.scene);
    this.horde = new Horde(this.stage.scene, (name) => deps.sound(name));
    this.fixtures = new Fixtures(this.stage.scene);
    this.pickups = new Pickups(this.stage.scene);
    this.projectiles = new Projectiles(this.stage.scene);
    this.objects = new Objects(this.stage.scene);
    this.controls = new Controls(deps);
    this.touch = new TouchLayer({ controls: this.controls, groundWay: (hero, dx, dy) => this.groundWay(hero, dx, dy) }, parent);
    window.visualViewport?.addEventListener('resize', () => this.stage.resize());
    this.watch = new ShotWatch(deps, (p, angle) => {
      this.heroes.get(p.id)?.view.fire(angle);
      this.muzzle(p, angle);
    }, (owner, angle, heavy) => this.heroes.get(owner)?.view.cast(angle, heavy));
    window.addEventListener('mousemove', (e) => {
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
    });
    this.stage.renderer.setAnimationLoop(() => this.frame());
  }

  get aimMode() {
    return this.controls.aim;
  }

  set aimMode(mode: AimMode) {
    this.controls.aim = mode;
  }

  addFx(list: Fx[]) {
    this.pendingFx.push(...list);
    // A hidden tab stops drawing but keeps receiving, so keep only the newest.
    if (this.pendingFx.length > 200) this.pendingFx.splice(0, this.pendingFx.length - 200);
    this.watch.fx(list);
  }

  watchShots(snap: Snapshot) {
    this.watch.shots(snap);
  }

  reset() {
    this.controls.reset();
    this.touch.reset();
    this.watch.reset();
    for (const h of this.heroes.values()) h.view.destroy();
    this.heroes.clear();
    this.fx = [];
    this.pendingFx = [];
    this.marks = [];
    this.level = 0;
    this.boss = null;
    this.horde.clear();
    this.fixtures.clear();
    this.pickups.clear();
    this.projectiles.clear();
    this.objects.update(null);
    this.overlay.clear();
    this.circles.clear();
    this.effects.clear();
    this.stage.forget();
  }

  animReport() {
    const info = this.stage.renderer.info;
    return {
      renderer: '3d',
      map: this.map.id,
      ready: this.horde.ready,
      zombies: this.horde.counts,
      shots: this.watch.count,
      heroes: [...this.heroes.values()].map((h) => ({ hero: h.view.hero, state: h.view.state })),
      calls: info.render.calls,
      triangles: info.render.triangles,
      overlay: this.overlay.report(),
      timing: this.timing,
    };
  }

  private frame() {
    const now = performance.now();
    const elapsed = now - this.last;
    this.last = now;
    const dt = Math.min(0.05, elapsed / 1000);
    this.fps += (1000 / Math.max(1, elapsed) - this.fps) * 0.05;
    const world = this.deps.interp.sample(now);
    if (!world) return;
    const { snap, enemies, projectiles, players } = world;
    const latest = this.deps.interp.latest!;
    const you = this.deps.you();

    if (latest.map !== this.map.id) this.stage.setLook(latest.map);
    this.map.show(latest.map);
    const drawn = this.controls.players(now, dt, latest, players);
    const me = drawn.find((p) => p.id === you);
    const focus = me && me.ls !== 2 ? me : (drawn.find((p) => p.ls === 0) ?? me ?? drawn[0]);
    const boss = latest.boss ? enemies.find((e) => e.kind === BOSS_TYPE) : undefined;
    if (focus && latest.ph !== 'won') this.stage.follow(focus.x, focus.y, dt, boss, snap.tg, touchOn() ? TOUCH_SOUTH : 0);
    this.map.reveal(drawn.filter((p) => p.ls === 0), dt, focus);

    this.stage.ground(this.pointer.x, this.pointer.y, this.cursor);
    this.touch.update(latest, me, now);
    if (touchOn() && me) this.controls.touchCursor(now, me, this.cursor);
    this.cursorAngle = me ? Math.atan2(this.cursor.y - me.y, this.cursor.x - me.x) : 0;
    this.controls.send(elapsed, this.cursor);

    this.under.begin();
    this.over.begin();
    this.overlay.begin();
    this.toneOf = toneFor(latest.ps, you);
    this.owners = new Map(latest.ps.map((p) => [p.id, { hero: p.h, you: p.id === you, seat: slotColor(p.c) }]));
    this.circles.begin(now / 1000);

    this.drawMarks(dt);
    this.stepFx(dt, now);
    this.drawAreas(snap, latest, drawn, dt);
    this.objects.update(latest);
    this.pickups.update(latest.pk, drawn, this.under, dt);
    this.levelUps(latest.team.level, drawn);

    this.horde.update(enemies, drawn, snap.tg, focus, dt);
    for (const d of this.horde.deaths) {
      this.splat(d.x, d.y, d.type);
      const big = d.type === 'brute' || d.type === 'bloater';
      this.effects.chunk(d.x, d.y, big ? 1.4 : 0.8, GEL, big ? 16 : 6, big ? 3 : 2);
      this.effects.spark(d.x, d.y, 0.9, GEL_GLOW, big ? 10 : 3, 3);
    }
    for (const hit of this.horde.damage.slice(0, 16)) this.effects.spark(hit.x, hit.y, 1, GEL, 3, 2.5);
    this.fixtures.update(enemies, latest.boss, snap.tg, drawn, NEST, POD, BOSS_TYPE, dt, latest.ph === 'won');
    this.bossGlow(boss);
    this.enemyHud(enemies, latest);
    this.drawPlayers(drawn, latest, now, dt);
    this.projectiles.update(projectiles, this.toneOf, this.under, dt);
    const preview = this.touch.preview();
    if (preview && me) this.drawPreview(preview, me);
    this.overlay.drawNumbers(dt, focus);
    this.overlay.drawTags();
    this.under.end();
    this.over.end();
    this.circles.commit();
    this.effects.step(dt, this.stage.target);
    this.groan(dt, enemies);

    this.stage.render();
    this.pointers(latest, focus);
    const t = this.timing;
    t.frame.push(elapsed);
    t.work.push(performance.now() - now);
    const { render } = this.stage.renderer.info;
    t.calls.push(render.calls);
    t.triangles.push(render.triangles);
    t.zombies.push(this.horde.submitted);
    if (t.frame.length > 3600) for (const list of Object.values(t)) list.shift();
  }

  /** The way on the ground under a drag on screen, through the tilted camera. */
  private groundWay(hero: { x: number; y: number }, dx: number, dy: number) {
    const from = this.stage.project(hero.x, hero.y, 0, { x: 0, y: 0 });
    const to = this.stage.ground(from.x + dx * 100, from.y + dy * 100, { x: hero.x + dx, y: hero.y + dy });
    const len = Math.hypot(to.x - hero.x, to.y - hero.y) || 1;
    return { x: (to.x - hero.x) / len, y: (to.y - hero.y) / len };
  }

  /** Where a dragged ability will go, in plain white: its colour and its marks belong to nothing else. */
  private drawPreview({ spec, dir, share, cancelled }: Preview, me: { x: number; y: number }) {
    const g = this.over;
    const fade = cancelled ? 0.3 : 1;
    const a = this.stage.project(me.x, me.y, 0, { x: 0, y: 0 }), b = this.stage.project(me.x + 100, me.y, 0, { x: 0, y: 0 });
    const line = 2 / (Math.abs(b.x - a.x) / 100 || 1); // two screen pixels, in sim units
    g.lineStyle(line, PREVIEW, fade).fillStyle(PREVIEW, 0.12 * fade);
    if (spec.kind === 'spot') {
      const x = me.x + dir.x * spec.range * share, y = me.y + dir.y * spec.range * share;
      g.fillCircle(x, y, spec.radius).strokeCircle(x, y, spec.radius);
      return;
    }
    const at = (along: number, side: number) => ({ x: me.x + dir.x * along - dir.y * side, y: me.y + dir.y * along + dir.x * side });
    if (spec.shape === 'cone') {
      const facing = Math.atan2(dir.y, dir.x);
      const points = [{ x: me.x, y: me.y }];
      for (let i = 0; i <= 24; i++) {
        const angle = facing - spec.angle / 2 + (spec.angle * i) / 24;
        points.push({ x: me.x + Math.cos(angle) * spec.range, y: me.y + Math.sin(angle) * spec.range });
      }
      g.fillPoints(points).strokePoints(points, true);
      return;
    }
    const half = spec.width / 2;
    const lane = [at(0, -half), at(spec.length, -half), at(spec.length, half), at(0, half)];
    g.fillPoints(lane).strokePoints(lane, true);
    if (spec.shape === 'dash') {
      const head = Math.min(half, 60);
      g.strokePoints([at(spec.length - head - 20, -head), at(spec.length - 20, 0), at(spec.length - head - 20, head)]);
    }
  }

  private pointers(latest: Snapshot, focus: PlayerSnap | undefined) {
    const { width, height } = this.stage;
    const offset = (x: number, y: number): [number, number] => {
      const at = this.stage.project(x, y, 0.3, this.at);
      // A point behind the camera projects mirrored, so it is placed by its direction instead.
      if (y * S > this.stage.camera.position.z - 1) return [(x * S - this.stage.target.x) * 100, height];
      return [at.x - width / 2, at.y - height / 2];
    };
    this.deps.onFrame({
      arrows: focus ? arrows(latest, this.deps.you(), offset, width, height, this.deps.hudBoxes) : [],
      fps: this.fps,
      entities: latest.e.length / 6 + latest.pr.length / 7 + latest.pk.length,
    });
  }

  private splat(x: number, y: number, type: EnemyTypeId) {
    const [color, r] = SPLAT[type];
    if (!r) return;
    if (this.marks.length > 160) this.marks.shift();
    this.marks.push({ kind: 'splat', x, y, r, a: x + y, color, age: 0, life: 5 });
  }

  private drawMarks(dt: number) {
    const g = this.under;
    this.splats.begin();
    this.marks = this.marks.filter((m) => {
      m.age += dt;
      if (m.age >= m.life) return false;
      const k = m.age / m.life;
      if (m.kind === 'splat') {
        this.splats.add(m.x, m.y, m.r, m.a, m.color, 0.55 * Math.min(1, (m.life - m.age) / 2.5));
      } else if (m.kind === 'level') {
        g.lineStyle(14 * (1 - k) + 2, 0xffe08a, 1 - k).strokeCircle(m.x, m.y, m.r * (0.3 + k));
        g.lineStyle(4, 0xffffff, 0.7 * (1 - k)).strokeCircle(m.x, m.y, m.r * (0.2 + 0.7 * k));
      } else {
        const cos = Math.cos(m.a), sin = Math.sin(m.a);
        for (const side of [-24, 0, 24]) {
          g.lineStyle(9, m.color, 0.6 * (1 - k)).lineBetween(m.x - sin * side - cos * 150 * (1 - k), m.y + cos * side - sin * 150 * (1 - k), m.x - sin * side, m.y + cos * side);
        }
      }
      return true;
    });
    this.splats.end();
  }

  private owner(id: number): Owner | null {
    return this.owners.get(id) ?? null;
  }

  private stepFx(dt: number, now: number) {
    this.allyPulses = this.allyPulses.filter((at) => now - at < 250);
    for (const fx of this.pendingFx) {
      const owner = 'o' in fx ? this.owner(fx.o) : null;
      const ally = owner !== null && !owner.you;
      if (ally && this.allyPulses.length >= ALLY_PULSES) continue;
      if (ally) this.allyPulses.push(now);
      this.burst(fx);
      const life = fx.k === 'nova' ? fxLife(fx) : Math.max(fxLife(fx), PULSE_SECONDS);
      if (this.fx.length < 250 && fx.k !== 'chain') this.fx.push({ fx, age: 0, life });
    }
    this.pendingFx = [];
    for (const live of this.fx) live.age += dt;
    this.fx = this.fx.filter((live) => live.age < live.life);
    const x = this.stage.target.x / S, y = this.stage.target.z / S;
    drawFx(this.under, this.over, this.fx.filter((live) => live.fx.k === 'nova'), this.toneOf, { x: x - 3000, y: y - 3000, width: 6000, height: 6000 });
    for (const { fx, age, life } of this.fx) {
      const circle = pulseCircle(fx, 'o' in fx ? this.owner(fx.o) : null);
      if (circle) this.circles.add({ ...circle, pulse: age / life });
    }
  }

  private burst(fx: Fx) {
    const effects = this.effects;
    switch (fx.k) {
      case 'nova':
        this.stage.shake(0.7, 0.35);
        break;
      case 'chain': {
        const tone = this.toneOf(fx.o);
        const strength = 0.4 + 0.6 * tone.strength;
        const color = glow(tone.color, strength), core = glow(tone.color, strength, 0.32 + 0.48 * tone.strength);
        const width = 0.022 + 0.022 * tone.strength;
        for (let i = 2; i + 1 < fx.pts.length; i += 2) {
          const [x0, y0, x1, y1] = [fx.pts[i - 2], fx.pts[i - 1], fx.pts[i], fx.pts[i + 1]];
          const dx = x1 - x0, dy = y1 - y0;
          const dist = Math.hypot(dx, dy) || 1;
          const nx = -dy / dist, ny = dx / dist;
          const segs = dist > 180 ? 5 : 4;
          const jitter = Math.min(44, Math.max(18, dist * 0.16));
          let px = x0, py = y0, pu = 1.05;
          for (let s = 1; s <= segs; s++) {
            const t = s / segs;
            const end = s === segs;
            const spread = end ? 0 : (Math.random() - 0.5) * 2 * jitter;
            const qx = x0 + dx * t + nx * spread;
            const qy = y0 + dy * t + ny * spread;
            const qu = end ? 1.05 : 1.05 + (Math.random() - 0.5) * 0.24;
            effects.bolt(px, py, qx, qy, pu, color, width, 0.11, qu);
            effects.bolt(px, py, qx, qy, pu, core, width * 0.35, 0.09, qu);
            px = qx; py = qy; pu = qu;
          }
          effects.spark(x1, y1, 1.05, color, 4, 2.8);
        }
        break;
      }
      case 'beam': {
        const x = fx.x + Math.cos(fx.a) * fx.len, y = fx.y + Math.sin(fx.a) * fx.len;
        const color = this.toneOf(fx.o).color;
        effects.bolt(fx.x, fx.y, x, y, 1, color, 0.2, 0.3);
        effects.bolt(fx.x, fx.y, x, y, 1, 0xffffff, 0.07, 0.22);
        effects.spark(x, y, 1, color, 8, 4, fx.a);
        effects.flash(fx.x, fx.y, 1.2, color, 3.8, 0.18);
        break;
      }
      case 'boom': {
        const color = fx.o ? this.toneOf(fx.o).color : GEL_GLOW;
        effects.spark(fx.x, fx.y, 0.5, color, Math.min(28, Math.round(fx.r / 8)), 2 + fx.r * S);
        effects.chunk(fx.x, fx.y, 0.2, fx.o ? 0x6a5a4a : GEL, Math.min(12, Math.round(fx.r / 25)), 2.5);
        effects.flash(fx.x, fx.y, 1.4, fx.o ? FIRE : GEL_GLOW, 5.2, 0.24, 4 + fx.r * S * 1.8);
        break;
      }
      case 'cone':
        effects.spark(fx.x, fx.y, 0.9, fx.o ? this.toneOf(fx.o).color : GEL_GLOW, 10, 2 + fx.r * S * 2, fx.a);
        break;
      case 'heal':
        for (let i = 0; i < 6; i++) effects.ember(fx.x + (Math.random() - 0.5) * 90, fx.y + (Math.random() - 0.5) * 90, HEAL);
        break;
    }
  }

  private bossGlow(boss: Lerped | undefined) {
    const core = this.fixtures.core;
    if (core) this.effects.glow(core.x, core.y, 3.2, GEL_GLOW, core.power, 10);
    if (boss && Math.hypot(boss.x - this.bossTrail.x, boss.y - this.bossTrail.y) > 90) {
      this.bossTrail = { x: boss.x, y: boss.y };
      this.marks.push({ kind: 'splat', x: boss.x, y: boss.y, r: 140, a: boss.x + boss.y, color: 0x5a2b2e, age: 0, life: 6 });
    }
  }

  private drawAreas(snap: Snapshot, latest: Snapshot, players: PlayerSnap[], dt: number) {
    const circles = this.circles;
    for (const c of this.gallery) circles.add(c);
    for (const z of snap.z) {
      if (z[3] <= 0) continue;
      for (const c of zoneCircles(z, this.owner(z[4]))) circles.add(c);
      this.burn(z, dt);

      if (ZONE_KINDS[z[0]] === 'cog') loader(this.under, z[1], z[2], performance.now());
    }
    for (const t of snap.tg) circles.add(warningCircle(t, this.owner(t.o)));
    if (latest.q) {
      for (const c of questCircles(latest.q, players)) circles.add(c);
      const { gen, hunt } = latest.q;
      if (gen) this.overlay.bar(gen[0], gen[1], 1.3, 80, gen[2] / gen[3], css(OBJECTIVE));
      if (hunt) this.overlay.bar(hunt[0], hunt[1], 2.4, 80, hunt[2] / hunt[3], css(OBJECTIVE));
    }
    const mq = latest.mq;
    if (mq) {
      for (const c of mapQuestCircles(mq, players)) circles.add(c);
      if (mq.kind === 'destroy' && mq.phase === 'active') {
        for (const [x, y, , pct, done] of mq.points) if (!done) this.overlay.bar(x, y, 1.3, 70, pct, css(OBJECTIVE));
      }
      if (mq.path && mq.phase === 'active') this.drawRoute(mq.path);
    }
    if (latest.chest) {
      circles.add({ type: 'chest', x: latest.chest.x, y: latest.chest.y, r: 100, progress: latest.chest.hold });
      this.effects.glow(latest.chest.x, latest.chest.y, 1.6, 0xe0b04a, 2.2, 4.5);
    }
    if (latest.q?.phase === 'waiting') this.effects.glow(latest.q.x, latest.q.y, 1.6, 0xfff4d6, 2.6, 5);
    if (latest.boss) {
      const [x, y, r] = latest.boss.arena;
      circles.add({ type: 'arena', x, y, r: r + 40 });
    }
  }

  private drawRoute(path: [number, number][]) {
    const g = this.under;
    g.lineStyle(6, OBJECTIVE, 0.55);
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const ux = (bx - ax) / len, uy = (by - ay) / len;
      for (let along = 40; along < len; along += 110) {
        const x = ax + ux * along, y = ay + uy * along;
        g.lineBetween(x - ux * 26 - uy * 24, y - uy * 26 + ux * 24, x, y).lineBetween(x - ux * 26 + uy * 24, y - uy * 26 - ux * 24, x, y);
      }
    }
  }

  private muzzle(p: PlayerSnap, angle: number) {
    if (HEROES[p.h].range !== 'ranged' || p.h === 'tullo' || p.h === 'veskir') return;
    const x = p.x + Math.cos(angle) * 85, y = p.y + Math.sin(angle) * 85;
    this.effects.bolt(x, y, x + Math.cos(angle) * 45, y + Math.sin(angle) * 45, 1.05, MUZZLE, 0.16, 0.08);
    this.effects.spark(x, y, 1.05, MUZZLE, 4, 3.5, angle);
    this.effects.flash(x, y, 1.3, MUZZLE, 2.1, 0.08, 3.8);
  }

  private burn([kind, x, y, r]: Snapshot['z'][number], dt: number) {
    const name = ZONE_KINDS[kind];
    if (name !== 'fire' && name !== 'coal') return;
    for (let n = dt * r * 0.12; n > Math.random(); n--) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r * 0.85;
      this.effects.ember(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.random() < 0.3 ? 0xffd27a : 0xff7a1a);
    }
    this.effects.glow(x, y, 0.8, FIRE, 4, 3 + r * S * 2);
  }

  private levelUps(level: number, players: PlayerSnap[]) {
    if (this.level && level > this.level) {
      for (const p of players) if (p.ls === 0) this.marks.push({ kind: 'level', x: p.x, y: p.y, r: 190, a: 0, color: 0, age: 0, life: 0.8 });
    }
    this.level = level;
  }

  private enemyHud(enemies: Lerped[], latest: Snapshot) {
    for (const e of enemies) {
      const type = ENEMY_TYPES[e.kind];
      if (e.extra >= 100 || (type !== 'brute' && type !== 'nest' && type !== 'pod')) continue;
      const up = type === 'brute' ? this.horde.heightOf(type) + 0.35 : type === 'nest' ? 0.95 : 0.75;
      this.overlay.bar(e.x, e.y, up, 44, e.extra / 100, '#d0564a');
    }

    const growth = DIFFICULTY.story.hp * hpGrowth(latest.time / 60);
    for (const hit of this.horde.damage) {
      const lost = hit.lost * ENEMIES[hit.type].hp * growth;
      this.overlay.hurt(hit.x, hit.y, this.horde.heightOf(hit.type), lost, hit.id, hit.type === 'brute');
    }
    const boss = latest.boss && enemies.find((e) => e.kind === BOSS_TYPE);
    if (latest.boss && boss) {
      if (this.boss && latest.boss.hp < this.boss.hp) this.overlay.hurt(boss.x, boss.y, 3.6, this.boss.hp - latest.boss.hp, -1, true);
      this.boss = { hp: latest.boss.hp, x: boss.x, y: boss.y };
    } else this.boss = null;
  }

  private drawPlayers(players: PlayerSnap[], latest: Snapshot, time: number, dt: number) {
    const seen = new Set<number>();
    for (const p of players) {
      seen.add(p.id);
      let held = this.heroes.get(p.id);
      if (held && held.view.hero !== p.h) {
        held.view.destroy();
        held = undefined;
      }
      if (!held) {
        held = { view: new HeroView(p.h, p, p.id === this.deps.you()), x: p.x, y: p.y, dashing: p.dsh, aim: p.aim };
        this.stage.scene.add(held.view.root);
        this.heroes.set(p.id, held);
      }
      const mine = p.id === this.deps.you();

      const helpTarget = nearestDowned(p, players);
      held.view.update(p, dt, mine && this.controls.aim === 'manual' ? this.cursorAngle : null, latest.ph === 'won', { helping: !!helpTarget, helpTarget });

      const moved = Math.hypot(p.x - held.x, p.y - held.y);
      if (p.dsh && !held.dashing && p.ls === 0) {
        const a = moved > 1 ? Math.atan2(p.y - held.y, p.x - held.x) : p.aim;
        this.marks.push({ kind: 'dodge', x: p.x, y: p.y, r: 0, a, color: slotColor(p.c), age: 0, life: 0.3 });
      }
      held.dashing = p.dsh;
      held.x = p.x;
      held.y = p.y;
      if (p.ls === 2) continue;

      const tone = this.toneOf(p.id);
      const own = slotColor(p.c);
      const owner = this.owner(p.id);
      this.circles.owner(p.x, p.y, own, mine);

      if (p.aura) this.circles.add({ type: 'damage', x: p.x, y: p.y, r: p.aura, bare: true, alpha: 0.5, ...(mine ? {} : { seat: own }) });
      for (const c of auraCircles(p, owner)) this.circles.add(c);
      const reach = mine ? latest.me?.pick : undefined;
      if (reach && p.ls === 0) {
        const flying = latest.pk.some(([, , x, y]) => (x - p.x) ** 2 + (y - p.y) ** 2 < reach * reach * 2.25);
        this.circles.add({ type: 'pickup', x: p.x, y: p.y, r: reach, progress: flying ? 1 : 0, alpha: 0.6 });
      }

      if (p.ev && p.ls === 0) {
        for (let i = 0; i < 3; i++) {
          const at = time / 420 + (i * Math.PI * 2) / 3;
          this.over.fillStyle(EVOLVED, 0.9 * tone.strength).fillCircle(p.x + Math.cos(at) * 74, p.y + Math.sin(at) * 74, 8);
        }
      }

      if (mine) this.over.lineStyle(4, own, 0.5).strokeCircle(p.x, p.y, 58);
      const up = HEAD[p.h] ?? 2.15;
      if (p.ls === 1) {
        this.circles.add(reviveCircle(p));
        plus(this.over, p.x, p.y - 100, 40, HEAL, 1);
      } else {
        held.aim = mine && this.controls.aim === 'manual' ? this.cursorAngle : easeAngle(held.aim, p.aim, dt, 18);
        const a = held.aim, tip = 108;
        this.over.fillStyle(own, mine ? 0.95 : 0.35).fillTriangle(
          p.x + Math.cos(a) * (tip + 28), p.y + Math.sin(a) * (tip + 28),
          p.x + Math.cos(a + 0.13) * tip, p.y + Math.sin(a + 0.13) * tip,
          p.x + Math.cos(a - 0.13) * tip, p.y + Math.sin(a - 0.13) * tip,
        );
      }
      this.overlay.hero({
        id: p.id, x: p.x, y: p.y, up: p.ls === 1 ? 1.4 : up, mine,
        name: p.n, color: css(own),
        hp: p.hp / p.mhp, hpColor: css(p.hp / p.mhp < 0.3 ? HAZARD : HEAL), shield: p.sh / p.mhp,
        status: p.ls === 1 ? (p.rv > 0 ? 'Reviving' : `Down ${Math.ceil(p.lt)}`) : p.away ? 'Away' : '',
      });
      if (latest.boss?.mark === p.id) {
        const r = 90 + 12 * Math.sin(time / 90);
        this.over.lineStyle(10, HAZARD, 1).strokeCircle(p.x, p.y, r);
        this.over.lineBetween(p.x - r - 30, p.y, p.x - r + 30, p.y).lineBetween(p.x + r - 30, p.y, p.x + r + 30, p.y);
        this.over.lineBetween(p.x, p.y - r - 30, p.x, p.y - r + 30).lineBetween(p.x, p.y + r - 30, p.x, p.y + r + 30);
      }
    }
    for (const [id, h] of this.heroes) {
      if (seen.has(id)) continue;
      h.view.destroy();
      this.heroes.delete(id);
    }
  }

  private groan(dt: number, enemies: Lerped[]) {
    this.groanIn -= dt;
    if (this.groanIn > 0) return;
    this.groanIn = GROAN_EVERY * (0.5 + Math.random());
    if (enemies.some((e) => this.stage.sees(e.x, e.y, 0))) this.deps.sound('zombie_groan');
  }
}
