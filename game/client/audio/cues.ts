// Which sounds a change between two snapshots calls for. Pure, so it can be tested.
import { circleType, type Fx, type ProjKind, type Snapshot } from '../../shared/protocol';
import { mood } from './danger';

export const SFX = [
  'shot_rifle', 'shot_cannon', 'shot_bow', 'shot_magic', 'hit', 'zombie_death', 'zombie_groan', 'player_hurt',
  'levelup', 'card_pick', 'countdown_tick', 'countdown_go', 'pickup_xp', 'chest_open', 'boss_roar', 'ui_click',
] as const;
export type Sfx = (typeof SFX)[number];
export type Music = 'menu' | 'run' | 'boss';

/**
 * gap: seconds between two plays. vary and varyGain: how much pitch and loudness differ between
 * plays. voices: how many may sound at once.
 */
export const SOUND_RULES: Record<Sfx, { gap: number; vary: number; gain: number; varyGain: number; voices: number }> = {
  shot_rifle: { gap: 0.09, vary: 0.06, gain: 0.3, varyGain: 0.25, voices: 3 },
  shot_cannon: { gap: 0.12, vary: 0.07, gain: 0.45, varyGain: 0.2, voices: 3 },
  shot_bow: { gap: 0.1, vary: 0.08, gain: 0.4, varyGain: 0.25, voices: 3 },
  shot_magic: { gap: 0.1, vary: 0.08, gain: 0.35, varyGain: 0.25, voices: 3 },
  hit: { gap: 0.07, vary: 0.12, gain: 0.28, varyGain: 0.3, voices: 3 },
  zombie_death: { gap: 0.09, vary: 0.2, gain: 0.4, varyGain: 0.3, voices: 3 },
  zombie_groan: { gap: 3, vary: 0.15, gain: 0.35, varyGain: 0.3, voices: 2 },
  player_hurt: { gap: 0.35, vary: 0.05, gain: 0.7, varyGain: 0.1, voices: 2 },
  levelup: { gap: 0.3, vary: 0, gain: 0.75, varyGain: 0, voices: 1 },
  card_pick: { gap: 0.1, vary: 0.02, gain: 0.55, varyGain: 0.1, voices: 2 },
  countdown_tick: { gap: 0.2, vary: 0, gain: 0.6, varyGain: 0, voices: 2 },
  countdown_go: { gap: 0.2, vary: 0, gain: 0.7, varyGain: 0, voices: 2 },
  pickup_xp: { gap: 0.08, vary: 0.1, gain: 0.32, varyGain: 0.3, voices: 3 },
  chest_open: { gap: 0.2, vary: 0.03, gain: 0.65, varyGain: 0.1, voices: 2 },
  boss_roar: { gap: 4, vary: 0, gain: 0.9, varyGain: 0, voices: 1 },
  ui_click: { gap: 0.05, vary: 0.04, gain: 0.4, varyGain: 0.1, voices: 2 },
};

/** Effects that may sound at once, all cues together. Calls that matter get through anyway. */
export const MAX_VOICES = 14;
const ALWAYS: ReadonlySet<string> = new Set<Sfx>(['player_hurt', 'levelup', 'countdown_tick', 'countdown_go', 'chest_open', 'boss_roar', 'ui_click']);

/** Counts what is sounding now, so a crowd of the same effect cannot pile up. */
export class Voices {
  private now = new Map<string, number>();
  private total = 0;

  free(name: string, limit: number) {
    return (this.now.get(name) ?? 0) < limit && (this.total < MAX_VOICES || ALWAYS.has(name));
  }

  /** Takes a voice and returns the function that gives it back. */
  take(name: string) {
    this.now.set(name, (this.now.get(name) ?? 0) + 1);
    this.total++;
    return () => {
      this.now.set(name, this.now.get(name)! - 1);
      this.total--;
    };
  }
}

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

/** Below this share of your health the music makes room. */
const LOW_HP = 0.35;

/** Whether this snapshot brings bad news: a boss warning, an ally going down or you getting low. */
export function warns(before: Snapshot, now: Snapshot, you: number): boolean {
  const boss = circleType('warnBoss');
  const seen = new Set(before.tg.map((t) => t.id));
  if (now.tg.some((t) => t.ct === boss && !seen.has(t.id))) return true;
  return now.ps.some((p) => {
    const was = before.ps.find((o) => o.id === p.id);
    if (!was) return false;
    if (p.id !== you) return was.ls === 0 && p.ls !== 0;
    return was.hp >= was.mhp * LOW_HP && p.hp < p.mhp * LOW_HP;
  });
}

/** The track for a snapshot. It also tells the music how much danger this snapshot shows. */
export const musicFor = (s: Snapshot): Music => {
  if (s.ph === 'won' || s.ph === 'lost') return 'menu';
  mood.observe(s);
  return s.boss ? 'boss' : 'run';
};
