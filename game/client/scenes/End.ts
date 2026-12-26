import { HEROES } from '../../shared/data/heroes';
import type { Snapshot } from '../../shared/protocol';
import { el, renderWhenChanged } from '../dom';
import { clock, pingText } from './Hud';

const root = () => document.getElementById('end')!;

export function updateEnd(s: Snapshot, you: number, again: () => void) {
  const over = s.ph === 'won' || s.ph === 'lost';
  const node = root();
  node.hidden = !over;
  if (!over) {
    node.dataset.key = '';
    return;
  }
  renderWhenChanged(node, `${s.ph}:${s.host === you}:${s.ps.length}`, () => {
    const reason = s.ph === 'won' ? 'The Hive Mother is dead'
      : s.lost === 'enrage' ? 'The Hive Mother enraged and killed the team'
      : 'Everyone went down';
    return [
      el('h1', { text: s.ph === 'won' ? 'Victory' : 'Defeat' }),
      el('div', { text: reason }),
      el('div', { class: 'muted', text: `Time ${clock(s.time, Math.floor)}. Level ${s.team.level}. Kills ${s.team.kills}. Gold ${s.team.gold}.` }),
      el('table', { class: 'table' },
        el('thead', {}, el('tr', {}, ...['Player', 'Hero', 'Ping'].map((text) => el('th', { text })))),
        el('tbody', {}, ...s.ps.map((p) => el('tr', {},
          el('td', { text: p.n }), el('td', { text: HEROES[p.h].name }), el('td', { class: 'ping', text: pingText(p.pg) }))))),
      s.host === you
        ? el('button', { class: 'primary', text: 'Back to lobby', onclick: again })
        : el('div', { class: 'muted', text: 'Waiting for the host' }),
    ];
  });
  node.querySelectorAll('td.ping').forEach((cell, i) => { cell.textContent = pingText(s.ps[i]?.pg ?? -1); });
}

export function hideEnd() {
  const node = root();
  node.hidden = true;
  node.dataset.key = '';
}
