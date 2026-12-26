import { HEROES } from '../../shared/data/heroes';
import type { PayoutParts, ServerMsg, Snapshot } from '../../shared/protocol';
import { el, renderWhenChanged } from '../dom';
import { clock, pingText } from './Hud';
import { coin } from './Shop';

const root = () => document.getElementById('end')!;

export type Payout = Extract<ServerMsg, { t: 'payout' }>;

const PART_LABEL: Record<keyof PayoutParts, string> = {
  base: 'Showing up', time: 'Time survived', kills: 'Kills', pickups: 'Gold picked up', crates: 'Crate quests',
  mapQuest: 'Map quest', boss: 'Boss damage', win: 'Victory', bonus: 'Better pay',
};

function payoutBox(pay: Payout) {
  const parts = (Object.keys(PART_LABEL) as (keyof PayoutParts)[]).filter((k) => pay.parts[k] >= 0.5);
  return el('div', { class: 'payout' },
    el('dl', {}, ...parts.map((k) => el('div', {}, el('dt', { text: PART_LABEL[k] }), el('dd', { text: `+${Math.floor(pay.parts[k])}` }))),
      pay.starter ? el('div', {}, el('dt', { text: 'First run top up' }), el('dd', { text: `+${pay.starter}` })) : null),
    el('div', { class: 'total' }, el('span', { text: 'Gold earned' }), el('b', {}, coin(), `${pay.total}`)),
    el('div', { class: 'muted', text: `You now have ${pay.gold} gold. Spend it in the Shop, in the lobby or on the main menu.` }),
    pay.unlocked.length ? el('div', { text: `Unlocked: ${pay.unlocked.map((id) => HEROES[id].name).join(', ')}` }) : null,
  );
}

export function updateEnd(s: Snapshot, you: number, pay: Payout | null, again: () => void) {
  const over = s.ph === 'won' || s.ph === 'lost';
  const node = root();
  node.hidden = !over;
  if (!over) {
    node.dataset.key = '';
    return;
  }
  renderWhenChanged(node, `${s.ph}:${s.host === you}:${s.ps.length}:${pay?.total}`, () => {
    const reason = s.ph === 'won' ? 'The Hive Mother is dead'
      : s.lost === 'enrage' ? 'The Hive Mother enraged and killed the team'
      : 'Everyone went down';
    return [
      el('h1', { text: s.ph === 'won' ? 'Victory' : 'Defeat' }),
      el('div', { text: reason }),
      el('div', { class: 'muted', text: `Time ${clock(s.time, Math.floor)}. Level ${s.team.level}. Kills ${s.team.kills}.` }),
      el('div', { class: 'results' },
        pay ? payoutBox(pay) : null,
        el('table', { class: 'table' },
          el('thead', {}, el('tr', {}, ...['Player', 'Hero', 'Ping'].map((text) => el('th', { text })))),
          el('tbody', {}, ...s.ps.map((p) => el('tr', {},
            el('td', { text: p.n }), el('td', { text: HEROES[p.h].name }), el('td', { class: 'ping', text: p.away ? 'away' : pingText(p.pg) }))))),
      ),
      s.host === you
        ? el('button', { class: 'primary', text: 'Back to lobby', onclick: again })
        : el('div', { class: 'muted', text: 'Waiting for the host' }),
    ];
  });
  node.querySelectorAll('td.ping').forEach((cell, i) => { const p = s.ps[i]; cell.textContent = p?.away ? 'away' : pingText(p?.pg ?? -1); });
}

export function hideEnd() {
  const node = root();
  node.hidden = true;
  node.dataset.key = '';
}
