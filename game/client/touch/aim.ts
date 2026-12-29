// What a touch cast points at. A tap picks a target for you, a drag is taken as it comes.
// The answer is where to put the cursor, since the server aims every cast with it.
import { abilityBar } from '../../shared/data/abilityBar';
import type { Shape } from '../../shared/data/heroes';
import { ENEMY_STRIDE } from '../../shared/protocol';
import { ENEMY_TYPES, type HeroId } from '../../shared/types';
import type { Point } from './math';

const POD = ENEMY_TYPES.indexOf('pod'), BOSS = ENEMY_TYPES.indexOf('hive_mother');

/** How far ahead a circle lands with nothing to aim it at, as the server does. */
const FACING_REACH = 300;
/** A direction is sent as a point this far out, so your own small movements barely turn it. */
const FAR = 1200;

export type AbilityAim =
  /** Fires the moment it is pressed. */
  | { kind: 'instant' }
  /** Points a way: a lane, a cone or a dash. `backward` is a dash that travels away from its aim. */
  | { kind: 'way'; shape: 'line' | 'dash' | 'cone'; length: number; width: number; range: number; angle: number; backward: boolean }
  /** Lands a circle somewhere within reach. */
  | { kind: 'spot'; range: number; radius: number };

export function abilityAim(hero: HeroId, slot: number): AbilityAim {
  const a = abilityBar(hero)[slot];
  const shape: Shape = a.shape;
  // Mine trail drops along the path walked, and Cut back returns to where Dash cut began.
  if ((hero === 'pella' && slot === 1) || (hero === 'kestil' && slot === 2)) return { kind: 'instant' };
  if (shape === 'self' || shape === 'ally') return { kind: 'instant' };
  if (shape === 'circle' || shape === 'zone') return a.range === 0 ? { kind: 'instant' } : { kind: 'spot', range: a.range, radius: a.radius };
  return { kind: 'way', shape, length: a.length, width: a.width, range: a.range, angle: (a.angle * Math.PI) / 180, backward: hero === 'pella' && shape === 'dash' };
}

/** Where the cursor goes: a way that follows the hero, or a spot that stays on the ground. */
export type Aim = { way: Point } | { spot: Point };

export const cursorFor = (aim: Aim, hero: Point): Point =>
  'spot' in aim ? aim.spot : { x: hero.x + aim.way.x * FAR, y: hero.y + aim.way.y * FAR };

const norm = (x: number, y: number): Point | null => {
  const len = Math.hypot(x, y);
  return len > 1e-6 ? { x: x / len, y: y / len } : null;
};

/** The nearest zombie within `reach`, pods aside. With `bossFirst`, the boss in reach wins. */
export function nearestTarget(enemies: number[], from: Point, reach: number, bossFirst: boolean): Point | null {
  let best: Point | null = null, bestFar = reach;
  for (let i = 0; i + ENEMY_STRIDE <= enemies.length; i += ENEMY_STRIDE) {
    const type = enemies[i + 1], x = enemies[i + 2], y = enemies[i + 3];
    if (type === POD) continue;
    const far = Math.hypot(x - from.x, y - from.y);
    if (far > reach) continue;
    if (bossFirst && type === BOSS) return { x, y };
    if (far <= bestFar) {
      best = { x, y };
      bestFar = far;
    }
  }
  return best;
}

export interface TapContext {
  hero: Point;
  enemies: number[];
  /** The way you last walked. */
  facing: Point;
  /** What the stick says now, zero when it is at rest. */
  stick: Point;
}

/** The aim of a tap, or null where there is nothing to aim. */
export function tapAim(spec: AbilityAim, slot: number, ctx: TapContext): Aim | null {
  if (spec.kind === 'instant') return null;
  const facing = norm(ctx.facing.x, ctx.facing.y) ?? { x: 1, y: 0 };
  if (spec.kind === 'way' && spec.shape === 'dash') {
    const travel = norm(ctx.stick.x, ctx.stick.y) ?? facing;
    return { way: spec.backward ? { x: -travel.x, y: -travel.y } : travel };
  }
  const reach = spec.kind === 'spot' ? spec.range + spec.radius : spec.shape === 'cone' ? spec.range : spec.length;
  const target = nearestTarget(ctx.enemies, ctx.hero, reach, slot === 3);
  const dir = (target && norm(target.x - ctx.hero.x, target.y - ctx.hero.y)) ?? facing;
  if (spec.kind === 'way') return { way: dir };
  const far = Math.min(spec.range, target ? Math.hypot(target.x - ctx.hero.x, target.y - ctx.hero.y) : FACING_REACH);
  return { spot: { x: ctx.hero.x + dir.x * far, y: ctx.hero.y + dir.y * far } };
}

/** The aim of a drag toward `dir` on the ground, `share` of the way to full range. */
export function dragAim(spec: AbilityAim, hero: Point, dir: Point, share: number): Aim | null {
  if (spec.kind === 'instant') return null;
  if (spec.kind === 'spot') return { spot: { x: hero.x + dir.x * spec.range * share, y: hero.y + dir.y * spec.range * share } };
  // The preview and the thumb show where the hero ends up, so a backward dash aims the other way.
  return { way: spec.backward ? { x: -dir.x, y: -dir.y } : dir };
}
