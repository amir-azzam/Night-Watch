// What hero select shows about one hero, gathered from the hero file and the design data.
import type { HeroSelectInfo } from '../protocol';
import type { HeroId } from '../types';
import { ABILITY_KEYS } from './abilityBar';
import { BUILD_SETS, EVOLUTIONS, SHOP, VISUALS } from './design';
import { HEROES } from './heroes';

export function heroInfo(id: HeroId): HeroSelectInfo {
  const h = HEROES[id];
  const cls = VISUALS.classes.find((c) => c.name === h.class)!;
  const { name, effect, task, taskTemplate } = EVOLUTIONS[id];
  const locked = SHOP.heroes.locked.find((l) => l.id === id);
  return {
    id, name: h.name, classId: cls.id, className: cls.name, classText: cls.text,
    weaponType: h.weaponType, weaponName: h.weapon.name, range: h.range, difficulty: h.difficulty, tagline: h.tagline,
    accent: VISUALS.heroVisuals.find((v) => v.id === id)!.accent,
    abilities: h.abilities.map((a, i) => ({ key: ABILITY_KEYS[i], name: a.name, effect: a.effect, unlockLevel: a.unlockLevel, cooldown: a.cooldown })),
    backstory: h.backstory,
    evolution: { name, effect, task, taskTemplate },
    sets: BUILD_SETS.filter((s) => s.class === cls.id).map((s) => ({ id: s.id, name: s.name, items: s.items, bonus: s.bonus })),
    locked: locked ? { gold: locked.gold, task: locked.task } : null,
  };
}
