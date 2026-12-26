// Which sounds a change between two snapshots calls for. Pure, so it can be tested.
import type { Fx, ProjKind, Snapshot } from '../../shared/protocol';

export const SFX = [
  'shot_rifle', 'shot_cannon', 'shot_bow', 'shot_magic', 'hit', 'zombie_death', 'zombie_groan', 'player_hurt',
  'levelup', 'card_pick', 'countdown_tick', 'countdown_go', 'pickup_xp', 'chest_open', 'boss_roar', 'ui_click',
] as const;
export type Sfx = (typeof SFX)[number];
export type Music = 'menu' | 'run' | 'boss';

/** Seconds between two plays of one sound, how much its pitch varies, and its loudness. */
export const SOUND_RULES: Record<Sfx, { gap: number; vary: number; gain: number }> = {
  shot_rifle: { gap: 0.09, vary: 0.05, gain: 0.35 },
  shot_cannon: { gap: 0.12, vary: 0.05, gain: 0.5 },
  shot_bow: { gap: 0.1, vary: 0.06, gain: 0.45 },
  shot_magic: { gap: 0.1, vary: 0.06, gain: 0.4 },
  hit: { gap: 0.07, vary: 0.1, gain: 0.25 },
  zombie_death: { gap: 0.09, vary: 0.2, gain: 0.45 },
  zombie_groan: { gap: 3, vary: 0.15, gain: 0.35 },
  player_hurt: { gap: 0.35, vary: 0.05, gain: 0.7 },
  levelup: { gap: 0.3, vary: 0, gain: 0.8 },
  card_pick: { gap: 0.1, vary: 0, gain: 0.6 },
  countdown_tick: { gap: 0.2, vary: 0, gain: 0.7 },
  countdown_go: { gap: 0.2, vary: 0, gain: 0.8 },
  pickup_xp: { gap: 0.08, vary: 0.08, gain: 0.3 },
  chest_open: { gap: 0.2, vary: 0.03, gain: 0.7 },
  boss_roar: { gap: 4, vary: 0, gain: 1 },
  ui_click: { gap: 0.05, vary: 0, gain: 0.5 },
};

export const SHOT_SOUND: Record<ProjKind, Sfx | null> = {
  round: 'shot_rifle', shell: 'shot_cannon', arrow: 'shot_bow', hook: 'shot_bow', seed: 'shot_magic', blade: null,
  rivet: 'shot_rifle', drop: 'shot_magic', crab: null, drone: null,
};

type CastFx = Extract<Fx, { k: 'cast' }>;

const BY_SHAPE: Record<CastFx['sh'], Sfx> = {
  circle: 'shot_cannon', line: 'shot_bow', cone: 'shot_rifle', dash: 'shot_bow', zone: 'shot_magic', ally: 'shot_magic', self: 'chest_open',
};

/** Ultimates share one call, the rest sound by their shape. */
export const castSound = (f: CastFx): Sfx => (f.s === 3 ? 'countdown_go' : BY_SHAPE[f.sh]);

/** Lets a name through at most once per gap. */
export class Throttle {
  private last = new Map<string, number>();

  ok(name: string, now: number, gap: number) {
    if (now - (this.last.get(name) ?? -Infinity) < gap) return false;
    this.last.set(name, now);
    return true;
  }
}

export function cuesFor(before: Snapshot | null, now: Snapshot, you: number): Sfx[] {
  if (!before) return [];
  const out: Sfx[] = [];
  const was = before.ps.find((p) => p.id === you), is = now.ps.find((p) => p.id === you);
  if (was && is && was.ls === 0 && (is.hp < was.hp || is.sh < was.sh - 1 && now.ph === 'running')) out.push('player_hurt');
  if (now.lu && now.lu.r !== before.lu?.r) out.push(now.lu.source === 'card' ? 'chest_open' : 'levelup');
  if (now.cd > 0 && Math.ceil(now.cd) !== Math.ceil(before.cd)) out.push('countdown_tick');
  if (before.cd > 0 && now.cd === 0 && (now.ph === 'running' || now.ph === 'boss')) out.push('countdown_go');
  if (now.q && !before.q) out.push('countdown_tick'); // a crate is on the way
  if (before.q?.phase === 'waiting' && now.q?.phase === 'active') out.push('chest_open');
  if (now.team.level > before.team.level || now.team.xp > before.team.xp) out.push('pickup_xp');
  if (now.boss && (!before.boss || (now.boss.enraged && !before.boss.enraged))) out.push('boss_roar');
  return out;
}

export const musicFor = (s: Snapshot): Music =>
  s.ph === 'won' || s.ph === 'lost' ? 'menu' : s.boss ? 'boss' : 'run';
