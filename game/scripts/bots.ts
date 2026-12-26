// Four bots play a run to the boss.
//   npm run bots -- --seconds 540            over real WebSockets, in real time
//   npm run bots -- --fast --seeds 5         the same bots on the sim alone, as fast as it goes
//   npm run bots -- --duel --seeds 5         a level 8 team that cannot die, against the boss
// Also --map city|camp|farm|hospital|railyard and --length test|full.
// --seconds is wall time. The sim pauses for every card pick and its countdown, so a test run
// needs well over its 300 s to reach the boss. RUN_SECONDS=60 overrides the length.
import { WebSocket } from 'ws';
import { startApp } from '../server/app';
import { sharedFrame, snapshotFor } from '../server/snapshot';
import { evoReady, evolved } from '../server/sim/evolution';
import { rollChoices } from '../server/sim/levelup';
import { isAlive, refreshStats } from '../server/sim/players';
import { World } from '../server/sim/world';
import { HERO_IDS } from '../shared/data/heroIds';
import { DEFAULT_MAP, MAPS, MAP_IDS, type MapId } from '../shared/data/map';
import { RUN_LENGTHS, SNAP_HZ, TICK_HZ, type RunLength } from '../shared/data/rules';
import type { ClientMsg, ServerMsg } from '../shared/protocol';
import { snapshotDecoder, snapshotEncoder } from '../shared/wire';
import { makeBrain } from './bot-brain';

const TICK_BUDGET_MS = 10;
const BOSS_FLOOR = 60; // seconds the boss must last
const arg = (name: string) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const has = (name: string) => process.argv.includes(name);
const USAGE = `Four bots play a run to the boss.
  npm run bots -- --seconds 540            over real WebSockets, in real time
  npm run bots -- --fast --seeds 5         the same bots on the sim alone, as fast as it goes
  npm run bots -- --duel --seeds 5         a level 8 team that cannot die, against the boss
Options:
  --map ${MAP_IDS.join('|')}
                           the map (default ${DEFAULT_MAP})
  --length test|full       run length (default test)
  --seeds N                how many runs with --fast or --duel (default 3)
  --from N                 the first seed of them (default 1)
  --seconds N              wall time limit of a WebSocket run (default 150)
  --team N                 which four heroes the WebSocket run takes (default 1)
  -h, --help               print this and exit
RUN_SECONDS=60 overrides the run length.`;
if (has('--help') || has('-h')) {
  console.log(USAGE);
  process.exit(0);
}
const seconds = Number(arg('--seconds') ?? 150);
const length = (arg('--length') ?? 'test') as RunLength;
const map = (arg('--map') ?? DEFAULT_MAP) as MapId;
const seeds = Number(arg('--seeds') ?? 3);
const from = Number(arg('--from') ?? 1); // the first seed, so that a batch can be split
const teamSeed = Number(arg('--team') ?? 1); // which four heroes the socket run takes
if (!MAP_IDS.includes(map)) throw new Error(`no map ${map}`);
const failures: string[] = [];

/** Four heroes, a different four for each seed. */
const team = (seed: number) => [0, 1, 2, 3].map((i) => HERO_IDS[(seed * 3 + i) % HERO_IDS.length]);

interface Run {
  levelAtBoss: number | null;
  bossSpawnedAt: number | null;
  bossSeconds: number | null; // arrival to death
  taskAt: (number | null)[]; // when each bot's evolution task was done
  evoAt: (number | null)[]; // when its class weapon evolved
  end: string;
  ticks: number;
  total: number;
  max: number;
  world: World;
}

/** Plays one run on the sim alone, snapshots included, so the tick time is the server's. */
function fastRun(seed: number, duel: boolean): Run {
  const runSeconds = Number(process.env.RUN_SECONDS) || RUN_LENGTHS[length].seconds;
  const world = new World({ seed, runSeconds, map: MAPS[map] });
  team(seed).forEach((hero, i) => world.addPlayer(i + 1, `bot${i + 1}`, hero));
  world.start();
  const brains = world.players.map((_, i) => makeBrain(i));
  if (duel) {
    world.spawning = false;
    world.team.level = 8;
    // Seven random picks each, as a run would have given them by level 8.
    for (const p of world.players) {
      for (let k = 0; k < 7; k++) {
        const choices = rollChoices({ ...p, level: 8 }, 'level', world.rng);
        const c = choices[Math.floor(world.rng() * choices.length)];
        if (c) (world as unknown as { apply: (who: typeof p, what: typeof c) => void }).apply(p, c);
      }
      refreshStats(p);
      p.hp = p.stats.maxHp;
      p.invulnUntil = Infinity;
    }
    world.time = runSeconds - 1 / TICK_HZ;
  }
  const out: Run = { levelAtBoss: null, bossSpawnedAt: null, bossSeconds: null, taskAt: world.players.map(() => null), evoAt: world.players.map(() => null), end: '', ticks: 0, total: 0, max: 0, world };
  let snapOwed = 0;
  const encoders = world.players.map(() => snapshotEncoder());
  // Twice the run is enough for any boss fight, enrage included.
  const limit = (runSeconds * 2 + 400) * TICK_HZ;
  for (let n = 0; n < limit && world.state.kind !== 'won' && world.state.kind !== 'lost'; n++) {
    if (world.state.kind === 'levelup') {
      const round = world.state.round;
      for (const p of world.players) {
        if (!p.choices) continue;
        // Any card, except that nobody passes an evolution by.
        const evolve = p.choices.findIndex((c) => c.t === 'evolve');
        world.choose(p.id, round, evolve >= 0 ? evolve : Math.floor(world.rng() * p.choices.length));
      }
      continue;
    }
    world.players.forEach((p, i) => {
      if (isAlive(p)) world.setInput(p.id, brains[i](world, p));
    });
    const began = performance.now();
    world.step(1 / TICK_HZ);
    snapOwed += SNAP_HZ / TICK_HZ;
    if (snapOwed >= 1) {
      snapOwed -= 1;
      const shared = sharedFrame(world);
      for (const p of world.players) encoders[p.id - 1](snapshotFor(world, p.id, 1, shared, 0, map));
      world.fx = [];
    }
    const took = performance.now() - began;
    out.ticks++;
    out.total += took;
    out.max = Math.max(out.max, took);
    world.players.forEach((p, i) => {
      if (out.taskAt[i] === null && (evoReady(world, p) || evolved(p))) out.taskAt[i] = world.time;
      if (out.evoAt[i] === null && evolved(p)) out.evoAt[i] = world.time;
    });
    if (world.boss && out.bossSpawnedAt === null) {
      out.bossSpawnedAt = world.time;
      out.levelAtBoss = world.team.level;
    }
  }
  if (world.state.kind === 'won' && out.bossSpawnedAt !== null) out.bossSeconds = world.time - out.bossSpawnedAt;
  out.end = world.state.kind === 'lost' ? `lost (${world.state.reason})` : world.state.kind;
  return out;
}

const bossLeft = (world: World) => {
  const b = world.boss;
  if (!b || !world.enemies.alive[b.idx]) return '0%';
  return `${Math.round((world.enemies.hp[b.idx] / world.enemies.maxHp[b.idx]) * 100)}%`;
};

const times = (at: (number | null)[]) => at.map((t) => (t === null ? '-' : t.toFixed(0))).join(' ');

function describe(label: string, run: Run) {
  const q = run.world.questStats;
  console.log(
    `${label}  end ${run.end}, game time ${run.world.time.toFixed(0)} s, level at boss ${run.levelAtBoss ?? '-'}, `
    + `boss ${run.bossSeconds !== null ? `died after ${run.bossSeconds.toFixed(0)} s` : run.bossSpawnedAt !== null ? `alive at ${bossLeft(run.world)} after ${(run.world.time - run.bossSpawnedAt).toFixed(0)} s` : 'not reached'}, `
    + `quests ${q.marked} marked, ${q.started} started, ${q.succeeded} won, ${q.failed} lost, kills ${run.world.team.kills}, `
    + `tick ${(run.total / run.ticks).toFixed(2)} ms (max ${run.max.toFixed(1)}), `
    + `task done at ${times(run.taskAt)}, evolved at ${times(run.evoAt)}`,
  );
  if (run.bossSeconds !== null && run.bossSeconds < BOSS_FLOOR) failures.push(`${label}: boss died in ${run.bossSeconds.toFixed(0)} s`);
  if (run.total / run.ticks >= TICK_BUDGET_MS) failures.push(`${label}: average tick over budget`);
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

/** One line for a batch of runs: wins, boss fights and evolution times. */
function summary(runs: Run[]) {
  const boss = runs.flatMap((r) => (r.bossSeconds !== null ? [r.bossSeconds] : []));
  const done = (of: (r: Run) => (number | null)[]) => runs.flatMap((r) => of(r).filter((t): t is number => t !== null));
  const at = (xs: number[]) => `${xs.length}/${runs.length * 4}${xs.length ? ` at median ${clock(median(xs))}` : ''}`;
  console.log(
    `SUMMARY ${map} ${length}: won ${runs.filter((r) => r.world.state.kind === 'won').length}/${runs.length}, `
    + `reached boss ${runs.filter((r) => r.bossSpawnedAt !== null).length}, `
    + `boss fight ${boss.length ? `${Math.min(...boss).toFixed(0)}/${median(boss).toFixed(0)}/${Math.max(...boss).toFixed(0)} s (min/median/max)` : '-'}, `
    + `task done ${at(done((r) => r.taskAt))}, evolved ${at(done((r) => r.evoAt))}`,
  );
}

function finish() {
  console.log(failures.length ? `FAIL: ${failures.join('; ')}` : 'PASS');
  process.exit(failures.length ? 1 : 0);
}

if (has('--fast') || has('--duel')) {
  const duel = has('--duel');
  console.log(`--- ${duel ? 'boss duel, level 8, the team cannot die' : 'fast runs'}: ${map}, ${length}, ${seeds} seeds ---`);
  const runs: Run[] = [];
  for (let seed = from; seed < from + seeds; seed++) {
    const run = fastRun(seed, duel);
    runs.push(run);
    describe(`seed ${seed} (${team(seed).join(' ')})`, run);
  }
  summary(runs);
  finish();
}

// ---------------------------------------------------------------- over real sockets

process.on('uncaughtException', (e) => {
  console.error('Server crashed:', e);
  process.exit(1);
});

const app = await startApp({ port: 0 });
let bytes = 0;
let bossSpawnedAt = null as number | null;
let bossDiedAt = null as number | null;
let levelAtBoss = 0;
let pings: number[] = [];

function bot(index: number): Promise<() => void> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${app.port}/ws`);
    const send = (m: ClientMsg) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
    const brain = makeBrain(index);
    let you = 0;
    let seq = 0;
    let picked = 0;
    let stopping = false;

    const input = setInterval(() => {
      const world = app.rooms.get('BOTS')?.world;
      const p = world?.players.find((o) => o.id === you);
      if (world && p && isAlive(p)) send({ t: 'in', s: ++seq, ...brain(world, p) });
    }, 1000 / TICK_HZ);

    ws.on('open', () => send({ t: 'join', room: 'BOTS', name: `bot${index + 1}` }));
    ws.on('error', reject);
    ws.on('close', () => {
      clearInterval(input);
      if (!stopping) failures.push(`bot${index + 1} was disconnected`);
    });
    const decode = snapshotDecoder();
    ws.on('message', (raw: Buffer, isBinary: boolean) => {
      const msg = isBinary ? decode(raw) : (JSON.parse(String(raw)) as ServerMsg);
      if (msg.t === 'err') failures.push(msg.msg);
      if (msg.t === 'ping') send({ t: 'pong', n: msg.n });
      if (msg.t === 'joined') {
        you = msg.you;
        send({ t: 'hero', id: team(teamSeed)[index] });
        send({ t: 'ready', v: true });
      }
      if (msg.t === 'lobby' && msg.players.find((p) => p.id === you)?.ready) {
        resolve(() => {
          stopping = true;
          ws.close();
        });
      }
      if (msg.t !== 's') return;
      bytes += raw.length;
      if (index === 0) {
        pings = msg.ps.map((p) => p.pg);
        if (msg.boss && bossSpawnedAt === null) {
          bossSpawnedAt = msg.time;
          levelAtBoss = msg.team.level;
        }
        if (msg.ph === 'won' && bossDiedAt === null) bossDiedAt = msg.time;
      }
      if (msg.lu?.choices && msg.lu.r !== picked) {
        picked = msg.lu.r;
        send({ t: 'choose', r: picked, i: Math.floor(Math.random() * msg.lu.choices.length) });
      }
    });
  });
}

const stop: (() => void)[] = [];
for (let i = 0; i < 4; i++) stop.push(await bot(i));
const room = app.rooms.get('BOTS')!;
room.handle(room.host, { t: 'length', id: length });
room.handle(room.host, { t: 'map', id: map });
room.handle(room.host, { t: 'start' });
if (!room.world) {
  console.log('FAIL: the run did not start');
  process.exit(1);
}

// Stops early once the run is decided.
for (let s = 0; s < seconds; s++) {
  await new Promise((r) => setTimeout(r, 1000));
  const kind = room.world!.state.kind;
  if (kind === 'won' || kind === 'lost') {
    await new Promise((r) => setTimeout(r, 1000));
    break;
  }
}

const world = room.world!;
const average = app.stats.totalMs / Math.max(1, app.stats.ticks);
const q = world.questStats;
const wall = app.stats.ticks / TICK_HZ;
console.log('--- bot soak over WebSockets ---');
console.log(`map, run length     ${map}, ${world.bossAt} s (${length})`);
console.log(`heroes              ${team(teamSeed).join(', ')}`);
console.log(`wall time           ${wall.toFixed(0)} s of ${seconds} allowed`);
console.log(`ping per bot        ${pings.join(', ')} ms`);
console.log(`game time           ${world.time.toFixed(1)} s`);
console.log(`server ticks        ${app.stats.ticks}`);
console.log(`average tick        ${average.toFixed(3)} ms (budget ${TICK_BUDGET_MS})`);
console.log(`slowest tick        ${app.stats.maxMs.toFixed(3)} ms`);
console.log(`boss reached        ${bossSpawnedAt === null ? 'no' : `yes, at ${bossSpawnedAt.toFixed(1)} s, team level ${levelAtBoss}`}`);
const bossTime = bossDiedAt !== null && bossSpawnedAt !== null ? bossDiedAt - bossSpawnedAt : null;
console.log(`boss time to die    ${bossTime !== null ? `${bossTime.toFixed(1)} s` : `not killed, ${bossLeft(world)} health left`}`);
console.log(`final state         ${world.state.kind}${world.state.kind === 'lost' ? ` (${world.state.reason})` : ''}`);
console.log(`quests              ${q.marked} marked, ${q.started} started, ${q.succeeded} won, ${q.failed} lost`);
console.log(`kills               ${world.team.kills}`);
console.log(`snapshot traffic    ${(bytes / 4 / Math.max(1, wall) / 1024).toFixed(1)} KB/s per player before compression`);

if (bossSpawnedAt === null) failures.push('the run did not reach the boss');
if (bossTime !== null && bossTime < BOSS_FLOOR) failures.push('the boss died too fast');
if (average >= TICK_BUDGET_MS) failures.push('average tick over budget');

for (const s of stop) s();
app.close();
finish();
