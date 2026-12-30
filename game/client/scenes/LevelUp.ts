// The cards of a pick, who is still choosing, and the countdown back into the run.
import type { Snapshot } from '../../shared/protocol';
import type { PickSource } from '../../shared/types';
import { audio } from '../audio/audio';
import { el, renderWhenChanged } from '../dom';
import { gameKey } from '../inputFocus';
import { css, slotColor } from '../palette';
import { cardElement, cardView, rowLayout } from '../ui/card';

const root = () => document.getElementById('levelup')!;
const countdown = () => document.getElementById('countdown')!;

let current: { count: number; pick: (i: number) => void } | null = null;

window.addEventListener('keydown', (e) => {
  if (!current || e.repeat || !gameKey(e)) return;
  const i = Number(e.key) - 1;
  if (Number.isInteger(i) && i >= 0 && i < current.count) current.pick(i);
});

let chosen = -1;

/** A card with many lines is taller than the rest, so the tallest one sizes the row. */
function fit() {
  const row = root().querySelector<HTMLElement>('.choices');
  if (!row) return;
  row.style.zoom = '1';
  const tallest = Math.max(...[...row.querySelectorAll<HTMLElement>('.card')].map((card) => card.offsetHeight));
  const best = rowLayout(row.children.length, tallest, innerWidth, innerHeight);
  row.style.zoom = String(best.zoom);
  row.style.width = `${best.width}px`;
}
addEventListener('resize', fit);

/** The cards already on screen leave on their own layer, so the next screen need not wait. */
function dismiss(node: HTMLElement) {
  const row = node.querySelector<HTMLElement>('.choices');
  if (!row) return;
  const at = row.getBoundingClientRect();
  const ghost = el('div', { class: 'card-ghost', ariaHidden: 'true' });
  Object.assign(ghost.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px` });
  row.children[chosen]?.classList.add('picked');
  ghost.append(row);
  document.body.append(ghost);
  setTimeout(() => ghost.remove(), 420);
  chosen = -1;
}

const TITLE: Record<PickSource, string> = { level: 'Level up', card: 'Access card', boss: 'Last draft', item: 'Build item' };

export function updateLevelUp(s: Snapshot | null, choose: (r: number, i: number) => void, reroll: (r: number) => void) {
  const node = root();
  const lu = s?.lu ?? null;
  const left = s?.cd ?? 0;

  const count = countdown();
  count.hidden = left <= 0;
  if (left > 0) renderWhenChanged(count, String(Math.ceil(left)), () => [el('b', { text: String(Math.ceil(left)) }), el('span', { text: 'Get ready' })]);
  else count.dataset.key = '';

  if (!s || !lu) {
    dismiss(node);
    node.hidden = true;
    node.replaceChildren();
    current = null;
    node.dataset.key = '';
    return;
  }
  const choices = lu.choices;
  node.hidden = false;
  const pick = (i: number) => {
    chosen = i;
    audio.play('card_pick');
    choose(lu.r, i);
  };
  current = choices ? { count: choices.length, pick } : null;
  const rerolls = s.me?.rerolls ?? 0;
  // A reroll keeps the round, so the cards themselves are part of what is on screen.
  const key = `${lu.r}:${choices ? `${choices.map((c) => `${c.key}${c.now}`).join()}:${rerolls}` : 'wait'}`;
  if (node.dataset.key !== key) dismiss(node);
  node.classList.toggle('level', lu.source !== 'card');
  const redrawn = renderWhenChanged(node, key, () => [
    el('h1', { text: TITLE[lu.source] }),
    // Above the cards, so a card's tooltip never hides who is still choosing.
    el('div', { class: 'pickers' }),
    choices
      ? el('div', { class: 'choices' }, ...choices.map((c, i) => cardElement(cardView(c), i + 1, i, () => pick(i))))
      : el('div', { class: 'muted', text: 'Card picked' }),
    // One row, so a reroll does not push the screen down over the ability bar.
    el('div', { class: 'pick-foot' },
      el('div', { class: 'muted status' }),
      choices && rerolls > 0 && lu.source !== 'item'
        ? el('button', { class: 'reroll', text: `Replace these cards (${rerolls} left)`, onclick: () => reroll(lu.r) })
        : null),
  ]);
  if (redrawn) fit();
  const waiting = new Set(lu.waiting);
  renderWhenChanged(node.querySelector<HTMLElement>('.pickers')!, lu.waiting.join(), () => s.ps.map((p) => {
    const dot = el('i', { class: 'dot' });
    dot.style.background = css(slotColor(p.c));
    return el('span', { class: waiting.has(p.id) ? 'picker' : 'picker done' },
      dot, el('span', { text: `${p.n}, ${waiting.has(p.id) ? 'choosing' : 'ready'}` }));
  }));
  node.querySelector('.status')!.textContent = `The first card is taken in ${Math.ceil(lu.left)}s`;
}
