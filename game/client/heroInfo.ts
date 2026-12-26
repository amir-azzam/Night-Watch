// What the hero select says about a hero. Class and weapon come from the hero file, the story
// from the world document, so neither is written down twice.
import world from '../../docs/world.md?raw';
import roster from '../../characters/heroes.json';
import type { HeroId } from '../shared/types';

export interface HeroInfo {
  classId: string;
  className: string;
  weaponType: string;
  range: 'melee' | 'ranged';
  difficulty: string;
  tagline: string;
  story: string[];
}

/** The paragraphs under "### <name>" in the world document. */
export function storyOf(name: string, document: string = world): string[] {
  const start = document.indexOf(`\n### ${name}\n`);
  if (start < 0) return [];
  const body = document.slice(start + name.length + 6);
  const end = body.search(/\n##/);
  return (end < 0 ? body : body.slice(0, end)).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

export function heroInfo(id: HeroId): HeroInfo {
  const h = roster.find((r) => r.id === id)!;
  return {
    classId: h.class.toLowerCase(),
    className: h.class,
    weaponType: h.weaponType,
    range: h.range as HeroInfo['range'],
    difficulty: h.difficulty,
    tagline: h.tagline,
    story: storyOf(h.name),
  };
}
