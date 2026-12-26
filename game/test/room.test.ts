import { describe, expect, it } from 'vitest';
import type { ServerMsg, Snapshot } from '../shared/protocol';
import { Room } from '../server/room';
import { snapshotDecoder } from '../shared/wire';

function client(room: Room, name: string) {
  const got: ServerMsg[] = [];
  const decode = snapshotDecoder();
  const member = room.join(name, (data) => got.push(typeof data === 'string' ? JSON.parse(data) : decode(data)));
  if (typeof member === 'string') throw new Error(member);
  return { id: member.id, got, last: () => got.at(-1)! };
}

describe('room', () => {
  it('holds 4 players, and the host starts once the others are ready', () => {
    const room = new Room('ABCD', 900);
    const four = ['a', 'b', 'c', 'd'].map((n) => client(room, n));
    expect(room.join('e', () => {})).toBe('That room is full');

    room.handle(four[0].id, { t: 'start' });
    expect(room.world).toBeNull();
    for (const c of four.slice(1)) room.handle(c.id, { t: 'ready', v: true });
    room.handle(four[1].id, { t: 'start' }); // not the host
    expect(room.world).toBeNull();
    room.handle(four[0].id, { t: 'start' });
    expect(room.world!.state.kind).toBe('running');
    expect(room.join('late', () => {})).toBe('That run has already started');

    room.step(1 / 30);
    room.sendSnapshots(1);
    const snap = four[2].last() as Snapshot;
    expect(snap.ps.map((p) => p.h)).toEqual(['pella', 'sivra', 'brontel', 'torven']);
    expect(snap.me!.w[0][0]).toBe('sig_brontel');
  });

  it('passes the host on and drops the player from the run when someone leaves', () => {
    const room = new Room('ABCD', 900);
    const a = client(room, 'a');
    const b = client(room, 'b');
    room.handle(b.id, { t: 'ready', v: true });
    room.handle(a.id, { t: 'start' });
    room.leave(a.id);
    expect(room.host).toBe(b.id);
    expect(room.world!.players.map((p) => p.id)).toEqual([b.id]);
  });
});
