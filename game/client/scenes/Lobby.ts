import { abilityBar, ABILITY_KEYS } from '../../shared/data/abilityBar';
import { HEROES } from '../../shared/data/heroes';
import { HERO_IDS } from '../../shared/data/heroIds';
import { MAPS, MAP_IDS, type MapId } from '../../shared/data/map';
import { RUN_LENGTHS, type RunLength } from '../../shared/data/rules';
import type { HeroId } from '../../shared/types';
import type { LobbyPlayer } from '../../shared/protocol';
import { el, renderWhenChanged } from '../dom';
import { heroInfo } from '../heroInfo';
import { css, slotColor } from '../palette';
import { codeTiles } from '../ui/parts';

const root = () => document.getElementById('lobby')!;

export interface LockedHero { task: string; gold: number; canBuy: boolean }

export interface LobbyView {
  room: string;
  you: number;
  host: number;
  players: LobbyPlayer[];
  length: RunLength;
  seconds: number;
  fixed: boolean;
  map: MapId;
  /** Heroes this player has not unlocked yet. */
  locked: Partial<Record<HeroId, LockedHero>>;
  onUnlock: (id: HeroId) => void;
  onHero: (id: HeroId) => void;
  onReady: (v: boolean) => void;
  onLength: (id: RunLength) => void;
  onMap: (id: MapId) => void;
  onStart: () => void;
  onLeave: () => void;
  onSettings: () => void;
}

/** A locked hero can be read about without being picked, so this is kept apart from the pick. */
let viewing: HeroId | null = null;
let tab: 'abilities' | 'story' = 'abilities';
let shown: LobbyView | null = null;

export function showLobby(v: LobbyView) {
  shown = v;
  const me = v.players.find((p) => p.id === v.you);
  const isHost = v.host === v.you;
  const waiting = v.players.filter((p) => p.id !== v.host && !p.ready).length;
  const node = root();
  node.hidden = false;
  node.className = 'screen lobby';
  const focus = viewing ?? me?.hero ?? HERO_IDS[0];
  const key = `lobby:${v.you}:${v.host}:${v.length}:${v.seconds}:${v.map}:${focus}:${tab}:${JSON.stringify(v.players)}:${JSON.stringify(v.locked)}`;
  renderWhenChanged(node, key, () => [
    el('div', { class: 'sheet wide' },
      el('header', { class: 'row spread' },
        el('div', { class: 'row' }, el('h1', { text: 'Room' }), codeTiles(v.room), copyButton(v.room)),
        el('div', { class: 'row' },
          el('button', { text: 'Settings', onclick: v.onSettings }),
          el('button', { text: 'Leave', onclick: v.onLeave }),
        ),
      ),
      el('div', { class: 'lobby-body' },
        el('section', { class: 'column' },
          el('h2', { text: 'Pick a hero' }),
          el('div', { class: 'heroes' }, ...HERO_IDS.map((id) => heroTile(id, v, focus))),
        ),
        heroDetail(focus, v),
        el('section', { class: 'column' },
          el('h2', { text: isHost ? 'Map' : 'Map, picked by the host' }),
          el('div', { class: 'maps' }, ...MAP_IDS.map((id) => mapTile(id, v, isHost))),
          el('h2', { text: 'Run length' }),
          lengthChoice(v, isHost),
          el('div', { class: 'players' }, ...v.players.map((p, i) => {
            const dot = el('i', { class: 'dot' });
            dot.style.background = css(slotColor(i));
            return el('div', {},
              el('span', {}, dot, `${p.name}${p.id === v.you ? ' (you)' : ''}`),
              el('span', { class: 'muted', text: `${HEROES[p.hero].name}, ${p.id === v.host ? 'host' : p.ready ? 'ready' : 'not ready'}` }),
            );
          })),
          el('div', { class: 'launch' },
            isHost
              ? el('button', { class: 'primary', text: 'Start run', disabled: waiting > 0, onclick: v.onStart })
              : el('button', { class: 'primary', text: me?.ready ? 'Not ready' : 'Ready', onclick: () => v.onReady(!me?.ready) }),
            el('span', {
              class: 'muted',
              text: isHost ? (waiting ? `Waiting for ${waiting} to be ready` : `${v.players.length} of 4 players`) : 'The host starts the run',
            }),
          ),
        ),
      ),
    ),
  ]);
}

const redraw = () => { if (shown) showLobby(shown); };

const minutes = (seconds: number) => `${Math.round((seconds / 60) * 10) / 10} min`;

function lengthChoice(v: LobbyView, isHost: boolean) {
  if (v.fixed) return el('div', { class: 'muted', text: `The server sets this run to ${minutes(v.seconds)}` });
  return el('div', { class: 'segmented' }, ...(Object.keys(RUN_LENGTHS) as RunLength[]).map((id) =>
    el('button', {
      class: id === v.length ? 'on' : '', disabled: !isHost, onclick: () => v.onLength(id),
      text: `${RUN_LENGTHS[id].label}, ${minutes(RUN_LENGTHS[id].seconds)}`,
    })));
}

function mapTile(id: MapId, v: LobbyView, isHost: boolean) {
  const name = MAPS[id].name;
  return el('button', { class: id === v.map ? 'map on' : 'map', disabled: !isHost, onclick: () => v.onMap(id) },
    el('img', { src: `maps/${id}/thumb.png`, alt: name }),
    el('span', { text: name }),
  );
}

function copyButton(room: string) {
  const button = el('button', { text: 'Copy invite link' });
  button.onclick = () => {
    const link = `${location.origin}${location.pathname}?room=${room}`;
    const failed = () => { button.textContent = link; };
    navigator.clipboard?.writeText(link).then(() => { button.textContent = 'Link copied'; }, failed) ?? failed();
  };
  return button;
}

const classIcon = (classId: string) => el('img', { class: 'class-icon', src: `art/ui/${classId}.png`, alt: '' });

/** A compact tile per hero. A coloured dot marks who else picked it. */
function heroTile(id: HeroId, v: LobbyView, focus: HeroId) {
  const picked = v.players.find((p) => p.id === v.you)?.hero === id;
  const dots = v.players.flatMap((p, i) => {
    if (p.hero !== id) return [];
    const dot = el('i', { class: 'dot' });
    dot.style.background = css(slotColor(i));
    return [dot];
  });
  const info = heroInfo(id);
  const locked = !!v.locked[id];
  const cls = ['hero', picked ? 'on' : '', focus === id ? 'viewing' : '', locked ? 'locked' : ''].filter(Boolean).join(' ');
  return el('button', {
    class: cls,
    onclick: () => {
      viewing = locked ? id : null;
      if (!locked) v.onHero(id);
      redraw();
    },
  },
    el('img', { class: 'face', src: `art/${id}_portrait.png`, alt: '' }),
    el('b', { text: HEROES[id].name }),
    el('small', {}, classIcon(info.classId), locked ? `${info.className}, locked` : info.className),
    el('span', { class: 'who' }, ...dots),
  );
}

/** Who the hero is, what they fight with, and what their four abilities do. */
function heroDetail(id: HeroId, v: LobbyView) {
  const h = HEROES[id];
  const info = heroInfo(id);
  const lock = v.locked[id];
  const fact = (label: string, value: string) => el('div', {}, el('dt', { text: label }), el('dd', { text: value }));
  const tabButton = (name: typeof tab, label: string) =>
    el('button', { class: tab === name ? 'on' : '', onclick: () => { tab = name; redraw(); } , text: label });
  return el('section', { class: `detail ${id}` },
    el('div', { class: 'figure' }, el('img', { src: `art/full/${id}.png`, alt: h.name })),
    el('div', { class: 'about' },
      el('header', {},
        el('h1', { text: h.name }),
        el('span', { class: 'class-line' }, classIcon(info.classId), el('b', { text: info.className })),
      ),
      el('p', { class: 'tagline', text: info.tagline }),
      el('dl', { class: 'facts' },
        fact('Weapon', info.weaponType),
        fact('Range', info.range === 'melee' ? 'Melee' : 'Ranged'),
        fact('Difficulty', info.difficulty[0].toUpperCase() + info.difficulty.slice(1)),
        fact('Health', `${h.stats.maxHp} HP, ${h.stats.armor} armor`),
      ),
      lock
        ? el('div', { class: 'lock' },
          el('span', { text: `Locked. ${lock.task}, or pay ${lock.gold} gold.` }),
          el('button', { text: `Unlock for ${lock.gold} gold`, disabled: !lock.canBuy, onclick: () => v.onUnlock(id) }))
        : null,
      el('div', { class: 'segmented' }, tabButton('abilities', 'Abilities'), tabButton('story', 'Story')),
      tab === 'story'
        ? el('div', { class: 'story' }, ...info.story.map((text) => el('p', { text })))
        : el('ul', { class: 'skills' }, ...abilityBar(id).map((a, i) => el('li', {},
          el('kbd', { text: ABILITY_KEYS[i] }),
          el('div', {},
            el('b', { text: a.name }),
            el('small', { text: `${a.cooldown} s cooldown${a.unlockLevel > 1 ? `, level ${a.unlockLevel}` : ''}` }),
            el('p', { text: a.effect }),
          ),
        ))),
    ),
  );
}

export function hideLobby() {
  root().hidden = true;
  viewing = null;
  shown = null;
}
