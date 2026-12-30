// The in run overlay: clock, crate quest and boss at the top, the team on the left, counters and long
// goals on the right, and your own HP, abilities, build and XP in one strip along the bottom.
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
import { difficultyBadge } from '../difficultyText';
import { el, renderWhenChanged } from '../dom';
import { css, slotColor } from '../palette';
import { QUEST_NAME, clock, dashFills, mapQuestStep, questView } from '../questText';
import { settings } from '../settings';
import { AIM_LABEL } from '../ui/parts';
import { icon, solidIcon } from '../ui/icons';
import { itemIcon, setCount } from '../ui/itemIcons';
import { gameKey } from '../inputFocus';
import { PILL, TIP, type Arrow } from '../markers';

export { clock };
export const pingText = (ms: number) => (ms < 0 ? 'no ping' : `${ms} ms`);

const POPUP_MS = 2200;
const FPS_EVERY_MS = 250;

const unit = (v: number) => Math.max(0, Math.min(1, v));
/** Writes only on a change, so a snapshot that says nothing new touches no layout. */
const write = (node: HTMLElement, text: string) => { if (node.textContent !== text) node.textContent = text; };
const scale = (node: HTMLElement, frac: number) => { node.style.transform = `scaleX(${unit(frac)})`; };

const bar = (cls: string) => {
  const fill = el('i');
  const box = el('div', { class: `bar ${cls}` }, fill);
  return { box, set: (frac: number) => { fill.style.width = `${unit(frac) * 100}%`; } };
};

/** A row of road-paint dashes. `fixed` keeps each one 16px wide. */
function dashes() {
  const box = el('div', { class: 'dashes' });
  const set = (fills: number[], fixed = false) => {
    while (box.children.length < fills.length) box.append(el('b', {}, el('i')));
    while (box.children.length > fills.length) box.lastElementChild!.remove();
    box.classList.toggle('fixed', fixed);
    fills.forEach((frac, i) => scale(box.children[i].firstElementChild as HTMLElement, frac));
  };
  return { box, set };
}

// Top centre: the clock, then one of the quiet boss line, the crate quest or the boss bar.
const timer = el('div', { class: 'timer' });
const objective = el('div', { class: 'objective' });
const tier = el('div', { class: 'tier', hidden: true });
const popTitle = el('b'), popTime = el('span', { class: 'time' }), popLine = el('p'), popBars = dashes();
const questPop = el('div', { class: 'panel quest-pop' }, el('div', { class: 'quest-head' }, popTitle, popTime), popLine, popBars.box);
const dockTitle = el('b'), dockStatus = el('em'), dockTime = el('span', { class: 'time' }), dockBars = dashes();
const questDock = el('div', { class: 'panel quest-dock' }, el('div', { class: 'quest-head' }, dockTitle, dockStatus, dockTime), dockBars.box);
const resultName = el('span'), resultReward = el('span', { class: 'reward' });
const questDone = el('div', { class: 'panel quest-done' }, resultName, resultReward);
const quest = el('div', { class: 'quest', hidden: true }, questPop, questDock, questDone);
const bossBar = bar('boss');
const bossNote = el('div', { class: 'note' });
const bossBox = el('div', { class: 'boss-box', hidden: true }, el('div', { class: 'boss-name', text: 'The Hive Mother' }), bossBar.box, bossNote);

// Top right: the counters, then the long goals.
const kills = el('b'), gold = el('b'), revive = el('div', { class: 'revive', text: 'Second chance' });
const fpsText = el('b'), pingValue = el('b'), aimName = el('span');
const pingRow = el('div', {}, el('span', { text: 'Ping' }), pingValue);
const goals = el('div', { class: 'panel goals' });

// Bottom: loadout shelf, HP beside the ability tiles, XP track.
const levelText = el('span', { class: 'level' });
const weaponRow = el('span', { class: 'loadout' });
const passiveRow = el('span', { class: 'loadout passives' });
const itemRow = el('span', { class: 'items' });
const hpNow = el('b'), hpMax = el('span'), shieldValue = el('span');
const shieldText = el('span', { class: 'sh' });
const hpFill = el('i', { class: 'fill' }), hpShield = el('i', { class: 'shield' });
const hpBar = el('div', { class: 'hp' }, hpFill, hpShield, el('i', { class: 'notch' }));
const abilities = el('div', { class: 'abilities' });
const xpFill = el('i');
const xpTrack = el('div', { class: 'xp' }, xpFill);

const team = el('div', { class: 'team' });
const debug = el('div', { class: 'debug' });
const notice = el('div', { class: 'notice' });
const board = el('div', { class: 'board', hidden: true });
const arrowLayer = el('div', { class: 'arrows' });
let boardHeld = false;
let questKey = '';
let popupLeft = 0;
let popupSeen = 0;
let xpLevel = 0;
let fpsAt = 0;

export function mountHud() {
  const counter = (mark: 'skull' | 'gold', label: string, value: HTMLElement) =>
    el('div', { class: `stat ${mark}` }, solidIcon(mark === 'gold' ? 'coin' : mark, 24, label), value);
  shieldText.append(icon('shield', 16), shieldValue);
  const counters = el('div', { class: 'panel counters' },
    el('div', { class: 'tally' }, counter('skull', 'Kills', kills), counter('gold', 'Gold', gold), revive),
    el('i', { class: 'rule' }),
    el('div', { class: 'readouts' },
      el('div', {}, el('span', { text: 'FPS' }), fpsText),
      pingRow,
      el('div', {}, aimName, el('kbd', { text: 'C' }))),
  );
  document.getElementById('hud')!.append(
    el('div', { class: 'top' }, timer, tier, objective, quest, bossBox),
    team,
    el('div', { class: 'side' }, counters, goals),
    notice,
    debug,
    el('div', { class: 'panel bottom' },
      el('div', { class: 'shelf' }, levelText, weaponRow, passiveRow, itemRow),
      el('div', { class: 'main' },
        el('div', { class: 'vital' }, el('div', { class: 'nums' }, hpNow, hpMax, shieldText), hpBar),
        abilities),
      xpTrack),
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

/** A new quest or phase pops up, then settles into a strip. The result takes the strip's place. */
function renderQuest(s: Snapshot, you: number) {
  const q = s.boss ? null : s.q;
  const result = s.boss || q ? null : s.qr ?? null;
  // With the boss up, her bar is the objective, and more lines would only cover more of her.
  objective.hidden = !!(s.boss || q || result);
  write(objective, `The Hive Mother arrives in ${clock(s.bossAt - s.time)}`);
  quest.hidden = !q && !result;

  const key = q ? `${q.kind}:${q.phase}` : '';
  const now = performance.now();
  if (key !== questKey) {
    questKey = key;
    popupLeft = POPUP_MS;
  } else if (s.ph !== 'levelup' && !s.pause?.paused) popupLeft -= now - popupSeen;
  popupSeen = now;
  questPop.classList.toggle('on', !!q && popupLeft > 0);
  questDock.classList.toggle('on', !!q && popupLeft <= 0);
  questDone.classList.toggle('on', !!result);

  if (q) {
    const view = questView(q, you);
    for (const node of [popTime, dockTime]) {
      write(node, view.time);
      node.classList.toggle('urgent', view.urgent);
    }
    write(popTitle, view.title);
    write(popLine, view.line);
    write(dockTitle, view.title);
    write(dockStatus, view.status);
    popBars.set(view.bars);
    dockBars.set(view.bars);
  }
  if (result) {
    write(resultName, `${QUEST_NAME[result.k]} ${result.ok ? 'done' : 'failed'}`);
    write(resultReward, result.r);
    questDone.classList.toggle('failed', !result.ok);
  }
}

interface Goal { title: string; count: string; text: string; fills: number[]; fixed?: boolean; done?: boolean }

/** The long goals of a run: the weapon's evolution, the map's quest and the item chest. */
function renderGoals(s: Snapshot, hero: HeroId) {
  const out: Goal[] = [];
  const evo = s.me?.evo;
  if (evo) {
    const { name } = EVOLUTIONS[hero];
    out.push(evo.state === 'evolved' ? { title: name, count: '', text: 'Your class weapon has evolved', fills: [1], done: true }
      : evo.state === 'ready' ? { title: name, count: '', text: 'Ready. It comes with your next level up.', fills: [1], done: true }
      : {
        title: `Evolve: ${name}`, count: `${Math.floor(Math.min(evo.n, evo.need)).toLocaleString()} of ${evo.need.toLocaleString()}`,
        text: evoTaskText(hero, evo.need), fills: dashFills(evo.n, evo.need), fixed: evo.need > 12,
      });
  }
  const mq = s.mq && s.mq.phase !== 'failed' ? s.mq : null;
  if (mq) {
    const data = MAP_QUESTS[s.map];
    const share = mq.kind === 'hold' || mq.kind === 'escort';
    out.push(mq.phase === 'done' ? { title: data.name, count: 'Done', text: data.reward.text, fills: [1], done: true }
      : {
        title: data.name, count: mapQuestStep(mq), text: mapQuestTargets(s.map, s.bossAt).goal,
        fills: share ? [mq.points[0]?.[3] ?? 0] : dashFills(mq.count, mq.need), fixed: !share && mq.need > 12,
      });
  }
  const chest = s.chest;
  if (chest) out.push({ title: 'Item chest', count: clock(chest.left), text: 'Stand on it to open it', fills: [chest.hold] });
  renderWhenChanged(goals, JSON.stringify(out), () => out.map((goal) => {
    const progress = dashes();
    progress.set(goal.fills, goal.fixed);
    return el('div', { class: goal.done ? 'goal-row done' : 'goal-row' },
      el('div', { class: 'goal-head' }, el('b', { text: goal.title }), goal.count ? el('span', { text: goal.count }) : null),
      el('p', { text: goal.text }),
      progress.box);
  }));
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
  write(timer, clock(s.time, Math.floor));
  renderQuest(s, you);
  const badge = difficultyBadge(s.difficulty);
  tier.hidden = !badge;
  write(tier, badge ?? '');
  tier.classList.toggle('extreme', s.difficulty === 'extreme');

  bossBox.hidden = !s.boss;
  if (s.boss) {
    bossBar.set(s.boss.hp / s.boss.mhp);
    const state = s.boss.stunned ? '. Stunned' : '';
    write(bossNote, s.boss.enraged
      ? `Enraged. The team dies in ${clock(s.boss.enrageIn)}${state}`
      : `Enrages in ${clock(s.boss.enrageIn)}. Destroy nests to hurt it${state}`);
  }

  const me = s.ps.find((p) => p.id === you);
  write(kills, s.team.kills.toLocaleString());
  write(gold, Math.floor(s.team.gold).toLocaleString());
  // Hidden rather than removed, here and on the ping row, so the box keeps its size.
  revive.style.visibility = (s.me?.revives ?? 0) > 0 ? 'visible' : 'hidden';
  pingRow.style.visibility = settings.showPing && me ? 'visible' : 'hidden';
  if (me) write(pingValue, pingText(me.pg));
  write(aimName, AIM_LABEL[aim]);
  if (me) renderGoals(s, me.h);

  const mates = s.ps.filter((p) => p.id !== you);
  renderWhenChanged(team, mates.map((p) => `${p.id}:${p.h}:${lifeText(p)}:${p.pg}:${Math.round((p.hp / p.mhp) * 50)}`).join('|'), () =>
    mates.map(mate));

  write(levelText, `Level ${s.team.level}`);
  setXp(s.team.level, s.team.xp / s.team.next);

  if (me && s.me) {
    setHealth(me);
    renderLoadout(s.me);
    renderAbilities(s.me.ab, s.me.dodge, me.h, s.me.qUses);
  }

  notice.textContent = !me || s.ph === 'won' || s.ph === 'lost' ? ''
    : me.ls === 2 ? `You are dead. Back in ${Math.ceil(me.lt)}`
    : me.ls === 1 ? `You are down. A teammate can revive you (${Math.ceil(me.lt)})`
    : '';

  if (boardHeld) renderBoard(s, you);
}

/** Eases along within a level. A new level flashes the track and starts over without running backward. */
function setXp(level: number, frac: number) {
  if (level === xpLevel) return scale(xpFill, frac);
  xpFill.style.transition = 'none';
  scale(xpFill, frac);
  xpTrack.classList.remove('flash');
  void xpTrack.offsetWidth; // applies the jump, and lets the flash start again
  xpFill.style.transition = '';
  if (xpLevel && level > xpLevel) xpTrack.classList.add('flash');
  xpLevel = level;
}

function setHealth(me: PlayerSnap) {
  write(hpNow, String(Math.max(0, Math.round(me.hp))));
  write(hpMax, `/ ${me.mhp}`);
  shieldText.hidden = !(me.sh > 0);
  write(shieldValue, String(me.sh));
  scale(hpFill, me.hp / me.mhp);
  hpShield.hidden = !(me.sh > 0);
  scale(hpShield, me.sh / me.mhp);
  hpBar.classList.toggle('low', me.hp / me.mhp < 0.3);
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
  renderWhenChanged(weaponRow, JSON.stringify(mine.w), () => mine.w.map(([id, level, evolved]) => {
    const def = WEAPONS[id as WeaponId];
    const name = evolved ? (def.evolution?.name ?? def.name) : def.name;
    return el('span', { class: evolved ? 'gear evo' : 'gear', title: name },
      icon(WEAPON_ICON[id as WeaponId], 16), el('b', { text: String(level) }));
  }));
  renderWhenChanged(passiveRow, JSON.stringify(mine.p), () => mine.p.map(([id, stacks]) =>
    el('span', { class: 'gear', title: PASSIVES[id as PassiveId].name },
      icon(cardFace({ t: 'passive', id: id as PassiveId, stacks }).icon, 16), el('b', { text: String(stacks) }))));
  renderWhenChanged(itemRow, mine.items.join(), () => mine.items.map((id) =>
    el('span', { title: `${ITEMS[id].name}: ${ITEMS[id].effect}` }, itemIcon(id, 16))));
}

/** Four ability tiles and the dodge: a sweep and seconds while cooling, a lock until it is yours. */
function renderAbilities(cooldowns: number[], dodge: number, hero: HeroId, qUses: number) {
  const slots = abilityBar(hero);
  const all = [
    ...slots.map((slot, i) => ({ key: ABILITY_KEYS[i] as string, name: slot.name, effect: slot.effect, cooldown: slot.cooldown, unlock: slot.unlockLevel })),
    { key: 'Space', name: 'Dodge', effect: 'Dash the way you move. No damage for a moment.', cooldown: DODGE.cooldown, unlock: 1 },
  ];
  renderWhenChanged(abilities, hero, () => all.map((slot, i) =>
    el('div', { title: `${slot.name}: ${slot.effect}` },
      el('i', { class: 'sweep' }),
      el('kbd', { text: slot.key }),
      el('span', { class: 'sec' }),
      el('span', { class: 'lv' }, icon('lock', 14), el('span', { text: `Lv ${slot.unlock}` })),
      i === 0 && el('span', { class: 'pips' }, el('i'), el('i')),
    )));
  all.forEach((slot, i) => {
    const node = abilities.children[i] as HTMLElement;
    const left = i < slots.length ? cooldowns[i] : dodge;
    const state = left < 0 ? 'locked' : left > 0 ? 'cooling' : 'ready';
    const cls = `tile ${state}${i === 3 ? ' ult' : ''}${i === slots.length ? ' dodge' : ''}`;
    if (node.className !== cls) node.className = cls;
    node.style.setProperty('--left', left > 0 ? String(unit(left / slot.cooldown)) : '0');
    write(node.querySelector<HTMLElement>('.sec')!, left > 0 ? String(Math.ceil(left)) : '');
    const pips = node.querySelector<HTMLElement>('.pips');
    if (!pips) return;
    pips.hidden = qUses < 0 || state === 'locked';
    [...pips.children].forEach((pip, n) => pip.classList.toggle('spent', n >= qUses));
  });
}

export function updateOverlayInfo(arrows: Arrow[], fps: number, entities: number, showDebug: boolean) {
  // A few times a second: a number that changes every frame cannot be read.
  const now = performance.now();
  if (now - fpsAt >= FPS_EVERY_MS) {
    fpsAt = now;
    write(fpsText, fps.toFixed(0));
  }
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
  debug.textContent = showDebug ? `Entities ${entities}` : '';
}

/** Where the HUD is on screen right now, so markers can stay off it. */
export function hudBoxes() {
  const parts = document.querySelectorAll('#hud :is(.timer, .tier, .objective, .quest > .on, .boss-box, .counters, .goals, .team > .mate, .bottom)');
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
    questKey = '';
    xpLevel = 0;
  }
}
