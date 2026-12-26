// Build items, set bonuses and the cards that react to what a hero does. The numbers are those
// of the `rule` fields in docs/design-v3.md.
import {
  BUILD_SETS, CARD_RULES, ITEMS, ITEM_DROPS, ITEM_IDS, VISUALS, type ClassId, type SetId, type SetRow,
} from '../../shared/data/design';
import { WEAPONS } from '../../shared/data/weapons';
import { HEROES } from '../../shared/data/heroes';
import { DODGE, DODGE_MIN_COOLDOWN } from '../../shared/data/rules';
import { circleType, type SetProgress } from '../../shared/protocol';
import type { HeroId, ItemId } from '../../shared/types';
import { later } from './effects';
import { forEachInCircle, hurtEnemy, nearestEnemies, slowEnemy, stunEnemy, typeOf, type HitInfo } from './enemies';
import { dist2 } from './geometry';
import { grabPickups } from './pickups';
import { addShield, byRank, has, hasItem, hasSet, heal, isAlive, ready, shareHeal, trigger, type Player } from './players';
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
  return k * cardBonus(world, by, i, info);
}

/** The damage multiplier of the v4 cards, from the numbers in their rules. */
function cardBonus(world: World, by: Player, i: number, info: HitInfo): number {
  const R = CARD_RULES;
  const stunned = world.time < world.enemies.stunUntil[i];
  let k = 1;
  const add = (share: number) => (k *= 1 + share);
  const other = info.weapon !== undefined && !info.classWeapon;
  if (has(by, 'specialist') && info.weapon !== undefined) k *= info.classWeapon ? R.specialist.classWeapon! : R.specialist.otherWeapons!;
  if (info.classWeapon) add(byRank(by, 'weapon_training', R.weapon_training.damageBonus, 0));
  if (other) add(byRank(by, 'sidearm_training', R.sidearm_training.damageBonus, 0));
  if (info.weapon && (WEAPONS[info.weapon].kind === 'nova' || WEAPONS[info.weapon].kind === 'aura') && has(by, 'stronger_pulses')) {
    add(R.stronger_pulses.damageBonus as number);
  }
  if (has(by, 'arsenal')) add(R.arsenal.perWeapon!.damage * by.weapons.length);
  if (has(by, 'keep_moving') && by.movingFor >= R.keep_moving.afterSeconds!) add(R.keep_moving.damageBonus as number);
  if (has(by, 'stand_ground') && by.stillFor >= R.stand_ground.afterSeconds!) add(R.stand_ground.damageBonus as number);
  if (has(by, 'rising_power')) {
    const minutes = Math.floor((world.time - (by.until.rising ?? world.time)) / 60);
    add(Math.min(R.rising_power.cap!, R.rising_power.perMinute! * minutes));
  }
  if (has(by, 'wounded_fury')) {
    const tenths = Math.floor((1 - by.hp / by.stats.maxHp) / R.wounded_fury.perMissingHp! + 1e-6);
    add(Math.min(R.wounded_fury.cap!, (R.wounded_fury.damageBonus as number) * tenths));
  }
  if (has(by, 'avenger') && world.players.some((o) => o !== by && !isAlive(o))) add(R.avenger.damageBonus as number);
  if (has(by, 'lone_wolf') && !anyNear(world, by.x, by.y, R.lone_wolf.radius!, (o) => o !== by)) add(R.lone_wolf.damageBonus as number);
  if (has(by, 'cold_finish') && stunned) add(R.cold_finish.damageBonus as number);
  // Two auras do not add up.
  if (anyNear(world, by.x, by.y, R.shared_power.aura!, (o) => has(o, 'shared_power'))) add(R.shared_power.damageBonus as number);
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

/** Burns do not stack. A weaker one never replaces a stronger one that is still on. */
export function ignite(world: World, i: number, p: Player, dps: number, seconds: number) {
  const pool = world.enemies;
  if (world.time < pool.burnUntil[i] && pool.burnDps[i] > dps) return;
  pool.burnDps[i] = dps;
  pool.burnUntil[i] = world.time + seconds;
  pool.burnBy[i] = p.id;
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
    if (hasItem(p, 'fuel_can')) ignite(world, i, p, 15, 2);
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
  (anyNear(world, p.x, p.y, 350, (o) => hasSet(o, 'field_command')) ? 1.12 : 1)
  * byRank(p, 'faster_attacks', CARD_RULES.faster_attacks.weaponRate, 1)
  // Lead the pack: a Wolf call that walks with its caller.
  * (world.zones.some((z) => z.weaponRate && dist2(p.x, p.y, z.x, z.y) <= z.r * z.r)
    ? (CARD_RULES.lead_the_pack.weaponRate as number) : 1);

export const robotsOf = (p: Player) => p.weapons.find((w) => w.id === 'sig_tullo')?.minions.length ?? 0;

export function dodgeCooldown(world: World, p: Player): number {
  let s = has(p, 'blast_dodge') ? 1.5 : DODGE.cooldown;
  if (has(p, 'fast_dodge')) s *= 0.7;
  if (hasItem(p, 'knee_pads')) s *= 0.8;
  return Math.max(DODGE_MIN_COOLDOWN, s * world.dodgeScale);
}

export function onDodge(world: World, p: Player) {
  p.lastDashAt = world.time;
  if (has(p, 'dodge_reset')) {
    for (let slot = 0; slot < 3; slot++) p.cd[slot] = Math.max(0, p.cd[slot] - CARD_RULES.dodge_reset.cutSeconds!);
  }
  if (has(p, 'dodge_strike')) p.until.dodgeStrike = world.time + 3;
  if (has(p, 'shielded_dodge')) addShield(world, p, 120, 3);
  if (hasSet(p, 'momentum')) p.momentum = true;
  if (has(p, 'blast_dodge')) {
    world.fx.push({ k: 'boom', x: p.x, y: p.y, r: 260, o: p.id, ct: circleType('damage') });
    forEachInCircle(world, p.x, p.y, 260, (i) => hurtEnemy(world, i, 400, p, 'extra'));
  }
}

/** Deep winter, Walking storm and Drone wing. */
function updateEndgame(world: World, p: Player, dt: number) {
  const { x, y, id } = world.enemies;
  const zap = (i: number, fromX: number, fromY: number, damage: number) => {
    world.fx.push({ k: 'chain', pts: [Math.round(fromX), Math.round(fromY), Math.round(x[i]), Math.round(y[i])], o: p.id });
    hurtEnemy(world, i, damage, p, 'extra');
  };
  const winter = CARD_RULES.deep_winter;
  if (has(p, 'deep_winter') && ready(world, p, 'deep_winter', winter.every!)) {
    world.fx.push({ k: 'ring', x: p.x, y: p.y, r: winter.radius!, o: p.id, ct: circleType('slow') });
    forEachInCircle(world, p.x, p.y, winter.radius!, (i) => {
      // She is only slowed.
      if (typeOf(world, i) === 'hive_mother') slowEnemy(world, i, 0, winter.boss!.seconds, winter.boss!.slow, p);
      else stunEnemy(world, i, winter.stun!, p);
    });
  }
  const storm = CARD_RULES.walking_storm;
  if (has(p, 'walking_storm') && ready(world, p, 'walking_storm', storm.every!)) {
    for (const i of nearestEnemies(world, p.x, p.y, storm.radius!, storm.targets!)) zap(i, x[i], y[i] - 300, storm.damage!);
  }
  const wing = CARD_RULES.drone_wing;
  if (!has(p, 'drone_wing') || (p.wing -= dt) > 0) return;
  p.wing += wing.every!;
  const found = nearestEnemies(world, p.x, p.y, wing.range!, wing.drones!);
  if (!found.length) { p.wing = 0; return; }
  for (const [k, at] of wingPositions(world, p).entries()) {
    const i = found[k % found.length];
    if (world.enemies.alive[i] && id[i]) zap(i, at.x, at.y, wing.damage!);
  }
}

/** Where the drones of Drone wing fly: a slow circle over their owner. */
export const wingPositions = (world: World, p: Player) => Array.from({ length: CARD_RULES.drone_wing.drones! }, (_, k) => {
  const a = world.time * 1.4 + (k * Math.PI) / 2;
  return { x: p.x + Math.cos(a) * 110, y: p.y - 60 + Math.sin(a) * 70, a };
});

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
  updateEndgame(world, p, dt);
  if (trigger(world, p, 'orb_pull', 25)) grabPickups(world, p, (x, y) => dist2(x, y, p.x, p.y) <= 900 ** 2, true);
  if (p.lifeBank > 0) {
    // Life steal pays out at no more than 60 HP a second.
    p.lifeBank = Math.min(p.lifeBank, 60);
    const give = Math.min(p.lifeBank, 60 * dt);
    p.lifeBank -= give;
    p.hp = Math.min(p.stats.maxHp, p.hp + give);
    shareHeal(world, p, give, null);
  }
}
