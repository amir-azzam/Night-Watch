// One room: its members, its lobby and its world. Talks to members through a send callback,
// so it runs the same with sockets or in a test.
import { DEFAULT_RUN_LENGTH, MAX_PLAYERS, RUN_LENGTHS, type RunLength } from '../shared/data/rules';
import type { ClientMsg, LobbyPlayer, ServerMsg } from '../shared/protocol';
import { HERO_IDS } from '../shared/data/heroIds';
import { DEFAULT_MAP, MAPS, type MapId } from '../shared/data/map';
import type { HeroId } from '../shared/types';
import { snapshotEncoder } from '../shared/wire';
import { PingTracker } from './ping';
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
}

export type Send = (data: string | Uint8Array) => void;

export class Room {
  members = new Map<number, Member>();
  host = 0;
  world: World | null = null;
  length: RunLength = DEFAULT_RUN_LENGTH;
  map: MapId = DEFAULT_MAP;
  private nextId = 1;

  /** `fixedSeconds` is the RUN_SECONDS override. It beats the host's choice. */
  constructor(readonly code: string, private readonly fixedSeconds = 0) {}

  get runSeconds() {
    return this.fixedSeconds || RUN_LENGTHS[this.length].seconds;
  }

  join(name: string, send: Send, busy = () => false): Member | string {
    if (this.world) return 'That run has already started';
    if (this.members.size >= MAX_PLAYERS) return 'That room is full';
    const member: Member = {
      id: this.nextId++, name, hero: 'pella', ready: false, send, busy, encode: snapshotEncoder(), ping: new PingTracker(),
    };
    // Give each newcomer a hero nobody has picked yet.
    const taken = new Set([...this.members.values()].map((m) => m.hero));
    member.hero = HERO_IDS.find((h) => !taken.has(h)) ?? 'pella';
    this.members.set(member.id, member);
    this.host ||= member.id;
    this.sendTo(member, { t: 'joined', you: member.id, room: this.code });
    this.sendLobby();
    return member;
  }

  leave(id: number) {
    if (!this.members.delete(id)) return;
    if (this.host === id) this.host = this.members.keys().next().value ?? 0;
    this.world?.removePlayer(id);
    this.sendLobby();
  }

  handle(id: number, msg: ClientMsg) {
    const member = this.members.get(id);
    if (!member) return;
    switch (msg.t) {
      case 'hero':
        if (this.world) return;
        member.hero = msg.id;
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
      case 'pong':
        member.ping.reply(msg.n, performance.now());
        break;
      case 'start':
        this.start(id);
        break;
      case 'in':
        this.world?.setInput(id, msg);
        break;
      case 'choose':
        this.world?.choose(id, msg.r, msg.i);
        break;
      case 'again': {
        const phase = this.world?.state.kind;
        if (id !== this.host || (phase !== 'won' && phase !== 'lost')) return;
        this.world = null;
        for (const m of this.members.values()) m.ready = false;
        this.sendLobby();
        break;
      }
      case 'join':
        break;
    }
  }

  private start(id: number) {
    if (this.world || id !== this.host) return;
    if ([...this.members.values()].some((m) => m.id !== this.host && !m.ready)) return;
    this.world = new World({ seed: Math.floor(Math.random() * 2 ** 31), runSeconds: this.runSeconds, map: MAPS[this.map] });
    for (const m of this.members.values()) {
      this.world.addPlayer(m.id, m.name, m.hero);
      m.encode = snapshotEncoder();
    }
    this.world.start();
    this.sendLobby();
  }

  step(dt: number) {
    this.world?.step(dt);
  }

  sendPings(now: number) {
    for (const m of this.members.values()) this.sendTo(m, { t: 'ping', n: m.ping.send(now) });
  }

  sendSnapshots(serverMs: number) {
    const world = this.world;
    if (!world) return;
    const shared = sharedFrame(world, new Map([...this.members.values()].map((m) => [m.id, m.ping.ms])));
    for (const m of this.members.values()) {
      if (!m.busy()) m.send(m.encode(snapshotFor(world, m.id, this.host, shared, serverMs, this.map)));
    }
    world.fx = [];
  }

  private sendLobby() {
    const players: LobbyPlayer[] = [...this.members.values()].map(({ id, name, hero, ready }) => ({ id, name, hero, ready, away: false }));
    const msg: ServerMsg = {
      t: 'lobby', host: this.host, players, running: this.world !== null,
      length: this.length, seconds: this.runSeconds, fixed: this.fixedSeconds > 0, map: this.map,
    };
    for (const m of this.members.values()) this.sendTo(m, msg);
  }

  private sendTo(m: Member, msg: ServerMsg) {
    m.send(JSON.stringify(msg));
  }
}
