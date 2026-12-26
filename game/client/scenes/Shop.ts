// The meta shop: small permanent upgrades and hero unlocks, bought with the gold runs pay out.
import { SHOP, type UpgradeRow } from '../../shared/data/design';
import { HEROES } from '../../shared/data/heroes';
import type { ProfileView } from '../../shared/protocol';
import type { HeroId } from '../../shared/types';
import { el, renderWhenChanged } from '../dom';
import { onProfile, profile } from '../profile';

export interface ShopActions {
  buy: (id: string) => void;
  refund: () => void;
  unlock: (hero: HeroId) => void;
  back: () => void;
}

const root = () => document.getElementById('lobby')!;
let actions: ShopActions | null = null;

const ART: Record<string, string> = { reroll: 'card_reroll' };
export const coin = () => el('img', { class: 'coin', src: 'art/ui/gold.png', alt: 'gold' });

function upgradeRow(u: UpgradeRow, view: ProfileView) {
  const rank = view.ranks[u.id] ?? 0;
  const cost = rank < u.ranks ? u.costs[rank] : null;
  return el('li', {},
    el('img', { src: `art/ui/${ART[u.id] ?? u.id}.png`, alt: '' }),
    el('div', {},
      el('b', { text: u.name }),
      el('p', { text: u.effect }),
      el('span', { class: 'ranks', title: `${rank} of ${u.ranks} ranks` },
        ...Array.from({ length: u.ranks }, (_, i) => el('i', { class: i < rank ? 'owned' : '' })),
        el('small', { text: `${rank} of ${u.ranks}` })),
    ),
    cost === null
      ? el('span', { class: 'maxed', text: 'Maxed' })
      : el('button', { class: 'buy', disabled: view.gold < cost, onclick: () => actions?.buy(u.id) }, coin(), `${cost}`),
  );
}

function heroOffer(id: HeroId, gold: number, task: string, view: ProfileView) {
  const open = view.unlocked.includes(id);
  return el('li', {},
    el('img', { class: 'face', src: `art/${id}_portrait.png`, alt: '' }),
    el('div', {}, el('b', { text: HEROES[id].name }), el('p', { text: open ? 'Unlocked' : `${task}, or buy` })),
    open ? null : el('button', { class: 'buy', disabled: view.gold < gold, onclick: () => actions?.unlock(id) }, coin(), `${gold}`),
  );
}

function draw() {
  const node = root();
  if (node.hidden || !node.classList.contains('shop') || !actions) return;
  const view = profile.view;
  renderWhenChanged(node, `shop:${JSON.stringify(view)}:${profile.error}`, () => [
    el('div', { class: 'sheet wide' },
      el('header', { class: 'row spread' },
        el('div', { class: 'row' }, el('h1', { text: 'Shop' }),
          view ? el('span', { class: 'purse' }, coin(), el('b', { text: String(view.gold) })) : null),
        el('button', { text: 'Back', onclick: actions!.back }),
      ),
      el('p', { class: 'muted', text: `Every run pays gold. Upgrades work only for you. ${SHOP.saveNote}` }),
      el('div', { class: 'error', role: 'status', text: profile.error }),
      view ? el('ul', { class: 'upgrades' }, ...SHOP.upgrades.map((u) => upgradeRow(u, view))) : el('p', { text: 'Loading your save' }),
      view ? el('h2', { text: 'Heroes' }) : null,
      view ? el('ul', { class: 'unlocks' }, ...SHOP.heroes.locked.map((h) => heroOffer(h.id, h.gold, h.task, view))) : null,
      view
        ? el('div', { class: 'row' },
          el('button', { text: 'Refund all', disabled: !Object.values(view.ranks).some(Boolean), onclick: actions!.refund }),
          el('span', { class: 'muted', text: 'Returns all gold spent on upgrades. Hero unlocks stay.' }))
        : null,
    ),
  ]);
}

onProfile(draw);

export function showShop(shop: ShopActions) {
  actions = shop;
  const node = root();
  node.hidden = false;
  node.className = 'screen shop';
  node.dataset.key = '';
  draw();
}
