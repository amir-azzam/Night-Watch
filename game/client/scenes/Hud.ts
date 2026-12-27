// The in run overlay: timer and boss at the top, team on the left, and your own HP, abilities,
// build and XP along the bottom.
import { abilityBar, ABILITY_KEYS } from '../../shared/data/abilityBar';
import { BUILD_SETS, EVOLUTIONS, ITEMS, MAP_QUESTS } from '../../shared/data/design';
import { WEAPON_ICON, cardFace } from '../../shared/data/cards';
import { HEROES } from '../../shared/data/heroes';
import { evoTaskText, mapQuestTargets } from '../../shared/data/goals';
import { PASSIVES } from '../../shared/data/passives';
import { DODGE } from '../../shared/data/rules';
import { WEAPONS } from '../../shared/data/weapons';
import type { PlayerSnap, Snapshot } from '../../shared/protocol';
import type { AimMode, HeroId, PassiveId, WeaponId } from '../../shared/types';
import { el, renderWhenChanged } from '../dom';
import { css, slotColor } from '../palette';
import { mapQuestStep } from '../questText';
import { settings } from '../settings';
import { AIM_ICON, AIM_LABEL } from '../ui/parts';
import { icon } from '../ui/icons';
import { itemIcon, setCount } from '../ui/itemIcons';
import { gameKey } from '../inputFocus';
import { PILL, TIP, type Arrow } from '../markers';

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
  if (q.phase === 'waiting') return `Stand on the crate to open it. It leaves in ${clock(q.left)}`;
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

function task(title: string, line: string, frac: number | null, done = false) {
  const progress = frac === null ? null : bar('task');
  progress?.set(frac!);
  return el('div', { class: done ? 'task done' : 'task' },
    el('b', { text: title }), el('p', { text: line }), progress?.box ?? null);
}

/** The long goals of a run: the weapon's evolution, the map's quest and the item chest. */
function renderTasks(s: Snapshot, hero: HeroId) {
  const evo = s.me?.evo;
  const mq = s.mq && s.mq.phase !== 'failed' ? s.mq : null;
  const chest = s.chest;
  const key = [
    hero, evo?.n, evo?.state, mq?.phase, mq?.kind, mq?.count, mq && Math.round((mq.points[0]?.[3] ?? 0) * 100),
    chest && Math.ceil(chest.left),
  ].join('|');
  renderWhenChanged(tasks, key, () => {
    const out: HTMLElement[] = [];
    if (evo) {
      const data = EVOLUTIONS[hero];
      out.push(evo.state === 'evolved' ? task(data.name, 'Your class weapon has evolved', null, true)
        : evo.state === 'ready' ? task(data.name, 'Ready. It comes with your next level up.', 1, true)
        : task(`Evolve: ${data.name}`, `${evoTaskText(hero, evo.need)} ${Math.floor(Math.min(evo.n, evo.need))} of ${evo.need}`, evo.n / evo.need));
    }
    if (mq) {
      const data = MAP_QUESTS[s.map];
      out.push(mq.phase === 'done' ? task(data.name, data.reward.text, null, true)
        : task(data.name, `${mapQuestTargets(s.map, s.bossAt).goal} ${mapQuestStep(mq)}.`, mq.kind === 'hold' || mq.kind === 'escort' ? mq.points[0]?.[3] ?? 0 : mq.count / mq.need));
    }
    if (chest) out.push(task('Item chest', `Stand on it to open it. It leaves in ${clock(chest.left)}`, null));
    return out;
  });
}

/** The items carried and how far each started set is. */
function renderItems(mine: NonNullable<Snapshot['me']>) {
  renderWhenChanged(items, JSON.stringify([mine.items, mine.slots, mine.sets]), () => {
    if (!mine.items.length) return [];
    return [
      el('span', { class: 'slot', title: mine.items.map((id) => `${ITEMS[id].name}: ${ITEMS[id].effect}`).join('\n') },
        ...mine.items.map((id) => itemIcon(id, 20)),
        el('b', { text: `${mine.items.length} of ${mine.slots} items` })),
      ...mine.sets.filter((set) => set.have > 0).map((set) =>
        el('span', { class: set.have >= set.need ? 'slot set on' : 'slot set', title: `Set bonus: ${set.bonus}` },
          el('b', { text: `${set.name}: ${setCount(set)}` }))),
    ];
  });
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
const bossBox = el('div', { class: 'boss-box' }, el('div', { class: 'boss-name', text: 'The Hive Mother' }), bossBar.box, bossNote);
const team = el('div', { class: 'team' });
const stats = el('div', { class: 'stats' });
const loadout = el('div', { class: 'loadout' });
const items = el('div', { class: 'loadout items' });
const tasks = el('div', { class: 'tasks' });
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
    el('div', { class: 'side' }, stats, tasks),
    notice,
    debug,
    el('div', { class: 'bottom' }, items, loadout, selfHp.box, abilities),
    el('div', { class: 'xpline' }, levelText, xp.box),
    board,
    arrowLayer,
  );
  const hold = (down: boolean) => (e: KeyboardEvent) => {
    if (e.code !== 'Tab' || document.getElementById('hud')!.hidden) return;
    // With the settings open or a field focused, Tab moves between controls as it always does.
    if (down && !gameKey(e)) return;
    if (down || boardHeld) e.preventDefault();
    boardHeld = down;
    board.hidden = !down;
  };
  window.addEventListener('keydown', hold(true));
  window.addEventListener('keyup', hold(false));
  window.addEventListener('blur', () => { boardHeld = false; board.hidden = true; });
}

const lifeText = (p: PlayerSnap) => (p.away ? 'away' : p.ls === 1 ? `down ${Math.ceil(p.lt)}` : p.ls === 2 ? `dead ${Math.ceil(p.lt)}` : '');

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
  // With the boss up, her bar is the objective, and the line would only cover more of her.
  objective.hidden = !!s.boss;
  objective.textContent = s.q ? questLine(s.q, you) : `The Hive Mother arrives in ${clock(s.bossAt - s.time)}`;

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
    `Kills ${s.team.kills}`, `Gold ${Math.floor(s.team.gold)}`, s.me?.revives ? 'Second chance ready' : '',
    settings.showPing && me ? `Ping ${pingText(me.pg)}` : '',
  ].filter(Boolean);
  renderWhenChanged(stats, `${corner.join('|')}|${aim}`, () => [
    ...corner.map((text) => el('div', { text })),
    el('div', { class: 'aim' }, el('img', { src: `art/ui/${AIM_ICON[aim]}.png`, alt: '' }), el('span', { text: `${AIM_LABEL[aim]} (C)` })),
  ]);
  if (me) renderTasks(s, me.h);

  const mates = s.ps.filter((p) => p.id !== you);
  renderWhenChanged(team, mates.map((p) => `${p.id}:${p.h}:${lifeText(p)}:${p.pg}:${Math.round((p.hp / p.mhp) * 50)}`).join('|'), () =>
    mates.map(mate));

  levelText.textContent = `Level ${s.team.level}`;
  xp.set(s.team.xp / s.team.next);

  if (me && s.me) {
    selfHp.set(me.hp / me.mhp);
    selfHp.box.classList.toggle('low', me.hp / me.mhp < 0.3);
    selfText.textContent = `${Math.max(0, me.hp)} / ${me.mhp}${me.sh ? `, shield ${me.sh}` : ''}`;
    renderItems(s.me);
    renderLoadout(s.me);
    renderAbilities(s.me.ab, s.me.dodge, me.h, s.me.qUses);
  }

  notice.textContent = !me || s.ph === 'won' || s.ph === 'lost' ? ''
    : me.ls === 2 ? `You are dead. Back in ${Math.ceil(me.lt)}`
    : me.ls === 1 ? `You are down. A teammate can revive you (${Math.ceil(me.lt)})`
    : '';

  if (boardHeld) renderBoard(s, you);
}

function renderBoard(s: Snapshot, you: number) {
  const owned = s.me?.items ?? [];
  const sets = s.me?.sets ?? [];
  renderWhenChanged(board, `${s.ps.map((p) => `${p.id}:${p.hp}:${p.pg}:${lifeText(p)}`).join('|')}|${owned.join()}|${sets.map((set) => `${set.have}/${set.need}`).join()}`, () => [
    el('h2', { text: 'Team' }),
    el('table', { class: 'table' },
      el('thead', {}, el('tr', {}, ...['Player', 'Hero', 'HP', 'Ping'].map((text) => el('th', { text })))),
      el('tbody', {}, ...s.ps.map((p) => el('tr', { class: p.id === you ? 'me' : '' },
        el('td', { text: p.n }), el('td', { text: HEROES[p.h].name }),
        el('td', { text: lifeText(p) || `${p.hp} / ${p.mhp}` }), el('td', { text: pingText(p.pg) })))),
    ),
    owned.length ? el('h2', { text: 'Your items' }) : null,
    owned.length
      ? el('ul', { class: 'board-items' }, ...owned.map((id) =>
        el('li', {}, itemIcon(id, 20), el('b', { text: ITEMS[id].name }), el('span', { text: ITEMS[id].effect }))))
      : null,
    sets.length ? el('h2', { text: 'Item sets of your class' }) : null,
    sets.length
      ? el('ul', { class: 'board-items' }, ...sets.map((set) => el('li', { class: set.have >= set.need ? 'on' : '' },
        el('b', { text: `${set.name}: ${setCount(set)}` }),
        el('span', { text: set.bonus }),
        el('small', { text: (BUILD_SETS.find((row) => row.id === set.id)?.items ?? []).map((id) => ITEMS[id].name).join(', ') }))))
      : null,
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
      return chip(evolved ? (def.evolution?.name ?? def.name) : def.name, WEAPON_ICON[id as WeaponId], String(level), evolved ? 'slot evo' : 'slot');
    });
    const passives = mine.p.map(([id, stacks]) => {
      const face = cardFace({ t: 'passive', id: id as PassiveId, stacks });
      return chip(PASSIVES[id as PassiveId].name, face.icon, String(stacks), 'slot passive');
    });
    return [...weapons, ...passives];
  });
}

/** Four ability slots and the dodge. A sweep shows the cooldown, a lock shows what is not yet yours. */
function renderAbilities(cooldowns: number[], dodge: number, hero: HeroId, qUses: number) {
  const slots = abilityBar(hero);
  const all = [
    ...slots.map((slot, i) => ({ key: ABILITY_KEYS[i] as string, name: slot.name, title: slot.effect, cooldown: slot.cooldown, unlock: slot.unlockLevel })),
    { key: 'Space', name: 'Dodge', title: 'Dash the way you move. No damage for a moment.', cooldown: DODGE.cooldown, unlock: 1 },
  ];
  renderWhenChanged(abilities, hero, () => all.map((slot) =>
    el('div', { class: 'ability', title: slot.title },
      el('kbd', { text: slot.key }),
      slot.key === 'Space' ? el('img', { class: 'dodge-art', src: 'art/ui/dodge.png', alt: '' }) : null,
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
    // With two Q charges the box also says how many are stored.
    const text = locked ? `Level ${slot.unlock}` : left > 0 ? `${Math.ceil(left)}s` : i === 0 && qUses > 0 ? `Ready, ${qUses}` : 'Ready';
    renderWhenChanged(state, `${locked}:${text}`, () => [locked ? icon('lock', 14) : null, text ? el('span', { text }) : null]);
  });
}

export function updateOverlayInfo(arrows: Arrow[], fps: number, entities: number, showDebug: boolean) {
  while (arrowLayer.children.length < arrows.length) {
    const label = el('span', { class: 'arrow-label' });
    // The size the layout reserves.
    label.style.width = `${PILL.width}px`;
    label.style.height = `${PILL.height}px`;
    arrowLayer.append(el('div', { class: 'arrow' }, label, el('i', { class: 'arrow-tip' })));
  }
  [...arrowLayer.children].forEach((node, i) => {
    const a = arrows[i];
    const div = node as HTMLDivElement;
    div.hidden = !a;
    if (!a) return;
    div.className = `arrow ${a.kind}`;
    div.style.left = `${a.x}px`;
    div.style.top = `${a.y}px`;
    const label = div.firstElementChild as HTMLSpanElement;
    if (label.textContent !== a.label) label.textContent = a.label;
    const tip = div.lastElementChild as HTMLElement;
    const tx = Math.cos(a.angle) * TIP.x;
    const ty = Math.sin(a.angle) * TIP.y;
    tip.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotate(${a.angle.toFixed(3)}rad)`;
  });
  debug.textContent = showDebug ? `FPS ${fps.toFixed(0)}, entities ${entities}` : '';
}

/** Where the HUD is on screen right now, so markers can stay off it. */
export function hudBoxes() {
  const parts = document.querySelectorAll('#hud :is(.timer, .objective, .boss-box, .stats, .tasks > .task, .team > .mate, .bottom, .xpline)');
  return [...parts]
    .map((node) => node.getBoundingClientRect())
    .filter((box) => box.width > 0 && box.height > 0)
    .map((box) => ({ left: box.left - 18, top: box.top - 8, right: box.right + 18, bottom: box.bottom + 8 }));
}

export function showHud(visible: boolean) {
  document.getElementById('hud')!.hidden = !visible;
  if (!visible) {
    boardHeld = false;
    board.hidden = true;
  }
}
