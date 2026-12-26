import { expect, it } from 'vitest';
import { MAP_QUESTS } from '../shared/data/design';
import type { MapQuestSnap } from '../shared/protocol';
import { mapQuestStep } from './questText';

it('has words of its own for every step of every map quest', () => {
  for (const row of Object.values(MAP_QUESTS)) {
    row.steps.forEach((s, step) => {
      const line = mapQuestStep({ id: row.id, step, kind: s.kind, phase: 'active', count: 1, need: 3, points: [] } as unknown as MapQuestSnap);
      expect(line, `${row.id} step ${step}`).not.toMatch(/^Progress/);
    });
  }
});
