// The maps in a real run at minute 12: four players, about 160 zombies, the HUD on. Run from game/
// after `npm run build`, and run it alone, since anything else on the GPU changes the numbers.
//   node ../tools/blender/maps/play.mjs [--out dir] [--map city,camp] [--seconds 5] [--boss]
// Each stop prints frame times, draw calls and the most triangles of any frame, and saves a picture.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const require = createRequire(root + 'game/package.json');
require('tsx/cjs');
const { chromium } = require('playwright-core');
const { WebSocket } = require('ws');
const { startApp } = require('./server/app.ts');
const { spawnEnemy } = require('./server/sim/enemies.ts');
const { spawnBoss } = require('./server/sim/boss.ts');
const { ENEMY_TYPES } = require('./shared/types.ts');
const { rollChoices } = require('./server/sim/levelup.ts');
const { refreshStats } = require('./server/sim/players.ts');
const wire = require('./shared/wire.ts');

const arg = (name, fallback) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : fallback;
};
const out = arg('--out', '/tmp/maps/play').replace(/\/?$/, '/');
const seconds = Number(arg('--seconds', 5));
const boss = process.argv.includes('--boss');
mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Places with the most to draw, and the narrow ones where a hero could be hidden.
const stops = {
  city: [['crossing', 2368, 2420], ['shops', 3560, 2600], ['plaza', 2300, 1300]],
  camp: [['gate', 2400, 400], ['mud', 2250, 2500], ['tents', 1200, 1260]],
  farm: [['barn', 1000, 3720], ['bridge', 3300, 2480], ['trees', 1300, 2560]],
  hospital: [['entrance', 2350, 1120], ['waste', 3600, 2420], ['aisle', 3700, 3960]],
  railyard: [['yard', 3800, 2180], ['turntable', 1900, 3420], ['shed', 3180, 3700]],
};
const TYPES = [...Array(12).fill('shambler'), ...Array(8).fill('runner'), 'spitter', 'spitter', 'bloater', 'bloater', 'brute'];

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const errors = new Set();

async function run(map) {
  const app = await startApp({ port: 0, profilesPath: null });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.add(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.add(m.text().slice(0, 600)); });
  await page.goto(`http://localhost:${app.port}/?room=PLAY&debug=1`);
  await page.getByPlaceholder('Your name').fill('Scout');
  await page.getByRole('button', { name: 'Join room' }).click();
  await page.getByRole('heading', { name: 'Pick a hero' }).waitFor();
  const bots = [];
  for (let i = 1; i < 4; i++) {
    const socket = new WebSocket(`ws://localhost:${app.port}/ws`), decode = wire.snapshotDecoder();
    bots.push(socket);
    await new Promise((done) => {
      socket.on('open', () => socket.send(JSON.stringify({ t: 'join', room: 'PLAY', name: 'bot' + i })));
      socket.on('message', (data, binary) => {
        const m = binary ? decode(data) : JSON.parse(String(data));
        if (m.t === 'ping') socket.send(JSON.stringify({ t: 'pong', n: m.n }));
        if (m.t === 'joined') done();
      });
    });
  }
  const room = app.rooms.get('PLAY');
  [...room.members.values()].forEach((m, i) => { m.hero = ['pella', 'sivra', 'brontel', 'torven'][i]; m.ready = true; });
  room.handle(room.host, { t: 'map', id: map });
  room.handle(room.host, { t: 'start' });
  const world = room.world;
  world.time = 720;
  world.team.level = 22;
  for (const p of world.players) {
    for (let k = 0; k < 16; k++) {
      const choices = rollChoices({ ...p, level: 22 }, 'level', world.rng), choice = choices[Math.floor(world.rng() * choices.length)];
      if (choice) world.apply(p, choice);
    }
    refreshStats(p);
  }
  await page.waitForFunction(() => window.animReport?.().heroes.length === 4 && window.animReport().ready, null, { timeout: 20000 });
  await page.evaluate(() => window.gameScene.map.ready);
  if (boss) spawnBoss(world);
  let stand = [world.players[0].x, world.players[0].y];
  const hold = setInterval(() => {
    world.team.xp = -1e12;
    world.pickups = world.pickups.filter((k) => k.kind !== 3);
    world.pickQueue.length = 0;
    if (world.state.kind === 'levelup') for (const p of world.players) world.choose(p.id, world.state.round, 0);
    if (world.state.kind === 'countdown') world.state.timeLeft = 0;
    if (world.boss) world.boss.maxHp && (world.enemies.hp[world.boss.idx] = world.boss.maxHp * 0.8);
    world.players.forEach((p, i) => Object.assign(p, { hp: p.stats.maxHp, invulnUntil: 1e12, life: { kind: 'alive' }, x: stand[0] + [0, 190, -170, 60][i], y: stand[1] + [0, 40, 60, -150][i] }));
    const p = world.players[0], pool = world.enemies;
    let near = 0, brutes = 0, all = 0;
    for (let i = 0; i < pool.high; i++) if (pool.alive[i]) {
      all++;
      if (ENEMY_TYPES[pool.type[i]] === 'brute') brutes++;
      if (Math.abs(pool.x[i] - p.x) < 900 && Math.abs(pool.y[i] - p.y) < 560) near++;
    }
    for (let i = near; i < (boss ? 40 : 155) && i < near + 8 && all < 200; i++, all++) {
      const a = Math.random() * Math.PI * 2, r = 280 + Math.random() * 480;
      const type = TYPES[Math.floor(Math.random() * TYPES.length)];
      spawnEnemy(world, type === 'brute' && brutes > 3 ? 'shambler' : type, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.6);
    }
  }, 30);
  const { x, y } = world.map.bossArena;
  for (const [name, sx, sy] of boss ? [['boss', x + 60, y + 330]] : stops[map]) {
    stand = [sx, sy];
    await wait(2500);
    const s = await page.evaluate(async (ms) => {
      const { frame, work } = window.gameScene.timing, calls = [], tris = [], foes = [];
      frame.length = work.length = 0;
      const sample = setInterval(() => {
        const r = window.animReport();
        calls.push(r.calls);
        tris.push(r.triangles);
        foes.push(window.gameScene.deps.interp.latest.e.length / 6);
      }, 50);
      await new Promise((r) => setTimeout(r, ms));
      clearInterval(sample);
      const q = (list, p) => [...list].sort((a, b) => a - b)[Math.floor(p * list.length)];
      return { p50: q(frame, 0.5), p99: q(frame, 0.99), cpu: q(work, 0.5), calls: Math.max(...calls), typical: q(tris, 0.5), peak: Math.max(...tris), foes: q(foes, 0.5) };
    }, seconds * 1000);
    console.log(`${map} ${name}: p50 ${s.p50.toFixed(2)} ms, p99 ${s.p99.toFixed(2)} ms, CPU ${s.cpu.toFixed(1)} ms, ${s.calls} calls, ${s.typical} triangles, peak ${s.peak}, ${s.foes} zombies`);
    await page.screenshot({ path: `${out}${map}-${name}.jpg`, quality: 92 });
  }
  clearInterval(hold);
  for (const b of bots) b.close();
  await page.close();
  app.close();
}

try {
  for (const map of arg('--map', Object.keys(stops).join()).split(',')) await run(map);
} finally {
  await browser.close();
  for (const e of errors) console.error(e);
  process.exit(errors.size ? 1 : 0);
}
