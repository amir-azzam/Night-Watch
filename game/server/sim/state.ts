// Run state machine: lobby -> running -> levelup -> countdown -> running -> boss -> won | lost.
// An event that does not apply to the current state leaves it unchanged.
import type { PickSource, RunState } from '../../shared/types';

export type RunEvent =
  | { type: 'start' }
  | { type: 'pickNeeded'; source: PickSource; timeLeft: number; round: number }
  | { type: 'picksDone'; countdown: number }
  | { type: 'countdownDone' }
  | { type: 'bossTime' }
  | { type: 'bossDied' }
  | { type: 'wiped' }
  | { type: 'enrageNova' };

export function transition(s: RunState, e: RunEvent): RunState {
  const fighting = s.kind === 'running' || s.kind === 'boss';
  switch (e.type) {
    case 'start':
      return s.kind === 'lobby' ? { kind: 'running' } : s;
    case 'pickNeeded': {
      // A queued pick opens straight from the one before it, with no countdown between.
      if (s.kind !== 'running' && s.kind !== 'boss' && s.kind !== 'levelup') return s;
      const resume = s.kind === 'levelup' ? s.resume : s.kind;
      return { kind: 'levelup', resume, source: e.source, timeLeft: e.timeLeft, round: e.round };
    }
    case 'picksDone':
      return s.kind === 'levelup' ? { kind: 'countdown', resume: s.resume, timeLeft: e.countdown } : s;
    case 'countdownDone':
      return s.kind === 'countdown' ? { kind: s.resume } : s;
    case 'bossTime':
      return s.kind === 'running' ? { kind: 'boss' } : s;
    case 'bossDied':
      return fighting ? { kind: 'won' } : s;
    case 'wiped':
      return fighting || s.kind === 'levelup' || s.kind === 'countdown' ? { kind: 'lost', reason: 'wiped' } : s;
    case 'enrageNova':
      return s.kind === 'boss' ? { kind: 'lost', reason: 'enrage' } : s;
  }
}
