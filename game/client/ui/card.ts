// One card of a pick: the rarity frame and tag overlay from the art pack, with the name, the
// effect line, the tag, the rarity and the level on top. Endgame and evolution cards have their
// own frames, and move.
import { RARITY_LABEL, cardFace } from '../../shared/data/cards';
import type { Choice } from '../../shared/types';
import { el } from '../dom';
import { icon, type Icon } from './icons';

export type CardTag = 'offense' | 'defense' | 'utility' | 'build';
export type CardRarity = 'common' | 'rare' | 'epic' | 'broken';

export interface CardView {
  name: string;
  effect: string;
  tag: CardTag;
  rarity: CardRarity;
  kind: 'card' | 'endgame' | 'evolution' | 'item';
  level: string;
  /** Art from the icon pack when there is one for this card, else a line icon. */
  icon: { art: string } | { line: Icon };
  note: string; // set progress, or what an evolution replaces
  noteDetail: string;
}

const TAG_LABEL: Record<CardTag, string> = { offense: 'Offense', defense: 'Defense', utility: 'Utility', build: 'Build' };

/** Passives that are the same stat as a shop upgrade share its art. */
const ART_FOR: Record<string, string> = {
  maxHp: 'max_hp', damage: 'damage', moveSpeed: 'move_speed', pickup: 'pickup_range', xp: 'xp_gain', haste: 'cooldowns', armor: 'armor',
};

export function cardView(c: Choice): CardView {
  const face = cardFace(c);
  const art = c.t === 'passive' ? ART_FOR[c.id] : undefined;
  return {
    name: face.name,
    effect: face.summary,
    tag: 'offense',
    rarity: face.rarity,
    kind: c.t === 'evolve' ? 'evolution' : face.rarity === 'broken' ? 'endgame' : 'card',
    level: face.tag,
    icon: art ? { art } : { line: face.icon },
    note: '',
    noteDetail: '',
  };
}

const KIND_LABEL: Record<CardView['kind'], string> = { card: '', endgame: 'Endgame', evolution: 'Evolution', item: 'Build item' };

export function cardElement(view: CardView, key: number, order: number, pick: () => void) {
  const frame = view.kind === 'endgame' ? 'endgame' : view.kind === 'evolution' ? 'evolution' : view.rarity === 'broken' ? 'endgame' : view.rarity;
  const rarity = KIND_LABEL[view.kind] || RARITY_LABEL[view.rarity];
  const button = el('button', { class: `card ${frame}`, onclick: pick },
    view.kind === 'endgame' ? el('span', { class: 'card-edge', ariaHidden: 'true' }) : null,
    el('span', { class: 'card-top' },
      el('span', { class: 'card-icon' }, 'art' in view.icon
        ? el('img', { src: `art/ui/${view.icon.art}.png`, alt: '' })
        : icon(view.icon.line, 40)),
      el('kbd', { text: String(key) }),
    ),
    el('span', { class: 'card-name', text: view.name }),
    el('span', { class: 'card-meta' },
      el('img', { src: `art/ui/${view.tag}.png`, alt: '' }),
      el('span', { text: `${TAG_LABEL[view.tag]} · ${rarity}` }),
    ),
    view.level ? el('span', { class: 'card-level', text: view.level }) : null,
    el('span', { class: 'card-effect', text: view.effect }),
    view.note ? el('span', { class: 'card-note' }, el('b', { text: view.note }), view.noteDetail ? el('span', { text: view.noteDetail }) : null) : null,
  );
  button.style.setProperty('--overlay', `url(/art/ui/frame_${view.tag}.png)`);
  // The wrapper carries the entrance, so the hover lift on the button is not overridden by it.
  const slot = el('div', { class: `card-slot ${view.kind}` },
    view.kind === 'evolution' ? el('span', { class: 'card-flash', ariaHidden: 'true' }) : null,
    button,
  );
  slot.style.setProperty('--order', String(order));
  return slot;
}
