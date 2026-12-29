// Small pieces shared by several screens.
import designV4 from '../../shared/data/design-v4.json';
import type { AimMode } from '../../shared/types';
import { el } from '../dom';
import { CONTROLS, changeSettings, chooseAim, settings, type ControlsChoice } from '../settings';
import { touchOn } from '../touch/mode';

const AIM_RULES = designV4.rulesV4.aimModes;
/** The order C steps through. */
export const AIM_CYCLE = AIM_RULES.cycle as AimMode[];
const aimRule = (mode: AimMode) => AIM_RULES.list.find((m) => m.id === mode)!;
export const AIM_LABEL = Object.fromEntries(AIM_CYCLE.map((m) => [m, aimRule(m).name])) as Record<AimMode, string>;

export const AIM_ICON: Record<AimMode, string> = { manual: 'aim_manual', auto: 'aim_auto', cursor: 'aim_hybrid' };

/** The room code as four tiles, like a radio channel. */
export const codeTiles = (room: string) =>
  el('div', { class: 'code' }, ...[...room].map((letter) => el('span', { text: letter })));

/** `aim` is the mode now in use, which a rejoined seat may have kept from before. */
export function settingsForm(aim: AimMode = settings.aim) {
  const slider = (label: string, key: 'master' | 'music' | 'sfx') => {
    const value = el('span', { class: 'value', text: `${Math.round(settings[key] * 100)}` });
    const input = el('input', { type: 'range', min: '0', max: '100', value: String(Math.round(settings[key] * 100)) });
    input.oninput = () => {
      changeSettings({ [key]: Number(input.value) / 100 });
      value.textContent = input.value;
    };
    return el('label', { class: 'field' }, el('span', { text: label }), input, value);
  };
  const toggle = (label: string, key: 'showPing') => {
    const input = el('input', { type: 'checkbox', checked: settings[key] });
    input.onchange = () => changeSettings({ [key]: input.checked });
    return el('label', { class: 'field toggle' }, el('span', { text: label }), input);
  };
  const aimPicker = () => {
    const select = el('select', {}, ...AIM_CYCLE.map((mode) => el('option', { value: mode, text: AIM_LABEL[mode] })));
    select.value = aim;
    select.onchange = () => chooseAim(select.value as AimMode);
    return el('label', { class: 'field choice' }, el('span', { text: touchOn() ? 'Aim mode' : 'Aim mode, also changed with C' }), select);
  };
  const controlsPicker = () => {
    const label: Record<ControlsChoice, string> = { auto: 'Automatic', touch: 'Touch', keys: 'Keyboard and mouse' };
    const select = el('select', {}, ...CONTROLS.map((choice) => el('option', { value: choice, text: label[choice] })));
    select.value = settings.controls;
    select.onchange = () => changeSettings({ controls: select.value as ControlsChoice });
    return el('label', { class: 'field choice' }, el('span', { text: 'Controls' }), select);
  };
  return el('div', { class: 'form' },
    slider('Master volume', 'master'),
    slider('Music volume', 'music'),
    slider('Sound effects volume', 'sfx'),
    aimPicker(),
    controlsPicker(),
    toggle('Show your ping in the corner', 'showPing'),
  );
}

const HELP: [title: string, lines: string[]][] = [
  ['Goal', [
    'Stay alive until the Hive Mother arrives, then kill it.',
    'Zombies drop gems that fly to the nearest player and fill the team experience bar.',
    'Every run pays gold, win or lose. Spend it in the Shop, in the lobby or on the main menu.',
    'Each level pauses the game. Everyone picks one of three cards, or two late in the run.',
  ]],
  ['Controls', [
    'Move with WASD or the arrow keys.',
    `Press C to change aim: ${AIM_CYCLE.map((m) => AIM_LABEL[m]).join(', ')}.`,
    ...AIM_CYCLE.map((m) => `${AIM_LABEL[m]}. ${aimRule(m).text}`),
    'Press space to dodge. You cannot be hurt during it. It recharges in 4 seconds.',
    'Press Q, E, F and R to cast. They unlock at levels 1, 2, 4 and 6.',
    'Stand on a crate or a chest to open it.',
    'Press P to ask the team to pause. It pauses when more than half say yes.',
    'Press 1 to 4 to pick a card.',
    'Hold Tab for the scoreboard. Press Esc for settings.',
  ]],
  ['Builds', [
    'Chests, brutes and crates give items. Three items of one set turn its bonus on.',
    'Each hero has a task. Finish it and the class weapon evolves at the next level up.',
    'Each map has a quest of its own, shown on the right.',
  ]],
  ['Crates', [
    'A column of light marks a crate. Opening it starts a quest.',
    'Win the quest before its timer runs out to earn the reward.',
    'Quest marks are ivory. Follow the ivory arrow to find them.',
  ]],
  ['Reading the ground', [
    'Orange stripes are about to hurt. Leave before the fill reaches the edge.',
    'A wavy red patch hurts now. A nearly black area with red triangles is the boss.',
    'Gold teeth are your team dealing damage. Thin green lines with plus signs heal.',
    'Ivory dashes are a quest circle. More heroes inside fill it faster.',
    'A ring in twelve parts marks a downed teammate. Stand in it to revive.',
    'Circles from teammates are faded, with four ticks in their color.',
  ]],
];

const TOUCH_HELP: string[] = [
  'Drag on the left half to walk. Push further to walk faster.',
  'Your weapon fires by itself. The key left of your health switches Auto attack and Full auto.',
  'Tap an ability to use it on the nearest zombie, or drag it to aim. Bring your thumb back to cancel.',
  'Tap the big key to dodge. You cannot be hurt during it. It recharges in 4 seconds.',
  'Abilities unlock at levels 1, 2, 4 and 6.',
  'Full manual, in the settings: drag on the right half to aim your weapon.',
  'Stand on a crate or a chest to open it.',
  'The buttons at the top right show your team and build, and open settings and the pause vote.',
  ...AIM_CYCLE.map((m) => `${AIM_LABEL[m]}. ${aimRule(m).text}`),
];

export const howToPlay = () =>
  el('div', { class: 'help' }, ...HELP.map(([title, lines]) =>
    el('section', {}, el('h2', { text: title }),
      el('ul', {}, ...(touchOn() && title === 'Controls' ? TOUCH_HELP : lines)
        .map((text) => el('li', { text: touchOn() ? text.replace('shown on the right', 'shown top left') : text }))))));
