// One room: its members, its lobby and its world. Talks to members through a send callback,
// so it runs the same with sockets or in a test.
import { randomUUID } from 'node:crypto';
import { DEFAULT_RUN_LENGTH, MAX_PLAYERS, RUN_LENGTHS, type Difficulty, type RunLength } from '../shared/data/rules';
import type { ClientMsg, LobbyPlayer, PayoutParts, ServerMsg } from '../shared/protocol';
import { HERO_IDS } from '../shared/data/heroIds';
import { DEFAULT_MAP, MAPS, type MapId } from '../shared/data/map';
import type { HeroId } from '../shared/types';
import { snapshotEncoder } from '../shared/wire';
import { PingTracker, SLOW_PING_MS } from './ping';
import { ProfileStore } from './profiles';
import { payoutFor, leftTooEarly } from './sim/payout';
import { sharedFrame, snapshotFor } from './snapshot';
import { World } from './sim/world';

export interface Member {
  id: number;
  name: string;
  hero: HeroId;
  ready: boolean;
  send: Send;
  /** True while the link is backed up. A snapshot is then not built at all. */
  busy: () => boolean;
  encode: ReturnType<typeof snapshotEncoder>;
  ping: PingTracker;
  pid: string; // profile id, '' for none
  seat: string; // this member's reconnect token. Two tabs can share a pid, never a seat
  away: number;
  payout: ServerMsg | null;
  inFlight: number[];
  hasAck: boolean;
  lastSnapAt: number;
}

/** How long a seat is held for a player who dropped mid run. */
export const REJOIN_SECONDS = 60;
/** A player who refreshed the page is safe this long while it loads. */
const REJOIN_SAFE_SECONDS = 5;

export type Send = (data: string | Uint8Array) => void;

export class Room {
  members = new Map<number, Member>();
  host = 0;
  world: World | null = null;
  length: RunLength = DEFAULT_RUN_LENGTH;
  map: MapId = DEFAULT_MAP;
  difficulty: Difficulty = 'story';
  private nextId = 1;
  private paid = new Set<string>(); // profile ids paid for this run

  /** `fixedSeconds` is the RUN_SECONDS override. It beats the host's choice. */
  constructor(readonly code: string, private readonly fixedSeconds = 0, private readonly profiles = new ProfileStore()) {}

  get runSeconds() {
    return this.fixedSeconds || RUN_LENGTHS[this.length].seconds;
  }

  join(name: string, send: Send, busy = () => false, pid = '', token = ''): Member | string {
    if (this.world) {
      const held = this.seatOf(pid, token);
      if (held) return this.rejoin(held, send, busy);
      return 'That run has already started';
    }
    if (this.members.size >= MAX_PLAYERS) return 'That room is full';
    const member: Member = {
      id: this.nextId++, name, hero: 'pella', ready: false, send, busy, encode: snapshotEncoder(), ping: new PingTracker(),
      pid, seat: randomUUID(), away: 0, payout: null, inFlight: [], hasAck: false, lastSnapAt: 0,
    };
    // Give each newcomer a hero nobody has picked yet.
    const taken = new Set([...this.members.values()].map((m) => m.hero));
    member.hero = HERO_IDS.find((h) => !taken.has(h) && this.profiles.mayPick(pid, h)) ?? 'pella';
    this.members.set(member.id, member);
    this.host ||= member.id;
    this.sendJoined(member);
    this.sendTo(member, { t: 'ping', n: member.ping.send(performance.now()) });
    this.sendLobby();
    return member;
  }

  /**
   * The seat a returning player takes. The token names it. Without one, a profile gets its seat
   * back only when it holds exactly one, so a second tab cannot take the other tab's hero.
   */
  private seatOf(pid: string, token: string) {
    if (!pid) return undefined;
    const mine = [...this.members.values()].filter((m) => m.pid === pid);
    if (token) return mine.find((m) => m.seat === token);
    return mine.length === 1 ? mine[0] : undefined;
  }

  private sendJoined(member: Member) {
    const aim = this.world?.players.find((p) => p.id === member.id)?.aimMode;
    this.sendTo(member, { t: 'joined', you: member.id, room: this.code, seat: member.seat, ...(aim ? { aim } : {}) });
  }

  private rejoin(member: Member, send: Send, busy: () => boolean): Member {
    const paused = [...this.members.values()].every((m) => m.away > 0);
    Object.assign(member, { send, busy, away: 0, encode: snapshotEncoder(), ping: new PingTracker(), inFlight: [], hasAck: false, lastSnapAt: 0 });
    const player = this.world?.players.find((p) => p.id === member.id);
    if (player) {
      player.away = false;
      player.invulnUntil = Math.max(player.invulnUntil, this.world!.time + REJOIN_SAFE_SECONDS);
    }
    // Nobody was watching, so the run waited. Count back in.
    if (paused) this.world?.countIn();
    this.sendJoined(member);
    this.sendTo(member, { t: 'ping', n: member.ping.send(performance.now()) });
    this.sendLobby();
    if (member.payout && this.paid.has(member.pid)) member.send(JSON.stringify(member.payout));
    return member;
  }

  /**
   * The connection dropped. Mid run, a player with a profile id keeps the seat for a while.
   * `send` names the connection, so a stale one cannot unseat the player who took over.
   */
  disconnect(id: number, send: Send) {
    const member = this.members.get(id);
    if (!member || member.send !== send) return;
    if (!this.world || !member.pid) return this.leave(id);
    member.away = REJOIN_SECONDS;
    member.send = () => {};
    const player = this.world.players.find((p) => p.id === id);
    if (player) {
      player.away = true;
      player.queued = 0;
      player.input = { ...player.input, mx: 0, my: 0, k: 0, u: false };
      player.invulnUntil = Math.max(player.invulnUntil, this.world.time + REJOIN_SAFE_SECONDS);
    }
    if (this.host === id) this.host = [...this.members.values()].find((m) => !m.away)?.id ?? id;
    this.sendLobby();
  }

  /** Gone for good: paid for the run so far and taken out of it. */
  leave(id: number) {
    const member = this.members.get(id);
    if (!member) return;
    this.pay(member, true);
    this.members.delete(id);
    if (this.host === id) this.host = [...this.members.values()].find((m) => !m.away)?.id ?? this.members.keys().next().value ?? 0;
    this.world?.removePlayer(id);
    this.sendLobby();
  }

  /** Pays a member's profile for this run, once. */
  private pay(member: Member, leaving = false) {
    const world = this.world;
    const player = world?.players.find((p) => p.id === member.id);
    if (!world || !player || !member.pid || this.paid.has(member.pid)) return;
    this.paid.add(member.pid);
    const over = world.state.kind === 'won' || world.state.kind === 'lost';
    const nothing = leaving && !over && leftTooEarly(world);
    const run = payoutFor(world, player.ranks.gold_gain ?? 0);
    const parts = nothing ? Object.fromEntries(Object.keys(run.parts).map((k) => [k, 0])) as unknown as PayoutParts : run.parts;
    const earned = nothing ? 0 : run.total;
    const { gold, starter } = this.profiles.pay(member.pid, earned);
    member.payout = { t: 'payout', parts, total: earned + starter, gold, unlocked: [], ...(starter ? { starter } : {}) };
    this.sendTo(member, member.payout);
  }

  handle(id: number, msg: ClientMsg) {
    const member = this.members.get(id);
    if (!member) return;
    switch (msg.t) {
      case 'hero':
        if (this.world) return;
        // A locked hero is not taken. The lobby message puts the client back on the real one.
        if (this.profiles.mayPick(member.pid, msg.id)) member.hero = msg.id;
        this.sendLobby();
        break;
      case 'ready':
        if (this.world) return;
        member.ready = msg.v;
        this.sendLobby();
        break;
      case 'length':
        if (this.world || id !== this.host) return;
        this.length = msg.id;
        this.sendLobby();
        break;
      case 'map':
        if (this.world || id !== this.host) return;
        this.map = msg.id;
        this.sendLobby();
        break;
      case 'difficulty':
        if (this.world || id !== this.host) return;
        this.difficulty = msg.id;
        this.sendLobby();
        break;
      case 'pong':
        member.ping.reply(msg.n, performance.now());
        break;
      case 'ack':
        member.hasAck = true;
        while (member.inFlight.length && member.inFlight[0] <= msg.st) member.inFlight.shift();
        break;
      case 'start':
        this.start(id);
        break;
      case 'in':
        this.world?.setInput(id, msg);
        break;
      case 'vote':
        this.world?.vote(id, msg.v);
        break;
      case 'choose':
        this.world?.choose(id, msg.r, msg.i);
        break;
      case 'reroll':
        this.world?.reroll(id, msg.r);
        break;
      case 'leave':
        this.leave(id);
        break;
      case 'again': {
        const phase = this.world?.state.kind;
        if (id !== this.host || (phase !== 'won' && phase !== 'lost')) return;
        // Seats still waiting are let go: there is no run left to come back to.
        for (const m of [...this.members.values()]) if (m.away) this.members.delete(m.id);
        this.world = null;
        for (const m of this.members.values()) m.ready = false;
        this.sendLobby();
        break;
      }
      // The shop works outside rooms, the server answers it before a message gets here.
      case 'join':
      case 'profile':
      case 'buy':
      case 'refund':
      case 'unlock':
        break;
    }
  }

  private start(id: number) {
    if (this.world || id !== this.host) return;
    if ([...this.members.values()].some((m) => m.id !== this.host && !m.ready)) return;
    this.world = new World({ seed: Math.floor(Math.random() * 2 ** 31), runSeconds: this.runSeconds, map: MAPS[this.map], difficulty: this.difficulty });
    this.paid.clear();
    for (const m of this.members.values()) {
      this.world.addPlayer(m.id, m.name, m.hero, this.profiles.ranks(m.pid));
      m.encode = snapshotEncoder();
      m.payout = null;
      m.inFlight = [];
      m.lastSnapAt = 0;
    }
    this.world.start();
    this.sendLobby();
  }

  step(dt: number) {
    const world = this.world;
    if (!world) return;
    const members = [...this.members.values()];
    // With nobody connected the run waits for them.
    if (members.some((m) => !m.away)) world.step(dt);
    if (world.state.kind === 'won' || world.state.kind === 'lost') for (const m of members) this.pay(m);
    for (const m of members) {
      // A paused team is waiting, so a dropped player's seat waits with it.
      if (!m.away || world.pause.paused) continue;
      m.away -= dt;
      if (m.away <= 0) this.leave(m.id);
    }
  }

  sendPings(now: number) {
    for (const m of this.members.values()) this.sendTo(m, { t: 'ping', n: m.ping.send(now) });
  }

  sendSnapshots(serverMs: number, now = performance.now()) {
    const world = this.world;
    if (!world) return;
    const shared = sharedFrame(world, new Map([...this.members.values()].map((m) => [m.id, m.ping.ms])));
    for (const m of this.members.values()) {
      const rtt = m.ping.ms > 0 ? m.ping.ms : 100;
      // Keep the in-flight window tight and shrink it under congestion so Wi-Fi/proxy queues drain instead of ballooning.
      const window = rtt > 220 ? 2 : 5;
      const slowPace = rtt > SLOW_PING_MS && m.lastSnapAt > 0 && now - m.lastSnapAt < 90;
      const backedUp = m.hasAck && m.inFlight.length >= window && now - m.lastSnapAt < 1500;
      if (m.busy() || slowPace || backedUp) continue;
      m.send(m.encode(snapshotFor(world, m.id, this.host, shared, serverMs, this.map)));
      m.lastSnapAt = now;
      m.inFlight.push(serverMs);
      if (!m.hasAck && m.inFlight.length > 8) m.inFlight.shift();
    }
    world.fx = [];
  }

  private sendLobby() {
    const players: LobbyPlayer[] = [...this.members.values()].map(({ id, name, hero, ready, away }) => ({ id, name, hero, ready, away: away > 0 }));
    const msg: ServerMsg = {
      t: 'lobby', host: this.host, players, running: this.world !== null,
      length: this.length, seconds: this.runSeconds, fixed: this.fixedSeconds > 0, map: this.map, difficulty: this.difficulty,
    };
    for (const m of this.members.values()) this.sendTo(m, msg);
  }

  private sendTo(m: Member, msg: ServerMsg) {
    m.send(JSON.stringify(msg));
  }
}
