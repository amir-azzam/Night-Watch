// Things on the ground. They bob where they lie, ease into the pull when a hero draws them in
// (the server moves them in a straight line at one speed), and shrink into the hero on arrival.
import type Phaser from 'phaser';
import { PICKUP_KINDS, type PickupKind } from '../../shared/protocol';
import { STRIPS, stripKey, type StripName } from './fx';

interface Look { strip?: StripName; texture?: string; scale: number; glow?: number }

/** The strip for each kind, and its size in world units per source pixel. */
const LOOK: Record<string, Look> = {
  xp1: { strip: 'xp_small', scale: 0.8 },
  xp2: { strip: 'xp_medium', scale: 0.9 },
  xp3: { strip: 'xp_large', scale: 1.05 },
  heal: { strip: 'heal', scale: 1 },
  vacuum: { strip: 'magnet', scale: 1 },
  gold: { strip: 'gold_coin', scale: 0.85 },
  // An Access card stays a key card, so it is never taken for the item chest.
  card: { texture: 'k_card', scale: 1.15, glow: 0xefe6cf },
  item: { strip: 'build_item_drop', scale: 1.5, glow: 0xe7b55b },
};

interface Item {
  sprite: Phaser.GameObjects.Sprite;
  kind: string;
  x: number; y: number; // as drawn
  tx: number; ty: number; // as the server last had it
  pulled: number; // seconds since it started to move, -1 while it lies still
}

/** A collected pickup on its last short flight into the hero. */
interface Leaving { sprite: Phaser.GameObjects.Sprite; x: number; y: number; hero: number; age: number; scale: number }

const COLLECT_SECONDS = 0.12;
const COLLECT_REACH = 260;

export class PickupLayer {
  private items = new Map<number, Item>();
  private leaving: Leaving[] = [];
  private spare: Phaser.GameObjects.Sprite[] = [];
  private clock = 0;

  constructor(private scene: Phaser.Scene) {}

  update(
    list: [number, number, number, number][],
    heroes: { id: number; x: number; y: number; ls: number }[],
    under: Phaser.GameObjects.Graphics,
    dt: number,
  ) {
    this.clock += dt;
    const present = new Set<number>();
    for (const [id, kindIndex, x, y] of list) {
      present.add(id);
      const kind = PICKUP_KINDS[kindIndex] as PickupKind;
      let item = this.items.get(id);
      if (!item) {
        item = { sprite: this.take(kind, id), kind, x, y, tx: x, ty: y, pulled: -1 };
        this.items.set(id, item);
      } else if (item.kind !== kind) {
        // Orbs that the server folded together grow in place.
        item.kind = kind;
        this.dress(item.sprite, kind);
      }
      if (Math.hypot(x - item.tx, y - item.ty) > 1 && item.pulled < 0) item.pulled = 0;
      item.tx = x;
      item.ty = y;
      this.draw(item, id, under, dt);
    }

    for (const [id, item] of this.items) {
      if (present.has(id)) continue;
      this.items.delete(id);
      let hero = 0, best = COLLECT_REACH;
      for (const h of heroes) {
        const d = Math.hypot(h.x - item.x, h.y - item.y);
        if (h.ls === 0 && d < best) { best = d; hero = h.id; }
      }
      if (hero && item.kind !== 'card' && item.kind !== 'item') {
        this.leaving.push({ sprite: item.sprite, x: item.x, y: item.y, hero, age: 0, scale: item.sprite.scaleX });
      } else this.give(item.sprite);
    }

    this.leaving = this.leaving.filter((l) => {
      l.age += dt;
      const h = heroes.find((o) => o.id === l.hero);
      if (!h || l.age >= COLLECT_SECONDS) {
        this.give(l.sprite);
        return false;
      }
      const k = (l.age / COLLECT_SECONDS) ** 2;
      l.sprite.setPosition(l.x + (h.x - l.x) * k, l.y + (h.y - 30 - l.y) * k).setScale(l.scale * (1 - 0.7 * k));
      return true;
    });
  }

  private draw(item: Item, id: number, under: Phaser.GameObjects.Graphics, dt: number) {
    const look = LOOK[item.kind] ?? LOOK.xp1;
    let bob = 0, stretch = 1;
    if (item.pulled >= 0) {
      item.pulled += dt;
      // Slow to leave the ground, then quick: the follow tightens over a quarter second.
      const rate = 5 + 30 * Math.min(1, item.pulled / 0.25) ** 2;
      const k = 1 - Math.exp(-rate * dt);
      item.x += (item.tx - item.x) * k;
      item.y += (item.ty - item.y) * k;
      stretch = 1.12;
    } else {
      item.x = item.tx;
      item.y = item.ty;
      const phase = this.clock * 3.4 + id * 1.7;
      bob = Math.sin(phase) * 5 - 5;
      under.fillStyle(0x000000, 0.28 - Math.sin(phase) * 0.06).fillEllipse(item.x, item.y + 16 * look.scale, 34 * look.scale, 11 * look.scale);
    }
    if (look.glow !== undefined) {
      // A column of light, so it can be found in a crowd.
      under.fillStyle(look.glow, 0.12).fillRect(item.x - 30, item.y - 210, 60, 230);
      under.fillStyle(look.glow, 0.14).fillRect(item.x - 14, item.y - 260, 28, 280);
    }
    item.sprite.setPosition(item.x, item.y + bob).setScale(look.scale * stretch).setDepth(look.glow === undefined ? 4 : 9);
  }

  private take(kind: string, id: number) {
    const sprite = this.spare.pop() ?? this.scene.add.sprite(0, 0, stripKey('xp_small'));
    sprite.setVisible(true);
    this.dress(sprite, kind, id);
    return sprite;
  }

  private dress(sprite: Phaser.GameObjects.Sprite, kind: string, id = 0) {
    const look = LOOK[kind] ?? LOOK.xp1;
    sprite.setScale(look.scale);
    if (!look.strip) {
      sprite.anims.stop();
      sprite.setTexture(look.texture!);
      return;
    }
    const key = stripKey(look.strip);
    // Neighbours start on different frames, so a pile of orbs does not blink in step.
    if (this.scene.anims.exists(key)) sprite.play({ key, startFrame: id % STRIPS[look.strip].frames });
  }

  private give(sprite: Phaser.GameObjects.Sprite) {
    sprite.anims.stop();
    this.spare.push(sprite.setVisible(false));
  }

  clear() {
    for (const item of this.items.values()) this.give(item.sprite);
    for (const l of this.leaving) this.give(l.sprite);
    this.items.clear();
    this.leaving = [];
  }
}
