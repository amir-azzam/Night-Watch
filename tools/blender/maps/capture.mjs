// Pictures of the maps from the real game camera. Run after `npm run build` in game/.
//   node tools/blender/maps/capture.mjs [--out dir] [--map railyard,camp] [--spot name | --at x,y] [--pairs] [--thumbs]
// `--pairs` puts each picture beside its concept art with ImageMagick and writes JPEG files.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const require = createRequire(root + 'game/package.json');
require('tsx/cjs');
const { chromium } = require('playwright-core');
const { startApp } = require('./server/app.ts');

const arg = (name) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const out = (arg('--out') ?? '/tmp/maps').replace(/\/?$/, '/');
const maps = arg('--map')?.split(',');
const spot = arg('--spot'), at = arg('--at')?.split(',').map(Number);
const pairs = process.argv.includes('--pairs'), thumbs = process.argv.includes('--thumbs');
mkdirSync(out, { recursive: true });

// Where a hero stands in each picture, in sim units, and the painting that shows the same place.
const views = {
  city: [['crossing', 2368, 2420, 'concept'], ['shops', 3560, 2600], ['plaza', 2300, 1300], ['depot', 3250, 3300]],
  camp: [['gate', 2400, 215, 'concept'], ['tents', 1200, 1260], ['mud', 2250, 2500], ['south', 3500, 4030]],
  farm: [['barn', 760, 3700, 'concept'], ['bridge', 3300, 2480], ['house', 1300, 2560], ['tractor', 4200, 3130]],
  hospital: [['entrance', 2350, 1120, 'concept'], ['waste', 3600, 2320, 'waste_yard'], ['trailers', 3860, 4000], ['tents', 940, 1440]],
  railyard: [['yard', 3900, 2180, 'concept'], ['turntable', 1700, 3420, 'turntable'], ['portal', 4180, 2640], ['shed', 3180, 3700], ['sidings', 2300, 1360], ['cranes', 3900, 4250]],
};

const app = await startApp({ port: Number(process.env.PORT) || 3402, profilesPath: null });
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const errors = new Set();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.add(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /THREE|WebGL/.test(m.text())) errors.add(m.text().slice(0, 1500)); });
  await page.goto('http://localhost:' + app.port + '/?room=MAPS&debug=1');
  await page.getByPlaceholder('Your name').fill('Scout');
  await page.getByRole('button', { name: 'Join room' }).click();
  await page.getByRole('heading', { name: 'Pick a hero' }).waitFor();
  const room = app.rooms.get('MAPS');
  for (const m of room.members.values()) m.ready = true;
  room.handle(room.host, { t: 'start' });
  await page.waitForFunction(() => window.animReport?.().heroes.length > 0, null, { timeout: 20000 });
  await page.evaluate(() => {
    const { stage, map } = window.gameScene;
    stage.renderer.setAnimationLoop(null);
    for (const o of stage.scene.children) if (o !== map.root && o !== map.still.caster && !o.isLight) o.visible = false;
  });
  for (const id of maps ?? Object.keys(views)) {
    const began = Date.now();
    await page.evaluate(async (id) => {
      const { stage, map } = window.gameScene;
      stage.setLook(id);
      map.show(id);
      await map.ready;
    }, id);
    console.log(id, 'ready in', Date.now() - began, 'ms');
    for (const [name, x, y, art] of at ? [['at', ...at]] : views[id]) {
      if (spot && spot !== name) continue;
      const shot = await page.evaluate(([x, y]) => {
        const { stage, map } = window.gameScene, gl = stage.renderer.getContext();
        stage.forget();
        for (let i = 0; i < 30; i++) {
          stage.follow(x, y, 0.1);
          map.reveal([{ x, y }], 0.1, { x, y });
        }
        for (const o of [map.root]) o.updateMatrixWorld();
        const pixel = new Uint8Array(4), spent = [];
        for (let i = 0; i < 8; i++) {
          const from = performance.now();
          stage.render();
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          spent.push(performance.now() - from);
        }
        const { calls, triangles } = stage.renderer.info.render;
        return { data: stage.renderer.domElement.toDataURL(), calls, triangles, ms: spent.sort((a, b) => a - b)[3] };
      }, [x, y]);
      console.log(' ', name, shot.calls, 'calls', shot.triangles, 'triangles', shot.ms.toFixed(1), 'ms with the GPU');
      const file = `${out}${id}-${name}.png`;
      writeFileSync(file, Buffer.from(shot.data.split(',')[1], 'base64'));
      if (pairs) {
        const from = art ? [root + `characters/maps/${id}/${art}.png`] : [];
        execFileSync('magick', [...from, file, '-resize', '960x540', '+append', '-quality', '88', file.replace('.png', '.jpg')]);
        execFileSync('rm', [file]);
      }
      if (thumbs && (id === 'railyard' ? name === 'shed' : art === 'concept')) execFileSync('magick', [file, '-resize', '480x270', root + `game/public/art/maps/${id}.png`]);
    }
  }
} finally {
  await browser.close();
  app.close();
  for (const e of errors) console.error(e);
  if (errors.size) process.exitCode = 1;
}
