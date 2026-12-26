import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOSS } from '../shared/data/boss';
import design from '../shared/data/design.json';
import { HEROES } from '../shared/data/heroes';
import { GROWTH } from '../shared/data/rules';
import type { HeroId } from '../shared/types';

const repo = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('design data', () => {
  it('is the JSON blocks of docs/design-v3.md', () => {
    const blocks = [...repo('docs/design-v3.md').matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]) as object);
    expect(design).toEqual(Object.assign({}, ...blocks));
  });

  it('gives every hero the backstory of docs/world.md', () => {
    const world = repo('docs/world.md');
    for (const id of Object.keys(HEROES) as HeroId[]) {
      const section = world.split(`\n### ${HEROES[id].name}\n`)[1].split(/\n##/)[0];
      expect(HEROES[id].backstory, id).toBe(section.trim());
    }
  });
});

describe('balance numbers', () => {
  it('match the code', () => {
    const { fullRunHp, testRunHp, nestDamageFrac, growth } = design.rules.balance;
    expect({ fullRunHp, testRunHp, nestDamageFrac }).toEqual({ fullRunHp: BOSS.fullRunHp, testRunHp: BOSS.testRunHp, nestDamageFrac: BOSS.nestDamageFrac });
    expect(growth).toEqual(GROWTH);
  });
});
