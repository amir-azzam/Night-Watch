// The pause vote: who asked, who has voted, how long is left, and the screen while paused.
// The server counts the votes (server/sim/pause.ts). This only shows them and sends yours.
import type { PauseSnap, Snapshot } from '../../shared/protocol';
import { el, renderWhenChanged } from '../dom';
import { css, slotColor } from '../palette';

type Vote = (yes: boolean) => void;

const node = () => document.getElementById('pause')!;
let latest: { pause: PauseSnap | null; you: number; vote: Vote } | null = null;

/** P calls a vote, or says yes to the open one. N says no to it. */
window.addEventListener('keydown', (e) => {
  if (!latest || e.repeat || e.target instanceof HTMLInputElement) return;
  const open = latest.pause?.vote;
  if (e.code === 'KeyP' && !(open && [...open.yes, ...open.no].includes(latest.you))) latest.vote(true);
  if (e.code === 'KeyN' && open) latest.vote(false);
});

export function hidePause() {
  latest = null;
  const root = node();
  root.hidden = true;
  root.replaceChildren();
  root.dataset.key = '';
}

export function updatePause(s: Snapshot, you: number, vote: Vote) {
  const over = s.ph === 'won' || s.ph === 'lost';
  latest = over ? null : { pause: s.pause, you, vote };
  const root = node();
  const pause = over ? null : s.pause;
  root.hidden = !pause;
  if (!pause) {
    root.dataset.key = '';
    return;
  }
  root.classList.toggle('paused', pause.paused);
  const open = pause.vote;
  const key = JSON.stringify([pause.paused, pause.voted, open && [open.yes, open.no, open.need, Math.ceil(open.left)], s.me?.pauses]);
  renderWhenChanged(root, key, () => {
    const name = (id: number) => {
      const p = s.ps.find((o) => o.id === id);
      if (!p) return null;
      const tag = el('b', { text: id === you ? 'You' : p.n });
      tag.style.color = css(slotColor(p.c));
      return tag;
    };
    const names = (label: string, ids: number[]) => (ids.length
      ? el('p', { class: 'voters' }, el('span', { text: label }), ...ids.map(name))
      : null);
    const alone = s.ps.filter((p) => !p.away).length <= 1;
    const voted = !!open && [...open.yes, ...open.no].includes(you);
    const panel = open
      ? el('div', { class: 'vote-box' },
        el('h2', { text: pause.paused ? 'Resume the run?' : 'Pause the run?' }),
        el('p', { text: `${open.yes.length} of ${open.need} yes votes needed. ${Math.ceil(open.left)} s left.` }),
        names('Yes', open.yes),
        names('No', open.no),
        voted
          ? el('p', { class: 'muted', text: 'Your vote is in.' })
          : el('div', { class: 'row' },
            el('button', { class: 'primary', text: 'Yes (P)', onclick: () => vote(true) }),
            el('button', { text: 'No (N)', onclick: () => vote(false) })),
      )
      : null;
    if (!pause.paused) return [panel!];
    return [
      el('h1', { text: 'Paused' }),
      names('Voted to pause:', pause.voted),
      panel ?? el('button', { class: 'primary', text: alone ? 'Resume (P)' : 'Vote to resume (P)', onclick: () => vote(true) }),
    ];
  });
}
