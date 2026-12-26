// Poses one hero sprite from what changed about that player since the last frame.
import type Phaser from 'phaser';
import type { PlayerSnap } from '../../shared/protocol';
import { HEROES } from '../../shared/data/heroes';
import { dirOf, easeAngle, facesLeft, type Dir } from './direction';
import { overshoot } from './motion';
import { HERO_ANIM } from './profiles';
import { playState, rowSeconds, sheetKey, type AnimState, type SheetDef } from './sheets';

export const HERO_HEIGHT = 175; // world units
const FEET = 48; // feet sit this far below the player's position
const GREY = 0x808080;

export class HeroAnimator {
  readonly sprite: Phaser.GameObjects.Sprite;
  private sheet: SheetDef | undefined;
  private baseScale: number;
  private walked = 0;
  private speed = 0;
  private last: { x: number; y: number } | null = null;
  private hp = 0;
  private shield = 0;
  private life = 0;
  private hitT = 1e9;
  private recoilT = 1e9;
  private popT = 1e9;
  private fireAim = 0;
  private faceLeft = false;
  private look = Math.PI / 2; // where the body points, turning toward where it should
  dir: Dir = 'down';
  private clock = Math.random() * 10;
  state: AnimState = 'idle';

  constructor(scene: Phaser.Scene, private p: PlayerSnap, sheet: SheetDef | undefined) {
    this.sheet = sheet;
    this.sprite = sheet ? scene.add.sprite(0, 0, sheetKey(p.h), 0) : scene.add.sprite(0, 0, `h_${p.h}`);
    this.baseScale = (sheet?.height ?? HERO_HEIGHT) / this.sprite.height;
    this.hp = p.hp;
    this.shield = p.sh;
    this.life = p.ls;
  }

  /** The signature weapon went off. */
  fire(aim: number) {
    this.recoilT = 0;
    this.fireAim = aim;
    this.faceLeft = Math.cos(aim) < 0;
  }

  /** Muzzle position and strength while a flash is showing. */
  muzzle(): { x: number; y: number; a: number; k: number; size: number } | null {
    const m = HERO_ANIM[this.p.h].muzzle;
    if (!m || this.recoilT > 0.07 || this.life !== 0) return null;
    return {
      x: this.p.x + Math.cos(this.fireAim) * m.reach,
      y: this.p.y - 20 + Math.sin(this.fireAim) * m.reach,
      a: this.fireAim, k: 1 - this.recoilT / 0.07, size: m.size,
    };
  }

  update(p: PlayerSnap, dt: number, depth: number) {
    const prof = HERO_ANIM[p.h];
    this.p = p;
    this.clock += dt;
    this.hitT += dt;
    this.recoilT += dt;
    this.popT += dt;

    const moved = this.last ? Math.hypot(p.x - this.last.x, p.y - this.last.y) : 0;
    const vx = this.last ? p.x - this.last.x : 0;
    const vy = this.last ? p.y - this.last.y : 0;
    this.last = { x: p.x, y: p.y };
    this.speed += (Math.min(900, moved / Math.max(dt, 1e-3)) - this.speed) * Math.min(1, dt * 12);
    const walking = p.ls === 0 && this.speed > 40;
    if (walking) this.walked += moved;

    if (p.ls === 0 && this.life === 0 && (p.hp < this.hp || (p.sh < this.shield && p.sh > 0))) this.hitT = 0;
    if (p.ls === 0 && this.life !== 0) this.popT = 0; // revived or respawned
    this.hp = p.hp;
    this.shield = p.sh;
    this.life = p.ls;

    // Four-facing art turns to the aim while attacking and to the way it walks otherwise.
    const attackFor = Math.max(0.3, this.sheet ? Math.min(0.4, rowSeconds(this.sheet, 'attack')) : 0);
    // An attack turns at once. Walking and standing turn over a few frames.
    if (this.recoilT < attackFor) this.look = this.fireAim;
    else if (walking && moved > 0.5) this.look = easeAngle(this.look, Math.atan2(vy, vx), dt);
    else if (!walking) this.look = easeAngle(this.look, p.aim, dt, 8);
    if (this.recoilT < attackFor || walking) this.dir = dirOf(this.look, this.dir);
    if (this.recoilT > 0.3) this.faceLeft = facesLeft(this.look, this.faceLeft);

    const s = this.sprite;
    s.setVisible(p.ls !== 2).setDepth(depth).setFlipX(this.faceLeft);
    if (p.ls === 2) return;

    // A sheet row gets long enough to be seen, without lingering.
    const holds = (base: number, state: AnimState) => (this.sheet ? Math.max(base, Math.min(0.4, rowSeconds(this.sheet, state))) : base);
    const hurt = this.hitT < holds(prof.hit.seconds, 'hurt');
    const attacking = this.recoilT < holds(prof.recoil.seconds, 'attack');
    this.state = p.ls === 1 ? 'downed' : hurt ? 'hurt' : attacking ? 'attack' : walking ? 'walk' : 'idle';

    if (this.hitT < prof.hit.flash) s.setTintFill(0xffffff);
    else if (p.ls === 1) s.setTint(GREY);
    else s.clearTint();
    s.setAlpha(p.ls === 1 ? 0.9 : p.inv && Math.floor(this.clock * 8) % 2 ? 0.5 : 1);

    let dx = 0, dy = 0, rot = 0, sx = 1, sy = 1;
    if (this.sheet) {
      const mirrored = playState(s, p.h, this.sheet, this.state, this.dir);
      // Legs keep time with the ground that is covered.
      s.anims.timeScale = this.state === 'walk' ? Math.max(0.5, Math.min(1.8, this.speed / HEROES[p.h].stats.moveSpeed)) : 1;
      // Side view sheets keep the mirroring above. Four-facing rows are never mirrored.
      if (this.sheet.directional) s.setFlipX(mirrored && this.faceLeft && this.state !== 'hurt' && this.state !== 'downed');
    } else if (p.ls !== 1) {
      if (walking) {
        const step = (this.walked / prof.walk.cycle) * Math.PI;
        dy -= Math.abs(Math.sin(step)) * prof.walk.bob;
        rot += Math.sin(step) * prof.walk.tilt * Math.min(1, this.speed / 250);
      } else {
        const b = Math.sin(this.clock * Math.PI * 2 * prof.breathe.hz) * prof.breathe.scale;
        sy += b;
        sx -= b * 0.4;
      }
      if (this.recoilT < prof.recoil.seconds) {
        const k = Math.sin((this.recoilT / prof.recoil.seconds) * Math.PI);
        dx -= Math.cos(this.fireAim) * prof.recoil.distance * k;
        dy -= Math.sin(this.fireAim) * prof.recoil.distance * k;
        rot -= (this.faceLeft ? -1 : 1) * prof.recoil.tilt * k;
      }
    }
    if (this.hitT < prof.hit.seconds) {
      const k = 1 - this.hitT / prof.hit.seconds;
      dx += Math.sin(this.hitT * 90) * prof.hit.shake * k;
    }
    if (this.popT < prof.popIn) {
      const k = Math.max(0.05, overshoot(this.popT / prof.popIn));
      sx *= k;
      sy *= k;
    }

    if (p.ls === 1 && !this.sheet?.rows.downed) {
      // Lying on the ground, turned about the middle.
      s.setOrigin(0.5, 0.5).setPosition(p.x + dx, p.y + 20).setRotation(Math.PI / 2);
    } else {
      // Feet stay planted, so tilting and breathing pivot there.
      s.setOrigin(0.5, this.sheet?.originY ?? 1).setPosition(p.x + dx, p.y + FEET + dy).setRotation(rot);
    }
    s.setScale(this.baseScale * sx, this.baseScale * sy);
  }

  destroy() {
    this.sprite.destroy();
  }
}
