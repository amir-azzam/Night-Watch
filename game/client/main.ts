import Phaser from 'phaser';
import { findSheets } from './anim/sheets';
import { audio } from './audio/audio';
import { cuesFor, musicFor } from './audio/cues';
import { ROOM_CODE, type ServerMsg, type Snapshot } from '../shared/protocol';
import { el } from './dom';
import { Interpolator } from './interp';
import { newRoomCode } from './invite';
import { Net } from './net';
import { hideEnd, updateEnd } from './scenes/End';
import { GameScene, type GameDeps } from './scenes/Game';
import { mountHud, showHud, updateHud, updateOverlayInfo } from './scenes/Hud';
import { updateLevelUp } from './scenes/LevelUp';
import { hideLobby, showLobby } from './scenes/Lobby';
import { showJoin, showMenu, type MenuActions } from './scenes/Menu';
import { settingsForm } from './ui/parts';

const query = new URLSearchParams(location.search);
const showDebug = query.get('debug') === '1';

const interp = new Interpolator();
let you = 0;
let room = '';
let name = '';
let inRun = false;
let previous: Snapshot | null = null;
const scene = new GameScene();

const net = new Net(receive, () => {
  const node = document.getElementById('end')!;
  node.hidden = false;
  node.dataset.key = '';
  node.replaceChildren(
    el('h1', { text: 'Connection lost' }),
    el('button', { class: 'primary', text: 'Reload', onclick: () => location.reload() }),
  );
});

/** Keeps the room in the address bar, so a reload or a copied link comes back to it. */
function enter(code: string, chosen: string) {
  room = code;
  name = chosen;
  query.set('room', code);
  history.replaceState(null, '', `${location.pathname}?${query}`);
  net.send({ t: 'join', room, name });
}

const menu: MenuActions = {
  play: (chosen) => enter(newRoomCode(), chosen),
  join: enter,
};

function leaveRoom() {
  location.assign(showDebug ? `${location.pathname}?debug=1` : location.pathname);
}

function toggleSettings(open?: boolean) {
  const node = document.getElementById('settings')!;
  const show = open ?? node.hidden;
  node.hidden = !show;
  node.replaceChildren(...(show
    ? [el('div', { class: 'sheet narrow' }, el('h1', { text: 'Settings' }), settingsForm(),
        el('button', { class: 'primary', text: 'Close', onclick: () => toggleSettings(false) }))]
    : []));
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !e.repeat) toggleSettings();
});
document.addEventListener('click', (e) => {
  if (e.target instanceof Element && e.target.closest('button:not(.card)')) audio.play('ui_click');
});

function leaveRun() {
  inRun = false;
  previous = null;
  interp.clear();
  scene.reset();
  showHud(false);
  hideEnd();
  updateLevelUp(null, () => {});
}

function receive(msg: ServerMsg) {
  switch (msg.t) {
    case 'joined':
      you = msg.you;
      break;
    case 'err':
      showJoin(menu, msg.msg, room);
      break;
    case 'ping':
      net.send({ t: 'pong', n: msg.n });
      break;
    case 'lobby':
      if (msg.running) return; // snapshots take over from here
      leaveRun();
      audio.music('menu');
      showLobby({
        room, you, host: msg.host, players: msg.players,
        locked: {},
        onUnlock: () => {},
        length: msg.length, seconds: msg.seconds, fixed: msg.fixed, map: msg.map,
        onMap: (id) => net.send({ t: 'map', id }),
        onHero: (id) => net.send({ t: 'hero', id }),
        onReady: (v) => net.send({ t: 'ready', v }),
        onLength: (id) => net.send({ t: 'length', id }),
        onStart: () => net.send({ t: 'start' }),
        onLeave: leaveRoom,
        onSettings: () => toggleSettings(true),
      });
      break;
    case 's': {
      if (!inRun) {
        inRun = true;
        hideLobby();
        toggleSettings(false);
        showHud(true);
        (document.activeElement as HTMLElement | null)?.blur();
      }
      interp.push(msg, performance.now());
      scene.watchShots(msg);
      scene.addFx(msg.fx);
      for (const cue of cuesFor(previous, msg, you)) audio.play(cue);
      previous = msg;
      audio.music(musicFor(msg));
      updateHud(msg, you, scene.aimMode);
      updateLevelUp(msg, (r, i) => net.send({ t: 'choose', r, i }));
      updateEnd(msg, you, () => net.send({ t: 'again' }));
    }
  }
}

mountHud();
void audio.load();
const invited = (query.get('room') ?? '').toUpperCase();
if (ROOM_CODE.test(invited)) {
  room = invited;
  showJoin(menu, null, invited);
} else showMenu(menu);

// Sprite sheets are optional, so look for them before the renderer starts loading.
const sheets = await findSheets();
const deps: GameDeps = {
  net,
  interp,
  sheets,
  you: () => you,
  onFrame: ({ arrows, fps, entities }) => updateOverlayInfo(arrows, fps, entities, showDebug),
  sound: (cue, loudness) => audio.play(cue, loudness),
};
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  render: { antialias: true },
  banner: false,
  audio: { noAudio: true },
});
game.scene.add('game', scene, true, deps);
if (showDebug) {
  Object.assign(window, {
    animReport: () => ({ ...scene.animReport(), sounds: audio.counts, music: audio.track }),
    gameScene: scene,
  });
}
