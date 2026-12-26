// Build items, set bonuses and the cards that react to what a hero does. The numbers are those
// of the `rule` fields in docs/design-v3.md.
import {
  BUILD_SETS, ITEMS, ITEM_DROPS, ITEM_IDS, VISUALS, type ClassId, type SetId, type SetRow,
} from '../../shared/data/design';
import { HEROES } from '../../shared/data/heroes';
import { DODGE, DODGE_MIN_COOLDOWN } from '../../shared/data/rules';
import { circleType, type SetProgress } from '../../shared/protocol';
import type { HeroId, ItemId } from '../../shared/types';
import { later } from './effects';
import { forEachInCircle, hurtEnemy, nearestEnemies, slowEnemy, stunEnemy, typeOf, type HitInfo } from './enemies';
import { dist2 } from './geometry';
import { grabPickups } from './pickups';
import { addShield, has, hasItem, hasSet, heal, isAlive, trigger, type Player } from './players';
import type { World } from './world';

export const classOf = (hero: HeroId): ClassId => VISUALS.classes.find((c) => c.name === HEROES[hero].class)!.id;
export const classSets = (hero: HeroId): SetRow[] => BUILD_SETS.filter((s) => s.class === classOf(hero));

export const setNeed = (p: Pick<Player, 'boons'>) => (p.boons.some((b) => b.id === 'set_expert') ? 2 : 3);
export const slotsOf = (p: Pick<Player, 'boons'>) => ITEM_DROPS.slots + (p.boons.some((b) => b.id === 'extra_pocket') ? 1 : 0);

const heldIn = (set: SetRow, items: readonly ItemId[]) => set.items.filter((i) => items.includes(i)).length;

export const activeSets = (p: Pick<Player, 'hero' | 'items' | 'boons'>): Set<SetId> =>
  new Set(classSets(p.hero).filter((s) => heldIn(s, p.items) >= setNeed(p)).map((s) => s.id));

/** `have` stops at `need`, so a fourth item never shows as "4 of 3". */
const progressOf = (p: Player, s: SetRow, have: number): SetProgress =>
  ({ id: s.id, name: s.name, have: Math.min(setNeed(p), have), need: setNeed(p), bonus: s.bonus });

export const setProgress = (p: Player): SetProgress[] => classSets(p.hero).map((s) => progressOf(p, s, heldIn(s, p.items)));

/** The line on an item card: the set it counts toward for this class, after picking it. */
export function setOfItem(p: Player, id: ItemId): SetProgress | null {
  const s = classSets(p.hero).find((x) => x.items.includes(id));
  return s ? progressOf(p, s, heldIn(s, p.items) + 1) : null;
}

/**
 * The items of one item pick: one that continues a started class set (any unfinished one before
 * that), one from a different unfinished set, then anything not owned. Empty when the hero is full.
 */
export function rollItems(p: Player, rng: () => number): ItemId[] {
  if (p.items.length >= slotsOf(p)) return [];
  const count = has(p, 'treasure_nose') ? ITEM_DROPS.choices + 1 : ITEM_DROPS.choices;
  const out: ItemId[] = [];
  const free = (id: ItemId) => !p.items.includes(id) && !out.includes(id) && !ITEMS[id].notFor?.includes(p.hero);
  const take = (from: readonly ItemId[]) => {
    const pool = from.filter(free);
    const id = pool[Math.floor(rng() * pool.length)];
    if (id !== undefined) out.push(id);
    return id;
  };
  const open = classSets(p.hero).filter((s) => heldIn(s, p.items) < setNeed(p));
  const started = open.filter((s) => heldIn(s, p.items) > 0);
  const first = take((started.length ? started : open).flatMap((s) => s.items));
  take(open.filter((s) => !s.items.includes(first!)).flatMap((s) => s.items));
  while (out.length < count && take(ITEM_IDS) !== undefined);
  return out;
}

/** Is a living hero that `pred` accepts within `r` of a point? */
export const anyNear = (world: World, x: number, y: number, r: number, pred: (o: Player) => boolean) =>
  world.players.some((o) => isAlive(o) && pred(o) && dist2(x, y, o.x, o.y) <= r * r);

/** Everything a hero's cards, items and sets multiply one hit by. */
export function damageBonus(world: World, by: Player, i: number, info: HitInfo): number {
  const pool = world.enemies;
  const d2 = dist2(by.x, by.y, pool.x[i], pool.y[i]);
  let k = 1;
  if (has(by, 'first_strike') && pool.hp[i] > pool.maxHp[i] * 0.9) k *= 1.4;
  if (has(by, 'finisher') && pool.hp[i] < pool.maxHp[i] * 0.3) k *= 1.3;
  if (has(by, 'long_shot') && d2 > 450 ** 2) k *= 1.3;
  if (has(by, 'close_quarters') && d2 <= 180 ** 2) k *= 1.25;
  if (hasItem(by, 'scope') && d2 > 450 ** 2) k *= 1.2;
  if (hasItem(by, 'whetstone') && d2 <= 200 ** 2) k *= 1.2;
  // Two radios do not add up.
  if (anyNear(world, by.x, by.y, 350, (o) => hasItem(o, 'field_radio'))) k *= 1.08;
  if (world.time < (by.until.dodgeStrike ?? 0)) k *= 1.3;
  if (world.time < (by.until.medic ?? 0)) k *= 1.15;
  if (has(by, 'crowd_breaker')) k *= 1 + by.crowd;
  if (has(by, 'heavy_abilities') && info.slot !== undefined && info.slot <= 2) k *= 1.25;
  if (has(by, 'team_fire') && anyNear(world, by.x, by.y, 300, (o) => o !== by)) k *= 1.2;
  if (hasSet(by, 'hit_and_run')) k *= 1 + Math.min(0.4, Math.max(0, Math.floor((by.stats.moveSpeed - 450) / 10)) * 0.01);
  if (hasSet(by, 'long_sight')) k *= 1 + Math.min(0.3, Math.floor(Math.sqrt(d2) / 50) * 0.02);
  if (hasSet(by, 'suppression') && world.time < pool.slowUntil[i]) k *= 1.2;
  return k;
}

const every = (p: Player, key: string, n: number) => (p.counters[key] = (p.counters[key] ?? 0) + 1) % n === 0;

/** A blast from a set or a card. It strikes as 'extra', so it cannot set off another one. */
function burstAt(world: World, p: Player, x: number, y: number, r: number, damage: number) {
  later(world, 0, () => {
    world.fx.push({ k: 'boom', x, y, r, o: p.id, ct: circleType('damage') });
    forEachInCircle(world, x, y, r, (j) => hurtEnemy(world, j, damage, p, 'extra'));
  });
}

/** A slow that never weakens one already on the enemy. */
function chill(world: World, i: number, p: Player) {
  const { slowUntil, slowBy } = world.enemies;
  if (world.time < slowUntil[i] && slowBy[i] > 0.15) return;
  slowEnemy(world, i, 0.15, 1, 0, p);
}

/** What a weapon hit leaves behind. Burns and bleeds do not stack, they restart. */
export function onWeaponHit(world: World, i: number, p: Player) {
  const pool = world.enemies;
  const x = pool.x[i], y = pool.y[i], id = pool.id[i];
  if (pool.alive[i]) {
    if (hasItem(p, 'fuel_can')) {
      pool.burnUntil[i] = world.time + 2;
      pool.burnBy[i] = p.id;
    }
    if (hasSet(p, 'bleed_out')) {
      pool.bleedUntil[i] = world.time + 3;
      pool.bleedBy[i] = p.id;
      pool.bleedDps[i] = 30;
    }
    if (hasItem(p, 'coolant_lines') || hasSet(p, 'suppression')) chill(world, i, p);
    if (hasItem(p, 'stun_charges') && every(p, 'stunCharges', 12)) stunEnemy(world, i, 0.6, p);
  }
  if (has(p, 'static_rounds') && every(p, 'static', 10)) {
    later(world, 0, () => {
      const near = nearestEnemies(world, x, y, 260, 4).filter((j) => pool.id[j] !== id).slice(0, 3);
      for (const j of near) {
        world.fx.push({ k: 'chain', pts: [Math.round(x), Math.round(y), Math.round(pool.x[j]), Math.round(pool.y[j])], o: p.id });
        hurtEnemy(world, j, 40, p, 'extra');
      }
    });
  }
}

export function onRobotHit(world: World, p: Player, x: number, y: number) {
  if (hasSet(p, 'explosive_crew') && every(p, 'robotHits', 4)) burstAt(world, p, x, y, 140, 120);
}

/** One swing, pulse or blast hit this many enemies. */
export function attackHits(world: World, p: Player, hits: number) {
  if (hits >= 4 && hasSet(p, 'brawler')) heal(world, p, p.stats.maxHp * 0.015);
}

export const blastBonus = (p: Player, hits: number) => (hits >= 5 && hasSet(p, 'big_blast') ? 1.3 : 1);

/** What a kill by a hero's own weapon or ability sets off. */
export function onKillBuild(world: World, p: Player, x: number, y: number, kill: { crit: boolean; stunned: boolean }) {
  if (has(p, 'kill_heal') && every(p, 'killHeal', 8)) heal(world, p, p.stats.maxHp * 0.01);
  if (has(p, 'kill_sprint')) p.until.sprint = world.time + 2;
  if (hasSet(p, 'firestorm') && every(p, 'firestorm', 3)) burstAt(world, p, x, y, 130, 90);
  if (hasSet(p, 'shatter') && kill.stunned) burstAt(world, p, x, y, 150, 110);
  if (kill.crit && hasSet(p, 'executioner')) {
    p.cd[0] = Math.max(0, p.cd[0] - 1);
    p.dodgeReadyAt -= 1;
  }
}

/** Weapons of a hero standing near a Field command attack faster. */
export const auraRate = (world: World, p: Player) =>
  (anyNear(world, p.x, p.y, 350, (o) => hasSet(o, 'field_command')) ? 1.12 : 1);

export const robotsOf = (p: Player) => p.weapons.find((w) => w.id === 'sig_tullo')?.minions.length ?? 0;

export function dodgeCooldown(world: World, p: Player): number {
  let s = has(p, 'blast_dodge') ? 1.5 : DODGE.cooldown;
  if (has(p, 'fast_dodge')) s *= 0.7;
  if (hasItem(p, 'knee_pads')) s *= 0.8;
  return Math.max(DODGE_MIN_COOLDOWN, s * world.dodgeScale);
}

export function onDodge(world: World, p: Player) {
  p.lastDashAt = world.time;
  if (has(p, 'dodge_strike')) p.until.dodgeStrike = world.time + 3;
  if (has(p, 'shielded_dodge')) addShield(world, p, 120, 3);
  if (hasSet(p, 'momentum')) p.momentum = true;
  if (has(p, 'blast_dodge')) {
    world.fx.push({ k: 'boom', x: p.x, y: p.y, r: 260, o: p.id, ct: circleType('damage') });
    forEachInCircle(world, p.x, p.y, 260, (i) => hurtEnemy(world, i, 400, p, 'extra'));
  }
}

/** The cards that run on a clock. */
export function updateProcs(world: World, p: Player, dt: number) {
  if (!isAlive(p)) return;
  if (has(p, 'crowd_breaker') && world.time >= (p.until.crowd ?? 0)) {
    p.until.crowd = world.time + 0.25;
    let n = 0;
    forEachInCircle(world, p.x, p.y, 250, (i) => {
      const type = typeOf(world, i);
      if (type !== 'pod' && type !== 'nest') n++;
    });
    p.crowd = Math.min(0.32, n * 0.04);
  }
  if (trigger(world, p, 'orb_pull', 25)) grabPickups(world, p, (x, y) => dist2(x, y, p.x, p.y) <= 900 ** 2, true);
  if (p.lifeBank > 0) {
    // Life steal pays out at no more than 60 HP a second.
    p.lifeBank = Math.min(p.lifeBank, 60);
    const give = Math.min(p.lifeBank, 60 * dt);
    p.lifeBank -= give;
    p.hp = Math.min(p.stats.maxHp, p.hp + give);
  }
}
