// Which circle each effect gets: the `circleMap` table of docs/design-v4.md. The server says the
// type of each effect in `ct`, and a zone's kind says it for a zone. What is left to know here is
// the second thing an ability does, and which areas are strips.
import { REVIVE_RADIUS } from '../../shared/data/rules';
import {
  AURAS, AURA_RADIUS, CIRCLE_TYPES, ZONE_KINDS,
  type AuraId, type CircleType, type Fx, type MapQuestSnap, type QuestSnap, type Snapshot, type TelegraphSnap, type ZoneKind,
} from '../../shared/protocol';
import type { HeroId } from '../../shared/types';

export { CIRCLE_TYPES, type CircleType };

/** `circleDraw.order`: first wins, so it is drawn last. */
export const DRAW_ORDER: CircleType[] = ['warnBoss', 'warnEnemy', 'hazard', 'revive', 'quest', 'chest', 'heal', 'shield', 'pull', 'slow', 'damage', 'buff', 'pickup', 'arena'];

/** One circle or strip to draw. Lengths are sim units, angles radians. */
export interface Circle {
  type: CircleType;
  x: number; y: number;
  /** Radius, or half width of a strip. */
  r: number;
  /** Above 0 it is a strip this long, from x,y toward `angle`. */
  len?: number;
  angle?: number;
  /** A sector this wide in radians, toward `angle`. */
  arc?: number;
  /** 0..1: how full the warning, ring or meter is. */
  progress?: number;
  alpha?: number;
  /** A teammate's: drawn weaker, with four ticks in their seat colour. */
  seat?: number;
  /** Your own delayed strike on its way: the edge and a clock hand only. */
  mark?: boolean;
  /** Stuns or freezes, so it grows spikes. */
  frozen?: boolean;
  /** Edge only, no fill: the aura weapon that is always on. */
  bare?: boolean;
  /** 0..1 through a one off pulse, in place of the standing look. */
  pulse?: number;
  /** The second thing it does, as a small icon. */
  also?: CircleType;
  /** Heroes inside a quest circle. */
  inside?: number;
  /** A spore wall's safe way through, measured along it. */
  gap?: number;
}

interface Extra { also?: CircleType; frozen?: boolean }
const also = (type: CircleType): Extra => ({ also: type });
const slows = also('slow'), damages = also('damage'), pulls = also('pull');
const none: Extra = {};

/** The second effect of Q, E, F and R of each hero. */
export const ABILITY_EXTRA: Record<HeroId, [Extra, Extra, Extra, Extra]> = {
  pella: [none, none, none, none],
  sivra: [none, damages, none, also('buff')],
  brontel: [none, damages, none, pulls],
  ombru: [none, none, none, pulls],
  kestil: [none, none, none, none],
  dorrum: [slows, slows, none, slows],
  veskir: [none, none, none, none],
  nacreth: [damages, damages, none, { also: 'damage', frozen: true }],
  tullo: [pulls, damages, none, none],
  torven: [damages, { also: 'damage', frozen: true }, none, slows],
};

interface Look extends Extra { type: CircleType }
/** Zone kinds. null draws nothing: a mine is a model, and its ring shows only when it goes off. */
export const ZONES: Record<ZoneKind, Look | null> = {
  fire: { type: 'damage' }, acid: { type: 'hazard' }, garden: { type: 'heal', ...damages }, lock: { type: 'shield', ...pulls },
  rally: { type: 'shield', ...slows }, mine: null, wire: { type: 'damage' }, coal: { type: 'damage' }, seam: { type: 'buff' },
  basin: { type: 'pull', ...damages }, lure: { type: 'pull', ...damages }, cog: { type: 'damage' }, beacon: { type: 'buff' },
  wall: { type: 'warnBoss' }, pool: { type: 'slow', ...damages }, broken: { type: 'slow' },
};
/** Zones that are lines rather than circles. */
const STRIPS: ZoneKind[] = ['wire', 'seam', 'wall'];
/** The lure draws enemies from farther than it hurts them. */
const LURE_REACH = 340;

export interface Owner { hero: HeroId; you: boolean; seat: number }

const typeOf = (ct: number): CircleType => CIRCLE_TYPES[ct] ?? 'damage';
const yours = (owner: Owner | null) => (owner && !owner.you ? { seat: owner.seat } : {});

export function zoneCircles([kind, x, y, r, , a, len, gap]: Snapshot['z'][number], owner: Owner | null): Circle[] {
  const name = ZONE_KINDS[kind];
  const look = ZONES[name];
  if (!look) return [];
  const circle: Circle = { ...look, ...yours(owner), x, y, r };
  if (STRIPS.includes(name)) Object.assign(circle, { len, angle: a });
  if (name === 'wall' && gap >= 0) circle.gap = gap;
  return name === 'lure' ? [circle, { type: 'pull', ...yours(owner), x, y, r: LURE_REACH, bare: true, alpha: 0.5 }] : [circle];
}

export function warningCircle(t: TelegraphSnap, owner: Owner | null): Circle {
  return {
    ...(t.o ? { ...yours(owner), mark: true } : {}),
    type: typeOf(t.ct), x: t.x, y: t.y, r: t.r, len: t.len || undefined, angle: t.a, arc: t.arc || undefined,
    progress: Math.min(1, t.p), gap: t.gap >= 0 ? t.gap : undefined,
  };
}

/** The pulse a one off effect leaves, or null for what is drawn as something else (chains, nova). */
export function pulseCircle(f: Fx, owner: Owner | null): Circle | null {
  switch (f.k) {
    case 'heal':
      return { type: 'heal', x: f.x, y: f.y, r: Math.max(45, f.r) };
    case 'boom':
    case 'ring':
      return { ...yours(owner), type: typeOf(f.ct), x: f.x, y: f.y, r: f.r };
    case 'cone':
      return { ...yours(owner), type: typeOf(f.ct), x: f.x, y: f.y, r: f.r, angle: f.a, arc: f.arc < Math.PI * 2 - 0.01 ? f.arc : undefined };
    case 'beam':
      return { ...yours(owner), type: typeOf(f.ct), x: f.x, y: f.y, r: f.w / 2, len: f.len, angle: f.a };
    case 'cast': {
      const extra = owner ? ABILITY_EXTRA[owner.hero][f.s] : none;
      const circle: Circle = { ...extra, ...yours(owner), type: typeOf(f.ct), x: f.x, y: f.y, r: f.r, angle: f.a };
      if (f.sh === 'line' || f.sh === 'dash') Object.assign(circle, { r: f.w / 2, len: f.len });
      else if (f.sh === 'cone') circle.arc = f.arc;
      return circle;
    }
    default:
      return null;
  }
}

export const reviveCircle = (p: { x: number; y: number; rv: number }): Circle => ({ type: 'revive', x: p.x, y: p.y, r: REVIVE_RADIUS, progress: p.rv });

const AURA_TYPES: Record<AuraId, CircleType> = {
  wall: 'shield', bodyguard: 'shield', field_command: 'buff', field_radio: 'buff', side_by_side: 'shield', shared_healing: 'heal', shared_power: 'buff',
};

/** The standing rings a hero carries, from the bits of `PlayerSnap.au`. */
export function auraCircles(p: { x: number; y: number; au: number }, owner: Owner | null): Circle[] {
  return AURAS.flatMap((id, i) => (p.au & (1 << i)
    ? [{ ...yours(owner), type: AURA_TYPES[id], x: p.x, y: p.y, r: AURA_RADIUS[id], bare: true, alpha: 0.55 }]
    : []));
}

type Body = { x: number; y: number; ls: number };
const brackets = (x: number, y: number, r: number): Circle => ({ type: 'quest', x, y, r, bare: true });
/** A circle that fills while heroes stand in it, with how many do. */
const standing = (heroes: Body[], x: number, y: number, r: number, progress: number): Circle => (
  { type: 'quest', x, y, r, progress, inside: heroes.filter((p) => p.ls === 0 && (p.x - x) ** 2 + (p.y - y) ** 2 <= r * r).length }
);

/** The crate quest: the crate itself, then whatever its task puts on the ground. */
export function questCircles(q: QuestSnap, heroes: Body[]): Circle[] {
  if (q.phase === 'marked') return [brackets(q.x, q.y, 92)];
  if (q.phase === 'waiting') return [{ type: 'chest', x: q.x, y: q.y, r: 100, progress: q.hold }];
  const out: Circle[] = q.zones.map(([x, y, r, pct]) => (pct >= 1 ? { type: 'buff', x, y, r, bare: true } : standing(heroes, x, y, r, pct)));
  if (q.base) out.push(standing(heroes, q.base[0], q.base[1], 120, 0));
  if (q.flag && !q.flag[2]) out.push({ type: 'quest', x: q.flag[0], y: q.flag[1], r: 80, progress: q.flag[3] / 12 });
  if (q.gen) out.push(brackets(q.gen[0], q.gen[1], 100));
  if (q.hunt) out.push(brackets(q.hunt[0], q.hunt[1], 96));
  return out;
}

export function mapQuestCircles(q: MapQuestSnap, heroes: Body[]): Circle[] {
  if (q.phase !== 'active') return [];
  const out = q.points.filter((p) => !p[4]).map(([x, y, r, pct]) => (q.kind === 'destroy' ? brackets(x, y, r + 16) : standing(heroes, x, y, r, pct)));
  for (const [x, y, carrier] of q.cans) if (!carrier) out.push(brackets(x, y, 56));
  return out;
}
