// The Phaser scene: reads the interpolated world each frame and draws it, and reads the controls.
import Phaser from 'phaser';
import { MAPS, MAP_SIZE, VIEW_HALF_H, VIEW_HALF_W } from '../../shared/data/map';
import { REVIVE_RADIUS } from '../../shared/data/rules';
import { HERO_IDS } from '../../shared/data/heroIds';
import { DODGE_BIT, slotBit } from '../../shared/data/abilityBar';
import { PICKUP_KINDS, PROJ_KINDS, PROJ_STRIDE, type Fx, type PlayerSnap, type Snapshot } from '../../shared/protocol';
import { AIM_MODES, ENEMY_TYPES, type AimMode } from '../../shared/types';
import { dirOf, easeAngle } from '../anim/direction';
import { Predictor } from '../predict';
import { EnemyAnimator } from '../anim/enemyAnim';
import { HeroAnimator, HERO_HEIGHT } from '../anim/heroAnim';
import { HERO_ANIM } from '../anim/profiles';
import { FxLayer, createStripAnims, loadStrips, stripKey } from '../anim/fx';
import { PickupLayer } from '../anim/pickups';
import { ROBOT_ID, createSheetAnims, evolvedId, loadSheets, sheetKey, type Sheets } from '../anim/sheets';
import { SHOT_SOUND, castSound, type Sfx } from '../audio/cues';
import { MapLayer } from '../draw/map';
import { drawMapQuest, drawQuest, mapQuestPoints, questPoints } from '../draw/quest';
import { drawAura, drawFx, drawTelegraphs, drawZones, fxLife, plus, type LiveFx } from '../draw/world';
import type { Interpolator, Lerped } from '../interp';
import type { Net } from '../net';
import { placeMarker, type Box } from '../markers';
import { HAZARD, HEAL, slotColor, toneFor, type Tone } from '../palette';
import { changeSettings, settings } from '../settings';
import { buildTextures } from '../textures';

export interface Arrow { x: number; y: number; angle: number; kind: 'mate' | 'loot' | 'goal' }

export interface GameDeps {
  net: Net;
  interp: Interpolator;
  you: () => number;
  sheets: Sheets;
  onFrame: (info: { arrows: Arrow[]; fps: number; entities: number }) => void;
  /** The parts of the screen the HUD covers. */
  hudBoxes: () => Box[];
  sound: (name: Sfx, loudness?: number) => void;
}

const CAST_KEYS: Record<string, number> = { KeyQ: 0, KeyE: 1, KeyF: 2, KeyR: 3 };
const TRAIL_UNITS = 100;
const EVOLVED = 0xedc264; // the gold of the evolution card
const GROAN_EVERY = 5; // seconds, on average
/** While the boss stands the camera leans toward her: this share of the way, up to these limits. */
const BOSS_LOOK = 0.4;
const BOSS_LOOK_MAX = { x: 180, up: 200, down: 120 };
const BOSS_HEAD = 150; // her head is drawn this far above her position

interface PlayerView {
  anim: HeroAnimator;
  name: Phaser.GameObjects.Text;
  note: Phaser.GameObjects.Text;
  aim: number; // the pointer as drawn, easing toward the real one
  dashing: boolean;
  x: number; y: number; // last drawn, to tell which way a dash goes
  evolved: boolean;
}

/** Keeps one display object per id, and hides the ones that stopped being mentioned. */
class Pool {
  private live = new Map<number, Phaser.GameObjects.Image>();
  private spare: Phaser.GameObjects.Image[] = [];
  private used = new Set<number>();

  constructor(private scene: Phaser.Scene, private depth: number) {}

  get(id: number, key: string) {
    let img = this.live.get(id);
    if (!img) {
      img = this.spare.pop() ?? this.scene.add.image(0, 0, key).setDepth(this.depth);
      img.setTexture(key).setVisible(true).setScale(1).setRotation(0).clearTint().setAlpha(1).setFlip(false, false);
      this.live.set(id, img);
    }
    this.used.add(id);
    return img;
  }

  sweep() {
    for (const [id, img] of this.live) {
      if (this.used.has(id)) continue;
      img.setVisible(false);
      this.spare.push(img);
      this.live.delete(id);
    }
    this.used.clear();
  }
}

export class GameScene extends Phaser.Scene {
  private deps!: GameDeps;
  private zombies!: EnemyAnimator;
  private shotIds = new Set<number>();
  private muzzleCount = 0;
  private shots!: Pool;
  private effects!: FxLayer;
  private pickups!: PickupLayer;
  private level = 0; // the team level last seen, so a level up can burst
  private crate!: Phaser.GameObjects.Sprite; // the quest crate
  private chest!: Phaser.GameObjects.Sprite; // the item chest
  private under!: Phaser.GameObjects.Graphics;
  private over!: Phaser.GameObjects.Graphics;
  private views = new Map<number, PlayerView>();
  private fx: LiveFx[] = [];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private aim: AimMode = settings.aim;
  private casts = 0; // ability keys pressed since the last input message
  private toneOf: (owner: number) => Tone = () => ({ color: slotColor(0), strength: 1 });
  private trails = new Map<number, { path: { x: number; y: number }[]; angle: number; flashUntil: number }>(); // boomerang id
  private seats = new Map<number, number>(); // player id to colour slot
  private groanIn = GROAN_EVERY;
  private seq = 0;
  private sendIn = 0;
  private predictor = new Predictor();
  private predictedFrom: Snapshot | null = null; // the last snapshot the prediction took in
  private sentAt = new Map<number, number>(); // input number to when it was sent
  private sentMove = '';
  private facing = { x: 1, y: 0 };
  private wantsDodge = false;
  private dodgedAt = -1e9;
  private cursorAngle = 0;
  private lean = { x: 0, y: 0 }; // how far the camera sits from your hero, toward the boss
  private entityCount = 0;
  private ready = false;
  private mapLayer!: MapLayer;
  private pendingFx: Fx[] = [];

  constructor() {
    super('game');
  }

  init(deps: GameDeps) {
    this.deps = deps;
  }

  preload() {
    for (const id of HERO_IDS) this.load.image(`h_${id}`, `art/${id}.png`);
    loadSheets(this, this.deps.sheets);
    loadStrips(this);
  }

  create() {
    buildTextures(this);
    createSheetAnims(this, this.deps.sheets);
    createStripAnims(this);
    this.mapLayer = new MapLayer(this);
    this.under = this.add.graphics().setDepth(3);
    this.over = this.add.graphics().setDepth(20);
    this.effects = new FxLayer(this);
    this.pickups = new PickupLayer(this);
    this.zombies = new EnemyAnimator(this, this.deps.sheets, this.effects, (name) => this.deps.sound(name));
    this.shots = new Pool(this, 15);
    this.crate = this.add.sprite(0, 0, stripKey('quest_crate')).setScale(1.9).setVisible(false).play(stripKey('quest_crate'));
    this.chest = this.add.sprite(0, 0, stripKey('chest')).setScale(1.9).setVisible(false).play(stripKey('chest'));
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,LEFT,DOWN,RIGHT,G', false) as Record<string, Phaser.Input.Keyboard.Key>;
    this.cameras.main.setBackgroundColor('#101214');
    this.cameras.main.centerOn(MAP_SIZE / 2, MAP_SIZE / 2);
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyC') {
        this.aim = AIM_MODES[(AIM_MODES.indexOf(this.aim) + 1) % AIM_MODES.length];
        changeSettings({ aim: this.aim });
      }
      if (e.code === 'Space') {
        this.wantsDodge = true;
        e.preventDefault();
      }
      const slot = CAST_KEYS[e.code];
      if (slot !== undefined) {
        this.casts |= slotBit(slot);
        e.preventDefault();
      }
    });
    this.ready = true;
  }

  get aimMode() {
    return this.aim;
  }

  set aimMode(mode: AimMode) {
    this.aim = mode;
  }

  addFx(list: Fx[]) {
    this.pendingFx.push(...list);
    // A hidden tab stops drawing but keeps receiving, so keep only the newest.
    if (this.pendingFx.length > 200) this.pendingFx.splice(0, this.pendingFx.length - 200);
    // A melee signature weapon shows itself as a swing centred on its owner.
    for (const f of list) {
      if (f.k === 'cone') {
        this.deps?.sound('shot_cannon', this.loudness(f.o));
        this.fired(f.x, f.y, f.a, (h) => 'cone' in HERO_ANIM[h].fire);
      } else if (f.k === 'ring') {
        this.fired(f.x, f.y, 0, (h) => 'ring' in HERO_ANIM[h].fire);
      } else if (f.k === 'chain') this.deps?.sound('shot_magic', this.loudness(f.o));
      else if (f.k === 'beam') this.deps?.sound('shot_bow', this.loudness(f.o));
      else if (f.k === 'cast') {
        this.deps?.sound(castSound(f), this.loudness(f.o));
        this.views.get(f.o)?.anim.fire(f.a);
      }
    }
  }

  /** Allies are heard more quietly than you. */
  private loudness(owner: number) {
    return owner === this.deps.you() ? 1 : 0.5;
  }

  /** New projectiles next to a hero mean that hero's weapon just fired. */
  watchShots(snap: NonNullable<Interpolator['latest']>) {
    if (!this.ready) return;
    const seen = new Set<number>();
    for (let i = 0; i < snap.pr.length; i += PROJ_STRIDE) {
      const id = snap.pr[i];
      seen.add(id);
      if (id < 0 || this.shotIds.has(id)) continue;
      const kind = PROJ_KINDS[snap.pr[i + 1]];
      const sound = SHOT_SOUND[kind];
      if (sound) this.deps.sound(sound, this.loudness(snap.pr[i + 6]));
      this.fired(snap.pr[i + 2], snap.pr[i + 3], snap.pr[i + 4], (h) => {
        const signal = HERO_ANIM[h].fire;
        return 'proj' in signal && signal.proj === kind;
      });
    }
    this.shotIds = seen;
  }

  private fired(x: number, y: number, angle: number, matches: (hero: PlayerSnap['h']) => boolean) {
    for (const p of this.deps?.interp.latest?.ps ?? []) {
      if (p.ls !== 0 || !matches(p.h) || Math.hypot(p.x - x, p.y - y) > 220) continue;
      this.views.get(p.id)?.anim.fire(angle);
      this.muzzleFlash(p, angle);
      this.muzzleCount++;
      return;
    }
  }

  private muzzleFlash(p: PlayerSnap, angle: number) {
    const m = HERO_ANIM[p.h].muzzle;
    if (!m || !this.effects) return;
    this.effects.play('muzzle_flash', p.x + Math.cos(angle) * m.reach, p.y - 20 + Math.sin(angle) * m.reach, {
      angle, scale: m.size / 34, alpha: p.id === this.deps.you() ? 1 : 0.45,
    });
  }

  /** What the screenshot check reads (only exposed with ?debug=1). */
  animReport() {
    return {
      sheets: [...this.deps.sheets.keys()],
      ...this.zombies.counts,
      played: [...this.zombies.played],
      zombiesOnScreen: this.zombies.countIn(this.cameras.main.worldView),
      // Where the other heroes are relative to you, in world units.
      others: (this.deps.interp.latest?.ps ?? []).filter((p) => p.id !== this.deps.you()).map((p) => {
        const me = this.deps.interp.latest!.ps.find((o) => o.id === this.deps.you())!;
        return { dx: p.x - me.x, dy: p.y - me.y };
      }),
      shots: this.muzzleCount,
      effects: { ...this.effects.counts },
      heroes: [...this.views.values()].map((v) => ({
        state: v.anim.state,
        dir: v.anim.dir,
        flip: v.anim.sprite.flipX,
        frame: v.anim.sprite.anims.getName() || 'procedural',
        rot: Math.round(v.anim.sprite.rotation * 1000) / 1000,
        sy: Math.round(v.anim.sprite.scaleY * 1000) / 1000,
      })),
    };
  }

  reset() {
    this.predictor.reset();
    this.predictedFrom = null;
    this.sentAt.clear();
    this.wantsDodge = false;
    this.aim = settings.aim;
    this.casts = 0;
    this.trails.clear();
    this.fx = [];
    this.pendingFx = [];
    this.shotIds.clear();
    for (const v of this.views.values()) {
      v.anim.destroy();
      v.name.destroy();
      v.note.destroy();
    }
    this.views.clear();
    if (!this.ready) return;
    this.under.clear();
    this.over.clear();
    this.zombies.clear();
    this.shots.sweep();
    this.pickups.clear();
    this.crate?.setVisible(false);
    this.chest?.setVisible(false);
    this.effects.clear();
    this.level = 0;
    this.lean = { x: 0, y: 0 };
  }

  update(time: number, deltaMs: number) {
    const dt = Math.min(0.05, deltaMs / 1000);
    const zoom = Math.max(this.scale.width / (VIEW_HALF_W * 2), this.scale.height / (VIEW_HALF_H * 2));
    const cam = this.cameras.main;
    cam.setZoom(zoom);

    const world = this.deps.interp.sample(performance.now());
    if (!world) return;
    const { snap, enemies, projectiles, players } = world;
    const latest = this.deps.interp.latest!;
    const you = this.deps.you();

    const move = {
      x: Number(this.keys.D.isDown || this.keys.RIGHT.isDown) - Number(this.keys.A.isDown || this.keys.LEFT.isDown),
      y: Number(this.keys.S.isDown || this.keys.DOWN.isDown) - Number(this.keys.W.isDown || this.keys.UP.isDown),
    };
    const fighting = latest.ph === 'running' || latest.ph === 'boss';
    this.mapLayer.show(latest.map);
    const now = performance.now();
    if (move.x || move.y) {
      const len = Math.hypot(move.x, move.y);
      this.facing = { x: move.x / len, y: move.y / len };
    }
    this.dodge(now, latest, move, fighting);
    const mine = this.predict(now, latest, move, fighting ? dt : 0);
    const drawn = players.map((p) => (p.id === you && mine ? { ...p, x: mine.x, y: mine.y } : p));

    const me = drawn.find((p) => p.id === you);
    const focus = me && me.ls !== 2 ? me : (drawn.find((p) => p.ls === 0) ?? me ?? drawn[0]);
    const boss = latest.boss ? enemies.find((e) => ENEMY_TYPES[e.kind] === 'hive_mother') : undefined;
    if (focus) this.look(cam, focus, boss, dt);
    this.mapLayer.reveal(me && me.ls !== 2 ? me : undefined);

    this.sendInput(deltaMs, me, move);

    this.under.clear();
    this.over.clear();
    this.toneOf = toneFor(latest.ps, you);
    this.seats = new Map(latest.ps.map((p) => [p.id, p.c % 4]));
    // Player effects go down first and warnings go over them.
    this.stepFx(dt);
    drawZones(this.under, snap.z, this.toneOf, time);
    drawTelegraphs(this.under, snap.tg, this.toneOf, time);
    if (latest.q) drawQuest(this.under, this.over, latest.q, time);
    if (latest.mq) drawMapQuest(this.under, this.over, latest.mq, time);
    this.drawCrates(latest, time);
    if (latest.boss) this.drawArena(latest.boss.arena, time);
    this.pickups.update(latest.pk, drawn, this.under, dt);
    this.levelUps(latest.team.level, drawn);
    this.zombies.update(enemies, drawn, latest.boss, snap.tg, focus, dt);
    this.drawEnemyBars(enemies);
    this.drawPlayers(drawn, latest, time, dt);
    this.drawProjectiles(projectiles, time);
    this.groan(dt);

    this.entityCount = enemies.length + projectiles.length + latest.pk.length;
    this.deps.onFrame({ arrows: focus ? this.arrows(latest, { x: focus.x + this.lean.x, y: focus.y + this.lean.y }, zoom) : [], fps: this.game.loop.actualFps, entities: this.entityCount });
  }

  /** Follows your hero, and leans toward the boss so the HUD does not sit over her. */
  private look(cam: Phaser.Cameras.Scene2D.Camera, at: { x: number; y: number }, boss: Lerped | undefined, dt: number) {
    const { x, up, down } = BOSS_LOOK_MAX;
    const to = boss
      ? {
        x: Phaser.Math.Clamp((boss.x - at.x) * BOSS_LOOK, -x, x),
        y: Phaser.Math.Clamp((boss.y - BOSS_HEAD - at.y) * BOSS_LOOK, -up, down),
      }
      : { x: 0, y: 0 };
    const k = 1 - Math.exp(-3 * dt);
    this.lean.x += (to.x - this.lean.x) * k;
    this.lean.y += (to.y - this.lean.y) * k;
    cam.centerOn(at.x + this.lean.x, at.y + this.lean.y);
  }

  /** The ring the team cannot leave while the boss stands. */
  private drawArena([x, y, r]: [number, number, number], time: number) {
    this.under.lineStyle(14, 0x7a4660, 0.85);
    for (let i = 0; i < 48; i++) {
      const from = time / 5000 + (i / 48) * Math.PI * 2;
      this.under.beginPath();
      this.under.arc(x, y, r + 40, from, from + 0.08);
      this.under.strokePath();
    }
  }

  /** Sends the dodge to the server, and starts it on screen at once when it is ready. */
  private dodge(now: number, latest: Snapshot, move: { x: number; y: number }, fighting: boolean) {
    if (!this.wantsDodge) return;
    this.wantsDodge = false;
    const me = latest.ps.find((p) => p.id === this.deps.you());
    if (!fighting || !me || me.ls !== 0) return;
    this.casts |= DODGE_BIT;
    // The snapshot does not know about a dodge sent a moment ago, so that one is remembered here.
    if (latest.me?.dodge === 0 && !me.dsh && now - this.dodgedAt > 500) {
      this.dodgedAt = now;
      this.predictor.dodge(now, move, this.facing);
    }
  }

  /** Moves your own hero at once, and folds in what the server says as it arrives. */
  private predict(now: number, latest: Snapshot, move: { x: number; y: number }, dt: number) {
    const server = latest.ps.find((p) => p.id === this.deps.you());
    if (!server || server.ls !== 0 || !latest.me) {
      this.predictor.reset();
      return null;
    }
    if (latest !== this.predictedFrom) {
      this.predictedFrom = latest;
      const sentAt = this.sentAt.get(latest.me.ack) ?? now - Math.max(0, server.pg);
      this.predictor.correct(now, { x: server.x, y: server.y, sentAt, dashing: server.dsh });
    }
    return this.predictor.step(server, { now, dt, move, speed: latest.me.speed, map: MAPS[latest.map], arena: latest.boss?.arena });
  }

  private sendInput(deltaMs: number, me: PlayerSnap | undefined, move: { x: number; y: number }) {
    this.sendIn -= deltaMs;
    const pointer = this.input.activePointer;
    const at = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.cursorAngle = me ? Math.atan2(at.y - me.y, at.x - me.x) : 0;
    // A change of direction or a key press does not wait for the next slot.
    const moving = `${move.x},${move.y}`;
    if (this.sendIn > 0 && !this.casts && moving === this.sentMove) return;
    this.sentMove = moving;
    this.sendIn = 1000 / 30;
    this.sentAt.set(++this.seq, performance.now());
    this.sentAt.delete(this.seq - 120);
    this.deps.net.send({
      t: 'in', s: this.seq, mx: move.x, my: move.y,
      ax: Math.round(at.x), ay: Math.round(at.y), am: this.aim, k: this.casts,
      u: this.keys.G.isDown,
    });
    this.casts = 0;
  }

  /** The quest crate and the item chest, with the ring that fills as one is opened. */
  private drawCrates({ q, chest }: Snapshot, time: number) {
    const crate = q && q.phase !== 'marked' ? q : null;
    this.crate.setVisible(!!crate);
    if (crate) this.crate.setPosition(crate.x, crate.y - 6).setDepth(10 + (crate.y + 30) / MAP_SIZE).setAlpha(crate.phase === 'active' ? 0.55 : 1);
    this.chest.setVisible(!!chest);
    if (!chest) return;
    this.chest.setPosition(chest.x, chest.y - 6).setDepth(10 + (chest.y + 30) / MAP_SIZE);
    this.under.fillStyle(0x000000, 0.4).fillEllipse(chest.x, chest.y + 40, 120, 38);
    this.under.fillStyle(0xe7b55b, 0.12).fillRect(chest.x - 34, chest.y - 320, 68, 340);
    this.under.lineStyle(3, 0xe7b55b, 0.5 + 0.3 * Math.sin(time / 200)).strokeCircle(chest.x, chest.y, 100);
    if (chest.hold > 0) {
      this.over.lineStyle(12, 0xe7b55b, 1).beginPath();
      this.over.arc(chest.x, chest.y, 100, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * chest.hold);
      this.over.strokePath();
    }
  }

  /** A flash on a hero the moment their weapon evolves. */
  private evolution(v: PlayerView, p: PlayerSnap) {
    if (p.ev && !v.evolved) {
      this.effects.play('evolution_flash', p.x, p.y - 40, { scale: 2.2, depth: 22 });
      this.deps.sound('levelup');
    }
    v.evolved = v.anim.evolved = p.ev;
  }

  /** A burst on every hero still standing when the team gains a level. */
  private levelUps(level: number, players: PlayerSnap[]) {
    if (this.level && level > this.level) {
      for (const p of players) {
        if (p.ls === 0) this.effects.play('level_up_burst', p.x, p.y - 30, { scale: 1.6, depth: 22 });
      }
    }
    this.level = level;
  }

  private drawEnemyBars(list: Lerped[]) {
    for (const e of list) {
      const sprite = this.zombies.get(e.id);
      const type = ENEMY_TYPES[e.kind];
      if (!sprite || e.extra >= 100 || (type !== 'brute' && type !== 'nest' && type !== 'pod')) continue;
      this.bar(this.over, e.x, e.y - sprite.displayHeight / 2 - 4, 110, e.extra / 100, 0xd0564a);
    }
  }

  private bar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, frac: number, color: number, h = 12) {
    g.fillStyle(0x0c0e10, 0.85).fillRect(x - w / 2 - 2, y - 2, w + 4, h + 4);
    g.fillStyle(color, 1).fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, frac)), h);
  }

  private view(p: PlayerSnap): PlayerView {
    let v = this.views.get(p.id);
    if (!v) {
      const style = { fontFamily: 'system-ui, sans-serif', fontSize: '26px', color: '#e8e4da', stroke: '#000000', strokeThickness: 5 };
      v = {
        anim: new HeroAnimator(this, p, this.deps.sheets.get(p.h), this.deps.sheets.get(evolvedId(p.h))),
        name: this.add.text(0, 0, p.n, style).setOrigin(0.5).setDepth(21),
        note: this.add.text(0, 0, '', style).setOrigin(0.5).setDepth(21),
        aim: p.aim,
        dashing: p.dsh,
        x: p.x, y: p.y,
        evolved: p.ev,
      };
      v.anim.evolved = p.ev;
      this.views.set(p.id, v);
    }
    return v;
  }

  private drawPlayers(players: PlayerSnap[], latest: NonNullable<Interpolator['latest']>, time: number, dt: number) {
    const seen = new Set<number>();
    players.forEach((p) => {
      seen.add(p.id);
      const v = this.view(p);
      const show = p.ls !== 2;
      // Sorted by the feet, among the props and the zombies.
      v.anim.update(p, dt, 10 + (p.y + 48) / MAP_SIZE);
      this.dashTrail(v, p);
      this.evolution(v, p);
      v.anim.sprite.setAlpha(p.away ? 0.45 : v.anim.sprite.alpha);
      v.name.setVisible(show);
      v.note.setVisible(p.ls === 1 || (p.away && show));
      if (!show) return;

      const tone = this.toneOf(p.id);
      const mine = p.id === this.deps.you();
      const own = slotColor(p.c);
      this.under.fillStyle(0x000000, 0.4).fillEllipse(p.x, p.y + 42, 110, 44);
      this.under.lineStyle(mine ? 7 : 3, own, mine ? 1 : 0.7).strokeEllipse(p.x, p.y + 42, 120, 50);
      if (p.aura) drawAura(this.under, p.x, p.y, p.aura, tone, time);
      // An evolved weapon stays marked while its owner walks: gold sparks circle their feet.
      if (p.ev && p.ls === 0) {
        for (let i = 0; i < 3; i++) {
          const at = time / 420 + (i * Math.PI * 2) / 3;
          this.over.fillStyle(EVOLVED, 0.9 * tone.strength).fillCircle(p.x + Math.cos(at) * 74, p.y + 42 + Math.sin(at) * 32, 7);
        }
      }
      if (p.ls === 1) {
        // Helping is green: stand inside the dashed ring to revive.
        this.under.fillStyle(HEAL, 0.08).fillCircle(p.x, p.y, REVIVE_RADIUS);
        this.under.lineStyle(5, HEAL, 0.5 + 0.3 * Math.sin(time / 180));
        for (let i = 0; i < 18; i++) {
          this.under.beginPath();
          this.under.arc(p.x, p.y, REVIVE_RADIUS, (i / 18) * Math.PI * 2, ((i + 0.55) / 18) * Math.PI * 2);
          this.under.strokePath();
        }
        plus(this.over, p.x, p.y - 108, 34, HEAL, 1);
        if (p.rv > 0) {
          this.over.lineStyle(12, HEAL, 1).beginPath();
          this.over.arc(p.x, p.y, REVIVE_RADIUS, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.rv);
          this.over.strokePath();
        }
        v.note.setText(p.rv > 0 ? 'Reviving' : `Down ${Math.ceil(p.lt)}`).setPosition(p.x, p.y - 60);
      } else {
        if (p.away) v.note.setText('Away').setPosition(p.x, p.y - 60);
        // Your own manual aim is where the mouse is now, not where the server last had it.
        v.aim = mine && this.aim === 'manual' ? this.cursorAngle : easeAngle(v.aim, p.aim, dt, 18);
        const a = v.aim;
        const tip = 108;
        this.over.fillStyle(own, mine ? 0.95 : 0.35).fillTriangle(
          p.x + Math.cos(a) * (tip + 26), p.y + Math.sin(a) * (tip + 26),
          p.x + Math.cos(a + 0.12) * tip, p.y + Math.sin(a + 0.12) * tip,
          p.x + Math.cos(a - 0.12) * tip, p.y + Math.sin(a - 0.12) * tip,
        );
      }
      const top = p.y - HERO_HEIGHT + 32;
      v.name.setPosition(p.x, top - 24);
      this.bar(this.over, p.x, top, 120, p.hp / p.mhp, p.hp / p.mhp < 0.3 ? HAZARD : HEAL);
      if (p.sh > 0) this.bar(this.over, p.x, top + 16, 120, p.sh / p.mhp, 0x9cc7ff, 6);

      if (latest.boss?.mark === p.id) {
        const r = 90 + 12 * Math.sin(time / 90);
        this.over.lineStyle(8, HAZARD, 1).strokeCircle(p.x, p.y, r);
        this.over.lineBetween(p.x - r - 30, p.y, p.x - r + 30, p.y).lineBetween(p.x + r - 30, p.y, p.x + r + 30, p.y);
        this.over.lineBetween(p.x, p.y - r - 30, p.x, p.y - r + 30).lineBetween(p.x, p.y + r - 30, p.x, p.y + r + 30);
      }
    });
    for (const [id, v] of this.views) {
      if (seen.has(id)) continue;
      v.anim.destroy();
      v.name.destroy();
      v.note.destroy();
      this.views.delete(id);
    }
  }

  /** Streaks behind a hero the moment a dodge or a dash starts. */
  private dashTrail(v: PlayerView, p: PlayerSnap) {
    const moved = Math.hypot(p.x - v.x, p.y - v.y);
    if (p.dsh && !v.dashing && p.ls === 0) {
      const angle = moved > 1 ? Math.atan2(p.y - v.y, p.x - v.x) : p.aim;
      this.effects.play('dodge_trail', p.x, p.y - 20, { angle, scale: 1.7, depth: 9, alpha: p.id === this.deps.you() ? 0.9 : 0.5 });
    }
    v.dashing = p.dsh;
    v.x = p.x;
    v.y = p.y;
  }

  private drawProjectiles(list: Lerped[], time: number) {
    const spinning = new Set<number>();
    for (const q of list) {
      const kind = PROJ_KINDS[q.kind];
      const tone = this.toneOf(q.owner);
      const mine = tone.strength === 1;
      const seat = this.seats.get(q.owner) ?? 0;
      const robot = kind === 'crab' && this.textures.exists(sheetKey(ROBOT_ID));
      const img = this.shots.get(q.id, kind === 'hook' ? `p_hook_${seat}` : robot ? sheetKey(ROBOT_ID) : `p_${kind}`);
      img.setPosition(q.x, q.y).setAlpha(mine ? 1 : 0.45);
      if (robot) {
        this.drawRobot(img, q, tone, time);
        continue;
      }
      if (kind === 'hook') {
        const scale = Math.max(1, (q.flags * 2.2) / 96);
        // Three turns a second.
        img.setRotation((time / 1000) * 3 * Math.PI * 2).setScale(scale);
        spinning.add(q.id);
        if (this.trail(q, tone, scale)) img.setTintFill(0xffffff);
        else img.clearTint();
        continue;
      }
      img.setTint(tone.color);
      if (kind === 'blade') img.setRotation(time / 60).setScale((q.flags / 34) * 1.1);
      else img.setRotation(q.extra);
    }
    for (const id of this.trails.keys()) if (!spinning.has(id)) this.trails.delete(id);
    this.shots.sweep();
  }

  /** A picker robot on a disc of its keeper's colour, facing the way it drives. */
  private drawRobot(img: Phaser.GameObjects.Image, q: Lerped, tone: Tone, time: number) {
    const def = this.deps.sheets.get(ROBOT_ID)!;
    const dir = dirOf(q.extra);
    const row = def.rows[`walk_${dir}`]!;
    const columns = Math.floor(img.texture.source[0].width / def.frameWidth);
    const count = row.frames as number;
    img.setFrame((row.row ?? 0) * columns + (Math.floor((time / 1000) * (row.fps ?? 10) + q.id) % count));
    img.setRotation(0).setScale((def.height ?? 96) / def.frameHeight);
    this.under.fillStyle(tone.color, 0.35 * tone.strength).fillEllipse(q.x, q.y + 24, 70, 26);
  }

  /**
   * A ribbon along the last stretch the blade flew, thinning and fading toward the tail.
   * Returns true for a moment after the blade turns back, which flashes it.
   */
  private trail(q: Lerped, tone: Tone, scale: number) {
    const t = this.trails.get(q.id) ?? { path: [], angle: q.extra, flashUntil: 0 };
    this.trails.set(q.id, t);
    const now = this.time.now;
    if (Math.abs(Phaser.Math.Angle.Wrap(q.extra - t.angle)) > Math.PI / 2) t.flashUntil = now + 80;
    t.angle = q.extra;
    t.path.push({ x: q.x, y: q.y });
    // Keep about the last 100 units of flight.
    let length = 0;
    for (let i = t.path.length - 1; i > 0; i--) {
      length += Math.hypot(t.path[i].x - t.path[i - 1].x, t.path[i].y - t.path[i - 1].y);
      if (length > TRAIL_UNITS) {
        t.path.splice(0, i - 1);
        break;
      }
    }
    for (let i = 1; i < t.path.length; i++) {
      const k = i / t.path.length;
      this.under.lineStyle(52 * scale * k, tone.color, 0.4 * k * tone.strength);
      this.under.lineBetween(t.path[i - 1].x, t.path[i - 1].y, t.path[i].x, t.path[i].y);
    }
    return now < t.flashUntil;
  }

  private stepFx(dt: number) {
    for (const fx of this.pendingFx) {
      if (this.fx.length < 250) this.fx.push({ fx, age: 0, life: fxLife(fx) });
      if (fx.k === 'nova') this.cameras.main.shake(700, 0.02);
    }
    this.pendingFx = [];
    for (const live of this.fx) live.age += dt;
    this.fx = this.fx.filter((live) => live.age < live.life);
    drawFx(this.under, this.over, this.fx, this.toneOf, this.cameras.main.worldView);
  }

  private groan(dt: number) {
    this.groanIn -= dt;
    if (this.groanIn > 0) return;
    this.groanIn = GROAN_EVERY * (0.5 + Math.random());
    if (this.zombies.countIn(this.cameras.main.worldView) > 0) this.deps.sound('zombie_groan');
  }

  /** Screen positions for pointers to downed teammates, loot and quest marks. `center` is the middle of the view. */
  private arrows(snap: NonNullable<Interpolator['latest']>, center: { x: number; y: number }, zoom: number): Arrow[] {
    const out: Arrow[] = [];
    const { width, height } = this.scale;
    let boxes: Box[] | null = null; // measured only when something is off screen
    const point = (x: number, y: number, kind: Arrow['kind']) => {
      const dx = (x - center.x) * zoom, dy = (y - center.y) * zoom;
      if (Math.abs(dx) < width / 2 - 20 && Math.abs(dy) < height / 2 - 20) return;
      boxes ??= this.deps.hudBoxes();
      out.push({ ...placeMarker(width, height, dx, dy, boxes), angle: Math.atan2(dy, dx), kind });
    };
    for (const p of snap.ps) if (p.ls === 1 && p.id !== this.deps.you()) point(p.x, p.y, 'mate');
    for (const [, kind, x, y] of snap.pk) if (PICKUP_KINDS[kind] === 'card' || PICKUP_KINDS[kind] === 'item') point(x, y, 'loot');
    if (snap.q) for (const [x, y] of questPoints(snap.q, this.deps.you())) point(x, y, 'goal');
    if (snap.mq) for (const [x, y] of mapQuestPoints(snap.mq, this.deps.you())) point(x, y, 'goal');
    if (snap.chest) point(snap.chest.x, snap.chest.y, 'loot');
    return out;
  }
}
