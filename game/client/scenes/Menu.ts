// The screens before a room: main menu, join, settings and how to play.
import { HEROES } from '../../shared/data/heroes';
import { el } from '../dom';
import { watchFps } from '../gpu';
import { parseInvite } from '../invite';
import { onProfile, profile } from '../profile';
import { codeTiles, howToPlay, settingsForm } from '../ui/parts';

const root = () => document.getElementById('lobby')!;

export interface MenuActions {
  play: (name: string) => void;
  join: (room: string, name: string) => void;
  shop: () => void;
}

const show = (screen: string, ...children: Node[]) => {
  const node = root();
  node.hidden = false;
  node.dataset.key = screen;
  node.className = `screen ${screen}`;
  node.replaceChildren(...children);
};

function nameField() {
  const input = el('input', { value: localStorage.getItem('name') ?? '', placeholder: 'Your name', maxLength: 14 });
  const read = () => {
    const name = input.value.trim() || 'Keeper';
    localStorage.setItem('name', name);
    return name;
  };
  return { input, read };
}

/** Four of the crew under a street lamp, standing on the road. */
function crew() {
  return el('div', { class: 'crew', ariaHidden: 'true' },
    ...(['sivra', 'brontel', 'torven', 'kestil'] as const).map((id) => el('img', { src: `art/full/${id}.png`, alt: HEROES[id].name })));
}

const goldLine = () => (profile.view ? `${profile.view.gold} gold` : '');
onProfile(() => { for (const node of document.querySelectorAll('.menu-gold')) node.textContent = goldLine(); });

export function showMenu(actions: MenuActions) {
  const name = nameField();
  show('menu',
    el('div', { class: 'menu-column' },
      el('h1', { class: 'title', text: 'Night watch' }),
      el('p', { class: 'muted', text: 'Hold the street with up to three friends until the Hive Mother falls.' }),
      name.input,
      el('nav', {},
        el('button', { class: 'primary', text: 'Play', onclick: () => actions.play(name.read()) }),
        el('button', { text: 'Join', onclick: () => showJoin(actions, null) }),
        el('button', { class: 'shop-link', onclick: actions.shop }, el('span', { text: 'Shop' }), el('small', { class: 'menu-gold', text: goldLine() })),
        el('button', { text: 'Settings', onclick: () => showPanel(actions, 'Settings', settingsForm()) }),
        el('button', { text: 'How to play', onclick: () => showPanel(actions, 'How to play', howToPlay()) }),
      ),
    ),
    crew(),
  );
}

function showPanel(actions: MenuActions, title: string, body: Node) {
  show('panel', el('div', { class: 'sheet narrow' },
    el('h1', { text: title }),
    body,
    el('button', { text: 'Back', onclick: () => showMenu(actions) }),
  ));
  watchFps(root().querySelector('.gpu-fps'));
}

/** With `room` the player came from an invite link and only has to give a name. */
export function showJoin(actions: MenuActions, error: string | null, room = '') {
  const name = nameField();
  const code = el('input', { placeholder: 'Code or invite link', value: room });
  const problem = el('div', { class: 'error', text: error ?? '' });
  const submit = () => {
    const found = parseInvite(code.value);
    if (!found) {
      problem.textContent = 'Enter a four-letter code or an invite link';
      return;
    }
    actions.join(found, name.read());
  };
  name.input.onkeydown = code.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  show('panel', el('div', { class: 'sheet narrow' },
    el('h1', { text: 'Join a room' }),
    room ? codeTiles(room) : code,
    name.input,
    problem,
    el('div', { class: 'row' },
      el('button', { class: 'primary', text: 'Join room', onclick: submit }),
      el('button', { text: 'Back', onclick: () => showMenu(actions) }),
    ),
  ));
  (room || localStorage.getItem('name') === null ? name.input : code).focus();
}
