// The Phaser renderer, kept behind ?renderer=2d until the 3D one reaches parity.
import Phaser from 'phaser';
import { findSheets } from '../anim/sheets';
import type { GameDeps } from '../controls';
import { GameScene } from './Game';

export async function start2D(deps: GameDeps): Promise<GameScene> {
  // Sprite sheets are optional, so look for them before the renderer starts loading.
  const sheets = await findSheets();
  const scene = new GameScene();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    render: { antialias: true },
    banner: false,
    audio: { noAudio: true },
  });
  // The scene is added with its data at once, so init has run by the time anything calls it.
  await new Promise<void>((done) => {
    game.events.once(Phaser.Core.Events.READY, () => {
      game.scene.add('game', scene, true, { ...deps, sheets });
      done();
    });
  });
  return scene;
}
