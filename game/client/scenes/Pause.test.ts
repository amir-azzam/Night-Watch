import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../../shared/protocol';
import { pauseCall } from './Pause';

const snap = (pauses: number, over: Partial<Snapshot> = {}, players = 2) =>
  ({ ps: Array.from({ length: players }, () => ({ away: false })), me: { pauses }, pause: null, ...over }) as unknown as Snapshot;

describe('asking for a pause', () => {
  it('says how many calls are left, and stops at none', () => {
    expect(pauseCall(snap(2))).toEqual({ label: 'Call a pause vote (P), 2 left', spent: false });
    expect(pauseCall(snap(0))).toEqual({ label: 'No pause calls left', spent: true });
  });

  it('has no limit to show when you play alone', () => {
    expect(pauseCall(snap(3, {}, 1))).toEqual({ label: 'Call a pause vote (P)', spent: false });
  });

  it('costs nothing to vote on an open vote or to resume', () => {
    const vote = { yes: [2], no: [], need: 2, left: 8 };
    expect(pauseCall(snap(0, { pause: { paused: false, voted: [], vote } })).spent).toBe(false);
    expect(pauseCall(snap(0, { pause: { paused: true, voted: [1, 2], vote: null } }))).toEqual({ label: 'Vote to resume (P)', spent: false });
  });
});
