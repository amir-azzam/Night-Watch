// The card pool. Weapon, passive and evolution cards come from their own tables. Everything
// else is a row in BOONS, so a new card is a new row.
import type { Choice, Rarity, Stats, WeaponId } from '../types';
import { PASSIVES } from './passives';
import type { LevelRow } from './heroes';
import { WEAPONS } from './weapons';

/**
 * Odds of each rarity for one card slot (docs/design-v2.md). A rarity with nothing left to offer
 * is skipped and the others keep their proportions. Late means level 16 or the boss is out.
 */
export const RARITY_ODDS: Record<'early' | 'late', Record<Rarity, number>> = {
  early: { common: 60, rare: 30, epic: 10, broken: 0 },
  late: { common: 35, rare: 30, epic: 20, broken: 15 },
};
export const LATE_LEVEL = 16;
export const RARITY_LABEL: Record<Rarity, string> = { common: 'Common', rare: 'Rare', epic: 'Epic', broken: 'Broken' };
export const EVOLVE_RARITY: Rarity = 'epic';

export type IconId =
  | 'blades' | 'bolt' | 'flame' | 'boomerang' | 'ring' | 'mine' | 'shell' | 'seed' | 'shield' | 'round'
  | 'damage' | 'area' | 'projectiles' | 'duration' | 'haste' | 'crit' | 'armor' | 'heart' | 'regen'
  | 'boot' | 'magnet' | 'star' | 'coin' | 'ping';

export const WEAPON_ICON: Record<WeaponId, IconId> = {
  sig_pella: 'shell', sig_sivra: 'seed', sig_brontel: 'shield', sig_torven: 'round', sig_ombru: 'flame',
  sig_kestil: 'blades', sig_dorrum: 'damage', sig_veskir: 'projectiles', sig_nacreth: 'duration', sig_tullo: 'magnet',
  orbit_blades: 'blades', chain_lightning: 'bolt', fire_arrows: 'flame', hook_blade: 'boomerang', damage_aura: 'ring', mines: 'mine',
  rivet_gun: 'round', salt_spray: 'area', tripwire: 'bolt', scrap_drone: 'crit', harbor_bell: 'ring', rail_spike: 'projectiles',
};

export const PASSIVE_ICON: Record<string, IconId> = {
  damage: 'damage', area: 'area', projectiles: 'projectiles', duration: 'duration', haste: 'haste', crit: 'crit',
  armor: 'armor', maxHp: 'heart', regen: 'regen', moveSpeed: 'boot', pickup: 'magnet', xp: 'star',
  field_kit: 'regen', steel_toes: 'boot', trophy_belt: 'star', spare_parts: 'shield', heavy_rounds: 'round', sharp_edges: 'blades',
};

const WEAPON_SUMMARY: Record<WeaponId, [use: string, evolved: string]> = {
  sig_pella: ['Lob shells that blast groups.', 'Every blast drops a second spark.'],
  sig_sivra: ['Fire seeds that splash on impact.', 'Seeds also heal a hurt friend.'],
  sig_brontel: ['Swing a shield at close zombies.', 'Swing all around, then swing again.'],
  sig_torven: ['Fire fast rounds at one target.', 'Rounds pass through slowed zombies.'],
  sig_ombru: ['Pulse heat around you.', 'Kills from the pulse burst.'],
  sig_kestil: ['Slash through nearby enemies.', 'Each cut throws a piercing gust.'],
  sig_dorrum: ['Knock enemies back.', 'A second wave follows each sweep.'],
  sig_veskir: ['Pierce a line of enemies.', 'Arrows pierce everything.'],
  sig_nacreth: ['Hit enemies with trapped seawater.', 'Drops leave slowing pools.'],
  sig_tullo: ['Send crabs after enemies.', 'Every second bite hits twice.'],
  orbit_blades: ['Spin blades around you.', 'Larger blades that never stop.'],
  chain_lightning: ['Shock the toughest enemy, then jump.', 'Longer chains that stun.'],
  fire_arrows: ['Burn the ground under enemies.', 'Larger fires that burn longer.'],
  hook_blade: ['Cut outward, then steer the return by moving.', 'Six blades fly out in every direction.'],
  damage_aura: ['Burn nearby enemies.', 'Wider burn, and the dead explode.'],
  mines: ['Leave traps behind you.', 'Many more mines, each far stronger.'],
  rivet_gun: ['Pin a row of zombies.', ''],
  salt_spray: ['Slow enemies in a cone.', ''],
  tripwire: ['Stretch a wire across your path.', ''],
  scrap_drone: ['Send a drone after the toughest enemy.', ''],
  harbor_bell: ['Push crowds away with a shockwave.', ''],
  rail_spike: ['Pierce enemies along the longest firing lane.', ''],
};

export interface BoonDef {
  name: string;
  rarity: Rarity;
  icon: IconId;
  /** Ten words at most. A function gets the number of this pick, counting from 1. */
  summary: string | ((n: number) => string);
  details: string;
  /** How many times one player can take it. Infinity for the fallback cards. */
  max: number;
  /** Lasting change. `n` is the number of stacks held. */
  apply?: (s: Stats, n: number) => void;
  /** A fallback card is only offered when the other cards cannot fill the offer. */
  scaling?: boolean;
}

/** The nth pick of a fallback card is worth n steps, so n picks are worth this many. */
const steps = (n: number) => (n * (n + 1)) / 2;

const scaling = (
  name: string, icon: IconId, details: string, summary: (n: number) => string, apply: (s: Stats, steps: number) => void,
): BoonDef => ({
  name, icon, details, summary, rarity: 'common', max: Infinity, scaling: true,
  apply: (s, n) => apply(s, steps(n)),
});

/** A card held once. What it does is in the sim, under its id. */
const once = (name: string, rarity: Rarity, icon: IconId, summary: string, details: string): BoonDef =>
  ({ name, rarity, icon, summary, details, max: 1 });

export const BOONS = {
  first_strike: once('First strike', 'common', 'damage', 'Hit healthy enemies harder.', '40% more damage above 90% HP'),
  last_stand: once('Last stand', 'rare', 'armor', 'Gain armor at low health.', '35 armor while below 35% HP'),
  hot_barrel: once('Hot barrel', 'rare', 'flame', 'Speed up signature fire after kills.', '30 haste for 4 s after every 10 kills'),
  quick_draw: once('Quick draw', 'common', 'haste', 'Shorten Q cooldown.', 'Q cools down 25% faster'),
  second_wind: once('Second wind', 'rare', 'heart', 'Heal when you cast E.', '6% of maximum HP, once every 8 s'),
  fuse_box: once('Fuse box', 'epic', 'bolt', 'Casting F resets Q.', 'At most once every 12 s'),
  deadeye: once('Deadeye', 'epic', 'crit', 'Guarantee critical hits after casting R.', 'Weapons only, for 4 s'),
  shrapnel: once('Shrapnel', 'rare', 'mine', 'Kills scatter fragments into nearby enemies.', 'Every fifth kill throws 5 fragments for 50 within 300'),
  rescue_flare: once('Rescue flare', 'common', 'flame', 'Blast enemies when you take damage.', '120 damage within 220, once every 8 s'),
  salvage: once('Salvage', 'common', 'regen', 'Orb pickups restore health.', '15 HP for every 8 orbs'),
  cold_snap: once('Cold snap', 'rare', 'duration', 'Freeze enemies when you drop below half health.', 'Radius 300 for 2 s, once every 25 s'),
  long_shot: once('Long shot', 'common', 'projectiles', 'Hit distant targets harder.', '30% more damage beyond 450'),
  close_quarters: once('Close quarters', 'common', 'area', 'Hit nearby targets harder.', '25% more damage within 180'),
  overdrive: once('Overdrive', 'epic', 'haste', 'Double every fifth signature volley.', 'The repeat follows 0.15 s later'),
  blood_trail: once('Blood trail', 'rare', 'crit', 'Critical hits cause bleeding.', '25 damage each second for 3 s'),
  double_shift: once('Double shift', 'broken', 'projectiles', 'Repeat every weapon volley.', 'One full repeat 0.2 s later'),
  borrowed_time: once('Borrowed time', 'broken', 'heart', 'Survive a lethal hit and restore health.', 'Full HP and 4 s of immunity, once every 60 s'),
  chain_reaction: once('Chain reaction', 'broken', 'mine', 'Explode every enemy you kill.', '350 damage within 250, without chaining'),
  permanent_watch: once('Permanent watch', 'broken', 'duration', 'Cut ultimate cooldown and extend its effects.', 'R cools down in 40% of the time and lasts 50% longer'),
  giant_killer: once('Giant killer', 'broken', 'damage', 'Strip health from bosses and elites on hit.', '2% of maximum HP, once a second per target'),
  bottomless_magazine: once('Bottomless magazine', 'broken', 'round', 'Triple signature fire rate.', 'Your signature weapon fires three times as often'),
  muscle: scaling('Muscle', 'damage', 'Each pick adds more damage than the last.', (n) => `+${3 * n}% damage`, (s, k) => { s.damage += 0.03 * k; }),
  padding: scaling('Padding', 'heart', 'Each pick adds more health than the last.', (n) => `+${40 * n} max HP`, (s, k) => { s.maxHp += 40 * k; }),
  plating: scaling('Plating', 'armor', 'Each pick adds more armor than the last.', (n) => `+${2 * n} armor`, (s, k) => { s.armor += 2 * k; }),
  springs: scaling('Springs', 'haste', 'Each pick shortens cooldowns more than the last.', (n) => `+${3 * n} ability haste`, (s, k) => { s.haste += 3 * k; }),
  rations: scaling('Rations', 'regen', 'Each pick heals faster than the last.', (n) => `+${n} HP per second`, (s, k) => { s.regen += k; }),
  reach: scaling('Reach', 'area', 'Each pick widens attacks more than the last.', (n) => `+${3 * n}% area`, (s, k) => { s.area += 0.03 * k; }),
  stride: scaling('Stride', 'boot', 'Each pick adds more speed than the last.', (n) => `+${5 * n} move speed`, (s, k) => { s.moveSpeed += 5 * k; }),
  focus: scaling('Focus', 'crit', 'Each pick adds more critical chance than the last.', (n) => `+${n}% critical chance`, (s, k) => { s.crit += 0.01 * k; }),
  satchel: scaling('Satchel', 'magnet', 'Each pick pulls gems from further than the last.', (n) => `+${15 * n} pickup radius`, (s, k) => { s.pickup += 15 * k; }),
} satisfies Record<string, BoonDef>;

export type BoonId = keyof typeof BOONS;
export const BOON_TABLE: Record<string, BoonDef> = BOONS;

export interface CardFace {
  key: string;
  name: string;
  rarity: Rarity;
  icon: IconId;
  tag: string;
  summary: string;
  details: string[];
}

/** Identity of a card whatever its level, used to stop repeats. A weapon keeps it when it evolves. */
export const cardKey = (c: Choice) => `${c.t === 'evolve' ? 'weapon' : c.t}:${c.id}`;

const round = (n: number) => Math.round(n * 10) / 10;
const stats = (row: LevelRow) =>
  [`${round(row.damage)} damage`, `${row.count} per cast`, `every ${row.cooldown} s`, `size ${row.area}`, row.duration ? `lasts ${row.duration} s` : '']
    .filter(Boolean).join(', ');

/** What gets better between two weapon levels, in a few words. */
function gain(from: LevelRow, to: LevelRow) {
  const parts = [
    to.count > from.count ? `+${to.count - from.count} per cast` : '',
    to.damage > from.damage ? `+${round(to.damage - from.damage)} damage` : '',
    to.cooldown < from.cooldown ? 'fires faster' : '',
    to.area > from.area ? 'larger' : '',
  ].filter(Boolean).slice(0, 3);
  const line = parts.join(', ');
  return line ? line[0].toUpperCase() + line.slice(1) : 'Stronger';
}

export function cardFace(c: Choice): CardFace {
  const key = cardKey(c);
  switch (c.t) {
    case 'weapon': {
      const def = WEAPONS[c.id];
      const row = def.levels[c.level - 1];
      const first = c.level === 1;
      return {
        key, name: def.name, icon: WEAPON_ICON[c.id], rarity: def.rarity,
        tag: first ? 'New weapon' : `Level ${c.level}`,
        summary: first ? WEAPON_SUMMARY[c.id][0] : gain(def.levels[c.level - 2], row),
        details: [def.desc, stats(row), ...(def.paired ? [`Evolves with ${PASSIVES[def.paired].name} at level 5`] : [])],
      };
    }
    case 'evolve': {
      const def = WEAPONS[c.id];
      return {
        key, name: def.evolution?.name ?? def.name, icon: WEAPON_ICON[c.id], rarity: EVOLVE_RARITY,
        tag: 'Evolution', summary: WEAPON_SUMMARY[c.id][1],
        details: [`Replaces ${def.name}`, ...(def.evolution ? [stats(def.evolution)] : [])],
      };
    }
    case 'passive': {
      const def = PASSIVES[c.id];
      const paired = Object.values(WEAPONS).filter((w) => w.paired === c.id && !w.id.startsWith('sig_')).map((w) => w.name);
      return {
        key, name: def.name, icon: PASSIVE_ICON[c.id], rarity: def.rarity,
        tag: c.stacks === 1 ? 'New passive' : `Stack ${c.stacks}`, summary: def.summary,
        details: [def.desc, ...paired.map((n) => `Needed to evolve ${n}`)],
      };
    }
    case 'boon': {
      const def = BOON_TABLE[c.id];
      return {
        key, name: def.name, icon: def.icon, rarity: def.rarity,
        tag: c.stacks > 1 ? `Stack ${c.stacks}` : def.scaling ? 'Boost' : 'Upgrade',
        summary: typeof def.summary === 'function' ? def.summary(c.stacks) : def.summary, details: [def.details],
      };
    }
  }
}
