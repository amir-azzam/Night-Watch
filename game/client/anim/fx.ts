// The one-shot effect strips (hits, deaths, shots, dodges, level ups), pooled so a crowd does
// not churn sprites. Frame sizes and rates come from the art pack's own manifest.
import type Phaser from 'phaser';
import manifest from '../../../characters/fx/manifest.json';

export type StripName = Exclude<keyof typeof manifest.assets, 'contact' | 'supply_cache'>;

interface Strip { file: string; frameWidth: number; frameHeight: number; frames: number; fps: number; loop?: boolean; origin?: number[] }

export const STRIPS = manifest.assets as unknown as Record<StripName, Strip>;
/** Shown as a CSS background on the endgame card, never loaded into the scene. */
const NOT_IN_SCENE = new Set(['contact', 'supply_cache', 'endgame_card_glow']);

export const stripKey = (name: StripName) => `fx_${name}`;

export function loadStrips(scene: Phaser.Scene) {
  for (const [name, s] of Object.entries(STRIPS) as [StripName, Strip][]) {
    if (NOT_IN_SCENE.has(name)) continue;
    scene.load.spritesheet(stripKey(name), `art/fx/${s.file}`, { frameWidth: s.frameWidth, frameHeight: s.frameHeight });
  }
}

export function createStripAnims(scene: Phaser.Scene) {
  for (const [name, s] of Object.entries(STRIPS) as [StripName, Strip][]) {
    const key = stripKey(name);
    if (NOT_IN_SCENE.has(name) || scene.anims.exists(key) || !scene.textures.exists(key)) continue;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(key, { start: 0, end: s.frames - 1 }),
      frameRate: s.fps,
      repeat: s.loop ? -1 : 0,
    });
  }
}

export interface PlayOptions {
  scale?: number;
  angle?: number;
  depth?: number;
  alpha?: number;
  tint?: number;
}

/** How many of one effect can run at once. Past this, new ones are dropped. */
const CAP: Partial<Record<StripName, number>> = { hit_spark: 24, death_burst: 20, muzzle_flash: 12 };
const DEFAULT_CAP = 8;

export class FxLayer {
  private spare: Phaser.GameObjects.Sprite[] = [];
  private live = new Map<Phaser.GameObjects.Sprite, StripName>();
  private running = new Map<StripName, number>();
  /** How many of each effect have started, for the screenshot check. */
  readonly counts: Partial<Record<StripName, number>> = {};

  constructor(private scene: Phaser.Scene) {}

  play(name: StripName, x: number, y: number, o: PlayOptions = {}) {
    const key = stripKey(name);
    const running = this.running.get(name) ?? 0;
    if (!this.scene.anims.exists(key) || running >= (CAP[name] ?? DEFAULT_CAP)) return;
    this.running.set(name, running + 1);
    this.counts[name] = (this.counts[name] ?? 0) + 1;
    const sprite = this.spare.pop() ?? this.scene.add.sprite(0, 0, key);
    const origin = STRIPS[name].origin ?? [0.5, 0.5];
    sprite.setVisible(true).setOrigin(origin[0], origin[1]).setPosition(x, y).setScale(o.scale ?? 1)
      .setRotation(o.angle ?? 0).setDepth(o.depth ?? 18).setAlpha(o.alpha ?? 1).clearTint();
    if (o.tint !== undefined) sprite.setTint(o.tint);
    this.live.set(sprite, name);
    sprite.play(key);
    sprite.once('animationcomplete', () => this.retire(sprite));
  }

  private retire(sprite: Phaser.GameObjects.Sprite) {
    const name = this.live.get(sprite);
    if (!name) return;
    this.live.delete(sprite);
    this.running.set(name, (this.running.get(name) ?? 1) - 1);
    sprite.off('animationcomplete');
    sprite.anims.stop();
    this.spare.push(sprite.setVisible(false));
  }

  clear() {
    for (const sprite of [...this.live.keys()]) this.retire(sprite);
  }
}
