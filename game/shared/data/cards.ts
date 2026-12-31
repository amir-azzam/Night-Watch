// The card pool. Names, text and numbers come from the design data (design.ts). This file adds
// an icon to each card and turns a choice into what a card shows.
import type { Choice, HeroId, Rarity, Stats, WeaponId } from '../types';
import { CARD_ROWS, CARD_RULES, EVOLUTIONS, ITEMS, RULES, applyOps, type CardNeeds, type CardRow, type CardTag } from './design';
import { PASSIVES } from './passives';
import type { LevelRow } from './heroes';
import { PASSIVE_MAX, WEAPON_MAX } from './rules';
import type { CardOffer, SetProgress } from '../protocol';
import { WEAPONS, usesProjectiles } from './weapons';

/**
 * Odds of each rarity for one card slot. A rarity with nothing left to offer is skipped and the
 * others keep their proportions. Endgame cards ('broken') only come up in endgame picks.
 */
export const RARITY_ODDS: Record<'early' | 'late', Record<Rarity, number>> = {
  early: { ...RULES.picks.rarityOdds.early, broken: 0 },
  late: { ...RULES.picks.rarityOdds.late, broken: 0 },
};
export const LATE_LEVEL = RULES.picks.rarityOdds.lateFromLevel;
export const RARITY_LABEL: Record<Rarity, string> = { common: 'Common', rare: 'Rare', epic: 'Epic', broken: 'Endgame' };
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

export interface BoonDef {
  name: string;
  kind: 'upgrade' | 'endgame' | 'fallback';
  tag: CardTag;
  rarity: Rarity;
  icon: IconId;
  /** Twelve words at most. A function gets the number of this pick, counting from 1. */
  summary: string | ((n: number) => string);
  details: string;
  /** How many times one player can take it. Infinity for the fallback cards. */
  max: number;
  /** Offered only in teams of at least this size. */
  minPlayers?: number;
  /** Offered only to a player who carries this many items. */
  needsItems?: number;
  needs?: CardNeeds;
  /** Offered only to this hero, or never to these. */
  hero?: HeroId;
  notFor?: HeroId[];
  /** Lasting change. `n` is the number of stacks held. */
  apply?: (s: Stats, n: number) => void;
  /** A fallback card is only offered when the other cards cannot fill the offer. */
  scaling?: boolean;
}

/** Every upgrade, endgame and fallback card of the design data, with its icon. */
const BOON_ICON = {
  first_strike: 'damage', last_stand: 'armor', hot_barrel: 'flame', quick_draw: 'haste', second_wind: 'heart',
  fuse_box: 'bolt', deadeye: 'crit', shrapnel: 'mine', rescue_flare: 'flame', salvage: 'regen', cold_snap: 'duration',
  long_shot: 'projectiles', close_quarters: 'area', overdrive: 'haste', blood_trail: 'crit',
  static_rounds: 'bolt', dodge_strike: 'boot', finisher: 'damage', crowd_breaker: 'area', heavy_abilities: 'damage',
  team_fire: 'star', shielded_dodge: 'shield', thick_skin: 'armor', kill_heal: 'heart', field_medic: 'regen',
  fast_dodge: 'boot', kill_sprint: 'boot', orb_pull: 'magnet', extra_pocket: 'coin', set_expert: 'star',
  treasure_nose: 'coin', matched_gear: 'shield', spare_plan: 'ping',
  double_shift: 'projectiles', borrowed_time: 'heart', chain_reaction: 'mine', permanent_watch: 'duration',
  giant_killer: 'damage', bottomless_magazine: 'round', rapid_abilities: 'haste', huge_attacks: 'area',
  iron_body: 'armor', blast_dodge: 'boot', life_steal: 'heart', loaded_kit: 'coin',
  muscle: 'damage', padding: 'heart', plating: 'armor', springs: 'haste', rations: 'regen', reach: 'area',
  stride: 'boot', focus: 'crit', satchel: 'magnet',
} satisfies Record<string, IconId>;

/**
 * The cards of docs/design-v4.md. Their icon is in the data, so this list only makes `has()`
 * catch a typo. test/v4.test.ts fails when it and the data differ.
 */
export const V4_CARD_IDS = [
  'hard_hitter', 'steady_aim', 'tough_frame', 'quick_feet', 'fast_recovery', 'quick_reset', 'glass_cannon', 'heavy_build',
  'specialist', 'arsenal', 'keep_moving', 'stand_ground', 'rising_power', 'wounded_fury', 'weapon_training', 'faster_attacks',
  'sidearm_training', 'wider_swings', 'piercing_shots', 'bigger_blasts', 'burning_blasts', 'stronger_pulses', 'ricochet',
  'extra_jumps', 'twin_drone', 'two_charges', 'quick_e_f', 'wider_abilities', 'casting_shield', 'q_echo', 'dodge_reset',
  'kill_charge', 'longer_red_sky', 'second_patch', 'strong_brace', 'hot_steps', 'dash_cut_kills', 'broken_ground',
  'full_marks', 'stronger_sink', 'crew_blast', 'lead_the_pack', 'shared_healing', 'side_by_side', 'avenger', 'called_target',
  'lone_wolf', 'rescue_blast', 'circle_keeper', 'set_piece', 'set_mastery', 'overflow', 'cold_finish', 'deep_winter',
  'drone_wing', 'walking_storm', 'shared_power',
] as const;

export type BoonId = keyof typeof BOON_ICON | (typeof V4_CARD_IDS)[number];

/** The nth pick of a fallback card is worth n steps, so n picks are worth this many. */
const steps = (n: number) => (n * (n + 1)) / 2;

/** "+{40n} maximum HP." reads "+80 maximum HP." on the second pick. */
const filled = (text: string, n: number) => text.replace(/\{(\d+)n\}/g, (_, k) => String(Number(k) * n));

function boon(c: CardRow): BoonDef {
  const icon = (c.icon as IconId | undefined) ?? (BOON_ICON as Record<string, IconId>)[c.id];
  if (!icon) throw new Error(`no icon for the card "${c.id}"`);
  const fallback = c.kind === 'fallback';
  return {
    name: c.name, kind: c.kind as BoonDef['kind'], tag: c.tag, rarity: c.rarity, icon,
    summary: fallback ? (n) => filled(c.effect, n) : c.effect,
    details: fallback ? 'Each pick is worth more than the last' : c.effect,
    max: c.max ?? Infinity, minPlayers: c.minPlayers, needsItems: c.needsItems, scaling: fallback || undefined,
    needs: c.needs, hero: c.hero, notFor: c.notFor,
    apply: c.stats && ((s, n) => applyOps(s, c.stats!, fallback ? steps(n) : n)),
  };
}

export const BOON_TABLE: Record<string, BoonDef> = Object.fromEntries(
  CARD_ROWS.filter((c) => c.kind === 'upgrade' || c.kind === 'endgame' || c.kind === 'fallback').map((c) => [c.id, boon(c)]),
);

export interface CardFace {
  key: string;
  name: string;
  rarity: Rarity;
  icon: IconId;
  tag: string;
  summary: string;
  details: string[];
  pairing: string;
}

export type CardKind = CardRow['kind'] | 'item';

export function cardKind(c: Choice): CardKind {
  switch (c.t) {
    case 'weapon': return 'weapon';
    case 'passive': return 'passive';
    case 'evolve': return 'evolution';
    case 'item': return 'item';
    case 'boon': return BOON_TABLE[c.id]?.kind ?? 'upgrade';
  }
}

/** Identity of a card whatever its level. An evolution and its weapon share an id, not a kind. */
export const cardKey = (c: Choice) => `${cardKind(c)}:${c.id}`;

const round = (n: number) => Math.round(n * 10) / 10;
const stats = (row: LevelRow) =>
  [`${round(row.damage)} damage`, `${row.count} per cast`, `every ${round(row.cooldown)} s`, `size ${round(row.area)}`, row.duration ? `lasts ${row.duration} s` : '']
    .filter(Boolean).join(', ');

const rowOfCard = (kind: CardRow['kind'], id: string) => CARD_ROWS.find((c) => c.kind === kind && c.id === id)!;
const heroOf = (id: WeaponId) => (id.startsWith('sig_') ? (id.slice(4) as HeroId) : null);

/** The text of what one evolution does. Class weapons and shared weapons keep it apart. */
const evolveText = (id: WeaponId) => {
  const hero = heroOf(id);
  return hero ? EVOLUTIONS[hero].effect : rowOfCard('evolution', id).effect;
};

export function cardFace(c: Choice): CardFace {
  const key = cardKey(c);
  switch (c.t) {
    case 'weapon': {
      const def = WEAPONS[c.id];
      const card = rowOfCard('weapon', c.id);
      const first = c.level === 1;
      const pairing = def.paired ? `Evolves with ${PASSIVES[def.paired].name} at level 5` : '';
      return {
        key, name: def.name, icon: WEAPON_ICON[c.id], rarity: def.rarity,
        tag: first ? 'New weapon' : `Level ${c.level}`,
        summary: first ? card.effect : card.ranks![c.level - 2],
        details: [def.desc, stats(def.levels[c.level - 1]), ...(pairing ? [pairing] : [])],
        pairing,
      };
    }
    case 'evolve': {
      const def = WEAPONS[c.id];
      return {
        key, name: def.evolution?.name ?? def.name, icon: WEAPON_ICON[c.id], rarity: EVOLVE_RARITY,
        tag: 'Evolution', summary: evolveText(c.id),
        details: [`Replaces ${def.name}`, ...(def.evolution ? [stats(def.evolution)] : [])],
        pairing: '',
      };
    }
    case 'passive': {
      const def = PASSIVES[c.id];
      const card = rowOfCard('passive', c.id);
      const paired = Object.values(WEAPONS).filter((w) => w.paired === c.id).map((w) => w.name);
      return {
        key, name: def.name, icon: PASSIVE_ICON[c.id], rarity: def.rarity,
        tag: c.stacks === 1 ? 'New passive' : `Stack ${c.stacks}`, summary: card.ranks?.[c.stacks - 1] ?? card.effect,
        details: [def.desc, ...paired.map((n) => `Needed to evolve ${n}`)],
        pairing: paired.length ? `Needed to evolve ${paired.join(', ')}` : '',
      };
    }
    case 'item': {
      const def = ITEMS[c.id];
      return { key, name: def.name, icon: 'coin', rarity: 'common', tag: 'Item', summary: def.effect, details: [def.effect], pairing: '' };
    }
    case 'boon': {
      const def = BOON_TABLE[c.id];
      return {
        key, name: def.name, icon: def.icon, rarity: def.rarity,
        tag: c.stacks > 1 ? `Stack ${c.stacks}` : def.scaling ? 'Boost' : 'Upgrade',
        summary: typeof def.summary === 'function' ? def.summary(c.stacks) : def.summary, details: [def.details], pairing: '',
      };
    }
  }
}

/** The parts of one run that scaling cards count. */
export interface LiveState {
  items: number;
  classItems: number;
  weapons: number;
  sets: number;
  hpShare: number;
  glassCannon: boolean;
}

export function woundedBonus(hpShare: number) {
  const { cap, damageBonus, perMissingHp } = CARD_RULES.wounded_fury;
  // A little slack, so exactly a tenth missing counts as one.
  return Math.min(cap!, (damageBonus as number) * Math.floor((1 - hpShare) / perMissingHp! + 1e-6));
}

export const ruleOfCard = (id: string) => CARD_ROWS.find((c) => c.id === id)!.rule!;

const percent = (share: number) => `${Math.round(share * 100)}%`;

export function liveTotal(id: string, s: LiveState): string {
  const damage = (share: number) => `Now: +${percent(share)} dmg`;
  switch (id) {
    case 'loaded_kit': {
      const per = ruleOfCard(id).perItem!;
      const added = { maxHp: per.maxHp * s.items, damage: 0 } as Stats;
      if (s.glassCannon) BOON_TABLE.glass_cannon.apply!(added, 1);
      return `${damage(per.damage * s.items)}, +${Math.round(added.maxHp)} HP`;
    }
    case 'matched_gear': {
      const per = ruleOfCard(id).perClassItem!;
      return `${damage(per.damage * s.classItems)}, +${per.armor * s.classItems} armor`;
    }
    case 'set_mastery': {
      const per = CARD_RULES.set_mastery.perActiveSet!;
      return `${damage(per.damage * s.sets)}, +${per.armor * s.sets} armor`;
    }
    case 'arsenal': return damage(CARD_RULES.arsenal.perWeapon!.damage * s.weapons);
    case 'wounded_fury': return damage(woundedBonus(s.hpShare));
    case 'rising_power': {
      const { perMinute, cap } = CARD_RULES.rising_power;
      return `${damage(0)}, then +${percent(perMinute!)} each minute up to +${percent(cap!)}`;
    }
    default: return '';
  }
}

/** A choice with everything its card shows. `set` is for item cards, `live` for scaling ones. */
/** True for a rank of Extra projectile that only adds a projectile. Ranks 2 and 4 add damage. */
export const addsOnlyProjectiles = (stacks: number) =>
  rowOfCard('passive', 'projectiles').rankStats![stacks - 1].every((o) => o.stat === 'projectiles');

/** Says which held weapons such a rank does nothing for. */
function noEffectNote(c: Choice, held: readonly WeaponId[]) {
  if (c.t !== 'passive' || c.id !== 'projectiles' || !addsOnlyProjectiles(c.stacks)) return '';
  const idle = held.filter((id) => !usesProjectiles(id)).map((id) => WEAPONS[id].name);
  return idle.length ? ` No effect on ${idle.join(', ')}.` : '';
}

/** `held` is the viewer's weapons, for notes that depend on them. */
export function cardOffer(c: Choice, set: SetProgress | null = null, held: readonly WeaponId[] = [], live?: LiveState): CardOffer {
  const face = cardFace(c);
  const kind = cardKind(c);
  const boon = c.t === 'boon' ? BOON_TABLE[c.id] : null;
  const rank = c.t === 'weapon' ? c.level : c.t === 'passive' || c.t === 'boon' ? c.stacks : 1;
  const maxRank = c.t === 'weapon' ? WEAPON_MAX : c.t === 'passive' ? PASSIVE_MAX : boon ? (boon.max === Infinity ? 0 : boon.max) : 1;
  return {
    ...c, key: face.key, kind, name: face.name, effect: face.summary + noEffectNote(c, held), rarity: face.rarity, tag: cardTag(c),
    rank, maxRank, endgame: kind === 'endgame', evolution: kind === 'evolution', set,
    pairing: face.pairing, now: live && c.t === 'boon' ? liveTotal(c.id, live) : '',
  };
}

/** The tag of the card behind a choice. */
export function cardTag(c: Choice): CardTag {
  if (c.t === 'item') return ITEMS[c.id].tag;
  if (c.t === 'boon') return BOON_TABLE[c.id].tag;
  return rowOfCard(c.t === 'evolve' ? (heroOf(c.id) ? 'weapon' : 'evolution') : c.t, c.id).tag;
}
