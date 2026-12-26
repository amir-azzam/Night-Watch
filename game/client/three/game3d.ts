// The 3D renderer: reads the interpolated world each frame and draws it with Three.js. The DOM
// HUD, menus and cards sit over it.
import * as THREE from 'three';
import { ENEMIES } from '../../shared/data/enemies';
import { HEROES } from '../../shared/data/heroes';
import { DIFFICULTY, hpGrowth } from '../../shared/data/rules';
import { ZONE_KINDS, type Fx, type PlayerSnap, type Snapshot } from '../../shared/protocol';
import { ENEMY_TYPES, type AimMode, type EnemyTypeId } from '../../shared/types';
import { easeAngle } from '../anim/direction';
import { Controls, ShotWatch, arrows, type GameDeps, type Renderer } from '../controls';
import { drawFx, fxLife, loader, plus, type LiveFx } from '../draw/world';
import type { Lerped } from '../interp';
import { HAZARD, HEAL, OBJECTIVE, css, slotColor, toneFor, type Tone } from '../palette';
import { Fixtures } from './boss';
import { auraCircles, mapQuestCircles, pulseCircle, questCircles, reviveCircle, warningCircle, zoneCircles, type Circle, type Owner } from './circleMap';
import { Circles } from './circles';
import { HeroView } from './heroes';
import { Horde } from './horde';
import { Objects, Pickups, Projectiles } from './items';
import { MapScene } from './map';
import { Overlay } from './overlay';
import { Painter } from './painter';
import { S, Stage } from './stage';

const EVOLVED = 0xedc264;
/** A one off pulse stays this long, and a teammate's are thinned to this many at once. */
const PULSE_SECONDS = 0.45;
const ALLY_PULSES = 12;
const GROAN_EVERY = 5; // seconds, on average
/** While the boss stands within reach the camera leans toward her, a little. */
const BOSS_LOOK = { shift: 0.15, max: 120, within: 1200, rate: 5 };
const NEST = ENEMY_TYPES.indexOf('nest'), POD = ENEMY_TYPES.indexOf('pod'), BOSS_TYPE = ENEMY_TYPES.indexOf('hive_mother');
const SPLAT: Record<EnemyTypeId, [color: number, radius: number]> = {
  shambler: [0x4f7a2a, 40], runner: [0x6a7a2a, 36], spitter: [0x8fd030, 46], bloater: [0x9aa030, 90],
  brute: [0x3f6a30, 100], nest: [0x7a4660, 100], hive_mother: [0x6d4560, 260], pod: [0x8a6a3a, 0],
};
const HEAD: Record<string, number> = { brontel: 2.35, dorrum: 2.4, veskir: 2.25, tullo: 2.0, torven: 2.2, ombru: 2.25 };

/** Something drawn for a moment that the snapshot does not carry. */
interface Mark { kind: 'splat' | 'level' | 'dodge'; x: number; y: number; r: number; a: number; color: number; age: number; life: number }

export class Renderer3D implements Renderer {
  private stage: Stage;
  private map: MapScene;
  private under = new Painter(0.045, true, 1);
  private over = new Painter(0.07, false, 10);
  private circles: Circles;
  private owners = new Map<number, Owner>();
  private allyPulses: number[] = [];
  /** Circles drawn on top of the game's own, for the screenshot script to show every type. */
  readonly gallery: Circle[] = [];
  private overlay: Overlay;
  private horde: Horde;
  private fixtures: Fixtures;
  private pickups: Pickups;
  private projectiles: Projectiles;
  private objects: Objects;
  private controls: Controls;
  private watch: ShotWatch;
  private heroes = new Map<number, { view: HeroView; x: number; y: number; dashing: boolean; aim: number }>();
  private flashes: { mesh: THREE.Mesh; age: number }[] = [];
  private fx: LiveFx[] = [];
  private pendingFx: Fx[] = [];
  private marks: Mark[] = [];
  private level = 0;
  private boss: { hp: number; x: number; y: number } | null = null;
  private lean = { x: 0, y: 0 };
  private pointer = { x: 0, y: 0 };
  private cursor = { x: 0, y: 0 };
  private cursorAngle = 0;
  private groanIn = GROAN_EVERY;
  private last = performance.now();
  private fps = 60;
  private toneOf: (owner: number) => Tone = () => ({ color: slotColor(0), strength: 1 });
  private at = { x: 0, y: 0 };
  /** Milliseconds between frames and spent inside each, newest last, for the performance probe. */
  readonly timing = { frame: [] as number[], work: [] as number[] };

  constructor(private deps: GameDeps, parent: HTMLElement) {
    this.stage = new Stage(parent);
    this.map = new MapScene(this.stage.scene);
    this.stage.scene.add(this.under.mesh, this.over.mesh);
    this.overlay = new Overlay(parent, this.stage);
    this.circles = new Circles(this.stage.scene);
    this.horde = new Horde(this.stage.scene, (name) => deps.sound(name));
    this.fixtures = new Fixtures(this.stage.scene);
    this.pickups = new Pickups(this.stage.scene);
    this.projectiles = new Projectiles(this.stage.scene);
    this.objects = new Objects(this.stage.scene);
    this.controls = new Controls(deps);
    this.watch = new ShotWatch(deps, (p, angle) => {
      this.heroes.get(p.id)?.view.fire(angle);
      this.muzzle(p, angle);
    }, (owner, angle) => this.heroes.get(owner)?.view.cast(angle));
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
    this.watch.reset();
    for (const h of this.heroes.values()) h.view.destroy();
    this.heroes.clear();
    this.fx = [];
    this.pendingFx = [];
    this.marks = [];
    this.level = 0;
    this.boss = null;
    this.lean = { x: 0, y: 0 };
    this.horde.clear();
    this.fixtures.clear();
    this.pickups.clear();
    this.projectiles.clear();
    this.objects.update(null);
    this.overlay.clear();
    this.circles.clear();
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

    if (this.map.show(latest.map)) this.stage.setLook(latest.map);
    const drawn = this.controls.players(now, dt, latest, players);
    const me = drawn.find((p) => p.id === you);
    const focus = me && me.ls !== 2 ? me : (drawn.find((p) => p.ls === 0) ?? me ?? drawn[0]);
    const boss = latest.boss ? enemies.find((e) => e.kind === BOSS_TYPE) : undefined;
    if (focus) this.look(focus, boss, dt);
    this.map.reveal(drawn.filter((p) => p.ls === 0));

    this.stage.ground(this.pointer.x, this.pointer.y, this.cursor);
    this.cursorAngle = me ? Math.atan2(this.cursor.y - me.y, this.cursor.x - me.x) : 0;
    this.controls.send(elapsed, this.cursor);

    this.under.begin();
    this.over.begin();
    this.overlay.begin();
    this.toneOf = toneFor(latest.ps, you);
    this.owners = new Map(latest.ps.map((p) => [p.id, { hero: p.h, you: p.id === you, seat: slotColor(p.c) }]));
    this.circles.begin(now / 1000);
    // Player effects go down first and warnings go over them.
    this.drawMarks(dt);
    this.stepFx(dt, now);
    this.drawAreas(snap, latest, drawn);
    this.objects.update(latest);
    this.pickups.update(latest.pk, drawn, this.under, dt);
    this.levelUps(latest.team.level, drawn);

    this.horde.update(enemies, drawn, snap.tg, focus, dt);
    for (const d of this.horde.deaths) this.splat(d.x, d.y, d.type);
    this.fixtures.update(enemies, latest.boss, drawn, NEST, POD, BOSS_TYPE, dt);
    this.enemyHud(enemies, latest);
    this.drawPlayers(drawn, latest, now, dt);
    this.projectiles.update(projectiles, this.toneOf, this.under, dt);
    this.stepFlashes(dt);
    this.overlay.drawNumbers(dt);
    this.under.end();
    this.over.end();
    this.circles.commit();
    this.groan(dt, enemies);

    this.stage.render();
    this.pointers(latest, focus);
    const { frame, work } = this.timing;
    frame.push(elapsed);
    work.push(performance.now() - now);
    if (frame.length > 3600) { frame.shift(); work.shift(); }
  }

  /** Follows your hero, and leans toward the boss so the HUD does not sit over it. */
  private look(at: { x: number; y: number }, boss: Lerped | undefined, dt: number) {
    const to = { x: 0, y: 0 };
    const away = boss ? Math.hypot(boss.x - at.x, boss.y - at.y) : Infinity;
    if (boss && away < BOSS_LOOK.within) {
      const share = Math.min(BOSS_LOOK.shift, BOSS_LOOK.max / Math.max(1, away));
      to.x = (boss.x - at.x) * share;
      to.y = (boss.y - at.y) * share;
    }
    const k = 1 - Math.exp(-BOSS_LOOK.rate * dt);
    this.lean.x += (to.x - this.lean.x) * k;
    this.lean.y += (to.y - this.lean.y) * k;
    this.stage.follow(at.x + this.lean.x, at.y + this.lean.y, dt);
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
    this.marks = this.marks.filter((m) => {
      m.age += dt;
      if (m.age >= m.life) return false;
      const k = m.age / m.life;
      if (m.kind === 'splat') {
        const alpha = 0.55 * Math.min(1, (m.life - m.age) / 2.5);
        g.fillStyle(m.color, alpha).fillCircle(m.x, m.y, m.r * 0.7);
        for (let i = 0; i < 4; i++) {
          const a = m.a + i * 1.7;
          g.fillCircle(m.x + Math.cos(a) * m.r * 0.75, m.y + Math.sin(a) * m.r * 0.75, m.r * (0.18 + (i % 3) * 0.08));
        }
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
  }

  private owner(id: number): Owner | null {
    return this.owners.get(id) ?? null;
  }

  /** One off effects: a pulse of the same circle language, or a chain of lightning. */
  private stepFx(dt: number, now: number) {
    this.allyPulses = this.allyPulses.filter((at) => now - at < 250);
    for (const fx of this.pendingFx) {
      const owner = 'o' in fx ? this.owner(fx.o) : null;
      const ally = owner !== null && !owner.you;
      if (ally && this.allyPulses.length >= ALLY_PULSES) continue;
      if (ally) this.allyPulses.push(now);
      const life = fx.k === 'chain' || fx.k === 'nova' ? fxLife(fx) : Math.max(fxLife(fx), PULSE_SECONDS);
      if (this.fx.length < 250) this.fx.push({ fx, age: 0, life });
      if (fx.k === 'nova') this.stage.shake(0.7, 0.35);
    }
    this.pendingFx = [];
    for (const live of this.fx) live.age += dt;
    this.fx = this.fx.filter((live) => live.age < live.life);
    const x = this.stage.target.x / S, y = this.stage.target.z / S;
    const lines = this.fx.filter((live) => live.fx.k === 'chain' || live.fx.k === 'nova');
    drawFx(this.under, this.over, lines, this.toneOf, { x: x - 3000, y: y - 3000, width: 6000, height: 6000 });
    for (const { fx, age, life } of this.fx) {
      const circle = pulseCircle(fx, 'o' in fx ? this.owner(fx.o) : null);
      if (circle) this.circles.add({ ...circle, pulse: age / life });
    }
  }

  /** Everything that stays on the ground for a while: zones, warnings, quests, the chest, the arena. */
  private drawAreas(snap: Snapshot, latest: Snapshot, players: PlayerSnap[]) {
    const circles = this.circles;
    for (const c of this.gallery) circles.add(c);
    for (const z of snap.z) {
      if (z[3] <= 0) continue;
      for (const c of zoneCircles(z, this.owner(z[4]))) circles.add(c);
      // The loader that Tullo leaves behind is a machine, not only an area.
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
    if (latest.chest) circles.add({ type: 'chest', x: latest.chest.x, y: latest.chest.y, r: 100, progress: latest.chest.hold });
    if (latest.boss) {
      const [x, y, r] = latest.boss.arena;
      circles.add({ type: 'arena', x, y, r: r + 40 });
    }
  }

  /** Arrow heads along the way the escort car will roll. */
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
    let flash = this.flashes.find((f) => f.age >= 1);
    if (!flash) {
      if (this.flashes.length >= 12) return;
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      this.stage.scene.add(mesh);
      this.flashes.push((flash = { mesh, age: 0 }));
    }
    flash.age = 0;
    flash.mesh.position.set((p.x + Math.cos(angle) * 90) * S, 1.05, (p.y + Math.sin(angle) * 90) * S);
    flash.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
  }

  private stepFlashes(dt: number) {
    for (const f of this.flashes) {
      f.age += dt / 0.07;
      f.mesh.visible = f.age < 1;
      f.mesh.scale.setScalar(0.6 + f.age);
    }
  }

  private levelUps(level: number, players: PlayerSnap[]) {
    if (this.level && level > this.level) {
      for (const p of players) if (p.ls === 0) this.marks.push({ kind: 'level', x: p.x, y: p.y, r: 190, a: 0, color: 0, age: 0, life: 0.8 });
    }
    this.level = level;
  }

  /** Health bars of the big ones, and the damage numbers. */
  private enemyHud(enemies: Lerped[], latest: Snapshot) {
    for (const e of enemies) {
      const type = ENEMY_TYPES[e.kind];
      if (e.extra >= 100 || (type !== 'brute' && type !== 'nest' && type !== 'pod')) continue;
      const up = type === 'brute' ? this.horde.heightOf(type) + 0.35 : type === 'nest' ? 0.95 : 0.75;
      this.overlay.bar(e.x, e.y, up, 44, e.extra / 100, '#d0564a');
    }
    // The snapshot has health as a percentage, so a number is worked out from the kind's base
    // health. It is close, not exact. The boss's own health is exact.
    const growth = DIFFICULTY.story.hp * hpGrowth(latest.time / 60);
    for (const hit of this.horde.damage) {
      const lost = hit.lost * ENEMIES[hit.type].hp * growth;
      this.overlay.hurt(hit.x, hit.y, this.horde.heightOf(hit.type), lost, Math.round(hit.x * 7 + hit.y * 13), hit.type === 'brute');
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
      held.view.update(p, dt, mine && this.controls.aim === 'manual' ? this.cursorAngle : null);
      // Streaks behind a hero the moment a dodge or a dash starts.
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
      // The aura weapon: the teeth of a damage circle, faint, with no fill.
      if (p.aura) this.circles.add({ type: 'damage', x: p.x, y: p.y, r: p.aura, bare: true, alpha: 0.5, ...(mine ? {} : { seat: own }) });
      for (const c of auraCircles(p, owner)) this.circles.add(c);
      const reach = mine ? latest.me?.pick : undefined;
      if (reach && p.ls === 0) {
        const flying = latest.pk.some(([, , x, y]) => (x - p.x) ** 2 + (y - p.y) ** 2 < reach * reach * 2.25);
        this.circles.add({ type: 'pickup', x: p.x, y: p.y, r: reach, progress: flying ? 1 : 0, alpha: 0.6 });
      }
      // An evolved weapon stays marked while its owner walks: gold sparks circle their feet.
      if (p.ev && p.ls === 0) {
        for (let i = 0; i < 3; i++) {
          const at = time / 420 + (i * Math.PI * 2) / 3;
          this.over.fillStyle(EVOLVED, 0.9 * tone.strength).fillCircle(p.x + Math.cos(at) * 74, p.y + Math.sin(at) * 74, 8);
        }
      }
      // In a crowd the ring on the ground is covered, so yours is traced again over everything.
      if (mine) this.over.lineStyle(4, own, 0.5).strokeCircle(p.x, p.y, 58);
      const up = HEAD[p.h] ?? 2.15;
      if (p.ls === 1) {
        // Helping is green: stand inside the segmented ring to revive.
        this.circles.add(reviveCircle(p));
        plus(this.over, p.x, p.y - 100, 40, HEAL, 1);
        this.overlay.text(p.x, p.y, 1.1, p.rv > 0 ? 'Reviving' : `Down ${Math.ceil(p.lt)}`);
      } else {
        // Your own manual aim is where the mouse is now, not where the server last had it.
        held.aim = mine && this.controls.aim === 'manual' ? this.cursorAngle : easeAngle(held.aim, p.aim, dt, 18);
        const a = held.aim, tip = 108;
        this.over.fillStyle(own, mine ? 0.95 : 0.35).fillTriangle(
          p.x + Math.cos(a) * (tip + 28), p.y + Math.sin(a) * (tip + 28),
          p.x + Math.cos(a + 0.13) * tip, p.y + Math.sin(a + 0.13) * tip,
          p.x + Math.cos(a - 0.13) * tip, p.y + Math.sin(a - 0.13) * tip,
        );
        if (p.away) this.overlay.text(p.x, p.y, 1.1, 'Away');
      }
      this.overlay.bar(p.x, p.y, up, 56, p.hp / p.mhp, css(p.hp / p.mhp < 0.3 ? HAZARD : HEAL));
      if (p.sh > 0) this.overlay.bar(p.x, p.y, up, 56, p.sh / p.mhp, '#9cc7ff', 7, 3);
      this.overlay.text(p.x, p.y, up, p.n, css(own), 11);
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
