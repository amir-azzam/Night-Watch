import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { BOON_TABLE, cardOffer } from '../../shared/data/cards';
import { cardView, rowLayout } from './card';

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

const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');

it('lets a card with many lines grow instead of spilling out of a fixed height', () => {
  const rule = /^\.card \{([^}]*)\}/m.exec(css)![1];
  expect(rule).toContain('min-height: 336px');
  expect(rule).not.toMatch(/(?<!-)height:/);
});

it('shrinks a row of tall cards so it still fits the window', () => {
  const short = rowLayout(3, 336, 1280, 720), tall = rowLayout(3, 480, 1280, 720);
  expect(tall.zoom).toBeLessThan(short.zoom);
  expect(tall.zoom * 480).toBeLessThanOrEqual(720 - 190 - 108);
});
