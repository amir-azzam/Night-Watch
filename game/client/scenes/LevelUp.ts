// The cards of a pick, who is still choosing, and the countdown back into the run.
import type { Snapshot } from '../../shared/protocol';
import type { PickSource } from '../../shared/types';
import { audio } from '../audio/audio';
import { el, renderWhenChanged } from '../dom';
import { gameKey } from '../inputFocus';
import { css, slotColor } from '../palette';
import { onTouchMode, touchOn } from '../touch/mode';
import { cardElement, cardView } from '../ui/card';

const root = () => document.getElementById('levelup')!;
const countdown = () => document.getElementById('countdown')!;

let current: { count: number; pick: (i: number) => void } | null = null;

window.addEventListener('keydown', (e) => {
  if (!current || e.repeat || !gameKey(e)) return;
  const i = Number(e.key) - 1;
  if (Number.isInteger(i) && i >= 0 && i < current.count) current.pick(i);
});

let chosen = -1;

/** On touch a thumb may be mid tap when the cards arrive, so only a later tap picks one. */
const TAP_GUARD_MS = 600;
let round = -1;
let shownAt = 0;
let downAt = 0;
window.addEventListener('pointerdown', (e) => {
  if (e.target instanceof Element && e.target.closest('.card')) downAt = performance.now();
}, true);

const CARD = { width: 240, height: 336, gap: 18 };

/**
 * Sizes the row of cards to the window, on one line or two, whichever keeps the cards larger.
 * The footer and the titles above need about 190 px, plus the level up screen's bottom padding.
 */
function fit() {
  const row = root().querySelector<HTMLElement>('.choices');
  if (!row) return;
  // Touch lays the cards out in CSS, at their real size.
  if (touchOn()) {
    row.style.zoom = row.style.width = '';
    return;
  }
  const count = row.children.length;
  const cap = innerWidth <= 1100 || innerHeight <= 660 ? 0.8 : 1;
  const wide = innerWidth - 40;
  const tall = innerHeight - 190 - Math.min(120, innerHeight * 0.15);
  const layout = (perLine: number) => {
    const lines = Math.ceil(count / perLine);
    const width = perLine * CARD.width + (perLine - 1) * CARD.gap + 16;
    return { width, zoom: Math.min(cap, wide / width, tall / (lines * CARD.height + (lines - 1) * CARD.gap)) };
  };
  const one = layout(count);
  const two = layout(Math.ceil(count / 2));
  const best = two.zoom > one.zoom ? two : one;
  row.style.zoom = String(best.zoom);
  row.style.width = `${best.width}px`;
}
addEventListener('resize', fit);
onTouchMode(() => { root().dataset.key = ''; });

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
  if (lu.r !== round) {
    round = lu.r;
    shownAt = performance.now();
  }
  const tap = (i: number) => { if (!touchOn() || downAt >= shownAt + TAP_GUARD_MS) pick(i); };
  const rerolls = s.me?.rerolls ?? 0;
  // A reroll keeps the round, so the cards themselves are part of what is on screen.
  const key = `${lu.r}:${choices ? `${choices.map((c) => c.key).join()}:${rerolls}` : 'wait'}`;
  if (node.dataset.key !== key) dismiss(node);
  node.classList.toggle('level', lu.source !== 'card');
  renderWhenChanged(node, key, () => [
    el('h1', { text: TITLE[lu.source] }),
    // Above the cards, so a card's tooltip never hides who is still choosing.
    el('div', { class: 'pickers' }),
    choices
      ? el('div', { class: 'choices' }, ...choices.map((c, i) => cardElement(cardView(c), i + 1, i, () => tap(i))))
      : el('div', { class: 'muted', text: 'Card picked' }),
    // One row, so a reroll does not push the screen down over the ability bar.
    el('div', { class: 'pick-foot' },
      el('div', { class: 'muted status' }),
      choices && rerolls > 0 && lu.source !== 'item'
        ? el('button', { class: 'reroll', text: touchOn() ? `Replace, ${rerolls} left` : `Replace these cards (${rerolls} left)`, onclick: () => reroll(lu.r) })
        : null),
  ]);
  fit();
  const waiting = new Set(lu.waiting);
  renderWhenChanged(node.querySelector<HTMLElement>('.pickers')!, lu.waiting.join(), () => s.ps.map((p) => {
    const dot = el('i', { class: 'dot' });
    dot.style.background = css(slotColor(p.c));
    return el('span', { class: waiting.has(p.id) ? 'picker' : 'picker done' },
      dot, el('span', { text: `${p.n}, ${waiting.has(p.id) ? 'choosing' : 'ready'}` }));
  }));
  node.querySelector('.status')!.textContent = `${touchOn() ? 'Auto pick in ' : 'The first card is taken in '}${Math.ceil(lu.left)}${touchOn() ? '' : 's'}`;
}
