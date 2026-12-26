// The in run overlay: timer and boss at the top, team on the left, and your own HP, abilities,
// build and XP along the bottom.
import { abilityBar, ABILITY_KEYS } from '../../shared/data/abilityBar';
import { WEAPON_ICON, cardFace } from '../../shared/data/cards';
import { HEROES } from '../../shared/data/heroes';
import { PASSIVES } from '../../shared/data/passives';
import { DODGE } from '../../shared/data/rules';
import { WEAPONS } from '../../shared/data/weapons';
import type { PlayerSnap, Snapshot } from '../../shared/protocol';
import type { AimMode, HeroId, PassiveId, WeaponId } from '../../shared/types';
import { el, renderWhenChanged } from '../dom';
import { css, slotColor } from '../palette';
import { settings } from '../settings';
import { AIM_LABEL } from '../ui/parts';
import { icon } from '../ui/icons';
import type { Arrow } from './Game';

/** Countdowns round up, so they reach 0:00 only when the time is really out. */
export const clock = (seconds: number, round = Math.ceil) => {
  const s = Math.max(0, round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const pingText = (ms: number) => (ms < 0 ? 'no ping' : `${ms} ms`);

const QUEST_NAME = { domination: 'Domination', flag: 'Capture the flag', defend: 'Defend the generator', hunt: 'Hunt the marked brute' };

/** The one line that says what the crate wants and how far along it is. */
function questLine(q: NonNullable<Snapshot['q']>, you: number): string {
  if (q.phase === 'marked') return `A crate lands in ${clock(q.left)}`;
  if (q.phase === 'waiting') return `Hold G at the crate. It leaves in ${clock(q.left)}`;
  const name = QUEST_NAME[q.kind];
  const time = clock(q.left);
  if (q.kind === 'domination') {
    const held = q.zones.filter((z) => z[3] >= 1).length;
    return `${name}: ${held} of ${q.zones.length} zones held, ${time} left`;
  }
  if (q.kind === 'flag' && q.flag) {
    const [, , carrier, drop] = q.flag;
    if (carrier) return `${name}: ${carrier === you ? 'take it to the square' : 'escort the carrier'}, ${time} left`;
    return drop > 0 ? `${name}: flag dropped, pick it up in ${clock(drop)}` : `${name}: pick up the flag, ${time} left`;
  }
  if (q.gen) return `${name}: ${Math.ceil((q.gen[2] / q.gen[3]) * 100)}% left, hold for ${time}`;
  if (q.hunt) return `${name}: ${Math.ceil((q.hunt[2] / q.hunt[3]) * 100)}% health, ${time} left`;
  return `${name}: ${time} left`;
}

const bar = (cls: string) => {
  const fill = el('i');
  const box = el('div', { class: `bar ${cls}` }, fill);
  return { box, set: (frac: number) => { fill.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`; } };
};

const timer = el('div', { class: 'timer' });
const objective = el('div', { class: 'objective' });
const bossBar = bar('boss');
const bossNote = el('div', { class: 'note' });
const bossBox = el('div', { class: 'boss-box' }, el('div', { text: 'The Hive Mother' }), bossBar.box, bossNote);
const team = el('div', { class: 'team' });
const stats = el('div', { class: 'stats' });
const loadout = el('div', { class: 'loadout' });
const selfHp = bar('self-hp');
const selfText = el('span');
selfHp.box.append(selfText);
const abilities = el('div', { class: 'abilities' });
const levelText = el('span');
const xp = bar('xp');
const debug = el('div', { class: 'debug' });
const notice = el('div', { class: 'notice' });
const board = el('div', { class: 'board', hidden: true });
const arrowLayer = el('div', { class: 'arrows' });
let boardHeld = false;

export function mountHud() {
  document.getElementById('hud')!.append(
    el('div', { class: 'top' }, timer, objective, bossBox),
    team,
    stats,
    notice,
    debug,
    el('div', { class: 'bottom' }, loadout, selfHp.box, abilities),
    el('div', { class: 'xpline' }, levelText, xp.box),
    board,
    arrowLayer,
  );
  const hold = (down: boolean) => (e: KeyboardEvent) => {
    if (e.code !== 'Tab' || document.getElementById('hud')!.hidden) return;
    e.preventDefault();
    boardHeld = down;
    board.hidden = !down;
  };
  window.addEventListener('keydown', hold(true));
  window.addEventListener('keyup', hold(false));
  window.addEventListener('blur', () => { boardHeld = false; board.hidden = true; });
}

const lifeText = (p: PlayerSnap) => (p.ls === 1 ? `down ${Math.ceil(p.lt)}` : p.ls === 2 ? `dead ${Math.ceil(p.lt)}` : '');

function mate(p: PlayerSnap) {
  const hp = bar('');
  hp.set(p.hp / p.mhp);
  const portrait = el('img', { src: `art/${p.h}_portrait.png`, alt: HEROES[p.h].name });
  portrait.style.borderColor = css(slotColor(p.c));
  return el('div', { class: p.ls ? 'mate down' : 'mate' },
    portrait,
    el('div', {},
      el('div', { class: 'row spread' }, el('span', { class: 'name', text: p.n }), el('span', { class: 'ping', text: pingText(p.pg) })),
      lifeText(p) ? el('div', { class: 'state', text: lifeText(p) }) : null,
      hp.box,
    ),
  );
}

export function updateHud(s: Snapshot, you: number, aim: AimMode) {
  timer.textContent = clock(s.time, Math.floor);
  objective.textContent = s.q ? questLine(s.q, you)
    : s.boss ? 'Kill the Hive Mother' : `The Hive Mother arrives in ${clock(s.bossAt - s.time)}`;

  bossBox.hidden = !s.boss;
  if (s.boss) {
    bossBar.set(s.boss.hp / s.boss.mhp);
    const state = s.boss.stunned ? '. Stunned' : '';
    bossNote.textContent = s.boss.enraged
      ? `Enraged. The team dies in ${clock(s.boss.enrageIn)}${state}`
      : `Enrages in ${clock(s.boss.enrageIn)}. Destroy nests to hurt it${state}`;
  }

  const me = s.ps.find((p) => p.id === you);
  const corner = [
    `Kills ${s.team.kills}`, `Gold ${s.team.gold}`, `${AIM_LABEL[aim]} (C)`,
    settings.showPing && me ? `Ping ${pingText(me.pg)}` : '',
  ].filter(Boolean);
  renderWhenChanged(stats, corner.join('|'), () => corner.map((text) => el('div', { text })));

  const mates = s.ps.filter((p) => p.id !== you);
  renderWhenChanged(team, mates.map((p) => `${p.id}:${p.h}:${lifeText(p)}:${p.pg}:${Math.round((p.hp / p.mhp) * 50)}`).join('|'), () =>
    mates.map(mate));

  levelText.textContent = `Level ${s.team.level}`;
  xp.set(s.team.xp / s.team.next);

  if (me && s.me) {
    selfHp.set(me.hp / me.mhp);
    selfHp.box.classList.toggle('low', me.hp / me.mhp < 0.3);
    selfText.textContent = `${Math.max(0, me.hp)} / ${me.mhp}${me.sh ? `, shield ${me.sh}` : ''}`;
    renderLoadout(s.me);
    renderAbilities(s.me.ab, s.me.dodge, me.h);
  }

  notice.textContent = !me || s.ph === 'won' || s.ph === 'lost' ? ''
    : me.ls === 2 ? `You are dead. Back in ${Math.ceil(me.lt)}`
    : me.ls === 1 ? `You are down. A teammate can revive you (${Math.ceil(me.lt)})`
    : '';

  if (boardHeld) renderBoard(s, you);
}

function renderBoard(s: Snapshot, you: number) {
  renderWhenChanged(board, s.ps.map((p) => `${p.id}:${p.hp}:${p.pg}:${lifeText(p)}`).join('|'), () => [
    el('h2', { text: 'Team' }),
    el('table', { class: 'table' },
      el('thead', {}, el('tr', {}, ...['Player', 'Hero', 'HP', 'Ping'].map((text) => el('th', { text })))),
      el('tbody', {}, ...s.ps.map((p) => el('tr', { class: p.id === you ? 'me' : '' },
        el('td', { text: p.n }), el('td', { text: HEROES[p.h].name }),
        el('td', { text: lifeText(p) || `${p.hp} / ${p.mhp}` }), el('td', { text: pingText(p.pg) })))),
    ),
  ]);
}

function renderLoadout(mine: NonNullable<Snapshot['me']>) {
  renderWhenChanged(loadout, JSON.stringify([mine.w, mine.p]), () => {
    const chip = (name: string, iconName: Parameters<typeof icon>[0], level: string, cls = 'slot') => {
      const node = el('div', { class: cls, title: name }, icon(iconName, 18), el('b', { text: level }));
      return node;
    };
    const weapons = mine.w.map(([id, level, evolved]) => {
      const def = WEAPONS[id as WeaponId];
      return chip(evolved ? (def.evolution?.name ?? def.name) : def.name, WEAPON_ICON[id as WeaponId], evolved ? 'Max' : String(level), evolved ? 'slot evo' : 'slot');
    });
    const passives = mine.p.map(([id, stacks]) => {
      const face = cardFace({ t: 'passive', id: id as PassiveId, stacks });
      return chip(PASSIVES[id as PassiveId].name, face.icon, String(stacks), 'slot passive');
    });
    return [...weapons, ...passives];
  });
}

/** Four ability slots and the dodge. A sweep shows the cooldown, a lock shows what is not yet yours. */
function renderAbilities(cooldowns: number[], dodge: number, hero: HeroId) {
  const slots = abilityBar(hero);
  const all = [
    ...slots.map((slot, i) => ({ key: ABILITY_KEYS[i] as string, name: slot.name, title: slot.effect, cooldown: slot.cooldown, unlock: slot.unlockLevel })),
    { key: 'Space', name: 'Dodge', title: 'Dash the way you move. No damage for a moment.', cooldown: DODGE.cooldown, unlock: 1 },
  ];
  renderWhenChanged(abilities, hero, () => all.map((slot) =>
    el('div', { class: 'ability', title: slot.title },
      el('kbd', { text: slot.key }),
      el('span', { class: 'name', text: slot.name }),
      el('span', { class: 'state' }),
      el('i', { class: 'sweep' }),
    )));
  all.forEach((slot, i) => {
    const node = abilities.children[i] as HTMLElement;
    const left = i < slots.length ? cooldowns[i] : dodge;
    const locked = left < 0;
    const ready = !locked && left === 0;
    const cls = `ability${locked ? ' locked' : ready ? ' ready' : ''}`;
    if (node.className !== cls) node.className = cls;
    node.style.setProperty('--left', left > 0 ? String(Math.min(1, left / slot.cooldown)) : '0');
    const state = node.querySelector<HTMLElement>('.state')!;
    const text = locked ? `Level ${slot.unlock}` : left > 0 ? `${Math.ceil(left)}s` : 'Ready';
    renderWhenChanged(state, `${locked}:${text}`, () => [locked ? icon('lock', 14) : null, text ? el('span', { text }) : null]);
  });
}

export function updateOverlayInfo(arrows: Arrow[], fps: number, entities: number, showDebug: boolean) {
  while (arrowLayer.children.length < arrows.length) arrowLayer.append(el('div'));
  [...arrowLayer.children].forEach((node, i) => {
    const a = arrows[i];
    const div = node as HTMLDivElement;
    div.hidden = !a;
    if (!a) return;
    div.className = `arrow ${a.kind}`;
    div.style.cssText = `left:${a.x}px;top:${a.y}px;transform:rotate(${a.angle}rad)`;
  });
  debug.textContent = showDebug ? `FPS ${fps.toFixed(0)}, entities ${entities}` : '';
}

export function showHud(visible: boolean) {
  document.getElementById('hud')!.hidden = !visible;
  if (!visible) {
    boardHeld = false;
    board.hidden = true;
  }
}
