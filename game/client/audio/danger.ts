// How much trouble the crew is in, read from snapshots, and which music mood that calls for. Pure.
import type { Snapshot } from '../../shared/protocol';
import { ENEMY_STRIDE } from '../../shared/protocol';
import { ENEMY_TYPES, type EnemyTypeId } from '../../shared/types';

export type Mood = 'calm' | 'fight' | 'horde' | 'boss';

/** World units around a standing hero inside which a zombie counts as near. */
const NEAR = 650;
/** Weighted near zombies per sqrt(player) that count as the worst case. */
const FULL = 40;
const WEIGHT: Record<EnemyTypeId, number> = {
  shambler: 1, runner: 1.2, spitter: 1.5, bloater: 2.5, brute: 10, nest: 3, hive_mother: 0, pod: 0,
};

/** 0 (nothing near) to 1 (overrun). */
export function dangerOf(s: Snapshot): number {
  const standing = s.ps.filter((p) => p.ls === 0);
  if (!standing.length) return s.ps.length ? 1 : 0;
  let near = 0;
  for (let i = 0; i < s.e.length; i += ENEMY_STRIDE) {
    const x = s.e[i + 2], y = s.e[i + 3];
    if (standing.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < NEAR * NEAR)) near += WEIGHT[ENEMY_TYPES[s.e[i + 1]]] ?? 1;
  }
  const hurt = standing.filter((p) => p.hp < p.mhp * 0.35).length;
  const down = s.ps.length - standing.length;
  return Math.min(1, near / (FULL * Math.sqrt(standing.length)) + 0.15 * hurt + 0.2 * down);
}

/** Danger above `up` enters the mood, and it lasts until danger falls below `down`. */
const STEPS = {
  fight: { up: 0.24, down: 0.14 },
  horde: { up: 0.65, down: 0.45 },
};
/** Seconds the smoothed danger takes to follow: quick to rise, slow to settle. */
const RISE = 1.2;
const FALL = 5;
/** A mood is kept this long before the music may calm down again. */
const HOLD = 10;

/** Smooths danger over time, so one passing runner does not flip the music. */
export class MoodTracker {
  private level = 0;
  private target = 0;
  private at = 0;
  private since = 0;
  private boss = false;
  private current: Exclude<Mood, 'boss'> = 'calm';

  get mood(): Mood {
    return this.boss ? 'boss' : this.current;
  }

  get intensity() {
    return this.level;
  }

  /** `now` in seconds, from any clock that only moves forward. */
  set(danger: number, now: number, boss = false) {
    if (now < this.at) this.reset();
    const dt = this.at ? Math.min(2, now - this.at) : 0;
    this.at = now;
    this.boss = boss;
    this.target = Math.min(1, Math.max(0, danger));
    this.level += (this.target - this.level) * (1 - Math.exp(-dt / (this.target > this.level ? RISE : FALL)));

    const { fight, horde } = STEPS;
    let next = this.current;
    if (this.level >= horde.up) next = 'horde';
    else if (this.current === 'horde' && this.level < horde.down) next = this.level < fight.down ? 'calm' : 'fight';
    else if (this.current === 'calm' && this.level >= fight.up) next = 'fight';
    else if (this.current === 'fight' && this.level < fight.down) next = 'calm';
    if (next === this.current) return;
    const calmer = next === 'calm' || (next === 'fight' && this.current === 'horde');
    if (calmer && now - this.since < HOLD) return;
    this.current = next;
    this.since = now;
  }

  observe(s: Snapshot) {
    this.set(dangerOf(s), s.st / 1000, !!s.boss);
  }

  reset() {
    this.level = this.target = this.at = this.since = 0;
    this.boss = false;
    this.current = 'calm';
  }
}

/** The one tracker the game feeds and the music reads. */
export const mood = new MoodTracker();
