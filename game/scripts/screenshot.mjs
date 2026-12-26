// Screenshots and frame times of the 3D client, against a real server in this process.
//   npm run screenshot [-- menu maps crowd boss quests escort old perf circles heroes chest pause]
// Writes to ../docs/screens/v4/. PORT sets the port (3130).
import { register } from 'tsx/esm/api';
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { chromium } from 'playwright-core';

register();
const { startApp } = await import('../server/app.ts');
const { spawnEnemy } = await import('../server/sim/enemies.ts');
const { rollChoices } = await import('../server/sim/levelup.ts');
const { refreshStats } = await import('../server/sim/players.ts');
const { startQuest, markCrate, endQuest, DROPS } = await import('../server/sim/quests.ts');
const { startMapQuest } = await import('../server/sim/mapQuest.ts');
const { makeBrain } = await import('./bot-brain.ts');
const wire = await import('../shared/wire.ts');
const { ENEMY_TYPES } = await import('../shared/types.ts');

const root = fileURLToPath(new URL('..', import.meta.url));
const shots = fileURLToPath(new URL('../../docs/screens/v4/', import.meta.url));
const port = Number(process.env.PORT) || 3130;
const only = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(shots, { recursive: true });

const built = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { cwd: root, encoding: 'utf8' });
if (built.status !== 0) throw new Error(built.stderr || built.stdout);

const app = await startApp({ port, profilesPath: null });
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const problems = [];
const bots = [];

async function visit(path) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && problems.push(m.text()));
  await page.goto(`http://localhost:${port}/${path}`);
  return page;
}

async function join(name, code, extra = '') {
  const page = await visit(`?room=${code}&debug=1${extra}`);
  await page.getByPlaceholder('Your name').fill(name);
  await page.getByRole('button', { name: 'Join room' }).click();
  await page.getByRole('heading', { name: 'Pick a hero' }).waitFor();
  return page;
}

const shot = (page, name) => page.screenshot({ path: `${shots}${name}.png` });
const report = (page) => page.evaluate(() => window.animReport());

/** A second to fourth player, driven by the bot brain. */
function bot(code, index, hero) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${port}/ws`);
    ws.binaryType = 'nodebuffer';
    const send = (m) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
    const brain = makeBrain(index);
    const unpack = wire.snapshotDecoder();
    let you = 0, seq = 0, picked = 0;
    const input = setInterval(() => {
      const world = app.rooms.get(code)?.world;
      const p = world?.players.find((o) => o.id === you);
      if (world && p && p.life.kind === 'alive') send({ t: 'in', s: ++seq, ...brain(world, p) });
    }, 1000 / 30);
    ws.on('close', () => clearInterval(input));
    ws.on('error', reject);
    ws.on('open', () => send({ t: 'join', room: code, name: `bot${index + 1}` }));
    ws.on('message', (raw, isBinary) => {
      const msg = isBinary ? unpack(raw) : JSON.parse(String(raw));
      if (msg.t === 'ping') send({ t: 'pong', n: msg.n });
      if (msg.t === 'joined') {
        you = msg.you;
        send({ t: 'hero', id: hero });
        send({ t: 'ready', v: true });
        bots.push(ws);
        resolve();
      }
      if (msg.t === 's' && msg.lu?.choices && msg.lu.r !== picked) {
        picked = msg.lu.r;
        send({ t: 'choose', r: picked, i: 0 });
      }
    });
  });
}

/** A fresh run: the browser player as `hero`, plus a bot for each of `others`. */
async function run(code, hero, { map = 0, others = [], extra = '' } = {}) {
  const page = await join('Ana', code, extra);
  await page.locator('.map').nth(map).click();
  // Every hero is open here, bought or not, so any of them can be shot.
  const lobby = app.rooms.get(code);
  lobby.profiles.mayPick = () => true;
  [...lobby.members.values()][0].hero = hero.toLowerCase();
  for (let i = 0; i < others.length; i++) await bot(code, i, others[i]);
  await sleep(300);
  const room = app.rooms.get(code);
  for (const m of room.members.values()) m.ready = true;
  await page.getByRole('button', { name: 'Start run' }).click();
  await page.waitForFunction(() => window.animReport?.().heroes.length >= 1);
  const world = room.world;
  const p = world.players[0];
  for (const o of world.players) o.invulnUntil = 1e12;
  await page.waitForFunction((id) => window.animReport().map === id && window.animReport().ready !== false, room.map);
  await sleep(1500);
  return { page, room, world, p };
}

function clear(world) {
  for (let i = 0; i < world.enemies.high; i++) if (world.enemies.alive[i]) world.enemies.release(i);
}

function place(world, type, x, y, { stay = true, hp = 1e7 } = {}) {
  const i = spawnEnemy(world, type, x, y);
  if (i < 0) return i;
  world.enemies.hp[i] = world.enemies.maxHp[i] = hp;
  if (stay) world.enemies.stunUntil[i] = world.time + 1000;
  return i;
}

/** Keeps a run at minute 12 going: no pauses for cards, and `count` enemies around the players. */
function crowd(world, count) {
  world.time = 720;
  world.team.level = 22;
  for (const p of world.players) {
    for (let k = 0; k < 16; k++) {
      const choices = rollChoices({ ...p, level: 22 }, 'level', world.rng);
      const c = choices[Math.floor(world.rng() * choices.length)];
      if (c) world.apply(p, c);
    }
    refreshStats(p);
    // Too tough to fall, rather than invulnerable, which makes a hero blink.
    p.stats.maxHp = p.hp = 9999;
  }
  // Mostly small ones with a few big ones, as the timeline sends them.
  const types = [...Array(12).fill('shambler'), ...Array(8).fill('runner'), 'spitter', 'spitter', 'spitter', 'bloater', 'bloater', 'brute'];
  return setInterval(() => {
    world.team.xp = -1e12;
    world.pickups = world.pickups.filter((k) => k.kind !== 3);
    world.pickQueue.length = 0;
    if (world.state.kind === 'levelup') {
      const { round } = world.state;
      for (const p of world.players) world.choose(p.id, round, 0);
    }
    if (world.state.kind === 'countdown') world.state.timeLeft = 0;
    let near = 0, brutes = 0;
    for (const p of world.players) {
      p.hp = p.stats.maxHp;
      p.invulnUntil = 0;
      p.life = { kind: 'alive' };
    }
    const centre = world.players[0];
    for (let i = 0; i < world.enemies.high; i++) {
      if (world.enemies.alive[i] && ENEMY_TYPES[world.enemies.type[i]] === 'brute') brutes++;
      if (world.enemies.alive[i] && Math.abs(world.enemies.x[i] - centre.x) < 900 && Math.abs(world.enemies.y[i] - centre.y) < 560) near++;
    }
    for (let k = near; k < count && k < near + 6; k++) {
      const a = Math.random() * Math.PI * 2, r = 260 + Math.random() * 500;
      const type = types[Math.floor(Math.random() * types.length)];
      spawnEnemy(world, type === 'brute' && brutes >= 4 ? 'shambler' : type, centre.x + Math.cos(a) * r, centre.y + Math.sin(a) * r * 0.6);
    }
  }, 30);
}

const TEAM = ['sivra', 'brontel', 'torven'];
const scenes = {
  // The escort step of the rail yard: the powder car, its route and the circle that moves it.
  async escort() {
    const { page, world } = await run('ESCT', 'Brontel', { map: 4, others: ['sivra'] });
    world.spawning = false;
    clear(world);
    startMapQuest(world);
    const q = world.mapQuest;
    const index = q.row.steps.findIndex((s) => s.kind === 'escort');
    const step = q.row.steps[index];
    const start = step.path[0];
    Object.assign(q, { step: index, kind: 'escort', count: 0, cans: [], need: 1,
      points: [{ x: start.x, y: start.y, r: step.radius * 1.2, need: step.seconds, progress: 0, done: false }] });
    const hold = setInterval(() => {
      const at = q.points[0];
      world.players.forEach((o, k) => Object.assign(o, { x: at.x - 60 + k * 120, y: at.y + 130, hp: o.stats.maxHp }));
    }, 20);
    await sleep(4000);
    await shot(page, 'quest-escort');
    console.log('escort', JSON.stringify(q.points[0]));
    clearInterval(hold);
    await page.context().close();
  },

  async menu() {
    const page = await visit('?debug=1');
    await sleep(2500);
    await shot(page, 'menu');
    const lobby = await join('Ana', 'LOBY');
    await lobby.locator('.hero', { hasText: 'Kestil' }).click();
    await sleep(800);
    await shot(lobby, 'lobby');
  },

  async maps() {
    for (const [index, id] of ['city', 'camp', 'farm', 'hospital', 'railyard'].entries()) {
      const { page, world, p } = await run(`MAP${'ABCDE'[index]}`, 'Pella', { map: index, others: TEAM });
      world.spawning = false;
      clear(world);
      for (const o of world.players) o.invulnUntil = 0;
      for (let k = 0; k < 7; k++) place(world, ['shambler', 'runner', 'spitter', 'bloater', 'brute', 'shambler', 'runner'][k], p.x + 420 + (k % 3) * 100, p.y - 270 + k * 90);
      await sleep(900);
      await shot(page, `run-${id}`);
      console.log(id, JSON.stringify(await report(page).then((r) => ({ calls: r.calls, triangles: r.triangles }))));
      // The places the two v4 maps are known for.
      const sights = { hospital: { bay: [2400, 1250], yard: [3700, 3900] }, railyard: { tunnel: [4150, 2650], turntable: [1350, 3900], lanes: [2300, 1350] } }[id] ?? {};
      for (const [name, [x, y]] of Object.entries(sights)) {
        clear(world);
        for (const o of world.players) Object.assign(o, { x: x + Math.random() * 200 - 100, y: y + Math.random() * 100 });
        await sleep(1400);
        await shot(page, `${id}-${name}`);
      }
      await page.context().close();
    }
  },

  async crowd() {
    const { page, world } = await run('CRWD', 'Pella', { others: TEAM });
    const keep = crowd(world, 150);
    await sleep(14000);
    await shot(page, 'crowd-minute-12');
    clearInterval(keep);
    await page.context().close();
  },

  async boss() {
    const { page, world, p } = await run('BOSS', 'Veskir', { map: 2, others: ['ombru', 'dorrum', 'tullo'] });
    world.team.level = 8;
    world.time = world.bossAt - 0.02;
    await page.locator('#levelup .card').first().waitFor();
    await sleep(900);
    await shot(page, 'levelup');
    await page.locator('#levelup .card').first().click();
    await page.locator('#countdown').waitFor({ state: 'hidden', timeout: 8000 });
    await sleep(2500);
    const boss = world.boss;
    console.log('boss', JSON.stringify(boss, (k, v) => (typeof v === 'object' && v && k ? '…' : v)).slice(0, 300));
    let at = -1;
    for (const o of world.players) o.invulnUntil = 0;
    for (let i = 0; i < world.enemies.high; i++) if (world.enemies.alive[i] && ENEMY_TYPES[world.enemies.type[i]] === 'hive_mother') at = i;
    if (at >= 0) world.players.forEach((o, k) => Object.assign(o, { x: world.enemies.x[at] - 260 + k * 170, y: world.enemies.y[at] + 430 }));
    await sleep(1500);
    await shot(page, 'boss');
    // The heroes stand clear in front of her from here on, and nobody goes down.
    const hold = setInterval(() => world.players.forEach((o, k) => Object.assign(o, {
      x: world.enemies.x[at] - 390 + k * 260, y: world.enemies.y[at] + 520, hp: o.stats.maxHp,
    })), 20);
    // The claw sweep: the arm drawn back over its cone, then swinging.
    const sweep = async (name) => {
      Object.assign(boss, { sweepIn: 0, freeAt: 0, chargeIn: 30, barrageIn: 30, wallIn: 30, nestIn: 30 });
      await page.waitForFunction(() => window.gameScene.deps.interp.latest.tg.some((t) => t.arc > 0 && t.p > 0.75));
      await shot(page, `${name}-windup`);
      await page.waitForFunction(() => !window.gameScene.deps.interp.latest.tg.some((t) => t.arc > 0));
      await sleep(180);
      await shot(page, `${name}-swing`);
    };
    await sweep('boss-sweep');
    // Below half health the drum splits, and stunned the tear opens on the core.
    world.enemies.hp[at] = world.enemies.maxHp[at] * 0.4;
    await sleep(3500);
    await shot(page, 'boss-split');
    boss.stun = 8;
    await sleep(900);
    await shot(page, 'boss-stunned');
    boss.stun = 0;
    boss.enraged = true;
    await sweep('boss-enraged');
    clearInterval(hold);
    await page.context().close();
  },

  // Every type side by side, in colour and in grey, then the one off pulses and the strips.
  async circles() {
    const { page, world, p } = await run('CIRC', 'Pella', {});
    world.spawning = false;
    clear(world);
    const centre = { x: p.x, y: p.y };
    const slot = (i) => ({ x: centre.x + ((i % 5) - 2) * 300, y: centre.y + (Math.floor(i / 5) - 1) * 270 });
    const types = ['heal', 'damage', 'hazard', 'slow', 'shield', 'pull', 'warnEnemy', 'warnBoss', 'quest', 'chest', 'pickup', 'revive', 'buff', 'arena'];
    const set = (list) => page.evaluate((circles) => window.gameScene.gallery.splice(0, 999, ...circles), list);
    // The middle slot holds the player.
    const at = (i) => slot(i >= 7 ? i + 1 : i);
    await set(types.map((type, i) => ({ type, ...at(i), r: 120, progress: 0.6, inside: 2, frozen: type === 'slow' })));
    await sleep(900);
    await shot(page, 'circles');
    const grey = await page.addStyleTag({ content: 'canvas { filter: grayscale(1) }' });
    await shot(page, 'circles-grey');
    await grey.evaluate((el) => el.remove());
    await set(types.slice(0, 13).map((type, i) => ({ type, ...at(i), r: 120, pulse: 0.3 })));
    await sleep(400);
    await shot(page, 'circles-pulses');
    await set([
      ...['damage', 'slow', 'warnEnemy', 'warnBoss', 'buff'].map((type, i) => (
        { type, x: centre.x - 700, y: centre.y - 380 + i * 140, r: 45, len: 520, angle: 0, progress: 0.5 }
      )),
      { type: 'warnBoss', x: centre.x + 150, y: centre.y - 380, r: 45, len: 640, angle: 0, progress: 0.4, gap: 380 },
      { type: 'damage', x: centre.x + 300, y: centre.y - 90, r: 220, angle: 0, arc: 1.4, progress: 0.5 },
      { type: 'warnBoss', x: centre.x + 300, y: centre.y + 260, r: 300, angle: 0.2, arc: 2.1, progress: 0.6 },
      { type: 'damage', x: centre.x - 450, y: centre.y + 400, r: 120, mark: true, progress: 0.6 },
      { type: 'heal', x: centre.x - 130, y: centre.y + 400, r: 120, seat: 0x6fb7ff, also: 'damage' },
      { type: 'shield', x: centre.x + 150, y: centre.y + 130, r: 110, seat: 0xff8ad1, also: 'pull' },
    ]);
    await sleep(900);
    await shot(page, 'circles-strips');
    await set([]);
    await page.context().close();
  },

  // All ten heroes up close, to set beside the color sheets in characters/maps/heroes.
  async heroes() {
    const groups = [['Pella', 'sivra', 'brontel', 'ombru'], ['Kestil', 'dorrum', 'veskir', 'nacreth'], ['Tullo', 'torven', 'sivra', 'ombru']];
    for (const [index, [first, ...others]] of groups.entries()) {
      const { page, world, p } = await run(`HER${'ABC'[index]}`, first, { others });
      world.spawning = false;
      clear(world);
      for (const o of world.players) o.invulnUntil = 0;
      const at = { x: p.x, y: p.y };
      const hold = setInterval(() => world.players.forEach((o, k) => Object.assign(o, { x: at.x + (k - 1.5) * 140, y: at.y, hp: o.stats.maxHp })), 20);
      await page.addStyleTag({ content: '#hud { display: none }' });
      await page.evaluate(() => { window.gameScene.stage.distance = 11; });
      await sleep(1500);
      await shot(page, `heroes-${index + 1}`);
      clearInterval(hold);
      await page.context().close();
      while (bots.length) bots.pop().close();
    }
  },

  // A chest half open, with two heroes on it.
  async chest() {
    const { page, world, p } = await run('CHST', 'Pella', { others: ['sivra'] });
    world.spawning = false;
    clear(world);
    for (const o of world.players) o.invulnUntil = 0;
    world.chest = { x: p.x + 40, y: p.y, left: 30, hold: 0 };
    Object.assign(world.players[1], { x: p.x + 90, y: p.y + 30 });
    // Shot while the ring is about half full, before the card screen.
    await page.waitForFunction(() => window.gameScene.deps.interp.latest.chest?.hold > 0.45);
    await shot(page, 'chest-opening');
    await page.context().close();
  },

  // A vote being asked, then the paused screen.
  async pause() {
    const { page, world } = await run('PAUS', 'Pella', { others: TEAM });
    const [me, second, third] = world.players;
    world.vote(second.id, true);
    await sleep(700);
    await shot(page, 'pause-vote');
    world.vote(third.id, true);
    await page.keyboard.press('KeyP');
    await page.waitForFunction(() => window.gameScene.deps.interp.latest.pause?.paused);
    await sleep(700);
    await shot(page, 'paused');
    console.log('paused', JSON.stringify(world.pause), me.id);
    await page.context().close();
  },

  async quests() {
    const { page, world, p } = await run('QEST', 'Brontel', { others: ['kestil'] });
    world.spawning = false;
    clear(world);
    for (const [index, name] of [[0, 'quest-domination'], [1, 'quest-flag'], [2, 'quest-defend']]) {
      endQuest(world, false);
      markCrate(world, DROPS[index]);
      if (index === 0) {
        Object.assign(p, { x: world.quest.x - 250, y: world.quest.y + 90 });
        await sleep(900);
        await shot(page, 'quest-crate');
      }
      startQuest(world);
      const at = index === 0 ? world.quest.zones[0] : index === 1 ? world.quest.flag : world.quest.generator;
      // Nothing hurts them in this scene, so no invulnerability and no blinking.
      for (const o of world.players) Object.assign(o, { x: at.x - 200, y: at.y + 60, invulnUntil: 0, hp: o.stats.maxHp });
      await sleep(2000);
      await shot(page, name);
    }
    // One player down, so the revive ring is on screen.
    endQuest(world, false);
    const other = world.players[1];
    other.invulnUntil = 0;
    Object.assign(p, { x: 2400, y: 2400 });
    Object.assign(other, { x: 2620, y: 2400, hp: 0, life: { kind: 'downed', left: 20, progress: 0.4 } });
    await sleep(900);
    await shot(page, 'downed');
    await page.context().close();
  },

  async old() {
    const { page } = await runOld();
    await shot(page, 'renderer-2d');
    console.log('2d', JSON.stringify(await report(page).then((r) => ({ renderer: r.renderer, heroes: r.heroes?.length }))));
    await page.context().close();
  },

  async perf() {
    const { page, world } = await run('PERF', 'Pella', { others: TEAM });
    const keep = crowd(world, 160);
    await sleep(15000);
    await page.evaluate(() => {
      const { frame, work } = window.gameScene.timing;
      frame.length = 0;
      work.length = 0;
      window.enemies = [];
      window.sampler = setInterval(() => window.enemies.push(window.gameScene.deps.interp.latest.e.length / 6), 250);
    });
    await sleep(30000);
    const data = await page.evaluate(() => {
      clearInterval(window.sampler);
      const gl = document.createElement('canvas').getContext('webgl');
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const r = window.animReport();
      return { frame: r.timing.frame, work: r.timing.work, enemies: window.enemies, calls: r.calls, triangles: r.triangles, gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown' };
    });
    clearInterval(keep);
    const q = (list, at) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * at))];
    const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
    console.log(`renderer        ${data.gpu}`);
    console.log(`enemies in view mean ${mean(data.enemies).toFixed(0)}, min ${Math.min(...data.enemies)}`);
    console.log(`draw calls      ${data.calls}, triangles ${data.triangles}`);
    console.log(`frame interval  p50 ${q(data.frame, 0.5).toFixed(2)}, p99 ${q(data.frame, 0.99).toFixed(2)} ms over ${data.frame.length} frames`);
    console.log(`frame CPU       p50 ${q(data.work, 0.5).toFixed(2)}, p99 ${q(data.work, 0.99).toFixed(2)} ms`);
    await page.context().close();
  },
};

/** The Phaser renderer reports differently, so it has its own way in. */
async function runOld() {
  const page = await join('Ana', 'OLDR', '&renderer=2d');
  await page.locator('.hero', { hasText: 'Torven' }).first().click();
  await page.getByRole('button', { name: 'Start run' }).click();
  await page.waitForFunction(() => window.animReport?.().heroes?.length >= 1);
  await sleep(3000);
  return { page };
}

try {
  for (const [name, scene] of Object.entries(scenes)) {
    if (only.length && !only.includes(name)) continue;
    console.log(`--- ${name}`);
    await scene().catch((e) => {
      problems.push(`${name}: ${e.message.split('\n')[0]}`);
    });
    while (bots.length) bots.pop().close();
  }
} finally {
  await browser.close();
  app.close();
}
console.log(problems.length ? `problems:\n${[...new Set(problems)].slice(0, 30).join('\n')}` : 'no page errors or warnings');
process.exit(0);
