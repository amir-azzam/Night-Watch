import { expect, it } from 'vitest';
import { MAP_QUESTS } from '../shared/data/design';
import type { MapQuestSnap, QuestSnap } from '../shared/protocol';
import { dashFills, mapQuestStep, questView } from './questText';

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

const crate = (over: Partial<QuestSnap>) =>
  ({ kind: 'domination', phase: 'active', left: 75, hold: 0, zones: [], flag: null, gen: null, hunt: null, ...over }) as QuestSnap;

it('says how each crate quest stands', () => {
  const zones: QuestSnap['zones'] = [[0, 0, 1, 1], [0, 0, 1, 0.5], [0, 0, 1, 0]];
  expect(questView(crate({ zones }), 1)).toMatchObject({ status: '1 of 3 zones held', bars: [1, 0.5, 0], time: '1:15', urgent: false });
  expect(questView(crate({ kind: 'defend', gen: [0, 0, 640, 1000], left: 8 }), 1)).toMatchObject({ status: 'Generator 64%', urgent: true });
  expect(questView(crate({ kind: 'hunt', hunt: [0, 0, 38, 100] }), 1).status).toBe('Brute 38%');
  expect(questView(crate({ kind: 'flag', flag: [0, 0, 2, 0] }), 1).status).toBe('Escort the carrier');
  expect(questView(crate({ kind: 'flag', flag: [0, 0, 1, 0] }), 1).status).toBe('Take it to the square');
  expect(questView(crate({ phase: 'waiting', hold: 0.4 }), 1)).toMatchObject({ title: 'Supply crate', bars: [0.4] });
  expect(questView(crate({ phase: 'marked', left: 8 }), 1).urgent).toBe(false);
});

it('gives a small goal a dash per part and a large one thirteen that fill in proportion', () => {
  expect(dashFills(3, 5)).toEqual([1, 1, 1, 0, 0]);
  const big = dashFills(9, 31);
  expect(big).toHaveLength(13);
  expect(big.reduce((a, b) => a + b, 0)).toBeCloseTo((9 / 31) * 13);
});
