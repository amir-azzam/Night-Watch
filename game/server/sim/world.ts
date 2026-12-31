// The whole run. Pure: no sockets, no clocks, no Math.random. The room drives step().
import { PASSIVES } from '../../shared/data/passives';
import { ITEMS, ITEM_DROPS, SHOP, type StatOp } from '../../shared/data/design';
import { DEFAULT_MAP, MAPS, type EventZone, type MapDef } from '../../shared/data/map';
import { BOON_TABLE, cardKey } from '../../shared/data/cards';
import {
  CARDS_PER_PICK, CARD_HISTORY, COUNTDOWN_SECONDS, FULL_RUN_SECONDS, PICK_SECONDS, cardsForPick, type Difficulty,
} from '../../shared/data/rules';
import { signatureOf } from '../../shared/data/weapons';
import type { Fx } from '../../shared/protocol';
import type { Choice, HeroId, ItemId, PickSource, RunState, Team } from '../../shared/types';
import { updateAbilities } from './abilities';
import { rollItems, slotsOf, updateProcs } from './builds';
import { evoReady } from './evolution';
import { updateChest, type Chest } from './loot';
import { updateMapQuest, type MapQuest } from './mapQuest';
import { payoutFor } from './payout';
import { spawnBoss, updateBoss, type BossState } from './boss';
import { updateEffects, type Projectile, type Telegraph, type Zone } from './effects';
import { updateEnemies } from './enemies';
import { updateQuest, updateQuestSchedule, type Quest, type QuestResult, type QuestStats } from './quests';
import { EnemyPool, CAPACITY } from './enemyPool';
import { isCore, rollChoices } from './levelup';
import { updatePickups, type Pickup } from './pickups';
import { callVote, newPause, updatePause, type PauseState } from './pause';
import {
  isAlive, movePlayer, newPlayer, newWeapon, refreshStats, risingAlone, updateLife, type Input, type Player,
} from './players';
import { FlowField } from './nav';
import { SpatialHash } from './spatialHash';
import { updateSpawns } from './spawner';
import { transition } from './state';
import { updateWeapons } from './weapons';

export interface WorldOptions {
  seed?: number;
  runSeconds?: number;
  map?: MapDef;
  difficulty?: Difficulty;
}

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class World {
  state: RunState = { kind: 'lobby' };
  readonly pause: PauseState = newPause();
  time = 0;
  tick = 0;
  readonly bossAt: number;
  readonly map: MapDef;
  readonly difficulty: Difficulty;
  readonly rng: () => number;
  /** Team size when the run started. Scaling stays put when someone leaves. */
  playerCount = 1;
  players: Player[] = [];
  team: Team = { xp: 0, level: 1, gold: 0, kills: 0 };
  readonly enemies = new EnemyPool();
  readonly hash = new SpatialHash(CAPACITY);
  boss: BossState | null = null;
  projectiles: Projectile[] = [];
  zones: Zone[] = [];
  telegraphs: Telegraph[] = [];
  timers: { at: number; run: () => void }[] = [];
  pickups: Pickup[] = [];
  fx: Fx[] = []; // drained by whoever sends snapshots
  spawning = true; // tests turn waves off to set up a scene by hand
  waveDebt = 0;
  groups = 0; // wave groups spawned
  scheduled = 0; // wave zombies the schedule has asked for
  brutes = 0; // brutes spawned from the timetable
  xpGathered = 0;
  podIn = 20;
  vacuumUntil = 0;
  vacuumTo = 0;
  pickQueue: PickSource[] = [];
  quest: Quest | null = null;
  questResult: QuestResult | null = null;
  mapQuest: MapQuest | null = null;
  chest: Chest | null = null;
  chestIndex = 0;
  brutesWithoutItem = 0;
  goldPickups = 0;
  dodgeScale = 1; // the map quest's reward, on every dodge cooldown
  mortarIn: number | null = null; // seconds to the next shell, once the camp's quest is done
  dropIndex = 0;
  readonly usedCrates = new Set<EventZone>();
  readonly questStats: QuestStats = { marked: 0, started: 0, succeeded: 0, failed: 0 };
  readonly fields = new Map<number, FlowField>(); // the way to each player
  private round = 0;
  private nextId = 1;

  constructor(opts: WorldOptions = {}) {
    this.rng = mulberry32(opts.seed ?? 1);
    this.bossAt = opts.runSeconds ?? FULL_RUN_SECONDS;
    this.map = opts.map ?? MAPS[DEFAULT_MAP];
    this.difficulty = opts.difficulty ?? 'story';
  }

  newId() {
    return this.nextId++;
  }

  /** Players join before start(). `id` must be positive and unique. `ranks` are their shop upgrades. */
  addPlayer(id: number, name: string, hero: HeroId, ranks: Record<string, number> = {}): Player {
    const n = this.players.length;
    const { x, y } = this.map.spawn;
    const p = newPlayer(id, name, hero, x + (n % 2 ? 90 : -90), y + (n > 1 ? 90 : -90));
    // Player colours follow the order of joining the run and do not move when someone leaves.
    p.slot = n;
    applyShop(p, ranks);
    this.players.push(p);
    this.playerCount = this.players.length;
    this.fields.set(id, new FlowField());
    return p;
  }

  removePlayer(id: number) {
    this.players = this.players.filter((p) => p.id !== id);
    this.finishPicksIfDone();
  }

  start() {
    this.playerCount = Math.min(4, Math.max(1, this.players.length));
    this.state = transition(this.state, { type: 'start' });
  }

  /** A short countdown before play goes on. */
  countIn() {
    if (!this.fighting()) return;
    const resume = this.state.kind as 'running' | 'boss';
    this.state = { kind: 'countdown', resume, timeLeft: COUNTDOWN_SECONDS };
  }

  setInput(id: number, input: Input) {
    const p = this.players.find((o) => o.id === id);
    if (!p) return;
    // A key pressed while the run stands still is dropped, not saved up.
    if (!this.pause.paused) p.queued |= input.k;
    p.input = input;
    p.aimMode = input.am;
    if (input.am === 'manual') {
      p.aim = Math.atan2(input.ay - p.y, input.ax - p.x);
      p.aimDist = Math.hypot(input.ax - p.x, input.ay - p.y);
    }
  }

  /** A yes or no on pausing, or on resuming while paused. A yes with no vote open calls one. */
  vote(id: number, yes: boolean) {
    callVote(this, id, yes);
  }

  choose(id: number, round: number, index: number) {
    if (this.pause.paused || this.state.kind !== 'levelup' || this.state.round !== round) return;
    const p = this.players.find((o) => o.id === id);
    const choice = p?.choices?.[index];
    if (!p || !choice) return;
    this.apply(p, choice);
    p.choices = null;
    this.finishPicksIfDone();
  }

  /** New cards: replaces every card of the open pick but the evolution card. */
  reroll(id: number, round: number) {
    if (this.pause.paused || this.state.kind !== 'levelup' || this.state.round !== round) return;
    const p = this.players.find((o) => o.id === id);
    if (!p?.choices || p.rerolls <= 0) return;
    const { source } = this.state;
    const old = p.choices;
    const next = this.roll(p, source, [old.filter((c) => c.t !== 'evolve').map(cardKey)]);
    if (!next.length) return;
    p.rerolls--;
    p.choices = next;
    // The cards thrown back count as shown, like the new ones.
    if (source === 'level' && p.recent.length) p.recent[p.recent.length - 1] = [...old, ...next].map(cardKey);
  }

  private apply(p: Player, c: Choice) {
    switch (c.t) {
      case 'weapon': {
        const owned = p.weapons.find((w) => w.id === c.id);
        if (owned) owned.level = c.level;
        else p.weapons.push(newWeapon(c.id));
        break;
      }
      case 'evolve': {
        const w = p.weapons.find((o) => o.id === c.id);
        if (!w || w.evolved) break;
        Object.assign(w, { evolved: true, cd: 0, orbitLeft: 0 });
        break;
      }
      case 'passive': {
        if (!(c.id in PASSIVES)) break;
        const owned = p.passives.find((o) => o.id === c.id);
        if (owned) owned.stacks = c.stacks;
        else p.passives.push({ id: c.id, stacks: c.stacks });
        refreshStats(p);
        break;
      }
      case 'boon': {
        if (!(c.id in BOON_TABLE)) break;
        const owned = p.boons.find((o) => o.id === c.id);
        if (owned) owned.stacks = c.stacks;
        else p.boons.push({ id: c.id, stacks: c.stacks });
        if (c.id === 'spare_plan') p.rerolls++;
        if (c.id === 'rising_power') p.until.rising = this.time;
        if (c.id === 'set_piece') {
          const [item] = rollItems(p, this.rng);
          if (item) this.giveItem(p, item);
        }
        refreshStats(p);
        break;
      }
      case 'item':
        this.giveItem(p, c.id);
    }
  }

  /** One of each, up to the slots. Returns whether it was taken. */
  giveItem(p: Player, id: ItemId): boolean {
    if (!(id in ITEMS) || p.items.includes(id) || p.items.length >= slotsOf(p)) return false;
    p.items.push(id);
    refreshStats(p);
    return true;
  }

  /** The cards one player is shown for a pick. `also` counts as shown too. */
  private roll(p: Player, source: PickSource, also: string[][] = []): Choice[] {
    if (source === 'item') {
      const items = rollItems(p, this.rng);
      if (items.length) return items.map((id) => ({ t: 'item', id }));
      source = 'card'; // every slot is full: a normal pick instead
    }
    const build = {
      weapons: p.weapons, passives: p.passives, boons: p.boons, items: p.items,
      level: this.team.level, boss: this.boss !== null, players: this.playerCount,
      evolution: evoReady(this, p) ? signatureOf(p.hero) : undefined,
      hero: p.hero, runShare: this.time / this.bossAt, activeSets: p.sets.size, freeItemSlots: slotsOf(p) - p.items.length,
    };
    const count = source === 'card' ? CARDS_PER_PICK : cardsForPick(this.time, this.bossAt);
    const recent = [...p.recent, ...also];
    const choices = rollChoices(build, source, this.rng, recent, count);
    // Now and then one card of a normal pick is a build item.
    const normal = source === 'card' || (source === 'level' && count === CARDS_PER_PICK);
    if (normal && this.rng() < ITEM_DROPS.sources[3].chance) {
      const items = rollItems(p, this.rng).filter((id) => !recent.flat().includes(`item:${id}`));
      // The one weapon or passive card of a pick keeps its place.
      const cores = choices.filter(isCore).length;
      const slots = choices.flatMap((c, i) => (c.t === 'evolve' || (cores === 1 && isCore(c)) ? [] : [i]));
      if (items.length && slots.length) {
        choices[slots[Math.floor(this.rng() * slots.length)]] = { t: 'item', id: items[Math.floor(this.rng() * items.length)] };
      }
    }
    return choices;
  }

  /** Opens the next queued pick, from the run itself or from the pick before. */
  private openPick() {
    let source = this.pickQueue.shift();
    // An item drop gives every living player their own pick. With nobody standing it is lost.
    while (source === 'item' && !this.players.some(isAlive)) source = this.pickQueue.shift();
    if (!source || this.players.length === 0) return;
    const next = transition(this.state, { type: 'pickNeeded', source, timeLeft: PICK_SECONDS, round: ++this.round });
    if (next === this.state) return;
    this.state = next;
    for (const p of this.players) {
      if (source === 'item' && !isAlive(p)) continue;
      p.choices = this.roll(p, source);
      // Only level ups move the history on. Access Cards respect it without adding to it.
      if (source === 'level') p.recent = [...p.recent, p.choices.map(cardKey)].slice(-CARD_HISTORY);
    }
  }

  private finishPicksIfDone() {
    if (this.state.kind !== 'levelup') return;
    // Away players can still pick while someone else is choosing. After that they get the first card.
    // With nobody connected the pick waits.
    if (this.players.some((p) => p.choices && !p.away)) return;
    if (this.players.some((p) => !p.away)) {
      for (const p of this.players) {
        if (p.choices) this.apply(p, p.choices[0]);
        p.choices = null;
      }
    } else if (this.players.some((p) => p.choices)) return;
    if (this.pickQueue.length && this.players.length) this.openPick();
    // openPick can find nothing it is able to open.
    if (this.state.kind === 'levelup' && !this.players.some((p) => p.choices)) {
      this.state = transition(this.state, { type: 'picksDone', countdown: COUNTDOWN_SECONDS });
    }
  }

  step(dt: number) {
    // Paused: nothing below runs, so no timer, spawn, cooldown or boss moves on.
    if (updatePause(this, dt)) return;
    const s = this.state;
    if (s.kind === 'levelup') {
      // Paused. Only the pick timer runs.
      s.timeLeft -= dt;
      if (s.timeLeft <= 0) {
        for (const p of this.players) {
          if (p.choices) this.apply(p, p.choices[0]);
          p.choices = null;
        }
      }
      this.finishPicksIfDone();
      return;
    }
    if (s.kind === 'countdown') {
      s.timeLeft -= dt;
      if (s.timeLeft <= 1e-9) this.state = transition(s, { type: 'countdownDone' });
      return;
    }
    if (s.kind !== 'running' && s.kind !== 'boss') return;

    this.time += dt;
    this.tick++;
    if (s.kind === 'running' && this.time >= this.bossAt) {
      this.state = transition(this.state, { type: 'bossTime' });
      spawnBoss(this);
    }

    if (this.spawning) updateQuestSchedule(this);
    this.updateFields();

    for (const p of this.players) {
      movePlayer(this, p, dt);
      updateLife(this, p, dt);
      if (p.hasteBonus && this.time >= p.hasteUntil) {
        p.hasteBonus = 0;
        refreshStats(p);
      }
      if (p.shield && this.time >= p.shieldUntil) p.shield = 0;
      if (isAlive(p) && p.stats.regen) p.hp = Math.min(p.stats.maxHp, p.hp + p.stats.regen * dt);
      updateProcs(this, p, dt);
    }

    if (this.spawning) updateSpawns(this, dt);
    this.rehash();
    updateEnemies(this, dt);
    this.rehash();
    for (const p of this.players) {
      if (!isAlive(p)) { p.queued = 0; continue; }
      updateWeapons(this, p, dt);
      updateAbilities(this, p, dt);
    }
    updateEffects(this, dt);
    updateBoss(this, dt);
    updateQuest(this, dt);
    updateMapQuest(this, dt);
    updateChest(this, dt);
    updatePickups(this, dt);
    this.enemies.flush();

    // The boss can die or the nova can go off above, which ends the run.
    if (this.fighting() && this.players.length > 0 && !this.players.some((p) => isAlive(p) || risingAlone(p))) {
      this.state = transition(this.state, { type: 'wiped' });
    }
    // Gold is what the run would pay if it ended now.
    this.team.gold = payoutFor(this).total;
    if (this.fighting()) this.openPick();
  }

  /** Refresh one player's flow field each step, and any that has never been built. */
  private updateFields() {
    for (const [n, p] of this.players.entries()) {
      const field = this.fields.get(p.id)!;
      if (field.goal < 0 || this.tick % this.players.length === n) field.build(this.map, p.x, p.y);
    }
  }

  private fighting() {
    return this.state.kind === 'running' || this.state.kind === 'boss';
  }

  /** Rebuild the spatial hash. The boss is left out because it is larger than a cell. */
  rehash() {
    const { alive, x, y, high } = this.enemies;
    const bossSlot = this.boss?.idx ?? -1;
    this.hash.rebuild(high, (i) => alive[i] === 1 && i !== bossSlot, x, y);
  }
}

/** The shop upgrades a player brought. Ranks add up: five of +2% are +10%. */
function applyShop(p: Player, ranks: Record<string, number>) {
  const ops: StatOp[] = [];
  for (const u of SHOP.upgrades) {
    const n = Math.min(u.ranks, ranks[u.id] ?? 0);
    if (!n || !u.perRank || u.perRank.stat === 'gold') continue;
    const { stat, op, value } = u.perRank;
    ops.push({ stat, op, value: op === 'mul' ? 1 + (value - 1) * n : value * n });
  }
  p.ranks = { ...ranks };
  p.bonus = ops;
  p.revives = ranks.extra_revive ?? 0;
  p.rerolls = ranks.reroll ?? 0;
  refreshStats(p);
  p.hp = p.stats.maxHp;
}
