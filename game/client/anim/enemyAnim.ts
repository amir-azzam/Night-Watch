// Poses every zombie in view, and leaves a falling body and a splat behind when one dies.
import Phaser from 'phaser';
import { BOSS } from '../../shared/data/boss';
import { ENEMIES } from '../../shared/data/enemies';
import { MAP_SIZE } from '../../shared/data/map';
import { EF, type BossSnap, type PlayerSnap, type TelegraphSnap } from '../../shared/protocol';
import { ENEMY_TYPES, type EnemyTypeId } from '../../shared/types';
import type { Lerped } from '../interp';
import type { Sfx } from '../audio/cues';
import { dirOf, easeAngle, facesLeft, type Dir } from './direction';
import type { FxLayer } from './fx';
import { MOTIONS, restPose } from './motion';
import { BOSS_ANIM, ENEMY_ANIM } from './profiles';
import { hasState, playState, rowFor, rowSeconds, sheetKey, type AnimState, type SheetDef, type Sheets } from './sheets';

interface Actor {
  sprite: Phaser.GameObjects.Sprite;
  type: EnemyTypeId;
  sheet: SheetDef | undefined;
  baseScale: number;
  x: number; y: number;
  facing: number;
  heading: number; // where it walked last
  dir: Dir;
  flip: boolean;
  speed: number; // measured, smoothed
  cycle: number; // phase of the procedural walk
  stride: number; // ground covered, which sets the walk frame of a sheet
  moving: boolean;
  hp: number;
  flags: number;
  hitT: number;
  flashAt: number; // when the last flash began
  attackT: number;
  attackDur: number;
  hurtShownAt: number;
  seed: number;
}

interface Fading {
  obj: Phaser.GameObjects.Image;
  age: number;
  life: number;
  spin: number;
  sx: number; sy: number;
  /** topple: procedural fall. frames: the sheet plays, then fades. swell: a fuse burning. */
  how: 'topple' | 'frames' | 'swell';
  /** Runs when a swell burns out, so a sheet with a death row can play it. */
  then?: () => Fading;
}

const DECAL_CAP = 160;
const CORPSE_CAP = 90;
const FLASH = 0.07;
const FLASH_EVERY = 0.25; // seconds between flashes of one enemy, so steady fire does not strobe it

export class EnemyAnimator {
  private actors = new Map<number, Actor>();
  private spare: Phaser.GameObjects.Sprite[] = [];
  private corpses: Fading[] = [];
  private decals: Fading[] = [];
  private winding = new Map<number, { actor: Actor; shake: number }>(); // telegraph id
  private seenTelegraphs = new Set<number>();
  private clock = 0;
  private markT = 0;
  private wasMarked = false;
  private charging = 0;
  private wasStunned = false;
  private staggerT = 1e9;
  private summonT = 1e9;
  private summoned = false;
  /** Sheet rows that have been shown, as "type:row". */
  readonly played = new Set<string>();
  /** Counters that the screenshot check reads to confirm animation is running. */
  readonly counts = { deaths: 0, hits: 0, attacks: 0, staggers: 0 };

  constructor(
    private scene: Phaser.Scene,
    private sheets: Sheets,
    private effects: FxLayer,
    private sound: (name: Sfx) => void = () => {},
  ) {}

  get(id: number) {
    return this.actors.get(id)?.sprite;
  }

  countIn(area: Phaser.Geom.Rectangle) {
    let n = 0;
    for (const a of this.actors.values()) if (a.type !== 'pod' && area.contains(a.x, a.y)) n++;
    return n;
  }

  private add(e: Lerped, type: EnemyTypeId): Actor {
    // A map quest root cluster travels as a nest.
    const sheet = this.sheets.get(type);
    const key = sheet ? sheetKey(type) : e.flags & EF.root ? 'e_root' : `e_${type}`;
    const sprite = this.spare.pop() ?? this.scene.add.sprite(0, 0, key);
    sprite.anims.stop();
    sprite.setTexture(key).setVisible(true).setAlpha(1).setRotation(0).setFlip(false, false).clearTint();
    const actor: Actor = {
      sprite, type, sheet, baseScale: sheet ? (sheet.height ?? ENEMIES[type].radius * 2.8) / sprite.height : 1,
      x: e.x, y: e.y, facing: 0, heading: Math.PI / 2, dir: 'down', flip: false, speed: 0, cycle: (e.id * 0.618) % 1, stride: ((e.id * 0.618) % 1) * 200, moving: false, hp: e.extra, flags: e.flags, hitT: 1e9, flashAt: -1e9, attackT: 1e9, attackDur: 0, hurtShownAt: -1e9,
      seed: (e.id * 0.618) % 1,
    };
    sprite.setOrigin(0.5, sheet?.originY ?? 0.5);
    this.actors.set(e.id, actor);
    return actor;
  }

  private retire(sprite: Phaser.GameObjects.Sprite) {
    sprite.anims.stop();
    sprite.setVisible(false);
    this.spare.push(sprite);
  }

  private show(sprite: Phaser.GameObjects.Sprite, type: EnemyTypeId, sheet: SheetDef, state: AnimState, dir: Dir) {
    this.played.add(`${type}:${rowFor(sheet, state, dir).row}`);
    return playState(sprite, type, sheet, state, dir);
  }

  private die(a: Actor, telegraphs: TelegraphSnap[]) {
    const { death, fuse } = ENEMY_ANIM[a.type];
    this.counts.deaths++;
    this.sound(a.type === 'pod' ? 'chest_open' : 'zombie_death');
    if (a.type !== 'pod') {
      this.effects.play('death_burst', a.x, a.y, { scale: (ENEMIES[a.type].radius * 3.4) / 192, angle: a.seed * 6.3, depth: 11 + a.y / MAP_SIZE });
    }
    if (death.size > 0) {
      const decal = this.scene.add.image(a.x, a.y, 'splat').setDepth(1.5).setTint(death.splat)
        .setRotation(a.seed * 6.3).setScale(death.size / 32);
      this.decals.push({ obj: decal, age: 0, life: 5, spin: 0, sx: decal.scaleX, sy: decal.scaleY, how: 'topple' });
      if (this.decals.length > DECAL_CAP) this.decals.shift()!.obj.destroy();
    }
    if (this.corpses.length >= CORPSE_CAP) return this.retire(a.sprite);
    a.sprite.setDepth(5).clearTint();
    const burning = fuse && telegraphs.some((t) => t.r === fuse.radius && Math.hypot(t.x - a.x, t.y - a.y) < 80);
    const body: Fading = {
      obj: a.sprite, age: 0, life: death.seconds, how: 'topple', spin: a.seed < 0.5 ? -1.3 : 1.3,
      sx: a.sprite.scaleX, sy: a.sprite.scaleY,
    };
    const fall = (): Fading => {
      const sheet = a.sheet;
      if (!sheet || !hasState(sheet, 'death')) return body;
      a.sprite.clearTint().setScale(body.sx, body.sy);
      this.show(a.sprite, a.type, sheet, 'death', a.dir);
      return { ...body, age: 0, how: 'frames', life: rowSeconds(sheet, 'death') + 0.4 };
    };
    if (burning) {
      const dies = !!a.sheet && hasState(a.sheet, 'death');
      if (a.sheet) this.show(a.sprite, a.type, a.sheet, 'swell', a.dir);
      this.corpses.push({ ...body, how: 'swell', life: fuse.seconds, then: dies ? fall : undefined });
    } else {
      if (!a.sheet || !hasState(a.sheet, 'death')) a.sprite.anims.stop();
      this.corpses.push(fall());
    }
  }

  /** A new hostile circle tells which zombie is attacking, so it can wind up. */
  private watchTelegraphs(telegraphs: TelegraphSnap[]) {
    const live = new Set<number>();
    for (const t of telegraphs) {
      live.add(t.id);
      if (this.seenTelegraphs.has(t.id) || t.o !== 0 || t.len !== 0) continue;
      this.seenTelegraphs.add(t.id);
      let best: Actor | null = null;
      let bestD = 700 ** 2;
      for (const a of this.actors.values()) {
        if (ENEMY_ANIM[a.type].attack?.radius !== t.r || a.attackT < a.attackDur) continue;
        const d = (a.x - t.x) ** 2 + (a.y - t.y) ** 2;
        if (d < bestD) { bestD = d; best = a; }
      }
      if (!best) continue;
      best.attackT = 0;
      best.attackDur = 0.9;
      this.counts.attacks++;
      this.winding.set(t.id, { actor: best, shake: ENEMY_ANIM[best.type].attack!.shake });
    }
    for (const [id, w] of this.winding) {
      if (live.has(id)) continue;
      if (w.shake) this.scene.cameras.main.shake(180, w.shake);
      this.winding.delete(id);
    }
    for (const id of this.seenTelegraphs) if (!live.has(id)) this.seenTelegraphs.delete(id);
  }

  update(list: Lerped[], players: PlayerSnap[], boss: BossSnap | null, telegraphs: TelegraphSnap[], focus: { x: number; y: number } | undefined, dt: number) {
    this.clock += dt;
    this.staggerT += dt;
    this.summonT += dt;
    if (!boss) this.summoned = false;
    else if (!this.summoned && boss.hp <= boss.mhp * BOSS.phase2At) {
      this.summoned = true;
      this.summonT = 0;
    }
    if (boss?.stunned && !this.wasStunned) {
      this.staggerT = 0;
      this.counts.staggers++;
    }
    this.wasStunned = boss?.stunned ?? false;
    if (boss?.mark) this.markT += dt;
    else {
      if (this.wasMarked) this.charging = 0.6;
      this.markT = 0;
    }
    this.wasMarked = !!boss?.mark;
    this.charging -= dt;

    const present = new Set<number>();
    for (const e of list) {
      const type = ENEMY_TYPES[e.kind];
      present.add(e.id);
      this.pose(this.actors.get(e.id) ?? this.add(e, type), e, players, dt);
    }
    this.watchTelegraphs(telegraphs);

    for (const [id, a] of this.actors) {
      if (present.has(id)) continue;
      this.actors.delete(id);
      // Gone while well inside the view means it died. Otherwise it only left the area we are sent.
      if (focus && Math.abs(a.x - focus.x) < 1150 && Math.abs(a.y - focus.y) < 700) this.die(a, telegraphs);
      else this.retire(a.sprite);
    }
    this.fade(dt);
  }

  private pose(a: Actor, e: Lerped, players: PlayerSnap[], dt: number) {
    const prof = ENEMY_ANIM[a.type];
    const isBoss = a.type === 'hive_mother';
    const rooted = a.type === 'nest' || a.type === 'pod';
    a.hitT += dt;
    a.attackT += dt;
    if (e.extra < a.hp || (e.flags & EF.hit && !(a.flags & EF.hit))) {
      a.hitT = 0;
      if (this.clock - a.flashAt >= FLASH_EVERY) a.flashAt = this.clock;
      this.counts.hits++;
      this.sound('hit');
      const r = ENEMIES[a.type].radius;
      this.effects.play('hit_spark', e.x + (a.seed - 0.5) * r, e.y - r * 0.5, { scale: Math.min(1.6, 0.45 + r / 90), angle: this.clock * 7 });
    }
    const moved = Math.hypot(e.x - a.x, e.y - a.y);
    a.speed += (Math.min(900, moved / Math.max(dt, 1e-3)) - a.speed) * Math.min(1, dt * 10);
    // Two thresholds, so a speed that hovers does not flicker between standing and walking.
    const moving = (a.moving = a.speed > (a.moving ? 14 : 28));
    a.stride += moved;
    if (moved > dt * 20) a.heading = easeAngle(a.heading, Math.atan2(e.y - a.y, e.x - a.x), dt, 10);
    // How fast it goes next to how fast its kind walks, which sets the pace of its legs.
    const pace = moving && ENEMIES[a.type].speed ? Math.max(0.4, Math.min(2.2, a.speed / ENEMIES[a.type].speed)) : 1;
    a.cycle += dt * prof.idle.hz * pace;
    a.hp = e.extra;
    a.flags = e.flags;
    a.x = e.x;
    a.y = e.y;

    // Face the nearest living hero.
    let nearest = Infinity;
    for (const p of players) {
      const d = (p.x - e.x) ** 2 + (p.y - e.y) ** 2;
      if (p.ls !== 0 || d >= nearest) continue;
      nearest = d;
    }
    let toward = a.facing;
    for (const p of players) {
      if (p.ls === 0 && (p.x - e.x) ** 2 + (p.y - e.y) ** 2 === nearest) toward = Math.atan2(p.y - e.y, p.x - e.x);
    }
    if (!rooted) a.facing = easeAngle(a.facing, toward, dt, 10);
    a.flip = facesLeft(a.facing, a.flip);

    const pose = restPose();
    const stunned = !!(e.flags & EF.stun);
    const attacking = a.attackT < a.attackDur;
    if (!a.sheet) {
      if (!stunned) MOTIONS[prof.idle.motion](pose, a.cycle, prof.idle.amp);
      if (attacking && prof.attack) {
        const k = a.attackT / a.attackDur;
        const wind = Math.min(1, k / 0.75);
        const release = k < 0.75 ? 0 : Math.sin(((k - 0.75) / 0.25) * Math.PI);
        if (prof.attack.pose === 'rearBack') {
          pose.dx += k < 0.75 ? -prof.attack.amount * wind : prof.attack.amount * release;
          pose.sx -= 0.18 * (k < 0.75 ? wind : 0);
          pose.sy += 0.12 * (k < 0.75 ? wind : 0);
        } else {
          const up = k < 0.75 ? prof.attack.amount * wind : -0.12 * release;
          pose.sx += up;
          pose.sy += up;
        }
      }
      if (isBoss) this.poseBoss(pose);
      if (e.flags & EF.swell) {
        const s = 0.25 + 0.15 * Math.sin(this.clock * 25);
        pose.sx += s;
        pose.sy += s;
      }
    }
    const hurt = a.hitT < 0.15;
    if (hurt && !rooted && !isBoss) pose.sx -= 0.08 * (1 - a.hitT / 0.15);

    const s = a.sprite;
    const angle = rooted ? 0 : a.facing;
    const flip = a.sheet && (a.sheet.directional || a.sheet.facing !== 'rotate');
    // Offsets are in the zombie's own frame: +x is the way it faces.
    s.setPosition(e.x + Math.cos(angle) * pose.dx - Math.sin(angle) * pose.dy, e.y + Math.sin(angle) * pose.dx + Math.cos(angle) * pose.dy);
    s.setRotation((flip ? 0 : angle) + pose.rot).setFlipX(!!flip && a.flip);
    s.setScale(a.baseScale * pose.sx, a.baseScale * pose.sy);
    s.setDepth(10 + (e.y + ENEMIES[a.type].radius) / MAP_SIZE);
    if (a.sheet) {
      const biting = nearest < (ENEMIES[a.type].radius + 55) ** 2;
      const state = this.sheetState(a, e.flags, biting, moving);
      // Attacks turn to the hero being attacked, walking turns to the way it goes.
      a.dir = dirOf(moving && state === 'walk' ? a.heading : angle, a.dir);
      const mirrored = this.show(s, a.type, a.sheet, state, a.dir);
      if (a.sheet.directional) s.setFlipX(mirrored && a.flip);
      const walk = ENEMIES[a.type].speed * rowSeconds(a.sheet, 'walk');
      if (state === 'walk' && walk > 0) {
        // The frame follows the ground covered, so feet do not slide and the pace never jumps.
        const cycle = (a.stride / walk) % 1;
        s.anims.pause();
        s.anims.setProgress(cycle);
        s.y -= Math.abs(Math.sin(cycle * Math.PI * 2)) * ENEMIES[a.type].radius * 0.09;
      } else if (s.anims.isPaused) s.anims.resume();
    }

    // Zombies are under fire most of the time, so the flash is faint. The boss takes no status colours.
    if (this.clock - a.flashAt < FLASH) s.setTint(0xffdcd4);
    else if (isBoss) s.clearTint();
    else if (e.flags & EF.swell) s.setTint(0xffd060);
    else if (stunned) s.setTint(0xfff07a);
    else if (e.flags & EF.slow) s.setTint(0x8ab8ff);
    else s.clearTint();
  }

  /** Which sheet row the sim's events call for, most urgent first. */
  private sheetState(a: Actor, flags: number, biting: boolean, moving: boolean): AnimState {
    if (a.type === 'hive_mother') {
      if (this.staggerT < BOSS_ANIM.stagger.seconds) return 'stagger';
      if (this.markT > 0) return 'windup';
      if (this.charging > 0) return 'charge';
      if (this.summonT < BOSS_ANIM.summon.seconds) return 'summon';
    } else {
      if (flags & EF.swell) return 'swell';
      const attack = ENEMY_ANIM[a.type].attack;
      if (attack && a.attackT < a.attackDur) return attack.anim;
    }
    // Under steady fire a hurt row would hide everything else, so it shows now and then.
    if (a.hitT < 0.15 && this.clock - a.hurtShownAt > 0.7) a.hurtShownAt = this.clock;
    if (this.clock - a.hurtShownAt < Math.min(0.3, rowSeconds(a.sheet!, 'hurt'))) return 'hurt';
    if (biting) return 'attack';
    return moving ? 'walk' : 'idle';
  }

  private poseBoss(pose: ReturnType<typeof restPose>) {
    const { windup, charge, stagger } = BOSS_ANIM;
    if (this.markT > 0) {
      const k = Math.min(1, this.markT / 1);
      pose.sx -= windup.crouch * k;
      pose.sy += windup.crouch * 0.6 * k;
      pose.dx -= windup.pullBack * k;
      pose.rot += Math.sin(this.clock * 45) * windup.tremble * k;
    } else if (this.charging > 0) {
      pose.sx += charge.stretch * (this.charging / 0.6);
      pose.sy -= charge.stretch * 0.6 * (this.charging / 0.6);
    }
    if (this.summonT < BOSS_ANIM.summon.seconds) {
      const swell = BOSS_ANIM.summon.swell * Math.sin((this.summonT / BOSS_ANIM.summon.seconds) * Math.PI);
      pose.sx += swell;
      pose.sy += swell;
    }
    if (this.staggerT < stagger.seconds) {
      const k = 1 - this.staggerT / stagger.seconds;
      pose.rot += Math.sin(this.staggerT * 11) * stagger.tilt * k;
      pose.dy += Math.sin(this.staggerT * 17) * stagger.shake * k;
      pose.sx -= 0.08 * k;
      pose.sy -= 0.08 * k;
    }
  }

  private fade(dt: number) {
    this.corpses = this.corpses.map((c) => (c.then && c.age + dt >= c.life ? c.then() : c)).filter((c) => {
      c.age += dt;
      const k = c.age / c.life;
      const sprite = c.obj as Phaser.GameObjects.Sprite;
      if (k >= 1) {
        this.retire(sprite);
        return false;
      }
      if (c.how === 'frames') {
        sprite.setAlpha(Math.min(1, (c.life - c.age) / 0.4));
        return true;
      }
      if (c.how === 'swell') {
        const grow = 1 + 0.35 * k + 0.08 * Math.sin(c.age * 40);
        if (!sprite.anims.isPlaying) sprite.setScale(c.sx * grow, c.sy * grow);
        sprite.setTint(0xffd060);
        return true;
      }
      // Topples over, flattens and fades.
      sprite.rotation += c.spin * dt * 2 * (1 - k);
      sprite.setScale(c.sx * (1 + 0.15 * k), c.sy * (1 - 0.65 * k));
      sprite.setTint(0x777777).setAlpha(1 - k * k);
      return true;
    });
    this.decals = this.decals.filter((d) => {
      d.age += dt;
      if (d.age >= d.life) {
        d.obj.destroy();
        return false;
      }
      d.obj.setAlpha(0.6 * Math.min(1, (d.life - d.age) / 2.5));
      return true;
    });
  }

  clear() {
    for (const a of this.actors.values()) this.retire(a.sprite);
    this.actors.clear();
    for (const c of this.corpses) this.retire(c.obj as Phaser.GameObjects.Sprite);
    for (const d of this.decals) d.obj.destroy();
    this.corpses = [];
    this.decals = [];
    this.winding.clear();
    this.seenTelegraphs.clear();
    this.wasMarked = false;
    this.wasStunned = false;
    this.summoned = false;
  }
}
