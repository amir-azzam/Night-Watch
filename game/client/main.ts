import { audio } from './audio/audio';
import { cuesFor } from './audio/cues';
import { ROOM_CODE, type ServerMsg, type Snapshot } from '../shared/protocol';
import { el } from './dom';
import { setSettingsOpen } from './inputFocus';
import { Interpolator } from './interp';
import { newRoomCode } from './invite';
import { watchFps } from './gpu';
import { ackPacer, Net } from './net';
import { hideEnd, updateEnd, type Payout } from './scenes/End';
import type { GameDeps, Renderer } from './controls';
import { hudBoxes, mountHud, showHud, updateHud, updateOverlayInfo } from './scenes/Hud';
import { updateLevelUp } from './scenes/LevelUp';
import { hideLobby, showLobby } from './scenes/Lobby';
import { showJoin, showMenu, type MenuActions } from './scenes/Menu';
import { showShop } from './scenes/Shop';
import { keepSeat, lockedHeroes, onProfile, profile, profileId, savedSeat, setProfile } from './profile';
import { hidePause, pauseCall, updatePause } from './scenes/Pause';
import { settingsForm } from './ui/parts';

const query = new URLSearchParams(location.search);
const showDebug = query.get('debug') === '1';

const interp = new Interpolator();
let you = 0;
let room = '';
let name = '';
let inRun = false;
let previous: Snapshot | null = null;
let payout: Payout | null = null;
let lobbyMsg: Extract<ServerMsg, { t: 'lobby' }> | null = null;
let shopping = false; // the shop is open over the lobby, so lobby news must not redraw over it
const pid = profileId();

const net = new Net(receive, () => {
  const node = document.getElementById('end')!;
  node.hidden = false;
  node.dataset.key = '';
  node.replaceChildren(
    el('h1', { text: 'Connection lost' }),
    el('p', { class: 'muted', text: 'Reload to take your seat back.' }),
    el('button', { class: 'primary', text: 'Reload', onclick: () => location.reload() }),
  );
});

/** Keeps the room in the address bar, so a reload or a copied link comes back to it. */
function enter(code: string, chosen: string) {
  const held = savedSeat();
  const seat = held?.room === code ? held.token : undefined;
  room = code;
  name = chosen;
  query.set('room', code);
  history.replaceState(null, '', `${location.pathname}?${query}`);
  keepSeat({ room, name, token: seat });
  net.send({ t: 'join', room, name, pid, seat });
}

const menu: MenuActions = {
  play: (chosen) => enter(newRoomCode(), chosen),
  join: enter,
  shop: () => openShop(() => showMenu(menu)),
};

function openShop(back: () => void) {
  showShop({
    buy: (id) => net.send({ t: 'buy', pid, id }),
    refund: () => net.send({ t: 'refund', pid }),
    unlock: (hero) => net.send({ t: 'unlock', pid, hero }),
    back,
  });
}

function leaveRoom() {
  net.send({ t: 'leave' });
  keepSeat(null);
  location.assign(showDebug ? `${location.pathname}?debug=1` : location.pathname);
}

const callVote = (v: boolean) => net.send({ t: 'vote', v });

/** The pause button of the settings panel, kept true to the run while the panel is open. */
const pauseButton = el('button', { onclick: () => { toggleSettings(false); callVote(true); } });
function drawPauseButton() {
  if (!previous) return;
  const { label, spent } = pauseCall(previous);
  pauseButton.textContent = label;
  pauseButton.disabled = spent;
}

function toggleSettings(open?: boolean) {
  const node = document.getElementById('settings')!;
  const show = open ?? node.hidden;
  node.hidden = !show;
  setSettingsOpen(!!show);
  if (show) drawPauseButton();
  node.replaceChildren(...(show
    ? [el('div', { class: 'sheet narrow' }, el('h1', { text: 'Settings' }), settingsForm(inRun ? scene.aimMode : undefined),
        el('button', { class: 'primary', text: 'Close', onclick: () => toggleSettings(false) }),
        inRun ? pauseButton : null,
        inRun ? el('button', { text: 'Leave the run', onclick: leaveRoom }) : null)]
    : []));
  watchFps(node.querySelector('.gpu-fps'));
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !e.repeat) toggleSettings();
});
document.addEventListener('click', (e) => {
  if (e.target instanceof Element && e.target.closest('button:not(.card)')) audio.play('ui_click');
});

let shouldAck = ackPacer();
function leaveRun() {
  inRun = false;
  previous = null;
  payout = null;
  shouldAck = ackPacer();
  interp.clear();
  scene.reset();
  showHud(false);
  hideEnd();
  updateLevelUp(null, () => {}, () => {});
  hidePause();
}

/** Drawn again when the save changes, so locks and unlock buttons stay current. */
function drawLobby() {
  const msg = lobbyMsg;
  if (!msg || inRun || shopping) return;
  showLobby({
    room, you, host: msg.host, players: msg.players,
    length: msg.length, seconds: msg.seconds, fixed: msg.fixed, map: msg.map, difficulty: msg.difficulty,
    locked: lockedHeroes(),
    onUnlock: (hero) => net.send({ t: 'unlock', pid, hero }),
    onMap: (id) => net.send({ t: 'map', id }),
    onHero: (id) => net.send({ t: 'hero', id }),
    onReady: (v) => net.send({ t: 'ready', v }),
    onLength: (id) => net.send({ t: 'length', id }),
    onDifficulty: (id) => net.send({ t: 'difficulty', id }),
    onStart: () => net.send({ t: 'start' }),
    onLeave: leaveRoom,
    onSettings: () => toggleSettings(true),
    onShop: () => {
      shopping = true;
      openShop(() => {
        shopping = false;
        drawLobby();
      });
    },
  });
}
onProfile(drawLobby);

function receive(msg: ServerMsg) {
  switch (msg.t) {
    case 'joined':
      you = msg.you;
      keepSeat({ room, name, token: msg.seat });
      // A rejoined seat keeps the aim it had, even if another tab has changed the saved one since.
      if (msg.aim) scene.aimMode = msg.aim;
      break;
    case 'err':
      keepSeat(null);
      showJoin(menu, msg.msg, room);
      break;
    case 'ping':
      net.send({ t: 'pong', n: msg.n });
      break;
    case 'profile':
      setProfile(msg.profile, msg.error);
      break;
    case 'payout':
      payout = msg;
      if (profile.view) setProfile({ ...profile.view, gold: msg.gold, unlocked: [...new Set([...profile.view.unlocked, ...msg.unlocked])] });
      if (previous) updateEnd(previous, you, payout, () => net.send({ t: 'again' }));
      break;
    case 'lobby':
      if (msg.running) return; // snapshots take over from here
      leaveRun();
      lobbyMsg = msg;
      audio.music('menu');
      drawLobby();
      break;
    case 's': {
      if (shouldAck(performance.now())) net.send({ t: 'ack', st: msg.st });
      if (!inRun) {
        inRun = true;
        shopping = false;
        hideLobby();
        toggleSettings(false);
        showHud(true);
        (document.activeElement as HTMLElement | null)?.blur();
      }
      interp.push(msg, performance.now());
      scene.watchShots(msg);
      scene.addFx(msg.fx);
      for (const cue of cuesFor(previous, msg, you)) audio.play(cue);
      audio.follow(previous, msg, you);
      previous = msg;
      updateHud(msg, you, scene.aimMode);
      updateLevelUp(msg, (r, i) => net.send({ t: 'choose', r, i }), (r) => net.send({ t: 'reroll', r }));
      updateEnd(msg, you, payout, () => net.send({ t: 'again' }));
      updatePause(msg, you, callVote);
      drawPauseButton();
    }
  }
}

mountHud();
audio.load();
const deps: GameDeps = {
  net,
  interp,
  you: () => you,
  hudBoxes,
  onFrame: ({ arrows, fps, entities }) => updateOverlayInfo(arrows, fps, entities, showDebug),
  sound: (cue, loudness) => audio.play(cue, loudness),
};
/** Says why there is no game, in place of the menu, and stops here. */
function cannotPlay(e: unknown): never {
  const webgl = !!document.createElement('canvas').getContext('webgl2');
  const node = document.getElementById('lobby')!;
  node.className = 'screen panel';
  node.replaceChildren(el('div', { class: 'sheet narrow', role: 'alert' },
    el('h1', { text: webgl ? 'The game could not start' : 'This browser cannot show the game' }),
    el('p', { class: 'muted', text: webgl
      ? 'Reload the page. If it happens again, try another browser.'
      : 'Night watch is drawn in 3D and needs WebGL 2. Turn on hardware acceleration in your browser settings, or open the page in a current version of Chrome, Edge, Firefox or Safari.' }),
    el('button', { class: 'primary', text: 'Reload', onclick: () => location.reload() }),
  ));
  throw e;
}

// Three.js is its own chunk. Without it there is no game, so a failure ends here.
const scene: Renderer = await import('./three/game3d')
  .then(({ Renderer3D }) => new Renderer3D(deps, document.getElementById('game')!))
  .catch(cannotPlay);
if (showDebug) {
  Object.assign(window, {
    animReport: () => ({ ...scene.animReport(), sounds: audio.counts, music: audio.track }),
    gameScene: scene,
  });
}
net.send({ t: 'profile', pid });
const invited = (query.get('room') ?? '').toUpperCase();
if (ROOM_CODE.test(invited)) {
  room = invited;
  showJoin(menu, null, invited);
  // A refresh in the middle of a run goes straight back to the same seat.
  const seat = savedSeat();
  if (seat?.room === invited) enter(invited, seat.name);
} else showMenu(menu);
