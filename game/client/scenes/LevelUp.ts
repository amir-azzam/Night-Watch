// The cards of a pick, who is still choosing, and the countdown back into the run.
import { RARITY_LABEL, cardFace } from '../../shared/data/cards';
import { CARDS_PER_PICK } from '../../shared/data/rules';
import type { Snapshot } from '../../shared/protocol';
import type { Choice } from '../../shared/types';
import { audio } from '../audio/audio';
import { el, renderWhenChanged } from '../dom';
import { css, slotColor } from '../palette';
import { icon } from '../ui/icons';

const root = () => document.getElementById('levelup')!;
const countdown = () => document.getElementById('countdown')!;

let current: { count: number; pick: (i: number) => void } | null = null;

window.addEventListener('keydown', (e) => {
  if (!current || e.repeat || e.target instanceof HTMLInputElement) return;
  const i = Number(e.key) - 1;
  if (Number.isInteger(i) && i >= 0 && i < Math.min(CARDS_PER_PICK, current.count)) current.pick(i);
});

function card(c: Choice, key: number, pick: () => void) {
  const face = cardFace(c);
  return el('button', { class: `card ${face.rarity}`, onclick: pick },
    el('span', { class: 'strip' }),
    el('span', { class: 'card-top' }, icon(face.icon, 32), el('kbd', { text: String(key) })),
    el('span', { class: 'card-name', text: face.name }),
    el('span', { class: 'card-tag', text: `${RARITY_LABEL[face.rarity]}. ${face.tag}` }),
    el('span', { class: 'card-summary', text: face.summary }),
    el('span', { class: 'tip', role: 'tooltip' }, ...face.details.map((text) => el('span', { text }))),
  );
}

export function updateLevelUp(s: Snapshot | null, choose: (r: number, i: number) => void) {
  const node = root();
  const lu = s?.lu ?? null;
  const left = s?.cd ?? 0;

  const count = countdown();
  count.hidden = left <= 0;
  if (left > 0) renderWhenChanged(count, String(Math.ceil(left)), () => [el('b', { text: String(Math.ceil(left)) }), el('span', { text: 'Get ready' })]);
  else count.dataset.key = '';

  node.hidden = !lu;
  if (!s || !lu) {
    current = null;
    node.dataset.key = '';
    return;
  }
  const choices = lu.choices;
  const pick = (i: number) => {
    audio.play('card_pick');
    choose(lu.r, i);
  };
  current = choices ? { count: choices.length, pick } : null;
  renderWhenChanged(node, `${lu.r}:${choices ? 'pick' : 'wait'}`, () => [
    el('h1', { text: lu.source === 'card' ? 'Access card' : lu.source === 'boss' ? 'Last draft' : 'Level up' }),
    // Above the cards, so a card's tooltip never hides who is still choosing.
    el('div', { class: 'pickers' }),
    choices
      ? el('div', { class: 'choices' }, ...choices.map((c, i) => card(c, i + 1, () => pick(i))))
      : el('div', { class: 'muted', text: 'Card picked' }),
    el('div', { class: 'muted status' }),
  ]);
  const waiting = new Set(lu.waiting);
  renderWhenChanged(node.querySelector<HTMLElement>('.pickers')!, lu.waiting.join(), () => s.ps.map((p) => {
    const dot = el('i', { class: 'dot' });
    dot.style.background = css(slotColor(p.c));
    return el('span', { class: waiting.has(p.id) ? 'picker' : 'picker done' },
      dot, el('span', { text: `${p.n}, ${waiting.has(p.id) ? 'choosing' : 'ready'}` }));
  }));
  node.querySelector('.status')!.textContent = `The first card is taken in ${Math.ceil(lu.left)}s`;
}
