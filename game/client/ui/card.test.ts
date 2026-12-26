import { expect, it } from 'vitest';
import { BOON_TABLE, cardOffer } from '../../shared/data/cards';
import { cardView } from './card';

const level = (id: string, stacks: number) => cardView(cardOffer({ t: 'boon', id, stacks })).level;

it('shows the rank of every ranked upgrade', () => {
  const ranked = Object.entries(BOON_TABLE).filter(([, b]) => b.kind === 'upgrade' && b.max > 1);
  expect(ranked.length).toBeGreaterThan(0);
  for (const [id, boon] of ranked) expect(level(id, 2)).toBe(`Rank 2 of ${boon.max}`);
});

it('still says a one off is taken once', () => {
  const [id] = Object.entries(BOON_TABLE).find(([, b]) => b.kind === 'upgrade' && b.max === 1)!;
  expect(level(id, 1)).toBe('Taken once');
});
