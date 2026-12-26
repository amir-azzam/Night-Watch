// The data shapes of the game. Logic is written against these.

export type HeroId =
  | 'pella' | 'sivra' | 'brontel' | 'ombru' | 'kestil'
  | 'dorrum' | 'veskir' | 'nacreth' | 'tullo' | 'torven';

export type SharedWeaponId =
  | 'orbit_blades' | 'chain_lightning' | 'fire_arrows' | 'hook_blade' | 'damage_aura' | 'mines'
  | 'rivet_gun' | 'salt_spray' | 'tripwire' | 'scrap_drone' | 'harbor_bell' | 'rail_spike';
export type WeaponId = SharedWeaponId | `sig_${HeroId}`;

export type PassiveId =
  | 'damage' | 'area' | 'projectiles' | 'duration' | 'haste' | 'crit'
  | 'armor' | 'maxHp' | 'regen' | 'moveSpeed' | 'pickup' | 'xp'
  | 'field_kit' | 'steel_toes' | 'trophy_belt' | 'spare_parts' | 'heavy_rounds' | 'sharp_edges';

export type Rarity = 'common' | 'rare' | 'epic' | 'broken';

export type WeaponKind =
  | 'projectile' | 'orbit' | 'zone' | 'chain' | 'aura' | 'mine' | 'cone'
  | 'nova' | 'beam' | 'wire' | 'drone' | 'crab' | 'hook';

/** Order is the wire and typed-array encoding of an enemy type. */
export const ENEMY_TYPES = [
  'shambler', 'runner', 'spitter', 'bloater', 'brute', 'nest', 'hive_mother', 'pod',
] as const;
export type EnemyTypeId = (typeof ENEMY_TYPES)[number];

/** Every hero and passive modifier lives in this one record (mechanics doc section 6). */
export interface Stats {
  damage: number; // multiplier
  area: number; // multiplier
  projectiles: number; // added count
  duration: number; // multiplier
  haste: number; // cooldown = base * 100 / (100 + haste)
  crit: number; // chance 0..1
  critMult: number;
  armor: number; // damage taken = 100 / (100 + armor)
  maxHp: number;
  regen: number; // hp per second
  moveSpeed: number; // units per second
  pickup: number; // radius in units
  xp: number; // multiplier
  healing: number; // multiplier on healing received
  knockResist: number; // 0..1, share of a knockback ignored
  eliteDamage: number; // extra damage share against elites and bosses
  shieldPower: number; // multiplier on shields received
  thorns: number; // damage returned to a zombie that touches you
}

export interface WeaponSlot { id: WeaponId; level: number; evolved: boolean }
export interface PassiveSlot { id: PassiveId; stacks: number }
/** A card from the BOONS table that a player holds. */
export interface BoonSlot { id: string; stacks: number }
/** A build item from the design data, like 'plate_carrier'. */
export type ItemId = string;

export type Choice =
  | { t: 'weapon'; id: WeaponId; level: number } // level after picking
  | { t: 'passive'; id: PassiveId; stacks: number } // stacks after picking
  | { t: 'evolve'; id: WeaponId }
  | { t: 'boon'; id: string; stacks: number }
  | { t: 'item'; id: ItemId };

/** Why the sim is paused for a pick. 'boss' is the extra draft when the boss arrives. */
export type PickSource = 'level' | 'card' | 'boss' | 'item';

export type QuestKind = 'domination' | 'flag' | 'defend' | 'hunt';

/** lobby -> running -> levelup -> countdown -> running -> boss -> won | lost */
export type RunState =
  | { kind: 'lobby' }
  | { kind: 'running' }
  | { kind: 'levelup'; resume: 'running' | 'boss'; source: PickSource; timeLeft: number; round: number }
  | { kind: 'countdown'; resume: 'running' | 'boss'; timeLeft: number }
  | { kind: 'boss' }
  | { kind: 'won' }
  | { kind: 'lost'; reason: 'wiped' | 'enrage' };
export type Phase = RunState['kind'];

/** alive -> downed -> (revived) alive, or downed -> dead -> (respawn) alive */
export type LifeState =
  | { kind: 'alive' }
  // revive: seconds of teammate presence. selfIn: seconds until a Second chance stands them up
  | { kind: 'downed'; timeLeft: number; revive: number; selfIn?: number }
  | { kind: 'dead'; respawnIn: number };

/**
 * manual: weapons and abilities follow the cursor. auto (full auto): weapons pick the nearest
 * zombie and abilities cast by themselves when they are of use. cursor (auto basic): weapons pick
 * for themselves, abilities are cast by the player toward the cursor and never by themselves.
 */
export const AIM_MODES = ['manual', 'auto', 'cursor'] as const;
export type AimMode = (typeof AIM_MODES)[number];

export interface Team { xp: number; level: number; gold: number; kills: number }
