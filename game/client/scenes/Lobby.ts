import { evoNeedFor, evoTaskText } from '../../shared/data/goals';
import { heroInfo } from '../../shared/data/heroInfo';
import { HEROES } from '../../shared/data/heroes';
import { HERO_IDS } from '../../shared/data/heroIds';
import { MAPS, MAP_IDS, type MapId } from '../../shared/data/map';
import { DIFFICULTY, RUN_LENGTHS, type Difficulty, type RunLength } from '../../shared/data/rules';
import type { HeroId } from '../../shared/types';
import type { HeroSelectInfo, LobbyPlayer } from '../../shared/protocol';
import { DIFFICULTY_LABEL, difficultySummary } from '../difficultyText';
import { el, renderWhenChanged } from '../dom';
import { css, slotColor } from '../palette';
import type { LockedHero } from '../profile';
import { icon } from '../ui/icons';
import { itemChips, itemIcon } from '../ui/itemIcons';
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
  difficulty: Difficulty;
  /** Heroes this player has not unlocked yet. */
  locked: Partial<Record<HeroId, LockedHero>>;
  onUnlock: (id: HeroId) => void;
  onHero: (id: HeroId) => void;
  onReady: (v: boolean) => void;
  onLength: (id: RunLength) => void;
  onMap: (id: MapId) => void;
  onDifficulty: (id: Difficulty) => void;
  onStart: () => void;
  onLeave: () => void;
  onSettings: () => void;
  onShop: () => void;
}

/** A locked hero can be read about without being picked, so this is kept apart from the pick. */
let viewing: HeroId | null = null;
let tab: 'abilities' | 'build' | 'story' = 'abilities';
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
  const key = `lobby:${v.you}:${v.host}:${v.length}:${v.seconds}:${v.map}:${v.difficulty}:${focus}:${tab}:${JSON.stringify(v.players)}:${JSON.stringify(v.locked)}`;
  renderWhenChanged(node, key, () => [
    el('div', { class: 'sheet wide' },
      el('header', { class: 'row spread' },
        el('div', { class: 'row' }, el('h1', { text: 'Room' }), codeTiles(v.room), copyButton(v.room)),
        el('div', { class: 'row' },
          el('button', { text: 'Shop', onclick: v.onShop }),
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
          el('h2', { text: 'Difficulty' }),
          ...difficultyChoice(v, isHost),
          el('div', { class: 'players' }, ...v.players.map((p, i) => {
            const dot = el('i', { class: 'dot' });
            dot.style.background = css(slotColor(i));
            return el('div', {},
              el('span', {}, dot, `${p.name}${p.id === v.you ? ' (you)' : ''}`),
              el('span', { class: 'muted', text: `${HEROES[p.hero].name}, ${p.away ? 'away' : p.id === v.host ? 'host' : p.ready ? 'ready' : 'not ready'}` }),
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

function difficultyChoice(v: LobbyView, isHost: boolean) {
  return [
    el('div', { class: 'segmented three' }, ...(Object.keys(DIFFICULTY) as Difficulty[]).map((id) =>
      el('button', { class: id === v.difficulty ? 'on' : '', disabled: !isHost, onclick: () => v.onDifficulty(id), text: DIFFICULTY_LABEL[id] }))),
    el('div', { class: 'muted tier-summary', text: difficultySummary(v.difficulty) }),
  ];
}

/** Maps with no 3D thumbnail, so a redraw does not ask for it again. */
const flatOnly = new Set<MapId>();

/** The 3D view of a map, or its older square picture where there is none. */
function mapImage(id: MapId, name: string) {
  const image = el('img', { alt: name });
  const fallBack = () => {
    flatOnly.add(id);
    image.className = 'flat';
    image.src = `maps/${id}/thumb.png`;
  };
  if (flatOnly.has(id)) fallBack();
  else {
    image.addEventListener('error', fallBack, { once: true });
    image.src = `art/maps/${id}.png`;
  }
  return image;
}

function mapTile(id: MapId, v: LobbyView, isHost: boolean) {
  const name = MAPS[id].name;
  return el('button', { class: id === v.map ? 'map on' : 'map', disabled: !isHost, onclick: () => v.onMap(id) },
    mapImage(id, name),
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
  const tile = el('button', {
    class: cls,
    onclick: () => {
      viewing = locked ? id : null;
      if (!locked) v.onHero(id);
      redraw();
    },
  },
    el('img', { class: 'face', src: `art/${id}_portrait.png`, alt: '' }),
    el('b', { text: HEROES[id].name }),
    // A locked hero shows a padlock where the class icon goes, so the line never wraps.
    el('small', {}, locked ? icon('lock', 14) : classIcon(info.classId), info.className),
    el('span', { class: 'who' }, ...dots),
  );
  if (locked) tile.setAttribute('aria-label', `${HEROES[id].name}, ${info.className}, locked`);
  return tile;
}

const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

/** Who the hero is, what they fight with, and what their four abilities do. */
function heroDetail(id: HeroId, v: LobbyView) {
  const h = HEROES[id];
  const info = heroInfo(id);
  const lock = v.locked[id];
  const fact = (label: string, value: string) => el('div', {}, el('dt', { text: label }), el('dd', { text: value }));
  const tabButton = (name: typeof tab, label: string) =>
    el('button', { class: tab === name ? 'on' : '', onclick: () => { tab = name; redraw(); }, text: label });
  return el('section', { class: 'detail' },
    el('div', { class: 'figure' }, el('img', { src: `art/full/${id}.png`, alt: info.name })),
    el('div', { class: 'about' },
      el('header', {},
        el('h1', { text: info.name }),
        el('span', { class: 'class-line' }, classIcon(info.classId), el('b', { text: info.className })),
      ),
      el('p', { class: 'tagline', text: info.tagline }),
      el('dl', { class: 'facts' },
        fact('Weapon', info.weaponType),
        fact('Range', capital(info.range)),
        fact('Difficulty', capital(info.difficulty)),
        fact('Health', `${h.stats.maxHp} HP, ${h.stats.armor} armor`),
      ),
      lock
        ? el('div', { class: 'lock' },
          el('span', { text: `Locked. ${lock.gold} gold unlocks it. Every run pays gold.` }),
          el('button', { text: `Unlock for ${lock.gold} gold`, disabled: !lock.canBuy, onclick: () => v.onUnlock(id) }))
        : null,
      el('div', { class: 'segmented tabs' }, tabButton('abilities', 'Abilities'), tabButton('build', 'Build'), tabButton('story', 'Story')),
      tab === 'story' ? story(info) : tab === 'build' ? build(info, v) : skills(info),
    ),
  );
}

const story = (info: HeroSelectInfo) =>
  el('div', { class: 'story' }, ...info.backstory.split(/\n\s*\n/).map((text) => el('p', { text })));

const skills = (info: HeroSelectInfo) =>
  el('ul', { class: 'skills' }, ...info.abilities.map((a) => el('li', {},
    el('kbd', { text: a.key }),
    el('div', {},
      el('b', { text: a.name }),
      el('small', { text: `${a.cooldown} s cooldown${a.unlockLevel > 1 ? `, level ${a.unlockLevel}` : ''}` }),
      el('p', { text: a.effect }),
    ),
  )));

/** The evolution of the class weapon and the three item sets of the class. */
const build = (info: HeroSelectInfo, v: LobbyView) =>
  el('div', { class: 'story builds' },
    el('h2', { text: `Evolution: ${info.evolution.name}` }),
    // The goal depends on the run length and on how many are in the room.
    el('p', { text: `${evoTaskText(info.id, evoNeedFor(info.id, v.seconds, v.players.length))} ${info.evolution.effect}` }),
    el('h2', { text: 'Item sets, any 3 of 4' }),
    ...info.sets.map((set) => el('div', {},
      el('b', { text: set.name }),
      el('p', { text: set.bonus }),
      el('div', { class: 'chips' }, ...itemChips(set.items).map((chip) =>
        el('span', { class: 'chip', title: chip.title }, itemIcon(chip.id, 18), chip.name))),
    )),
  );

export function hideLobby() {
  root().hidden = true;
  viewing = null;
  shown = null;
}
