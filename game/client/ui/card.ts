// One card of a pick: the rarity frame and tag overlay from the art pack, with the name, the
// effect line, the tag, the rarity and the level on top. Endgame and evolution cards have their
// own frames, and move.
import { PASSIVE_ICON, RARITY_LABEL, WEAPON_ICON, BOON_TABLE } from '../../shared/data/cards';
import { WEAPONS } from '../../shared/data/weapons';
import type { CardOffer, CardTag } from '../../shared/protocol';
import type { ItemId } from '../../shared/types';
import { el } from '../dom';
import { icon, type Icon } from './icons';
import { itemIcon, setCount } from './itemIcons';

export interface CardView {
  name: string;
  effect: string;
  tag: CardTag;
  rarity: CardOffer['rarity'];
  kind: 'card' | 'endgame' | 'evolution' | 'item';
  level: string;
  /** Art from the icon pack when there is one for this card, else a line icon. Items draw their own. */
  icon: { art: string } | { line: Icon } | { item: ItemId };
  note: string; // set progress, or what an evolution replaces
  noteDetail: string;
  pairing: string;
  now: string;
}

const TAG_LABEL: Record<CardTag, string> = { offense: 'Offense', defense: 'Defense', utility: 'Utility', build: 'Build' };

/** Passives that are the same stat as a shop upgrade share its art. */
const ART_FOR: Record<string, string> = {
  maxHp: 'max_hp', damage: 'damage', moveSpeed: 'move_speed', pickup: 'pickup_range', xp: 'xp_gain', haste: 'cooldowns', armor: 'armor',
};

function iconFor(c: CardOffer): CardView['icon'] {
  switch (c.t) {
    case 'weapon':
    case 'evolve':
      return { line: WEAPON_ICON[c.id] };
    case 'passive':
      return ART_FOR[c.id] ? { art: ART_FOR[c.id] } : { line: PASSIVE_ICON[c.id] };
    case 'boon':
      return { line: BOON_TABLE[c.id].icon };
    case 'item':
      return { item: c.id };
  }
}

function levelLine(c: CardOffer) {
  if (c.kind === 'weapon') return c.rank === 1 ? 'New weapon' : `Level ${c.rank} of ${c.maxRank}`;
  if (c.maxRank > 1) return `Rank ${c.rank} of ${c.maxRank}`;
  if (c.kind === 'fallback') return `Pick ${c.rank}`;
  if (c.kind === 'item') return 'Kept for this run';
  if (c.kind === 'evolution') return 'Guaranteed';
  return 'Taken once';
}

export function cardView(c: CardOffer): CardView {
  const set = c.set;
  return {
    name: c.name,
    effect: c.effect,
    tag: c.tag,
    rarity: c.rarity,
    kind: c.evolution ? 'evolution' : c.endgame ? 'endgame' : c.kind === 'item' ? 'item' : 'card',
    level: levelLine(c),
    icon: iconFor(c),
    note: c.t === 'evolve' ? `Replaces ${WEAPONS[c.id].name}` : set ? `${set.name}: ${setCount(set)}` : '',
    noteDetail: set ? set.bonus : '',
    pairing: c.pairing,
    now: c.now,
  };
}

const KIND_LABEL: Record<CardView['kind'], string> = { card: '', endgame: 'Endgame', evolution: 'Evolution', item: 'Build item' };

const CARD = { width: 240, gap: 18 };

/**
 * Sizes the row of cards to the window, on one line or two, whichever keeps the cards larger.
 * The footer and the titles above need about 190 px, plus the level up screen's bottom padding.
 */
export function rowLayout(count: number, cardHeight: number, windowWidth: number, windowHeight: number) {
  const cap = windowWidth <= 1100 || windowHeight <= 660 ? 0.8 : 1;
  const wide = windowWidth - 40;
  const tall = windowHeight - 190 - Math.min(120, windowHeight * 0.15);
  const layout = (perLine: number) => {
    const lines = Math.ceil(count / perLine);
    const width = perLine * CARD.width + (perLine - 1) * CARD.gap + 16;
    return { width, zoom: Math.min(cap, wide / width, tall / (lines * cardHeight + (lines - 1) * CARD.gap)) };
  };
  const one = layout(count);
  const two = layout(Math.ceil(count / 2));
  return two.zoom > one.zoom ? two : one;
}

export function cardElement(view: CardView, key: number, order: number, pick: () => void) {
  const frame = view.kind === 'endgame' || view.kind === 'evolution' ? view.kind : view.rarity === 'broken' ? 'endgame' : view.rarity;
  const rarity = KIND_LABEL[view.kind] || RARITY_LABEL[view.rarity];
  const button = el('button', { class: `card ${frame}`, onclick: pick },
    view.kind === 'endgame' ? el('span', { class: 'card-edge', ariaHidden: 'true' }) : null,
    el('span', { class: 'card-top' },
      el('span', { class: 'card-icon' }, 'art' in view.icon
        ? el('img', { src: `art/ui/${view.icon.art}.png`, alt: '' })
        : 'item' in view.icon ? itemIcon(view.icon.item, 48) : icon(view.icon.line, 40)),
      el('kbd', { text: String(key) }),
    ),
    el('span', { class: 'card-name', text: view.name }),
    el('span', { class: 'card-meta' },
      el('img', { src: `art/ui/${view.tag}.png`, alt: '' }),
      el('span', { text: `${TAG_LABEL[view.tag]} · ${rarity}` }),
    ),
    view.level ? el('span', { class: 'card-level', text: view.level }) : null,
    el('span', { class: 'card-effect', text: view.effect }),
    view.now ? el('span', { class: 'card-now', text: view.now }) : null,
    view.pairing ? el('span', { class: 'card-pairing', text: view.pairing }) : null,
    view.note ? el('span', { class: 'card-note' }, el('b', { text: view.note }), view.noteDetail ? el('span', { text: view.noteDetail }) : null) : null,
  );
  button.style.setProperty('--overlay', `url(/art/ui/frame_${view.tag}.png)`);
  // The wrapper carries the entrance, so the hover lift on the button is not overridden by it.
  const slot = el('div', { class: `card-slot of-${view.kind}` },
    view.kind === 'evolution' ? el('span', { class: 'card-flash', ariaHidden: 'true' }) : null,
    button,
  );
  slot.style.setProperty('--order', String(order));
  return slot;
}
