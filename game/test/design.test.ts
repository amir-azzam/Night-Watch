import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOSS } from '../shared/data/boss';
import design from '../shared/data/design.json';
import designV4 from '../shared/data/design-v4.json';
import { HEROES } from '../shared/data/heroes';
import { ITEM_DROPS } from '../shared/data/design';
import { GROWTH, PAUSE, QUEST_CIRCLE, TEST_RUN_DAMAGE } from '../shared/data/rules';
import { CRATE } from '../server/sim/quests';
import type { HeroId } from '../shared/types';

const repo = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

describe('design data', () => {
  it('is the JSON blocks of docs/design-v3.md', () => {
    const blocks = [...repo('docs/design-v3.md').matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]) as object);
    expect(design).toEqual(Object.assign({}, ...blocks));
  });

  it('takes its v4 blocks from docs/design-v4.md as they are', () => {
    const blocks = [...repo('docs/design-v4.md').matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]) as object);
    const doc = Object.assign({}, ...blocks) as Record<string, unknown>;
    for (const [name, block] of Object.entries(designV4)) expect(block, name).toEqual(doc[name]);
  });

  it('has the v4 numbers the code uses', () => {
    const { questCircle, standToOpen, pauseVote } = designV4.rulesV4;
    expect(QUEST_CIRCLE).toEqual({ scale: questCircle.radiusScale, perExtraHero: questCircle.perExtraPlayer });
    expect(PAUSE).toEqual({ window: pauseVote.windowSeconds, callsPerPlayer: pauseVote.callsPerPlayerPerRun });
    expect(ITEM_DROPS.sources[0].openSeconds).toBe(standToOpen.chest.seconds);
    expect(CRATE.hold).toBe(standToOpen.crate.seconds);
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
    const { fullRunHp, testRunHp, testRunDamage, nestDamageFrac, growth } = design.rules.balance;
    expect(testRunDamage).toBe(TEST_RUN_DAMAGE);
    expect({ fullRunHp, testRunHp, nestDamageFrac }).toEqual({ fullRunHp: BOSS.fullRunHp, testRunHp: BOSS.testRunHp, nestDamageFrac: BOSS.nestDamageFrac });
    expect(growth).toEqual(GROWTH);
  });
});
