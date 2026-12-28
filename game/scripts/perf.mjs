// Lag probe: a 4 player run dropped at minute 12, measured on localhost.
//   npm run perf                 server tick, snapshot bytes per second, snapshot timing
//   npm run perf -- --browser    one of the four is a real Chrome tab, adds client frame time
//   --map city|camp|farm  --warm 20  --seconds 30
//   --zombies 150                keeps exactly that many zombies alive by the first hero, no waves
//   PORT=3532                    listens there; any free port without it
import { register } from 'tsx/esm/api';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

register();
const { startApp } = await import('../server/app.ts');
const { rollChoices } = await import('../server/sim/levelup.ts');
const { refreshStats } = await import('../server/sim/players.ts');
const { spawnEnemy, typeOf } = await import('../server/sim/enemies.ts');
const { makeBrain } = await import('./bot-brain.ts');
const { snapshotDecoder } = await import('../shared/wire.ts');
const { MIX_TYPES, WAVES } = await import('../shared/data/waves.ts');
const { ENEMY_CAPACITY } = await import('../shared/data/enemies.ts');

const arg = (name, fallback) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : fallback;
};
const browserMode = process.argv.includes('--browser');
const map = arg('--map', 'city');
const warm = Number(arg('--warm', 20));
const seconds = Number(arg('--seconds', 30));
const crowd = Number(arg('--zombies', 0));
if (!Number.isInteger(crowd) || crowd < 0 || crowd > ENEMY_CAPACITY) throw new Error(`--zombies must be an integer from 0 to ${ENEMY_CAPACITY}`);
const root = fileURLToPath(new URL('..', import.meta.url));
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

if (browserMode) {
  const built = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { cwd: root, encoding: 'utf8' });
  if (built.status !== 0) throw new Error(built.stderr || built.stdout);
}

const app = await startApp({ port: Number(process.env.PORT ?? 0) });

const tickMs = [];
let total = app.stats.totalMs;
Object.defineProperty(app.stats, 'totalMs', {
  get: () => total,
  set: (value) => {
    if (value > total) tickMs.push(value - total);
    total = value;
  },
});
const HEROES = ['pella', 'sivra', 'brontel', 'torven'];
let measuring = false;
const clients = [];

function bot(index, deflate) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${app.port}/ws`, { perMessageDeflate: deflate });
    ws.binaryType = 'nodebuffer';
    const send = (m) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
    const brain = makeBrain(index);
    const stats = { ws, deflate, you: 0, payload: 0, json: 0, snaps: 0, wireFrom: 0, wire: 0, keys: {}, arrive: [], skew: [], counts: { e: 0, pr: 0, pk: 0 }, max: 0 };
    let seq = 0, picked = 0, last = null;
    const unpack = snapshotDecoder();
    const input = setInterval(() => {
      const world = app.rooms.get('PERF')?.world;
      const p = world?.players.find((o) => o.id === stats.you);
      if (world && p && p.life.kind === 'alive') send({ t: 'in', s: ++seq, ...brain(world, p) });
    }, 1000 / 30);
    ws.on('close', () => clearInterval(input));
    ws.on('error', reject);
    ws.on('open', () => send({ t: 'join', room: 'PERF', name: `bot${index + 1}` }));
    ws.on('message', (raw, isBinary) => {
      const now = performance.now();
      const msg = isBinary ? unpack(raw) : JSON.parse(String(raw));
      if (msg.t === 'ping') send({ t: 'pong', n: msg.n });
      if (msg.t === 'joined') {
        stats.you = msg.you;
        send({ t: 'hero', id: HEROES[index] });
        send({ t: 'ready', v: true });
        resolve(stats);
      }
      if (msg.t !== 's') return;
      if (msg.lu?.choices && msg.lu.r !== picked) {
        picked = msg.lu.r;
        send({ t: 'choose', r: picked, i: 0 });
      }
      if (!measuring || msg.ph !== 'running') { last = null; return; }
      const size = isBinary ? raw.length : Buffer.byteLength(String(raw));
      stats.payload += size;
      stats.json += JSON.stringify(msg).length;
      stats.max = Math.max(stats.max, size);
      stats.snaps++;
      for (const [k, v] of Object.entries(msg)) stats.keys[k] = (stats.keys[k] ?? 0) + JSON.stringify(v).length + k.length + 4;
      stats.counts.e += msg.e.length / 6;
      stats.counts.pr += msg.pr.length / 7;
      stats.counts.pk += msg.pk.length;
      if (last) {
        stats.arrive.push(now - last.now);
        // How far the server stamp strays from the sim time it describes.
        // time is rounded to 10 ms, so it is read back as a whole number of 30 Hz ticks.
        stats.skew.push(msg.st - last.st - Math.round((msg.time - last.time) * 30) * (1000 / 30));
      }
      last = { now, st: msg.st, time: msg.time };
    });
  });
}

let browser = null, page = null;
if (browserMode) {
  const { chromium } = await import('playwright-core');
  browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  page.on('pageerror', (e) => console.log('page error', e.message));
  await page.goto(`http://localhost:${app.port}/?room=PERF&debug=1`);
  await page.getByPlaceholder('Your name').fill('probe');
  await page.getByRole('button', { name: 'Join room' }).click();
  await page.getByRole('heading', { name: 'Pick a hero' }).waitFor();
  for (let i = 0; i < 3; i++) clients.push(await bot(i, i !== 2));
} else {
  for (let i = 0; i < 4; i++) clients.push(await bot(i, i !== 3));
}

await sleep(0.3);
const room = app.rooms.get('PERF');
for (const m of room.members.values()) m.ready = true;
room.handle(room.host, { t: 'map', id: map });
room.handle(room.host, { t: 'start' });
const world = room.world;

world.time = 720;
world.team.level = 22;
for (const p of world.players) {
  for (let k = 0; k < 16; k++) {
    const choices = rollChoices({ ...p, level: 22 }, 'level', world.rng);
    const c = choices[Math.floor(world.rng() * choices.length)];
    if (c) world.apply(p, c);
  }
  refreshStats(p);
  p.hp = p.stats.maxHp;
  p.invulnUntil = 1e12;
}
const wave = WAVES.findLast(w => w.fromSec <= world.time);
const BRUTE_SHARE = .03;
const brutes = Math.round(crowd * BRUTE_SHARE);
const targets = { brute: brutes };
let percent = 0, assigned = 0;
for (const [i, type] of MIX_TYPES.entries()) {
  percent += wave.mix[i];
  const cumulative = Math.round((crowd - brutes) * percent / 100);
  targets[type] = cumulative - assigned;
  assigned = cumulative;
}

function keepCrowd() {
  const at = world.players[0], pool = world.enemies;
  const needed = { ...targets };
  let alive = 0;
  for (let i = 0; i < pool.high; i++) {
    if (!pool.alive[i]) continue;
    const type = typeOf(world, i);
    if (!(type in needed)) continue;
    pool.hp[i] = pool.maxHp[i];
    needed[type]--;
    alive++;
  }
  for (const [type, missing] of Object.entries(needed)) {
    for (let j = 0; j < missing; j++) {
      const a = alive * 2.4, d = 180 + (alive % 5) * 40;
      if (spawnEnemy(world, type, at.x + Math.cos(a) * d * 1.5, at.y + Math.sin(a) * d) < 0) return;
      alive++;
    }
  }
}
if (crowd) {
  world.spawning = false;
  console.log('Target living crowd', targets);
}
const hold = setInterval(() => {
  world.team.xp = -1e12;
  world.pickups = world.pickups.filter((k) => k.kind !== 3);

  world.pickQueue.length = 0;
  if (world.state.kind === 'levelup') {
    const { round } = world.state;
    for (const p of world.players) world.choose(p.id, round, 0);
  }
  if (world.state.kind === 'countdown') world.state.timeLeft = 0;
  if (crowd) keepCrowd();
}, 10);

await sleep(warm);
Object.assign(app.stats, { ticks: 0, totalMs: 0, maxMs: 0 });
tickMs.length = 0;
for (const c of clients) c.wireFrom = c.ws._socket.bytesRead;

if (page) {
  await page.evaluate(() => {
    for (const list of Object.values(window.gameScene.timing)) list.length = 0;
  });
}
const began = performance.now();
measuring = true;
await sleep(seconds);
measuring = false;
const span = (performance.now() - began) / 1000;
for (const c of clients) c.wire = c.ws._socket.bytesRead - c.wireFrom;

const q = (list, p) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0;
};
const mean = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
const kb = (n) => (n / 1024).toFixed(1);

console.log(`--- perf: ${map}, 4 players at minute 12, ${seconds} s ---`);
console.log(`server tick         mean ${(app.stats.totalMs / app.stats.ticks).toFixed(2)} ms, p99 ${q(tickMs, 0.99).toFixed(2)}, max ${app.stats.maxMs.toFixed(1)} ms over ${tickMs.length} ticks`);
const a = clients[0];
console.log(`in snapshots        ${(a.counts.e / a.snaps).toFixed(0)} zombies, ${(a.counts.pr / a.snaps).toFixed(0)} projectiles, ${(a.counts.pk / a.snaps).toFixed(0)} pickups`);
console.log(`snapshots per s     ${(a.snaps / span).toFixed(1)}`);
console.log(`snapshot size       mean ${(a.payload / a.snaps).toFixed(0)} B, max ${a.max} B`);
console.log(`payload per client  ${kb(a.payload / span)} KB/s before compression`);
console.log(`same frames as JSON ${kb(a.json / span)} KB/s`);
for (const c of clients) console.log(`wire per client     ${kb(c.wire / span)} KB/s ${c.deflate ? 'deflate' : 'no compression'}`);
console.log(`as JSON by field    ${Object.entries(a.keys).map(([k, v]) => [k, v / a.snaps]).filter(([, v]) => v > 60).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ')}`);
console.log(`arrival gap         p50 ${q(a.arrive, 0.5).toFixed(1)}, p99 ${q(a.arrive, 0.99).toFixed(1)}, max ${q(a.arrive, 1).toFixed(1)} ms`);
console.log(`stamp error         mean ${mean(a.skew.map(Math.abs)).toFixed(1)}, p99 ${q(a.skew.map(Math.abs), 0.99).toFixed(1)}, max ${q(a.skew.map(Math.abs), 1).toFixed(1)} ms`);
if (page) {
  const probe = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const r = window.animReport();
    return { ...r.timing, gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown' };
  });
  const line = (label, list) => console.log(`${label.padEnd(20)}p50 ${q(list, 0.5).toFixed(2)}, p95 ${q(list, 0.95).toFixed(2)}, p99 ${q(list, 0.99).toFixed(2)} ms over ${list.length} frames`);
  console.log(`renderer            ${probe.gpu}`);
  const peak = (list) => list.reduce((a, b) => Math.max(a, b), 0);
  console.log(`peak over frames    ${peak(probe.calls)} draw calls, ${peak(probe.triangles)} triangles`);
  console.log(`bodies submitted    min ${Math.min(...probe.zombies)}, mean ${mean(probe.zombies).toFixed(0)}, max ${peak(probe.zombies)} per frame`);
  line('frame interval', probe.frame);
  line('frame CPU', probe.work);
  if (arg('--shot')) await page.screenshot({ path: arg('--shot') });
  await browser.close();
}
clearInterval(hold);
for (const c of clients) c.ws.close();
app.close();
process.exit(0);
