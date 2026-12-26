// Builds, serves in this process (so a scene can be set up by hand), plays it in real browser
// tabs and saves the screens to docs/screens/v2b/. Zombie waves are off unless a shot wants them.
// Usage: npm run screenshot [-- lobby maps abilities quests sizes boss]
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { register } from 'tsx/esm/api';

register();
const { startApp } = await import('../server/app.ts');
const { spawnEnemy } = await import('../server/sim/enemies.ts');
const { newWeapon } = await import('../server/sim/players.ts');
const { DROPS, markCrate, startQuest, endQuest } = await import('../server/sim/quests.ts');

const root = fileURLToPath(new URL('..', import.meta.url));
const shots = fileURLToPath(new URL('../../docs/screens/v2b/', import.meta.url));
const port = Number(process.env.PORT) || 3137;
const only = process.argv.slice(2);
mkdirSync(shots, { recursive: true });
const scratch = mkdtempSync(join(tmpdir(), 'shots-'));

const problems = [];
const check = (ok, label) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  if (!ok) problems.push(label);
};
function tool(command, args) {
  const done = spawnSync(command, args, { cwd: root, encoding: 'utf8' });
  if (done.status !== 0) throw new Error(done.stderr || done.stdout);
}

tool(process.execPath, ['node_modules/vite/bin/vite.js', 'build']);
const app = await startApp({ port });
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});

async function open(name, code) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${name}: ${m.text()}`));
  await page.goto(`http://localhost:${port}/?room=${code}&debug=1`);
  await page.getByPlaceholder('Your name').fill(name);
  await page.getByRole('button', { name: 'Join room' }).click();
  await page.getByRole('heading', { name: 'Pick a hero' }).waitFor();
  return page;
}

const hero = (page, name) => page.locator('.hero', { hasText: name }).click();

/** One player in a fresh room, on a map, with a hero, with the waves off. */
async function solo(code, heroName, mapIndex = 0) {
  const page = await open('Ana', code);
  await hero(page, heroName);
  await page.locator('.map').nth(mapIndex).click();
  await page.locator('.map.on').nth(0).waitFor();
  await page.getByRole('button', { name: 'Start run' }).click();
  await page.waitForFunction(() => window.animReport?.().heroes.length >= 1);
  const room = app.rooms.get(code);
  const world = room.world;
  world.spawning = false;
  const p = world.players[0];
  p.invulnUntil = Infinity;
  // Textures of the map arrive after the first snapshots.
  await page.waitForFunction((id) => window.gameScene.mapLayer.shown === id, room.map);
  await page.waitForTimeout(500);
  return { page, room, world, p };
}

/** A zombie that stays where it is put. */
function hold(world, type, x, y, hp = 1e7) {
  const i = spawnEnemy(world, type, x, y);
  world.enemies.hp[i] = world.enemies.maxHp[i] = hp;
  world.enemies.stunUntil[i] = world.time + 1000;
  return i;
}

/** Where a world point is on the screen. */
const onScreen = (page, x, y) => page.evaluate(([px, py]) => {
  const cam = window.gameScene.cameras.main;
  return { x: (px - cam.worldView.x) * cam.zoom, y: (py - cam.worldView.y) * cam.zoom };
}, [x, y]);

async function crop(page, path, x, y, w = 240, h = 250) {
  const at = await onScreen(page, x, y);
  const clip = { x: Math.max(0, Math.min(1280 - w, at.x - w / 2)), y: Math.max(0, Math.min(720 - h, at.y - h * 0.62)), width: w, height: h };
  await page.screenshot({ path, clip });
}

const scenes = {
  async lobby() {
    const one = await open('Ana', 'LOBY');
    const two = await open('Ben', 'LOBY');
    await hero(one, 'Kestil');
    await hero(two, 'Torven');
    await two.getByRole('button', { name: 'Ready', exact: true }).click();
    await one.locator('.map').nth(1).click();
    await one.locator('.players').getByText('Torven, ready').waitFor();
    await one.getByRole('button', { name: /^Test/ }).click();
    await two.locator('.segmented button.on').getByText(/Test/).waitFor();
    await one.waitForTimeout(500);
    await one.screenshot({ path: `${shots}lobby.png` });
    check((await one.locator('.hero').count()) === 10, 'the lobby offers 10 heroes');
    check((await one.locator('.map').count()) === 3, 'the lobby offers 3 maps');
    const [tall, wide] = await one.evaluate(() => [document.querySelector('#lobby').scrollHeight, document.querySelector('#lobby').scrollWidth]);
    check(tall <= 720 && wide <= 1280, `the lobby fits 1280x720 (${wide}x${tall})`);
    await two.screenshot({ path: `${shots}lobby-guest.png` });
    await one.context().close();
    await two.context().close();
  },

  async maps() {
    for (const [index, id] of ['city', 'camp', 'farm'].entries()) {
      const { page, room, world, p } = await solo(`MAP${'ABC'[index]}`, 'Pella', index);
      check(room.map === id, `map ${index + 1} is ${id}`);
      p.weapons = [];
      for (let k = 0; k < 7; k++) hold(world, k % 3 ? 'shambler' : 'runner', p.x + 250 + (k % 3) * 90, p.y - 180 + k * 55);
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${shots}map-${id}.png` });
      // The whole map at once, to hold against the package's preview.png.
      await page.evaluate(() => {
        const scene = window.gameScene;
        scene.scene.pause();
        const cam = scene.cameras.main;
        cam.setZoom(720 / 4800);
        cam.centerOn(2400, 2400);
        document.getElementById('hud').hidden = true;
      });
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${shots}map-${id}-whole.png`, clip: { x: 280, y: 0, width: 720, height: 720 } });
      await page.context().close();
    }
  },

  async abilities() {
    const { page, world, p } = await solo('CAST', 'Kestil');
    world.team.level = 8;
    p.weapons = [];
    let n = 0;
    for (const [key, name, wait] of [['q', 'q', 90], ['e', 'e', 130], ['f', 'f', 90], ['r', 'r', 260]]) {
      world.zones.length = 0;
      p.cd.fill(0);
      Object.assign(p, { x: 2400, y: 2400 });
      await page.waitForTimeout(500);
      for (let k = 0; k < 8; k++) hold(world, 'shambler', p.x + 190 + (k % 4) * 80, p.y - 90 + Math.floor(k / 4) * 130 + (n % 2) * 30);
      await page.waitForTimeout(300);
      await page.keyboard.press(key);
      await page.waitForTimeout(wait);
      await page.screenshot({ path: `${shots}ability-${name}.png` });
      check(p.cd[n] > 0, `${key.toUpperCase()} cast and went on cooldown`);
      for (let i = 0; i < world.enemies.high; i++) if (world.enemies.alive[i]) world.enemies.release(i);
      await page.waitForTimeout(1500);
      n++;
    }
    const sounds = await page.evaluate(() => window.animReport().sounds);
    check(Object.keys(sounds).length > 1, `casts are heard (${JSON.stringify(sounds)})`);
    // The card draft, for a look at the new cards.
    world.pickQueue.push('level');
    await page.locator('#levelup .card').first().waitFor();
    await page.screenshot({ path: `${shots}levelup.png` });
    await page.context().close();
  },

  async quests() {
    const { page, world, p } = await solo('QEST', 'Brontel');
    world.team.level = 5;
    p.weapons = [];
    const to = async (x, y) => { Object.assign(p, { x, y }); await page.waitForTimeout(600); };
    const fresh = (drop) => {
      endQuest(world, false);
      markCrate(world, DROPS[drop]);
    };

    fresh(0);
    await to(world.quest.x - 330, world.quest.y + 90);
    await page.screenshot({ path: `${shots}crate-marked.png` });
    world.quest.phase = 'waiting';
    world.quest.left = 40;
    await to(world.quest.x - 60, world.quest.y + 30);
    await page.keyboard.down('g');
    await page.waitForTimeout(1500);
    await page.keyboard.up('g');
    check(world.quest?.phase === 'active', 'holding G at the crate starts the quest');
    if (world.quest?.phase !== 'active') startQuest(world);
    const [zone] = world.quest.zones;
    await to(zone.x - 100, zone.y + 20);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${shots}quest-domination.png` });
    check(world.quest.zones[0].progress > 0, 'standing in a zone captures it');

    fresh(1);
    startQuest(world);
    const flag = world.quest.flag;
    await to(flag.x - 260, flag.y + 40);
    await page.screenshot({ path: `${shots}quest-flag.png` });
    await to(flag.x, flag.y);
    check(world.quest?.carrier === p.id, 'walking onto the flag picks it up');
    const base = world.quest.base;
    const way = Math.atan2(base.y - p.y, base.x - p.x);
    for (let k = 0; k < 4; k++) hold(world, 'runner', p.x - Math.cos(way) * 260 + k * 60, p.y - Math.sin(way) * 260);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${shots}quest-flag-carried.png` });
    await to(base.x - 200, base.y);
    await page.screenshot({ path: `${shots}quest-flag-base.png` });

    fresh(2);
    startQuest(world);
    await to(world.quest.generator.x - 220, world.quest.generator.y + 40);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${shots}quest-defend.png` });

    fresh(3);
    startQuest(world);
    const i = world.quest.hunt.i;
    await to(world.enemies.x[i] - 330, world.enemies.y[i] + 40);
    await page.screenshot({ path: `${shots}quest-hunt.png` });
    await page.context().close();
  },

  async sizes() {
    const { page, world, p } = await solo('SIZE', 'Torven');
    p.weapons = [];
    Object.assign(p, { x: 2400, y: 2400 });
    await page.waitForTimeout(500);
    const parts = [];
    const dirs = [['down', 's', 0, 1], ['up', 'w', 0, -1], ['left', 'a', -1, 0], ['right', 'd', 1, 0]];
    for (const [dir, key] of dirs) {
      await page.keyboard.down(key);
      await page.waitForTimeout(500);
      const path = join(scratch, `walk-${dir}.png`);
      await crop(page, path, p.x, p.y);
      parts.push(`walk ${dir}=${path}`);
      await page.keyboard.up(key);
      await page.waitForTimeout(300);
    }
    for (const [dir, , dx, dy] of dirs) {
      for (let k = 0; k < world.enemies.high; k++) if (world.enemies.alive[k]) world.enemies.release(k);
      await page.waitForTimeout(500);
      hold(world, 'brute', p.x + dx * 420, p.y + dy * 420);
      p.weapons = [newWeapon('sig_torven')];
      p.weapons[0].cd = 0;
      await page.waitForFunction((d) => window.animReport().heroes[0].frame === `sheet_torven_attack_${d}`, dir, { timeout: 4000, polling: 16 })
        .then(() => check(true, `torven plays attack_${dir}`), () => check(false, `torven plays attack_${dir}`));
      const path = join(scratch, `attack-${dir}.png`);
      await crop(page, path, p.x, p.y);
      parts.push(`attack ${dir}=${path}`);
      p.weapons = [];
    }
    tool('python3', ['scripts/strip.py', `${shots}strip-torven.png`, ...parts]);

    // One zombie walking in from each side, so it shows each of its four facings.
    for (let k = 0; k < world.enemies.high; k++) if (world.enemies.alive[k]) world.enemies.release(k);
    await page.waitForTimeout(500);
    const zombies = [];
    for (const [dir, x, y] of [['down', 0, -330], ['up', 0, 330], ['left', 420, 0], ['right', -420, 0]]) {
      for (let k = 0; k < world.enemies.high; k++) if (world.enemies.alive[k]) world.enemies.release(k);
      await page.waitForTimeout(300);
      const i = spawnEnemy(world, 'shambler', p.x + x, p.y + y);
      world.enemies.hp[i] = world.enemies.maxHp[i] = 1e7;
      // Caught early from above and below, before it walks into the hero.
      await page.waitForTimeout(y ? 350 : 700);
      const path = join(scratch, `zombie-${dir}.png`);
      await crop(page, path, world.enemies.x[i], world.enemies.y[i]);
      zombies.push(`walk ${dir}=${path}`);
    }
    tool('python3', ['scripts/strip.py', `${shots}strip-shambler.png`, ...zombies]);
    await page.context().close();
  },

  async boss() {
    const { page, world, p } = await solo('BOSS', 'Veskir', 2);
    world.team.level = 8;
    world.time = world.bossAt - 0.02;
    await page.locator('#levelup .card').first().waitFor();
    await page.locator('#levelup .card').first().click();
    await page.locator('#countdown').waitFor({ state: 'hidden', timeout: 8000 });
    await page.waitForTimeout(2500);
    world.boss.sweepIn = 0;
    world.boss.freeAt = 0;
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${shots}boss.png` });
    p.hp = p.stats.maxHp;
    await page.context().close();
  },
};

try {
  for (const [name, run] of Object.entries(scenes)) {
    if (only.length && !only.includes(name)) continue;
    console.log(`--- ${name}`);
    await run().catch((e) => check(false, `${name}: ${e.message.split('\n')[0]}`));
  }
} finally {
  await browser.close();
  app.close();
  rmSync(scratch, { recursive: true, force: true });
}
console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'No browser errors, all checks passed');
process.exit(problems.length ? 1 : 0);
