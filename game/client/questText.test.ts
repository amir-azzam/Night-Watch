import { expect, it } from 'vitest';
import { MAP_QUESTS } from '../shared/data/design';
import type { MapQuestSnap } from '../shared/protocol';
import { mapQuestStep } from './questText';

const snap = (over: Partial<MapQuestSnap>) =>
  ({ id: 'route_nine', step: 0, kind: 'search', phase: 'active', count: 1, need: 3, points: [], ...over }) as MapQuestSnap;

it('has words of its own for every step of every map quest', () => {
  const lines = Object.values(MAP_QUESTS).flatMap((row) => row.steps.map((s, step) => mapQuestStep(snap({ id: row.id, step, kind: s.kind }))));
  expect(lines).toEqual([
    'Wrecks searched 1 of 3', 'Bus repaired, 0%',
    'Cans delivered 1 of 3', 'Radio held, 0%',
    'Roots destroyed 1 of 3',
    'Gel mats destroyed 1 of 3', 'Ambulance bay held, 0%',
    'Switches thrown 1 of 3', 'Powder car pushed, 0%',
  ]);
});

it('rounds a percentage, says done, and falls back for a quest or step it does not know', () => {
  expect(mapQuestStep(snap({ step: 1, kind: 'hold', points: [[0, 0, 1, 0.456, 0]] }))).toBe('Bus repaired, 46%');
  expect(mapQuestStep(snap({ phase: 'done' }))).toBe('Done');
  expect(mapQuestStep(snap({ id: 'no_such_quest' }))).toBe('Progress 1 of 3');
  expect(mapQuestStep(snap({ step: 9, kind: 'escort' }))).toBe('Progress, 0%');
});
