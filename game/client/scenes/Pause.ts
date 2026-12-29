// The pause vote: who asked, who has voted, how long is left, and the screen while paused.
// The server counts the votes (server/sim/pause.ts). This only shows them and sends yours.
import type { PauseSnap, Snapshot } from '../../shared/protocol';
import { el, renderWhenChanged } from '../dom';
import { gameKey } from '../inputFocus';
import { css, slotColor } from '../palette';
import { touchOn } from '../touch/mode';

type Vote = (yes: boolean) => void;

const node = () => document.getElementById('pause')!;
let latest: { snap: Snapshot; you: number; vote: Vote } | null = null;

/** Nobody else is connected, so a pause needs no one else and has no limit. */
const alone = (s: Snapshot) => s.ps.filter((p) => !p.away).length <= 1;

/** Pause calls you still have, or null where there is no limit to show. */
const callsLeft = (s: Snapshot) => (s.me && !alone(s) ? s.me.pauses : null);

const calls = (n: number) => `${n} pause ${n === 1 ? 'call' : 'calls'} left`;

/**
 * What asking for a pause would do now: the button's words, and whether you are out of calls.
 * A yes to an open vote and a vote to resume use none.
 */
export function pauseCall(s: Snapshot): { label: string; spent: boolean } {
  const call = keyedCall(s);
  return touchOn() ? { ...call, label: keyless(call.label) } : call;
}

/** A phone has no P or N to press. */
const keyless = (label: string) => label.replace(/ \([PN]\)/, '');

function keyedCall(s: Snapshot): { label: string; spent: boolean } {
  if (s.pause?.paused) return { label: alone(s) ? 'Resume (P)' : 'Vote to resume (P)', spent: false };
  if (s.pause?.vote) return { label: 'Vote yes to the pause (P)', spent: false };
  const left = callsLeft(s);
  if (left === 0) return { label: 'No pause calls left', spent: true };
  return { label: left === null ? 'Call a pause vote (P)' : `Call a pause vote (P), ${left} left`, spent: false };
}

const NOTE_MS = 2500;
let noteTimer = 0;
function note(text: string) {
  const box = document.getElementById('pause-note')!;
  box.textContent = text;
  box.hidden = false;
  clearTimeout(noteTimer);
  noteTimer = window.setTimeout(() => { box.hidden = true; }, NOTE_MS);
}

/** P calls a vote, or says yes to the open one. N says no to it. */
function onKey(e: KeyboardEvent) {
  if (!latest || e.repeat || !gameKey(e)) return;
  const open = latest.snap.pause?.vote;
  if (e.code === 'KeyP' && !(open && [...open.yes, ...open.no].includes(latest.you))) {
    if (pauseCall(latest.snap).spent) note('No pause calls left this run.');
    else latest.vote(true);
  }
  if (e.code === 'KeyN' && open) latest.vote(false);
}
// The tests import this file with no window.
if (typeof window !== 'undefined') window.addEventListener('keydown', onKey);

export function hidePause() {
  latest = null;
  const root = node();
  root.hidden = true;
  root.replaceChildren();
  root.dataset.key = '';
  clearTimeout(noteTimer);
  document.getElementById('pause-note')!.hidden = true;
}

export function updatePause(s: Snapshot, you: number, vote: Vote) {
  const over = s.ph === 'won' || s.ph === 'lost';
  latest = over ? null : { snap: s, you, vote };
  const root = node();
  const pause = over ? null : s.pause;
  root.hidden = !pause;
  if (!pause) {
    root.dataset.key = '';
    return;
  }
  root.classList.toggle('paused', pause.paused);
  const open = pause.vote;
  const left = callsLeft(s);
  const key = JSON.stringify([pause.paused, pause.voted, open && [open.yes, open.no, open.need, Math.ceil(open.left)], left, alone(s)]);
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
            el('button', { class: 'primary', text: touchOn() ? 'Yes' : 'Yes (P)', onclick: () => vote(true) }),
            el('button', { text: touchOn() ? 'No' : 'No (N)', onclick: () => vote(false) })),
        !pause.paused && left !== null ? el('p', { class: 'muted', text: `You have ${calls(left)} this run.` }) : null,
      )
      : null;
    if (!pause.paused) return [panel!];
    return [
      el('h1', { text: 'Paused' }),
      names('Voted to pause:', pause.voted),
      panel ?? el('button', { class: 'primary', text: pauseCall(s).label, onclick: () => vote(true) }),
      !panel && left !== null ? el('p', { class: 'muted', text: `You have ${calls(left)} this run.` }) : null,
    ];
  });
}
