import { abilityBar, ABILITY_KEYS } from '../../shared/data/abilityBar';
import { HEROES } from '../../shared/data/heroes';
import { HERO_IDS } from '../../shared/data/heroIds';
import { MAPS, MAP_IDS, type MapId } from '../../shared/data/map';
import { RUN_LENGTHS, type RunLength } from '../../shared/data/rules';
import type { HeroId } from '../../shared/types';
import type { LobbyPlayer } from '../../shared/protocol';
import { el, renderWhenChanged } from '../dom';
import { css, slotColor } from '../palette';
import { codeTiles } from '../ui/parts';

const root = () => document.getElementById('lobby')!;

export interface LobbyView {
  room: string;
  you: number;
  host: number;
  players: LobbyPlayer[];
  length: RunLength;
  seconds: number;
  fixed: boolean;
  map: MapId;
  onHero: (id: HeroId) => void;
  onReady: (v: boolean) => void;
  onLength: (id: RunLength) => void;
  onMap: (id: MapId) => void;
  onStart: () => void;
  onLeave: () => void;
  onSettings: () => void;
}

export function showLobby(v: LobbyView) {
  const me = v.players.find((p) => p.id === v.you);
  const isHost = v.host === v.you;
  const waiting = v.players.filter((p) => p.id !== v.host && !p.ready).length;
  const node = root();
  node.hidden = false;
  node.className = 'screen lobby';
  renderWhenChanged(node, `lobby:${v.you}:${v.host}:${v.length}:${v.seconds}:${v.map}:${JSON.stringify(v.players)}`, () => [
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
          el('div', { class: 'heroes' }, ...HERO_IDS.map((id) => heroTile(id, v))),
          me ? heroDetail(me.hero) : null,
        ),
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

/** A compact tile per hero. A coloured dot marks who else picked it. */
function heroTile(id: HeroId, v: LobbyView) {
  const on = v.players.find((p) => p.id === v.you)?.hero === id;
  const dots = v.players.flatMap((p, i) => {
    if (p.hero !== id) return [];
    const dot = el('i', { class: 'dot' });
    dot.style.background = css(slotColor(i));
    return [dot];
  });
  return el('button', { class: on ? 'hero on' : 'hero', onclick: () => v.onHero(id) },
    el('img', { src: `art/${id}_portrait.png`, alt: '' }),
    el('b', { text: HEROES[id].name }),
    el('small', { text: HEROES[id].role }),
    el('span', { class: 'who' }, ...dots),
  );
}

/** What the picked hero does, ability by ability. */
function heroDetail(id: HeroId) {
  const h = HEROES[id];
  return el('div', { class: 'detail' },
    el('div', { class: 'detail-head' },
      el('b', { text: h.name }),
      el('span', { class: 'muted', text: `${h.weapon.name}. ${h.stats.maxHp} HP, ${h.stats.armor} armor` }),
    ),
    el('ul', {}, ...abilityBar(id).map((a, i) => el('li', {},
      el('kbd', { text: ABILITY_KEYS[i] }),
      el('b', { text: a.name }),
      el('span', { text: a.effect }),
    ))),
  );
}

export function hideLobby() {
  root().hidden = true;
}
