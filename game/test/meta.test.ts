import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HEROES } from '../shared/data/heroes';
import type { ServerMsg, Snapshot } from '../shared/protocol';
import { snapshotDecoder } from '../shared/wire';
import { ProfileStore } from '../server/profiles';
import { REJOIN_SECONDS, Room } from '../server/room';
import { payoutFor } from '../server/sim/payout';
import { arena } from './helpers';

const PID = 'test-profile-0000001';
const DT = 1 / 30;

function client(room: Room, name: string, pid = '') {
  const got: ServerMsg[] = [];
  let decode = snapshotDecoder();
  const send = (data: string | Uint8Array) => got.push(typeof data === 'string' ? JSON.parse(data) : decode(data));
  const member = room.join(name, send, () => false, pid);
  if (typeof member === 'string') throw new Error(member);
  return {
    id: member.id, got, send,
    of: <T extends ServerMsg['t']>(t: T) => got.filter((m): m is Extract<ServerMsg, { t: T }> => m.t === t),
    /** A new connection has its own decoder. */
    fresh: () => { decode = snapshotDecoder(); },
  };
}

const rich = (gold: number) => {
  const profiles = new ProfileStore();
  profiles.pay(PID, gold);
  return profiles;
};

describe('shop', () => {
  let dir: string;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'profiles-')); });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('refuses a purchase with too little gold', () => {
    const profiles = rich(79);
    expect(profiles.buy(PID, 'max_hp')).toBe('Not enough gold');
    expect(profiles.view(PID)).toMatchObject({ gold: 79, ranks: {} });
    expect(profiles.buy(PID, 'nothing')).toBe('No such upgrade');
  });

  it('charges each rank its price and stops at the last one', () => {
    const profiles = rich(2000);
    expect(profiles.buy(PID, 'max_hp')).toBeNull();
    expect(profiles.buy(PID, 'max_hp')).toBeNull();
    expect(profiles.view(PID)).toMatchObject({ gold: 2000 - 80 - 160, ranks: { max_hp: 2 } });
    expect(profiles.buy(PID, 'reroll')).toBeNull();
    expect(profiles.buy(PID, 'reroll')).toBe('Already at the last rank');
  });

  it('gives all upgrade gold back and keeps the unlocked heroes', () => {
    const profiles = rich(1000);
    profiles.unlock(PID, 'ombru');
    profiles.buy(PID, 'damage');
    profiles.buy(PID, 'damage');
    profiles.refund(PID);
    expect(profiles.view(PID)).toMatchObject({ gold: 700, ranks: {} });
    expect(profiles.view(PID).unlocked).toContain('ombru');
  });

  it('saves to a file and reads it back', () => {
    const path = join(dir, 'data', 'profiles.json');
    const first = new ProfileStore(path);
    first.pay(PID, 500);
    first.unlock(PID, 'tullo');
    first.buy(PID, 'max_hp');
    expect(new ProfileStore(path).view(PID)).toEqual(first.view(PID));
  });

  it('skips writing to disk on zero-gold payouts', () => {
    const path = join(dir, 'data', 'zero.json');
    const store = new ProfileStore(path);
    expect(store.pay(PID, 0)).toEqual({ gold: 0, starter: 0 });
    expect(existsSync(path)).toBe(false);
  });

  it('sets an unreadable file aside instead of writing over it', () => {
    const path = join(dir, 'profiles.json');
    writeFileSync(path, '{ not json');
    const log = console.error;
    console.error = () => {};
    const profiles = new ProfileStore(path);
    console.error = log;
    expect(existsSync(`${path}.bad`)).toBe(true);
    expect(profiles.view(PID).gold).toBe(0);
  });

  it('applies the upgrades when the run starts', () => {
    const profiles = rich(5000);
    for (const id of ['max_hp', 'max_hp', 'reroll', 'extra_revive']) profiles.buy(PID, id);
    const room = new Room('ABCD', 900, profiles);
    const a = client(room, 'a', PID);
    room.handle(a.id, { t: 'start' });
    const [p] = room.world!.players;
    // Ranks add up: two of +3% are +6%.
    expect(p.stats.maxHp).toBe(Math.round(HEROES.pella.stats.maxHp * 1.06));
    expect(p.hp).toBe(p.stats.maxHp);
    expect(p).toMatchObject({ rerolls: 1, revives: 1 });
  });

  it('does not give a locked hero until it is unlocked', () => {
    const profiles = rich(300);
    const room = new Room('ABCD', 900, profiles);
    const a = client(room, 'a', PID);
    room.handle(a.id, { t: 'hero', id: 'ombru' });
    expect(room.members.get(a.id)!.hero).toBe('pella');
    expect(profiles.unlock(PID, 'ombru')).toBeNull();
    room.handle(a.id, { t: 'hero', id: 'ombru' });
    expect(room.members.get(a.id)!.hero).toBe('ombru');
  });

  it('pays the run once when it ends', () => {
    const profiles = new ProfileStore();
    const room = new Room('ABCD', 300, profiles);
    const a = client(room, 'a', PID);
    room.handle(a.id, { t: 'start' });
    const world = room.world!;
    world.spawning = false;
    world.players[0].hp = 0;
    world.players[0].life = { kind: 'dead' } as never;
    world.state = { kind: 'lost', reason: 'wiped' };
    room.step(DT);
    room.step(DT);
    expect(a.of('payout')).toHaveLength(1);
    const [paid] = a.of('payout');
    expect(paid.total - paid.starter!).toBe(payoutFor(world).total);
    expect(paid.total).toBeGreaterThanOrEqual(10);
    expect(profiles.view(PID).gold).toBe(paid.total);
    room.leave(a.id);
    expect(profiles.view(PID).gold).toBe(paid.total);
  });

  it('pays a third for quests and the win in a test run', () => {
    const world = arena(['pella'], { runSeconds: 300 });
    world.time = 300;
    world.questStats.succeeded = 5;
    world.state = { kind: 'won' };
    // 10 base, 40 for five minutes, then a third of 100 (quests), 60 (boss) and 60 (win).
    expect(payoutFor(world).total).toBe(123);
    expect(payoutFor(world, 2).total).toBe(135);
  });
});

describe('rejoin', () => {
  const started = () => {
    const room = new Room('ABCD', 900);
    const a = client(room, 'a', PID);
    const b = client(room, 'b');
    room.handle(a.id, { t: 'hero', id: 'kestil' });
    room.handle(b.id, { t: 'ready', v: true });
    room.handle(a.id, { t: 'start' });
    return { room, a, b };
  };

  it('keeps the hero and the seat through a page refresh', () => {
    const { room, a, b } = started();
    const player = room.world!.players.find((p) => p.id === a.id)!;
    room.disconnect(a.id, a.send);
    expect(room.host).toBe(b.id);
    expect(player.away).toBe(true);
    for (let i = 0; i < 30; i++) room.step(DT);
    const again = client(room, 'a', PID);
    expect(again.id).toBe(a.id);
    expect(room.world!.players.find((p) => p.id === a.id)).toBe(player);
    expect(player).toMatchObject({ hero: 'kestil', away: false });
    room.sendSnapshots(1);
    const [snap] = again.got.filter((m): m is Snapshot => m.t === 's');
    expect(snap.me!.w[0][0]).toBe('sig_kestil');
  });

  it('lets the seat go after a minute', () => {
    const { room, a, b } = started();
    room.disconnect(a.id, a.send);
    for (let i = 0; i <= REJOIN_SECONDS * 30 + 1; i++) room.step(DT);
    expect(room.world!.players.map((p) => p.id)).toEqual([b.id]);
    expect(() => client(room, 'a', PID)).toThrow('That run has already started');
  });

  it('holds the run still while nobody is connected, then counts back in', () => {
    const { room, a, b } = started();
    room.leave(b.id);
    room.disconnect(a.id, a.send);
    const time = room.world!.time;
    for (let i = 0; i < 90; i++) room.step(DT);
    expect(room.world!.time).toBe(time);
    client(room, 'a', PID);
    expect(room.world!.state.kind).toBe('countdown');
  });

  it('ignores the old connection closing after the new one took over', () => {
    const { room, a } = started();
    const again = client(room, 'a', PID);
    room.disconnect(a.id, a.send);
    expect(room.members.get(again.id)!.away).toBe(0);
  });

  it('holds no seat for a player without an id', () => {
    const { room, b } = started();
    room.disconnect(b.id, b.send);
    expect(room.members.has(b.id)).toBe(false);
  });
});
